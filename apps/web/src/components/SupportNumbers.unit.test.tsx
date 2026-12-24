// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE NUMBERS CARD ON SUPPORT'S FIRST SCREEN (workplans 0183 and 0184; the
 * owner, 2026-12-21: *"Also do a small stats in the UI: i need it before golive
 * to have some idea of number of visitors."*, and *"I want live stats, not just
 * with each deploy."*).
 *
 * What a person reading it could be misled about, asserted:
 *
 *  1. **The totals.** Visits and page views of the last 7 and the last 28 days
 *     add up the days served, today's count so far among them, and nothing else.
 *  2. **Today so far is said as such**, with when the site was last counted:
 *     the count of today runs every ten minutes, and a number for a day that has
 *     not ended is not that day's total.
 *  3. **A day never counted is not a zero.** The bars keep a place for it with
 *     no bar, and the table has no row for it.
 *  4. **A deployment that never counts its site says so**, in words: the OTA
 *     stack's card is not an empty chart that reads as "nobody came".
 *  5. **An answer that could not be read is not a page of zeros.**
 *  6. **The service's counts are `operator.sh numbers`' blocks**: each state in
 *     all, in 30 days and in 7, a sum where there are more, "none yet" where
 *     there are none, and the operators' own counted beside them.
 *
 * The numbers in this file are made up.
 */

import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SupportNumbers } from './SupportNumbers.tsx';
import { SupportTenants } from '../pages/Support.tsx';
import { getSupportNumbers, type SupportNumbers as Numbers } from '../services/support-numbers.ts';
import { listSupportTenants } from '../services/support.ts';
import { listAllGifts } from '../services/gifts.ts';
import { OPERATOR_STRINGS } from '../i18n/operator-strings.ts';
import { formatDateTime } from '../i18n/datetime.ts';

vi.mock('../services/support-numbers.ts', () => ({ getSupportNumbers: vi.fn() }));
vi.mock('../services/support.ts', () => ({
  listSupportTenants: vi.fn(),
  getSupportTenant: vi.fn(),
  getSupportMigration: vi.fn(),
  searchSupportPeople: vi.fn(),
  recordPersonOpened: vi.fn(),
  getSupportPlatform: vi.fn(),
  listRetainedInvoices: vi.fn(),
  readSupportLog: vi.fn(),
}));
vi.mock('../services/gifts.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/gifts.ts')>()),
  listAllGifts: vi.fn(),
}));

const numbersMock = vi.mocked(getSupportNumbers);
const S = OPERATOR_STRINGS;
const fill = (text: string, vars: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (_m, k: string) => String(vars[k]));

/** Five days counted in the 28 ending 21 December, today so far among them. */
const NUMBERS: Numbers = {
  readAt: '2026-12-21T10:05:00.000Z',
  site: {
    from: '2026-11-24',
    to: '2026-12-21',
    days: [
      { day: '2026-11-24', visits: 1, pageViews: 2, notFound: 0, soFar: false },
      { day: '2026-12-14', visits: 3, pageViews: 4, notFound: 0, soFar: false },
      { day: '2026-12-15', visits: 5, pageViews: 6, notFound: 1, soFar: false },
      { day: '2026-12-20', visits: 7, pageViews: 8, notFound: 0, soFar: false },
      { day: '2026-12-21', visits: 2, pageViews: 3, notFound: 0, soFar: true },
    ],
    lastCountedAt: '2026-12-21T10:00:00.000Z',
  },
  app: {
    accessRequests: [
      { state: 'declined', all: 12, last30: 11, last7: 10 },
      { state: 'granted', all: 21, last30: 20, last7: 19 },
      { state: 'open', all: 31, last30: 30, last7: 29 },
    ],
    organisations: [{ state: 'active', all: 41, last30: 40, last7: 39 }],
    organisationsWithAnOperator: 4,
    members: [{ state: 'active', all: 51, last30: 50, last7: 49 }],
    operatorMemberships: 6,
    runs: [],
    checks: [{ state: 'done', all: 61, last30: 60, last7: 59 }],
  },
};

function mount(ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  numbersMock.mockReset();
});

describe('the website’s visits', () => {
  it('adds up the last 7 and the last 28 days, says today so far and when the site was last counted', async () => {
    numbersMock.mockResolvedValue(NUMBERS);
    mount(<SupportNumbers />);
    // 15, 20 and 21 December: 5 + 7 + 2 visits, 6 + 8 + 3 page views.
    expect(await screen.findByText(fill(S['support.numbers.site.last7'], { visits: 14, views: 17 }))).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: S['support.numbers.title'] })).toBeInTheDocument();
    expect(screen.getByText(S['support.numbers.private'])).toBeInTheDocument();
    expect(screen.getByText(fill(S['support.numbers.site.last28'], { visits: 18, views: 23 }))).toBeInTheDocument();
    expect(screen.getByText(fill(S['support.numbers.site.today'], { visits: 2, views: 3 }))).toBeInTheDocument();
    expect(
      screen.getByText(fill(S['support.numbers.site.counted'], { when: formatDateTime('2026-12-21T10:00:00.000Z', 'en') })),
    ).toBeInTheDocument();
    expect(numbersMock).toHaveBeenCalledTimes(1);
  });

  it('keeps a place for each of the 28 days, a bar only for a day counted, and a row only for one', async () => {
    numbersMock.mockResolvedValue(NUMBERS);
    const { container } = mount(<SupportNumbers />);
    await screen.findByText(fill(S['support.numbers.site.last7'], { visits: 14, views: 17 }));
    const slots = [...container.querySelectorAll('[data-day]')];
    expect(slots).toHaveLength(28);
    expect(slots[0]?.getAttribute('data-day')).toBe('2026-11-24');
    expect(slots[27]?.getAttribute('data-day')).toBe('2026-12-21');
    expect(slots.filter((s) => s.querySelector('[data-bar]')).map((s) => s.getAttribute('data-day'))).toEqual([
      '2026-11-24',
      '2026-12-14',
      '2026-12-15',
      '2026-12-20',
      '2026-12-21',
    ]);
    const table = screen.getByRole('region', { name: S['support.numbers.site.days'] });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(5);
    // Newest first; today's says so far, and no other does.
    expect(rows[0]).toHaveTextContent(S['support.numbers.site.soFar']);
    for (const row of rows.slice(1)) expect(row).not.toHaveTextContent(S['support.numbers.site.soFar']);
    expect(rows[2]).toHaveTextContent(/Tue, Dec 15|Tue 15 Dec|Tue, 15 Dec/);
    expect(within(rows[2]!).getAllByRole('cell').map((c) => c.textContent)).toEqual(['5', '6', '1']);
  });

  it('a deployment that never counted its site (the OTA stack) says so, and draws nothing that reads as nobody came', async () => {
    numbersMock.mockResolvedValue({ ...NUMBERS, site: { ...NUMBERS.site, days: [], lastCountedAt: null } });
    const { container } = mount(<SupportNumbers />);
    expect(await screen.findByText(S['support.numbers.site.never'])).toBeInTheDocument();
    expect(container.querySelectorAll('[data-day]')).toHaveLength(0);
    expect(screen.queryByText(/^Last 7 days/)).toBeNull();
    // The service's counts are there all the same.
    expect(screen.getByText(S['support.numbers.organisations'])).toBeInTheDocument();
  });

  it('counted, and no visit in the last 28 days: said, with when it was counted', async () => {
    numbersMock.mockResolvedValue({ ...NUMBERS, site: { ...NUMBERS.site, days: [] } });
    mount(<SupportNumbers />);
    expect(await screen.findByText(S['support.numbers.site.none28'])).toBeInTheDocument();
    expect(
      screen.getByText(fill(S['support.numbers.site.counted'], { when: formatDateTime('2026-12-21T10:00:00.000Z', 'en') })),
    ).toBeInTheDocument();
  });

  it('an answer that could not be read says so, and shows no number', async () => {
    numbersMock.mockRejectedValue(new Error('the stand-in refuses'));
    mount(<SupportNumbers />);
    expect(await screen.findByText(S['support.numbers.unread'])).toBeInTheDocument();
    expect(screen.queryByText(/^Last 7 days/)).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('coming back to the screen', () => {
  it('reads the numbers again, though the app keeps an answer for five minutes', async () => {
    const later: Numbers = {
      ...NUMBERS,
      site: { ...NUMBERS.site, days: NUMBERS.site.days.map((d) => (d.soFar ? { ...d, visits: 9 } : d)) },
    };
    numbersMock.mockResolvedValueOnce(NUMBERS).mockResolvedValueOnce(later);
    // As `App.tsx` makes it: an answer counts as fresh for five minutes.
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 5 * 60 * 1000 } } });
    const page = (shown: boolean) => (
      <QueryClientProvider client={client}>
        <MemoryRouter>{shown ? <SupportNumbers /> : <p>another screen</p>}</MemoryRouter>
      </QueryClientProvider>
    );
    const { rerender } = render(page(true));
    await screen.findByText(fill(S['support.numbers.site.today'], { visits: 2, views: 3 }));

    rerender(page(false));
    rerender(page(true));

    expect(await screen.findByText(fill(S['support.numbers.site.today'], { visits: 9, views: 3 }))).toBeInTheDocument();
    expect(numbersMock).toHaveBeenCalledTimes(2);
  });

  it('says a day that is not over in a word of its own', async () => {
    numbersMock.mockResolvedValue(NUMBERS);
    mount(<SupportNumbers />);
    const days = await screen.findByRole('region', { name: S['support.numbers.site.days'] });
    const today = within(days).getAllByRole('rowheader')[0]!;
    // What a screen reader and a copied table get: the space is in the text, and not only drawn.
    expect(today.textContent).toMatch(new RegExp(`\\S ${S['support.numbers.site.soFar']}$`));
  });
});

describe('the service’s own counts', () => {
  it('a block per kind: each state in all, 30 days and 7, a sum where there are more, none yet where none, and the operators’ own beside them', async () => {
    numbersMock.mockResolvedValue(NUMBERS);
    mount(<SupportNumbers />);
    const region = await screen.findByRole('region', { name: S['support.numbers.app'] });
    const cellsOf = (label: string) =>
      within(region)
        .getAllByRole('row')
        .find((r) => within(r).queryByRole('rowheader')?.textContent === label);
    expect(within(cellsOf('open')!).getAllByRole('cell').map((c) => c.textContent)).toEqual(['31', '30', '29']);
    expect(within(cellsOf(S['support.numbers.together'])!).getAllByRole('cell').map((c) => c.textContent)).toEqual([
      '64',
      '61',
      '58',
    ]);
    for (const title of [
      S['support.numbers.accessRequests'],
      S['support.numbers.organisations'],
      S['support.numbers.members'],
      S['support.numbers.runs'],
      S['support.numbers.checks'],
    ]) {
      expect(within(region).getByText(title)).toBeInTheDocument();
    }
    // One "together", for the one block with more than one state; runs have none yet.
    expect(within(region).getAllByText(S['support.numbers.together'])).toHaveLength(1);
    expect(within(region).getByText(S['support.numbers.noneYet'])).toBeInTheDocument();
    expect(within(region).getByText(fill(S['support.numbers.withAnOperator'], { n: 4 }))).toBeInTheDocument();
    expect(within(region).getByText(fill(S['support.numbers.operatorMemberships'], { n: 6 }))).toBeInTheDocument();
  });
});

describe('on Support’s first screen', () => {
  it('stands under the Alpha’s overview, read once', async () => {
    numbersMock.mockResolvedValue(NUMBERS);
    vi.mocked(listSupportTenants).mockResolvedValue({ tenants: [], next: null });
    vi.mocked(listAllGifts).mockReturnValue(new Promise<never>(() => {}));
    mount(<SupportTenants />);
    expect(await screen.findByRole('heading', { name: S['support.numbers.title'] })).toBeInTheDocument();
    expect(await screen.findByText(fill(S['support.numbers.site.last7'], { visits: 14, views: 17 }))).toBeInTheDocument();
    expect(numbersMock).toHaveBeenCalledTimes(1);
    // The organisations' own heading is still there below it.
    expect(screen.getByRole('heading', { name: S['support.organisations.heading'] })).toBeInTheDocument();
  });
});
