// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Billing against workplan 0039: failed reads say so (T2 of 0033), the
 * arithmetic is the served arithmetic (T2), the invoice contract is the
 * server's (T3), the pay loop is reachable and role-gated (T1/T4), and the
 * payment-methods read is actually performed (T4).
 */
import { act, render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { AxiosError, type AxiosResponse } from 'axios';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Billing, { itemsMovedByKind } from './Billing.tsx';
import { billingApi, type Invoice } from '../services/billing-service.ts';
import { fetchProgress } from '../services/progress-service.ts';
import { LocaleProvider } from '../i18n/index.tsx';
import type { DiscoveryDomain, ProgressReport } from '@openmig/shared';

const { authState } = vi.hoisted(() => ({
  authState: {
    isAuthenticated: true,
    user: null as null | { name: string; email: string; role: string },
    tenantId: 't1' as string | null,
    logout: () => {},
  },
}));

vi.mock('../services/billing-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/billing-service.ts')>()),
  billingApi: {
    getCurrentUsage: vi.fn(),
    listInvoices: vi.fn(),
    getPaymentMethods: vi.fn(),
    createPayment: vi.fn(),
    downloadInvoicePdf: vi.fn(),
    getBillingParty: vi.fn(),
    putBillingParty: vi.fn(),
    checkVat: vi.fn(),
    getCeiling: vi.fn(),
    sayYesToCeiling: vi.fn(),
    getPick: vi.fn(),
    pickTier: vi.fn(),
    getWithdrawal: vi.fn(),
    withdraw: vi.fn(),
  },
}));

vi.mock('../services/progress-service.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/progress-service.ts')>()),
  fetchProgress: vi.fn(),
}));

vi.mock('../stores/auth-store', () => ({
  useAuthStore: (selector?: (s: typeof authState) => unknown) =>
    selector ? selector(authState) : authState,
}));

const usageMock = vi.mocked(billingApi.getCurrentUsage);
const invoicesMock = vi.mocked(billingApi.listInvoices);
const methodsMock = vi.mocked(billingApi.getPaymentMethods);
const payMock = vi.mocked(billingApi.createPayment);
const downloadMock = vi.mocked(billingApi.downloadInvoicePdf);
const partyMock = vi.mocked(billingApi.getBillingParty);
const putPartyMock = vi.mocked(billingApi.putBillingParty);
const checkVatMock = vi.mocked(billingApi.checkVat);

/** Where each migration is: what Current usage adds up, per kind. Tasks moved none. */
const line = (domain: DiscoveryDomain, itemsSynced: number) =>
  ({ domain, state: 'completed', phase: 'active', itemsSynced, bytesTransferred: 0 }) as const;
const PROGRESS: ProgressReport = {
  mappings: [
    { mappingId: 'm1', check: { state: 'not_run' }, domains: [line('file', 900), line('email', 18_234), line('calendar', 310)] },
    {
      mappingId: 'm2',
      check: { state: 'not_run' },
      domains: [line('email', 5_120), line('calendar', 1_204), line('contact', 612), line('task', 0)],
    },
  ],
};

/** A qualified VIES yes, as the service returns it (0111 T2). */
const consultationFixture = {
  id: 'vc-0001',
  countryCode: 'DE',
  vatNumber: '123456789',
  valid: true,
  requestDate: '2026-08-29+02:00',
  consultationNumber: 'WAPIAAAAXYZ1234',
  traderName: 'ACME GmbH',
  traderAddress: null,
  checkedAt: '2026-08-29T10:00:00.000Z',
};

/** The stored business buyer the consultation fixtures speak for. */
const businessPartyFixture = {
  tenantId: 't1',
  kind: 'business' as const,
  name: 'Acme BV',
  addressLine1: 'Fabrieksweg 2',
  addressLine2: null,
  postalCode: '5678 CD',
  city: 'Elders',
  countryCode: 'DE',
  vatNumber: 'DE123456789',
  invoiceEmail: 'books@acme.test',
  createdAt: '2026-08-29T00:00:00.000Z',
  updatedAt: null,
};

/**
 * A seeded usage fixture: the quantities the customer's own screen reports,
 * and the tier they put the tenant on.
 *
 * The numbers are chosen so the two axes DISAGREE and the higher one wins —
 * 4 paths fits Free, but 900 GB does not even fit Small (Small's ceiling is
 * 500), so the answer is Medium and `decidedBy` is `data`. A fixture where both axes agree
 * would pass against a screen that read either one.
 *
 * Medium is €12 a month and €72 a year in ADR-0014's table, carried in CENTS
 * — the formatter's own unit, so the screen forwards it untouched.
 */
// ADR-0014's table as it stands (the four plans of the owner's decision of 2026-11-24).
// 1.5 TB is 1,536 GB: a TB is 1,024 of them (the owner, 2026-12-29).
const MEDIUM = { id: 'medium' as const, name: 'Medium', paths: 60, dataGb: 1536, monthlyCents: 1200, annualCents: 7200 };
const FREE = { id: 'free' as const, name: 'Free', paths: 12, dataGb: 150, monthlyCents: 0, annualCents: 0 };

const usageFixture = {
  usage: {
    tenantId: 't1',
    period: '2026-08',
    storageUsedGB: 50,
    egressGB: 100,
    computeHours: 20,
    syncCount: 7,
    lastUpdated: '2026-08-09T12:00:00.000Z',
  },
  tier: MEDIUM,
  decidedBy: 'data' as const,
  evidence: { peakPaths: 4, peakAt: '2026-08-12', gbMoved: 900 },
  period: '2026-08',
  // Agreed to Medium: the month bills what it used.
  billed: { tier: MEDIUM, beyond: [] as Array<'bands' | 'room' | 'paths' | 'data'> },
  ceilingGb: 1536,
  topUps: 0,
  gbMovedInTheAlpha: 0,
  holds: true,
};

const invoiceFixture = (over: Partial<Invoice> = {}): Invoice => ({
  id: 'inv-0001-abcdef',
  tenantId: 't1',
  periodStart: '2026-07-01',
  periodEnd: '2026-07-31',
  status: 'overdue',
  subtotal: 3599,
  taxRate: 0.21,
  taxAmount: 756,
  total: 4355,
  currency: 'EUR',
  createdAt: '2026-08-01T00:00:00.000Z',
  ...over,
});

/** Free, well under its ceiling: the ceiling card says where the data stands and offers nothing. */
const UNDER_THE_CEILING = {
  tier: { id: 'free' as const, name: 'Free', paths: 12, monthly: 0 },
  ceilingGb: 150,
  topUps: 0,
  gbMoved: 10,
  gbMovedInTheAlpha: 0,
  share: 0.07,
  state: 'under' as const,
  holds: true,
  moveUp: { tierId: 'small' as const, name: 'Small', paths: 24, monthlyEur: 5, ceilingGb: 500 },
  topUp: null,
  breakEven: null,
};

/** The highest tier billed, Large since the owner's decision of 2026-11-24: nothing above it to pick (0157 T6). */
const NOTHING_TO_PICK = {
  holds: true,
  billed: { id: 'large' as const, name: 'Large', paths: 120, dataGb: 6144, monthlyEur: 40, annualEur: 240 },
  picked: { now: null, next: null, nextFrom: '2026-11-01T00:00:00.000Z' },
  raise: [],
  lower: [],
};

/** The page as the app draws it: inside the router, at an address of its own. */
const renderBilling = (at = '/billing') => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[at]}>
        <Billing />
      </MemoryRouter>
    </QueryClientProvider>
  );
};

/** The page in Dutch, inside the real LocaleProvider. */
const renderBillingInDutch = () => {
  window.localStorage.setItem('ownpace.locale', 'nl');
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <MemoryRouter initialEntries={['/billing']}>
          <Billing />
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>
  );
};

beforeEach(() => {
  window.localStorage.clear();
  usageMock.mockReset();
  invoicesMock.mockReset();
  downloadMock.mockReset();
  methodsMock.mockReset();
  payMock.mockReset();
  partyMock.mockReset();
  putPartyMock.mockReset();
  checkVatMock.mockReset();
  authState.user = { name: 'Robbe', email: 'r@acme.test', role: 'admin' };
  authState.tenantId = 't1';
  usageMock.mockResolvedValue(usageFixture);
  invoicesMock.mockResolvedValue({ invoices: [] });
  methodsMock.mockResolvedValue({ paymentMethods: [] });
  // The honest default: nobody has provided buyer details yet (0111 T1).
  partyMock.mockResolvedValue({ party: null, vatConsultation: null, vatTreatment: null });
  // Well under the ceiling; the card has its own tests (DataCeiling.unit.test.tsx).
  vi.mocked(billingApi.getCeiling).mockResolvedValue(UNDER_THE_CEILING);
  vi.mocked(fetchProgress).mockResolvedValue(PROGRESS);
  // Nothing above to pick, so the pick card names no tier beside the ones these
  // tests look for; the card has its own tests (TierPick.unit.test.tsx).
  vi.mocked(billingApi.getPick).mockResolvedValue(NOTHING_TO_PICK);
  // On Free, nothing to withdraw from: the withdrawal card is not there (0111 T7).
  vi.mocked(billingApi.getWithdrawal).mockResolvedValue({ open: false, reason: 'nothing_paid', since: null, until: null, tier: null, name: null, confirmTo: null, yesAsksToBegin: false });
});

/**
 * ONE HEADING ON EVERY STATE (the UX sweep's follow-ups). The frame's bar is a
 * line of text on this page, because the page draws its own `<h1>` (`Layout`'s
 * OWN_H1_PREFIXES); while the three reads were in flight it drew a spinner and
 * nothing else, no heading and nothing a screen reader could say.
 */
describe('Billing — one heading on every state', () => {
  it('while it loads: Billing, over a status that says Loading…', async () => {
    usageMock.mockReturnValue(new Promise(() => {}));
    renderBilling();
    expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Billing']);
  });

  it('with its figures: Billing, once', async () => {
    renderBilling();
    expect(await screen.findByRole('heading', { level: 2, name: 'Current usage' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Billing']);
  });
});

describe('Billing — failed reads say so (hard rule 9)', () => {
  it('a failed usage read renders the failure, not "No usage data available yet"', async () => {
    usageMock.mockRejectedValue(new Error('usage metrics store unavailable'));

    renderBilling();

    expect(await screen.findByText('Could not load the usage numbers.')).toBeInTheDocument();
    expect(screen.getByText('usage metrics store unavailable')).toBeInTheDocument();
    expect(screen.queryByText('No usage data available yet')).not.toBeInTheDocument();
  });

  it('a failed invoices read renders the failure, not a silent blank or "No invoices yet"', async () => {
    usageMock.mockRejectedValue(new Error('usage metrics store unavailable'));
    invoicesMock.mockRejectedValue(new Error('invoice table unreachable'));

    renderBilling();

    expect(await screen.findByText('Could not load the invoices.')).toBeInTheDocument();
    expect(screen.getByText('invoice table unreachable')).toBeInTheDocument();
    expect(screen.queryByText('No invoices yet')).not.toBeInTheDocument();
  });

  it('a failed payment-methods read renders the failure — the old card never even asked', async () => {
    methodsMock.mockRejectedValue(new Error('payment_method table unreachable'));

    renderBilling();

    expect(await screen.findByText('Could not load the payment methods.')).toBeInTheDocument();
    expect(screen.queryByText('No payment methods stored.')).not.toBeInTheDocument();
  });
});

describe('the buyer, as data (0111 T1)', () => {
  it('opens consumer-shaped: an amber ask, the private-person default, no VAT field', async () => {
    renderBilling();

    // No row yet is an ASK with the form as its remedy — never an error.
    expect(
      await screen.findByText('Not provided yet. Invoices cannot be issued until this is filled in.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Private person')).toBeChecked();
    // Business is the VARIANT: until it is chosen there is no VAT field to
    // mis-fill, mirroring the database's own consumer-cannot-carry-VAT check.
    expect(screen.queryByLabelText('VAT number (optional)')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Business'));
    expect(screen.getByLabelText('VAT number (optional)')).toBeInTheDocument();
  });

  it('saves through the PUT — trimmed, consumer by default, invoiced to the signed-in address — and says Saved', async () => {
    putPartyMock.mockResolvedValue({
      tenantId: 't1',
      kind: 'consumer',
      name: 'Piet Jansen',
      addressLine1: 'Dorpsstraat 1',
      addressLine2: null,
      postalCode: '1234 AB',
      city: 'Ons Dorp',
      countryCode: 'NL',
      vatNumber: null,
      invoiceEmail: 'r@acme.test',
      createdAt: '2026-08-29T00:00:00.000Z',
      updatedAt: null,
    });

    renderBilling();
    await screen.findByLabelText('Name on the invoice');

    fireEvent.change(screen.getByLabelText('Name on the invoice'), {
      target: { value: '  Piet Jansen ' },
    });
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: 'Dorpsstraat 1' } });
    fireEvent.change(screen.getByLabelText('Postal code'), { target: { value: '1234 AB' } });
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Ons Dorp' } });
    // Where the invoice is e-mailed (0111 decision 11): the likeliest answer
    // until one is saved is the address the person signed in with.
    expect(screen.getByLabelText('Invoice e-mail address')).toHaveValue('r@acme.test');
    fireEvent.click(screen.getByText('Save'));

    await waitFor(() =>
      expect(putPartyMock).toHaveBeenCalledWith({
        kind: 'consumer',
        name: 'Piet Jansen',
        addressLine1: 'Dorpsstraat 1',
        addressLine2: undefined,
        postalCode: '1234 AB',
        city: 'Ons Dorp',
        countryCode: 'NL',
        vatNumber: undefined,
        invoiceEmail: 'r@acme.test',
      }),
    );
    // Announced: the line appears after the press, away from the focus.
    expect(await screen.findByText('Saved.')).toHaveAttribute('role', 'status');
  });

  it('announces a refused save as an alert, in the server\'s words', async () => {
    putPartyMock.mockRejectedValue(new Error('the database is unreachable'));

    renderBilling();
    await screen.findByLabelText('Name on the invoice');
    fireEvent.change(screen.getByLabelText('Name on the invoice'), { target: { value: 'Piet Jansen' } });
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: 'Dorpsstraat 1' } });
    fireEvent.change(screen.getByLabelText('Postal code'), { target: { value: '1234 AB' } });
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Ons Dorp' } });
    fireEvent.click(screen.getByText('Save'));

    const failed = await screen.findByText(/the database is unreachable/);
    expect(failed.closest('[role="alert"]')).not.toBeNull();
  });

  it('a stored buyer seeds the form, business kind included, and the ask is gone', async () => {
    partyMock.mockResolvedValue({ party: businessPartyFixture, vatConsultation: null, vatTreatment: null });

    renderBilling();

    expect(await screen.findByDisplayValue('Acme BV')).toBeInTheDocument();
    expect(screen.getByLabelText('Business')).toBeChecked();
    expect(screen.getByLabelText('VAT number (optional)')).toHaveValue('DE123456789');
    // The stored invoice address, not the signed-in one.
    expect(screen.getByLabelText('Invoice e-mail address')).toHaveValue('books@acme.test');
    expect(screen.queryByText(/Not provided yet/)).not.toBeInTheDocument();
  });

  it('opened at the card from a refused yes, brings it into view and focus to its heading, once the reads are in', async () => {
    // jsdom does not scroll; the call, and on what, is the observable part.
    const scrolled = vi.fn();
    const scrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrolled;
    // A card above it still loading: the data ceiling's read, held open.
    let answerCeiling!: (ceiling: Awaited<ReturnType<typeof billingApi.getCeiling>>) => void;
    vi.mocked(billingApi.getCeiling).mockReturnValue(new Promise((resolve) => (answerCeiling = resolve)));
    try {
      renderBilling('/billing#invoice-details');

      const heading = await screen.findByRole('heading', { name: 'Invoice details' });
      await screen.findByText('Not provided yet. Invoices cannot be issued until this is filled in.');
      // Not yet: the card above would push it back down when it is drawn.
      expect(scrolled).not.toHaveBeenCalled();
      expect(heading).not.toHaveFocus();

      answerCeiling(UNDER_THE_CEILING);
      await waitFor(() => expect(heading).toHaveFocus());
      expect(scrolled).toHaveBeenCalledTimes(1);
      expect(scrolled).toHaveBeenCalledWith({ block: 'start' });
      expect(scrolled.mock.contexts[0]).toBe(document.getElementById('invoice-details'));
    } finally {
      Element.prototype.scrollIntoView = scrollIntoView;
    }
  });

  /**
   * Opened at the card, with two cards above it still reading: the pick and the
   * data ceiling. `answer` lets both go at once, as answers of one page do.
   */
  const openAtTheCard = async (scrolled: () => void) => {
    const scrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrolled;
    let answerPick!: (pick: Awaited<ReturnType<typeof billingApi.getPick>>) => void;
    let answerCeiling!: (ceiling: Awaited<ReturnType<typeof billingApi.getCeiling>>) => void;
    vi.mocked(billingApi.getPick).mockReturnValue(new Promise((resolve) => (answerPick = resolve)));
    vi.mocked(billingApi.getCeiling).mockReturnValue(new Promise((resolve) => (answerCeiling = resolve)));
    renderBilling('/billing#invoice-details');
    await screen.findByText('Not provided yet. Invoices cannot be issued until this is filled in.');
    return {
      heading: screen.getByRole('heading', { name: 'Invoice details' }),
      answer: () => {
        answerPick(NOTHING_TO_PICK);
        answerCeiling(UNDER_THE_CEILING);
      },
      putBack: () => {
        Element.prototype.scrollIntoView = scrollIntoView;
      },
    };
  };
  /** The heading of the data ceiling's card, which draws nothing until its answer is in. */
  const ceilingCard = () => screen.queryByRole('heading', { name: 'Your data ceiling' });

  it('…and once the last of them is drawn, not only answered', async () => {
    const drawnThen: boolean[] = [];
    const page = await openAtTheCard(() => drawnThen.push(ceilingCard() !== null));
    try {
      expect(ceilingCard()).toBeNull();
      page.answer();
      await waitFor(() => expect(page.heading).toHaveFocus());
      expect(drawnThen, 'the card above was drawn after the page was scrolled, and pushed this one down').toEqual([true]);
    } finally {
      page.putBack();
    }
  });

  it.each([
    ['scrolled with a wheel', () => fireEvent.wheel(window)],
    ['scrolled with a finger', () => fireEvent.touchMove(window)],
    ['pressed a key', () => fireEvent.keyDown(document.body, { key: 'Tab' })],
    ['pressed something', () => fireEvent.pointerDown(document.body)],
  ])('…and leaves somebody who has %s meanwhile where they are', async (_what, does) => {
    const scrolled = vi.fn();
    const page = await openAtTheCard(scrolled);
    try {
      does();
      page.answer();
      expect(await screen.findByRole('heading', { name: 'Your data ceiling' })).toBeInTheDocument();
      await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
      expect(scrolled).not.toHaveBeenCalled();
      expect(page.heading).not.toHaveFocus();
    } finally {
      page.putBack();
    }
  });

  it('opened without the anchor, leaves the scroll and the focus alone', async () => {
    const scrolled = vi.fn();
    const scrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrolled;
    try {
      renderBilling();

      const heading = await screen.findByRole('heading', { name: 'Invoice details' });
      await screen.findByText('Not provided yet. Invoices cannot be issued until this is filled in.');
      expect(heading).not.toHaveFocus();
      expect(scrolled).not.toHaveBeenCalled();
    } finally {
      Element.prototype.scrollIntoView = scrollIntoView;
    }
  });

  it('a failed party read renders the failure, not a blank form (hard rule 9)', async () => {
    partyMock.mockRejectedValue(new Error('billing_party unreachable'));

    renderBilling();

    expect(await screen.findByText('Could not load the invoice details.')).toBeInTheDocument();
    expect(screen.getByText('billing_party unreachable')).toBeInTheDocument();
  });
});

describe('a VAT number that was actually checked (0111 T2)', () => {
  it('an unchecked stored number is an amber ask with the check as its remedy', async () => {
    partyMock.mockResolvedValue({ party: businessPartyFixture, vatConsultation: null, vatTreatment: null });
    checkVatMock.mockResolvedValue(consultationFixture);

    renderBilling();

    expect(
      await screen.findByText('This VAT number has not been checked against VIES.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText('Check with VIES'));

    await waitFor(() => expect(checkVatMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/VIES confirmed this number on/)).toBeInTheDocument();
    expect(screen.getByText('Consultation number: WAPIAAAAXYZ1234')).toBeInTheDocument();
    expect(screen.getByText('Registered to: ACME GmbH')).toBeInTheDocument();
    // The answer arrives after the press, so it is announced, and the button is not inside it.
    const answer = screen.getByText(/VIES confirmed this number on/).closest('[role="status"]')!;
    expect(answer).toHaveTextContent('Consultation number: WAPIAAAAXYZ1234');
    expect(answer.querySelector('button')).toBeNull();
  });

  it('an invalid answer renders red — a no is an answer, not an error', async () => {
    partyMock.mockResolvedValue({
      party: businessPartyFixture,
      vatConsultation: { ...consultationFixture, valid: false, consultationNumber: null },
      vatTreatment: null,
    });

    renderBilling();

    // A status line of its own, not the wrapper that also holds the button.
    expect(await screen.findByText(/VIES says this number is not valid/)).toHaveAttribute('role', 'status');
    expect(screen.queryByText(/VIES confirmed/)).not.toBeInTheDocument();
  });

  it('an unqualified check says what it is missing instead of hiding the difference', async () => {
    partyMock.mockResolvedValue({
      party: businessPartyFixture,
      vatConsultation: { ...consultationFixture, consultationNumber: null, traderName: null },
      vatTreatment: null,
    });

    renderBilling();

    expect(await screen.findByText(/No consultation number\. The check ran without/)).toBeInTheDocument();
  });

  it('saving a business number that was never checked triggers the check unasked', async () => {
    putPartyMock.mockResolvedValue(businessPartyFixture);
    checkVatMock.mockResolvedValue(consultationFixture);

    renderBilling();
    await screen.findByLabelText('Name on the invoice');

    fireEvent.click(screen.getByLabelText('Business'));
    fireEvent.change(screen.getByLabelText('Name on the invoice'), { target: { value: 'Acme BV' } });
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: 'Fabrieksweg 2' } });
    fireEvent.change(screen.getByLabelText('Postal code'), { target: { value: '5678 CD' } });
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Elders' } });
    fireEvent.change(screen.getByLabelText('VAT number (optional)'), {
      target: { value: 'DE123456789' },
    });
    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => expect(checkVatMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Consultation number: WAPIAAAAXYZ1234')).toBeInTheDocument();
  });

  it('the served treatment renders in the customer’s words — never a number (0111 T3)', async () => {
    partyMock.mockResolvedValue({
      party: businessPartyFixture,
      vatConsultation: consultationFixture,
      vatTreatment: {
        treatment: 'reverse_charge',
        rationale: 'EU business in DE with a VIES-validated VAT number: reverse charge.',
      },
    });

    renderBilling();

    expect(
      await screen.findByText(
        'Reverse charge: invoices carry no VAT; your business accounts for it in its own country.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('VAT on your invoices:')).toBeInTheDocument();
  });

  it('a failed check renders VIES’s own sentence and keeps the button', async () => {
    partyMock.mockResolvedValue({ party: businessPartyFixture, vatConsultation: null, vatTreatment: null });
    checkVatMock.mockRejectedValue(new Error('VIES reported MS_UNAVAILABLE — ask again later.'));

    renderBilling();
    fireEvent.click(await screen.findByText('Check with VIES'));

    expect(await screen.findByText(/MS_UNAVAILABLE/)).toHaveAttribute('role', 'alert');
    expect(screen.getByText('The check did not run.')).toBeInTheDocument();
    expect(screen.getByText('Check with VIES')).toBeInTheDocument();
  });
});

/**
 * WHAT THIS MONTH BILLS (workplan 0109 T6; the owner, 2026-10-04). Once the
 * alpha is over the headline is the tier the month bills: what it used, never
 * above the agreed tier. What was used stays under it, data in total against
 * its ceiling, and what the alpha moved on a line of its own.
 */
describe('what this month bills', () => {
  const SMALL = { id: 'small' as const, name: 'Small', paths: 24, dataGb: 500, monthlyCents: 500, annualCents: 3000 };
  const LARGE = { id: 'large' as const, name: 'Large', paths: 120, dataGb: 6144, monthlyCents: 4000, annualCents: 24000 };

  it('names the tier a band keeps, not the one the data measures, and says why', async () => {
    usageMock.mockResolvedValue({
      ...usageFixture,
      tier: MEDIUM,
      evidence: { peakPaths: 2, peakAt: '2026-08-12', gbMoved: 800 },
      billed: { tier: SMALL, beyond: ['bands'] },
      ceilingGb: 1000,
      topUps: 1,
    });
    renderBilling();

    expect(await screen.findByRole('heading', { name: 'What this month bills' })).toBeInTheDocument();
    expect(screen.getByText('Small')).toBeInTheDocument();
    expect(screen.queryByText('Medium')).not.toBeInTheDocument();
    expect(screen.getByText(/per month/).textContent).toContain('5.00');
    // One band is said as one (0189 T18, r): it read *1 extra band(s)*.
    expect(screen.getByText('That includes 1 extra band bought, so Small still covers it.')).toBeInTheDocument();
    // Small's 500 GB and one band of it: a thousand GB, which is not yet a TB.
    expect(screen.getByText('800 GB of 1,000 GB')).toBeInTheDocument();
  });

  it('says when the room set past the plan covers what was used, in English and Dutch (0180 T4)', async () => {
    const PAST_LARGE = {
      ...usageFixture,
      tier: null,
      decidedBy: 'paths' as const,
      evidence: { peakPaths: 40, peakAt: '2026-08-12', gbMoved: 9 * 1024 },
      billed: { tier: LARGE, beyond: ['room' as const] },
      ceilingGb: 15 * 1024,
    };
    usageMock.mockResolvedValue(PAST_LARGE);
    renderBilling();
    expect(
      await screen.findByText('What was used goes past Large, within the extra room we set for your organisation.'),
    ).toBeInTheDocument();
    expect(screen.getByText('9 TB of 15 TB')).toBeInTheDocument();
    expect(screen.queryByText(/Nothing more starts/)).not.toBeInTheDocument();
    cleanup();
    usageMock.mockResolvedValue(PAST_LARGE);
    renderBillingInDutch();
    expect(
      await screen.findByText(
        'Wat er werd gebruikt, gaat boven Groot uit en past binnen de extra ruimte die we voor uw organisatie hebben ingesteld.',
      ),
    ).toBeInTheDocument();
  });

  it('says when more ran at the same time than the agreed tier runs', async () => {
    usageMock.mockResolvedValue({ ...usageFixture, billed: { tier: FREE, beyond: ['paths'] } });
    renderBilling();
    expect(
      await screen.findByText(
        'More migrations ran at the same time than Free runs, so this month bills Free. Nothing more starts until fewer run or you move up.',
      ),
    ).toBeInTheDocument();
  });

  /**
   * A MONTH IN WHICH NO MIGRATION RUNS COSTS NOTHING (ADR-0014: the data floor
   * is *"ended when the last path ends"*; workplan 0189 T21, finding F30). The
   * page says so where it holds, with what the next migration brings back:
   * the decision asks that the floor is *"announced before it happens"*.
   */
  it('says that a month in which nothing ran costs nothing, and what the next migration brings back', async () => {
    usageMock.mockResolvedValue({
      ...usageFixture,
      tier: FREE,
      decidedBy: 'both',
      evidence: { peakPaths: 0, peakAt: null, gbMoved: 200 },
      billed: { tier: FREE, beyond: [] },
      aPathBringsBack: SMALL,
      ceilingGb: 500,
    });
    renderBilling();
    expect(await screen.findByRole('heading', { name: 'What this month bills' })).toBeInTheDocument();
    expect(screen.getByText('Free')).toBeInTheDocument();
    expect(screen.getByText('No migration ran this month, so this month costs nothing.')).toBeInTheDocument();
    const back = screen.getByText(/counts again once a migration starts/);
    expect(back.textContent).toMatch(
      /^The 200 GB copied before counts again once a migration starts\. The month then bills Small, €\s?5\.00 a month\.$/,
    );
    // And not the sentence for a month that used something.
    expect(screen.queryByText(/^Set by/)).not.toBeInTheDocument();
  });

  it('says it in Dutch', async () => {
    usageMock.mockResolvedValue({
      ...usageFixture,
      tier: FREE,
      decidedBy: 'both',
      evidence: { peakPaths: 0, peakAt: null, gbMoved: 200 },
      billed: { tier: FREE, beyond: [] },
      aPathBringsBack: SMALL,
      ceilingGb: 500,
    });
    renderBillingInDutch();
    expect(await screen.findByText('Deze maand liep er geen migratie, dus deze maand kost niets.')).toBeInTheDocument();
    expect(screen.getByText(/telt weer mee zodra een migratie start/).textContent).toMatch(
      /^De 200 GB die eerder is gekopieerd, telt weer mee zodra een migratie start\. De maand kost dan Klein, €\s?5,00 per maand\.$/,
    );
  });

  it('says how paying stops, under a month that bills a paid plan', async () => {
    usageMock.mockResolvedValue({
      ...usageFixture,
      tier: SMALL,
      decidedBy: 'data',
      evidence: { peakPaths: 1, peakAt: '2026-08-12', gbMoved: 200 },
      billed: { tier: SMALL, beyond: [] },
      ceilingGb: 500,
    });
    renderBilling();
    expect(
      await screen.findByText(
        'Paying stops when your migrations are finished. A month in which none runs costs nothing. A paused migration still counts.',
      ),
    ).toBeInTheDocument();
  });

  /**
   * A PLAN SOMEBODY CHOSE RESTS TOO, UNLESS IT IS FOR A YEAR (the owner,
   * 2026-12-29: *"a chosen plan, when for a year. continues during that
   * period."*). Three months a person can be in, and what each one says.
   */
  const quiet = { tier: FREE, decidedBy: 'both' as const, evidence: { peakPaths: 0, peakAt: null, gbMoved: 0 }, ceilingGb: 1536 };
  const STOPS = /Paying stops when your migrations are finished/;

  it('a pick that rests: the month costs nothing, and the plan picked counts once a migration starts', async () => {
    usageMock.mockResolvedValue({
      ...usageFixture,
      ...quiet,
      billed: { tier: FREE, beyond: [], picked: false },
      aPathBringsBack: { ...MEDIUM, by: 'picked' },
    });
    renderBilling();
    expect(await screen.findByText('No migration ran this month, so this month costs nothing.')).toBeInTheDocument();
    expect(screen.getByText(/The plan you picked counts/).textContent).toMatch(
      /^The plan you picked counts once a migration starts\. The month then bills Medium, €\s?12\.00 a month\.$/,
    );
    // Not the sentence about what was copied: nothing was.
    expect(screen.queryByText(/copied before/)).not.toBeInTheDocument();
  });

  it('a pick in a month with a migration: at least that plan, and how paying stops', async () => {
    usageMock.mockResolvedValue({
      ...usageFixture,
      tier: FREE,
      decidedBy: 'both',
      evidence: { peakPaths: 1, peakAt: '2026-08-12', gbMoved: 10 },
      billed: { tier: SMALL, beyond: [], picked: true },
      ceilingGb: 500,
    });
    renderBilling();
    expect(await screen.findByText('You picked Small. In a month in which a migration runs, you pay at least that.')).toBeInTheDocument();
    expect(screen.getByText(STOPS)).toBeInTheDocument();
  });

  it('a pick with a year paid ahead: at least that plan through the year, running or not', async () => {
    usageMock.mockResolvedValue({
      ...usageFixture,
      ...quiet,
      billed: { tier: MEDIUM, beyond: [], picked: true },
      pickForAYear: { id: 'medium', name: 'Medium', to: '2027-09' },
    });
    renderBilling();
    expect(
      await screen.findByText(
        'Your year runs through September 2027. Until then you pay at least Medium, also in a month in which no migration runs.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(STOPS)).not.toBeInTheDocument();
    expect(screen.queryByText(/costs nothing/)).not.toBeInTheDocument();
  });

  it('says the year where what was used decides the month too: a quiet month after it does not cost nothing', async () => {
    usageMock.mockResolvedValue({
      ...usageFixture,
      evidence: { peakPaths: 4, peakAt: '2026-08-12', gbMoved: 900 },
      billed: { tier: MEDIUM, beyond: [], picked: false },
      pickForAYear: { id: 'small', name: 'Small', to: '2027-09' },
    });
    renderBilling();
    expect(await screen.findByText('Set by how much data has been moved.')).toBeInTheDocument();
    expect(screen.getByText(/Until then you pay at least Small, also in a month in which no migration runs\./)).toBeInTheDocument();
    expect(screen.queryByText(STOPS)).not.toBeInTheDocument();
  });

  it('says a pick that rests, and one a year keeps, in Dutch', async () => {
    usageMock.mockResolvedValue({
      ...usageFixture,
      ...quiet,
      billed: { tier: SMALL, beyond: [], picked: true },
      aPathBringsBack: { ...MEDIUM, by: 'picked' },
      pickForAYear: { id: 'small', name: 'Small', to: '2027-09' },
    });
    renderBillingInDutch();
    expect(
      await screen.findByText(
        'Uw jaar loopt tot en met september 2027. Tot die tijd betaalt u als basis Klein, ook in een maand waarin geen migratie loopt.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Het pakket dat u hebt gekozen/).textContent).toMatch(
      /^Het pakket dat u hebt gekozen, telt zodra een migratie start\. De maand kost dan Middel, €\s?12,00 per maand\.$/,
    );
  });

  it('says none of it on Free with nothing to bring back, or during the alpha', async () => {
    usageMock.mockResolvedValue({ ...usageFixture, tier: FREE, billed: { tier: FREE, beyond: [] } });
    renderBilling();
    await screen.findByRole('heading', { name: 'What this month bills' });
    expect(screen.queryByText(/Paying stops/)).not.toBeInTheDocument();
    expect(screen.queryByText(/this month costs nothing/)).not.toBeInTheDocument();
    cleanup();
    // During the alpha nothing is billed, so nothing is said about paying.
    usageMock.mockResolvedValue({
      ...usageFixture,
      tier: SMALL,
      billed: { tier: SMALL, beyond: [] },
      aPathBringsBack: SMALL,
      holds: false,
    });
    renderBilling();
    await screen.findByRole('heading', { name: 'What this puts you on' });
    expect(screen.queryByText(/Paying stops/)).not.toBeInTheDocument();
    expect(screen.queryByText(/this month costs nothing/)).not.toBeInTheDocument();
  });

  it('says what the alpha moved on its own line, never counted', async () => {
    usageMock.mockResolvedValue({ ...usageFixture, gbMovedInTheAlpha: 600 });
    renderBilling();
    expect(await screen.findByText('Moved during the Alpha, not counted')).toBeInTheDocument();
    expect(screen.getByText('600 GB')).toBeInTheDocument();
  });

  it('during the alpha, names what was used under the old title: nothing is billed', async () => {
    usageMock.mockResolvedValue({ ...usageFixture, billed: { tier: FREE, beyond: ['data'] }, holds: false });
    renderBilling();
    expect(await screen.findByRole('heading', { name: 'What this puts you on' })).toBeInTheDocument();
    expect(screen.getByText('Medium')).toBeInTheDocument();
    expect(screen.getByText('Set by how much data has been moved.')).toBeInTheDocument();
    expect(screen.queryByText(/so this month bills/)).not.toBeInTheDocument();
  });
});

/**
 * COUNTED AND NOT COUNTED, IN THE HEADING'S VERB (the owner, 2026-10-18).
 * During the Alpha the tier block read *Data verplaatst, in totaal: 0 GB*
 * right under *Alle gegevens: 214 GB*: the row is what counts, and nothing
 * the Alpha moves does. The two rows now say *counted* and *not counted*, and
 * the Dutch uses *gemigreerd*, as *Gemigreerd* over the figures does.
 */
describe('what counts and what does not, in the owner’s words (2026-10-18)', () => {
  const ALPHA = { ...usageFixture, evidence: { ...usageFixture.evidence, gbMoved: 0 }, gbMovedInTheAlpha: 214 };

  it('en: the total that counts beside what the Alpha moved', async () => {
    usageMock.mockResolvedValue(ALPHA);
    renderBilling();
    expect(await screen.findByText('Moved in total, counted')).toBeInTheDocument();
    expect(screen.getByText('Moved during the Alpha, not counted')).toBeInTheDocument();
    expect(screen.queryByText('Data moved, in total')).not.toBeInTheDocument();
  });

  it('nl: telt mee and telt niet mee, migrated, with the article the tier’s reason missed', async () => {
    usageMock.mockResolvedValue({ ...ALPHA, decidedBy: 'paths' as const });
    vi.mocked(billingApi.getCeiling).mockResolvedValue({ ...UNDER_THE_CEILING, gbMovedInTheAlpha: 214 });
    renderBillingInDutch();
    expect(await screen.findByText('In totaal gemigreerd, telt mee')).toBeInTheDocument();
    expect(screen.getByText('Gemigreerd tijdens de Alpha, telt niet mee')).toBeInTheDocument();
    expect(screen.getByText('Bepaald door het aantal gelijktijdige migraties.')).toBeInTheDocument();
    // The plan by its Dutch name (the owner, 2026-11-24): Gratis.
    expect(await screen.findByText(/^10 GB van 150 GB gemigreerd, op Gratis\.$/)).toBeInTheDocument();
    expect(
      screen.getByText('Daarnaast is 214 GB gemigreerd tijdens de Alpha; dit telt niet mee voor uw limiet.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/verplaatst/i)).not.toBeInTheDocument();
  });
});

describe('the price on the screen is the published price (0121 T4)', () => {
  it('shows the tier and its money in EUROS: the month and the year, and no setup fee', async () => {
    renderBilling();

    expect(await screen.findByText('Medium')).toBeInTheDocument();
    // ADR-0014: Medium is €12 a month, €72 a year. The tier arrives in CENTS,
    // the unit `formatCurrency` takes, so a screen that multiplied by 100 as
    // it once had to would print €1,200.00 on the line a customer reads.
    const money = screen.getByText(/per month/).textContent ?? '';
    expect(money).toContain('12.00');
    expect(money).toContain('72.00');
    expect(money).toContain('for a year');
    expect(money).not.toContain('1,200');
    expect(screen.queryByText(/to set up/)).not.toBeInTheDocument();
  });

  it('names the axis that decided, and shows the evidence behind it', async () => {
    renderBilling();

    // 4 paths fits Small; 900 GB does not. The higher axis wins and the
    // screen must say WHICH — the invoice quotes the same sentence.
    expect(await screen.findByText('Set by how much data has been moved.')).toBeInTheDocument();
    expect(screen.getByText('Most migrations at once')).toBeInTheDocument();
    expect(screen.getByText('Moved in total, counted')).toBeInTheDocument();
    // In total, for ever, against the ceiling it counts toward (the owner, 2026-10-04).
    expect(screen.getByText('900 GB of 1.5 TB')).toBeInTheDocument();
  });

  it('no metered breakdown survives — the retired model is off the screen', async () => {
    renderBilling();

    await screen.findByText('Medium');
    // Every line of the model ADR-0014 retired on 2026-08-20 and this API
    // has refused to invoice from since 2026-08-27.
    expect(screen.queryByText('Base Fee')).not.toBeInTheDocument();
    expect(screen.queryByText('Subtotal')).not.toBeInTheDocument();
    expect(screen.queryByText('VAT (21%)')).not.toBeInTheDocument();
    expect(screen.queryByText('Cost Breakdown')).not.toBeInTheDocument();
  });

  it('a free tier says free, never €0.00, and asks for no invoice details (ADR-0014, 2026-09-24)', async () => {
    usageMock.mockResolvedValue({
      ...usageFixture,
      tier: FREE,
      billed: { tier: FREE, beyond: [] },
      decidedBy: 'both' as const,
    });
    renderBilling();

    expect(await screen.findByText('Free: nothing is invoiced on this plan')).toBeInTheDocument();
    expect(screen.queryByText(/per month/)).not.toBeInTheDocument();
    expect(screen.queryByText(/€0\.00|€ 0,00/)).not.toBeInTheDocument();
    // "Invoices cannot be issued until this is filled in" is a nag for a
    // tier that invoices nothing: the card says it is not needed.
    expect(await screen.findByText('Not needed while your plan is free: nothing is invoiced.')).toBeInTheDocument();
    expect(screen.queryByText(/Not provided yet/)).not.toBeInTheDocument();
  });

  it('past the end of the table it says talk to us, and does not render an error', async () => {
    // During the alpha the panel names what was used; after it, the agreed
    // tier the month bills, which is always a tier of the table.
    usageMock.mockResolvedValue({ ...usageFixture, tier: null, decidedBy: 'both' as const, holds: false });
    renderBilling();

    expect(
      await screen.findByText(/Past the highest plan\. Contact us\./),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Could not load/)).not.toBeInTheDocument();
  });

  it('says what has moved, per kind, and not what Ownpace spends (the owner, 2026-10-05)', async () => {
    renderBilling();

    // The month in words, as the date beside it is: never the raw key '2026-08'.
    expect(await screen.findByText(/Usage for August 2026 ·/)).toBeInTheDocument();
    // All the data first, from the meter the tier reads.
    expect(screen.getByText('All data').closest('[data-moved]')).toHaveTextContent('900 GB');
    const email = (await screen.findByText('Email')).closest('[data-moved]')!;
    // Over every migration: 18,234 in one, 5,120 in another.
    expect(email).toHaveTextContent('23,354');
    expect(screen.getByText('Calendar').closest('[data-moved]')).toHaveTextContent('1,514');
    // A kind that moved none still has its card, and says 0 (the owner: "and
    // how about tasks? We still dont show tasks").
    expect(document.querySelector('[data-moved="task"]')).toHaveTextContent('Tasks0');
    for (const gone of ['Storage', 'Data Transfer', 'Compute Time', 'API calls', 'Syncs']) {
      expect(screen.queryByText(gone)).not.toBeInTheDocument();
    }
  });

  it('says the month and the time in Dutch words on a Dutch page', async () => {
    renderBillingInDutch();

    // 'Verbruik voor 2026-08' read as a key; the month is a word, as the date is.
    expect(await screen.findByText(/^Verbruik voor augustus 2026 · per /)).toBeInTheDocument();
  });

  it('says nothing has moved yet when nothing has, beside each kind at 0', async () => {
    vi.mocked(fetchProgress).mockResolvedValue({ mappings: [] });
    renderBilling();

    expect(await screen.findByText('Nothing has moved yet.')).toBeInTheDocument();
    const kinds = [...document.querySelectorAll('[data-moved]:not([data-moved="data"])')];
    expect(kinds).toHaveLength(5);
    for (const kind of kinds) expect(kind.textContent).toMatch(/0$/);
  });

  it('says the size in MB below a GB, and counts what the alpha moved in all the data', async () => {
    usageMock.mockResolvedValue({
      ...usageFixture,
      // A GB is 1,024 MB (the owner, 2026-12-29).
      evidence: { ...usageFixture.evidence, gbMoved: 0.4 / 1024 },
      gbMovedInTheAlpha: 12 / 1024,
    });
    renderBilling();

    // 0.4 MB that counts and 12 MB the alpha moved: 12.4 MB, said as 12 MB, not 0.0 GB.
    expect((await screen.findByText('All data')).closest('[data-moved]')).toHaveTextContent('12 MB');
  });

  it('says the count could not be had when its read fails, and shows no number (hard rule 9)', async () => {
    vi.mocked(fetchProgress).mockRejectedValue(new Error('the database is unreachable'));
    renderBilling();

    expect(await screen.findByText('Could not count the items moved.')).toBeInTheDocument();
    expect(document.querySelector('[data-moved]:not([data-moved="data"])')).toBeNull();
    // The rest of the card still stands: the usage read did not fail, and the
    // data comes from it.
    expect(screen.getByText(/Usage for August 2026 ·/)).toBeInTheDocument();
    expect(screen.getByText('All data').closest('[data-moved]')).toHaveTextContent('900 GB');
  });
});

describe('itemsMovedByKind', () => {
  it('adds each kind up over every migration, in the app\'s order, tasks included at 0', () => {
    expect(itemsMovedByKind(PROGRESS)).toEqual([
      { domain: 'email', items: 23_354 },
      { domain: 'calendar', items: 1_514 },
      { domain: 'contact', items: 612 },
      { domain: 'file', items: 900 },
      { domain: 'task', items: 0 },
    ]);
  });
});

describe('the invoice contract is the server contract (0039 T3)', () => {
  it('renders the real period and styles overdue as the action-demanding state', async () => {
    invoicesMock.mockResolvedValue({
      invoices: [
        invoiceFixture({ id: 'inv-overdue', status: 'overdue' }),
        invoiceFixture({ id: 'inv-sent', status: 'sent', periodStart: '2026-06-01', periodEnd: '2026-06-30' }),
      ],
    });

    renderBilling();

    // "Period:" followed by SOMETHING now — the served periodStart/periodEnd,
    // as days in words like the invoice date below it, not raw ISO keys.
    expect(await screen.findByText('Period: July 1, 2026 – July 31, 2026')).toBeInTheDocument();
    expect(screen.getByText('Period: June 1, 2026 – June 30, 2026')).toBeInTheDocument();
    // StateChip's canonical words (0035 T1), not the raw enum.
    const overdueChip = screen.getByText('Overdue');
    expect(overdueChip.className).toContain('bg-red-100');
    // The calm state is StateChip's blue tone, which is sky since the app took
    // the site's paper and teal (2026-10-05): blue is now a button's teal.
    const sentChip = screen.getByText('Sent');
    expect(sentChip.className).toContain('bg-sky-100');
  });
});

describe('the number the books gave it (0111 slice 5)', () => {
  it("names an issued invoice by Moneybird's number, with its invoice date and due date", async () => {
    invoicesMock.mockResolvedValue({
      invoices: [
        invoiceFixture({
          id: 'inv-issued',
          status: 'sent',
          periodStart: '2026-10-01',
          periodEnd: '2026-10-31',
          invoiceNumber: '2026-0001',
          invoiceDate: '2026-10-01',
          dueDate: '2026-10-15',
        }),
      ],
    });

    renderBilling();

    expect(await screen.findByText('Invoice 2026-0001')).toBeInTheDocument();
    // The day written, wherever the browser is: read in UTC.
    expect(screen.getByText('Invoice date: October 1, 2026 · due date: October 15, 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay' })).toBeInTheDocument();
  });

  it('says a credit note as one, and offers no Pay on it: it is credited, never paid (0111 T7)', async () => {
    invoicesMock.mockResolvedValue({
      invoices: [
        invoiceFixture({ id: 'inv-credit', status: 'sent', kind: 'credit_note', invoiceNumber: '2026-0008', total: -1084 }),
      ],
    });

    renderBilling();

    expect(await screen.findByText('Credit note 2026-0008')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pay' })).not.toBeInTheDocument();
    // Its own document, said as a credit note, not as an invoice.
    expect(screen.getByRole('button', { name: 'Download the credit note' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Download the invoice' })).not.toBeInTheDocument();
  });

  it('gives a credit note no due date: nothing is paid on it (0111 T7)', async () => {
    invoicesMock.mockResolvedValue({
      invoices: [
        invoiceFixture({
          id: 'inv-credit',
          status: 'sent',
          kind: 'credit_note',
          invoiceNumber: '2026-0008',
          invoiceDate: '2026-07-14',
          dueDate: '2026-07-28',
          total: -1084,
        }),
      ],
    });

    renderBilling();

    // The books give a credit note a due date too; the row does not say it.
    expect(await screen.findByText('Invoice date: July 14, 2026')).toBeInTheDocument();
    expect(screen.queryByText(/due date/)).not.toBeInTheDocument();
  });

  it("says why beside the credit note's button when its document cannot be fetched", async () => {
    invoicesMock.mockResolvedValue({
      invoices: [invoiceFixture({ id: 'inv-credit', status: 'sent', kind: 'credit_note', invoiceNumber: '2026-0008', total: -1084 })],
    });
    downloadMock.mockRejectedValue(new Error('the books did not answer'));

    renderBilling();
    fireEvent.click(await screen.findByRole('button', { name: 'Download the credit note' }));

    expect(await screen.findByText('The credit note could not be downloaded.')).toBeInTheDocument();
    expect(screen.queryByText('The invoice could not be downloaded.')).not.toBeInTheDocument();
  });

  it('offers no Pay on an invoice credited in full, and says so; the rest of one credited in part (0111 7d)', async () => {
    invoicesMock.mockResolvedValue({
      invoices: [
        invoiceFixture({ id: 'inv-full', status: 'sent', invoiceNumber: '2026-0003', total: 1200, credited: 1200 }),
      ],
    });
    const { unmount } = renderBilling();
    expect(await screen.findByText('Credited in full: nothing left to pay.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pay' })).not.toBeInTheDocument();
    unmount();

    invoicesMock.mockResolvedValue({
      invoices: [invoiceFixture({ id: 'inv-part', status: 'sent', invoiceNumber: '2026-0004', total: 1200, credited: 400 })],
    });
    renderBilling();
    expect(await screen.findByText('€4.00 credited; €8.00 left to pay.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay' })).toBeInTheDocument();
  });

  it('says a draft is being prepared, and offers no Pay: there is nothing to pay until it is numbered', async () => {
    invoicesMock.mockResolvedValue({ invoices: [invoiceFixture({ id: 'inv-draft', status: 'draft' })] });

    renderBilling();

    expect(await screen.findByText('Being prepared')).toBeInTheDocument();
    expect(screen.getByText('Invoice')).toBeInTheDocument();
    expect(screen.queryByText(/inv-draf/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Invoice date/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pay' })).not.toBeInTheDocument();
    // Nor a document: Moneybird makes it when it numbers the invoice (0111 T6).
    expect(screen.queryByRole('button', { name: 'Download the invoice' })).not.toBeInTheDocument();
  });

  it("hands the browser an issued invoice's document, under the name the server gave it (0111 T6)", async () => {
    invoicesMock.mockResolvedValue({
      invoices: [invoiceFixture({ id: 'inv-issued', status: 'sent', invoiceNumber: '2026-0001', invoiceDate: '2026-10-01' })],
    });
    const blob = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    downloadMock.mockResolvedValue({ blob, filename: 'Ownpace-invoice-2026-0001.pdf' });
    const createObjectURL = vi.fn(() => 'blob:the-invoice');
    const revokeObjectURL = vi.fn();
    const urlBefore = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const saved: string[] = [];
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        saved.push(`${this.download} <- ${this.href}`);
      });
    try {
      renderBilling();
      fireEvent.click(await screen.findByRole('button', { name: 'Download the invoice' }));

      await waitFor(() => expect(saved).toEqual(['Ownpace-invoice-2026-0001.pdf <- blob:the-invoice']));
      expect(downloadMock).toHaveBeenCalledWith('inv-issued');
      expect(createObjectURL).toHaveBeenCalledWith(blob);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:the-invoice');
    } finally {
      click.mockRestore();
      Object.assign(URL, urlBefore);
    }
  });

  it("says why beside the button when the document cannot be fetched, in the server's words", async () => {
    invoicesMock.mockResolvedValue({
      invoices: [invoiceFixture({ id: 'inv-issued', status: 'sent', invoiceNumber: '2026-0001', invoiceDate: '2026-10-01' })],
    });
    const message = "The invoice's document cannot be fetched right now. Try again in a minute.";
    downloadMock.mockRejectedValue(
      new AxiosError('Request failed with status code 503', 'ERR_BAD_RESPONSE', undefined, undefined, {
        status: 503,
        statusText: 'Service Unavailable',
        headers: {},
        config: {},
        data: { error: 'document_unavailable', message },
      } as AxiosResponse),
    );

    renderBilling();
    fireEvent.click(await screen.findByRole('button', { name: 'Download the invoice' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByText('The invoice could not be downloaded.')).toBeInTheDocument();
  });
});

describe('the pay loop is reachable and role-gated (0039 T1/T4)', () => {
  it('an admin can pay an overdue invoice — createPayment is called and the checkout URL followed', async () => {
    invoicesMock.mockResolvedValue({ invoices: [invoiceFixture({ status: 'overdue' })] });
    // Mollie's checkout, on its own host: any other is not followed (0163 T4,
    // `an-address-followed-on-the-apis-word.unit.test.tsx`).
    payMock.mockResolvedValue({
      paymentUrl: 'https://www.mollie.com/checkout/tr_123',
      paymentId: 'tr_123',
      status: 'open',
    });
    const followed: string[] = [];
    const hrefSpy = vi.spyOn(window, 'location', 'get').mockReturnValue({
      ...window.location,
      // jsdom has no navigation: the address is caught instead.
      set href(to: string) {
        followed.push(to);
      },
    } as unknown as Location);

    renderBilling();

    fireEvent.click(await screen.findByRole('button', { name: 'Pay' }));
    await waitFor(() => expect(payMock).toHaveBeenCalledWith('inv-0001-abcdef'));
    await waitFor(() => expect(followed).toEqual(['https://www.mollie.com/checkout/tr_123']));
    hrefSpy.mockRestore();
  });

  it('a viewer gets the admin-only sentence and NO billing fetches — reads are owner/admin (owner decision 2026-08-10)', async () => {
    authState.user = { name: 'V', email: 'v@acme.test', role: 'viewer' };
    invoicesMock.mockResolvedValue({ invoices: [invoiceFixture({ status: 'overdue' })] });

    renderBilling();

    // The clean sentence, not three fetches that can only 403 into red cards.
    expect(
      await screen.findByText(/available to owners and admins only/),
    ).toBeInTheDocument();
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument();
    expect(usageMock).not.toHaveBeenCalled();
    expect(invoicesMock).not.toHaveBeenCalled();
    expect(methodsMock).not.toHaveBeenCalled();
  });

  it('a paid invoice offers no Pay button', async () => {
    invoicesMock.mockResolvedValue({ invoices: [invoiceFixture({ status: 'paid' })] });

    renderBilling();

    await screen.findByText('Paid');
    expect(screen.queryByRole('button', { name: 'Pay' })).not.toBeInTheDocument();
  });

  it('a refused payment renders the server words at the row', async () => {
    invoicesMock.mockResolvedValue({ invoices: [invoiceFixture({ status: 'sent' })] });
    payMock.mockRejectedValue(new Error('Mollie API key not configured'));

    renderBilling();

    fireEvent.click(await screen.findByRole('button', { name: 'Pay' }));
    expect(await screen.findByText(/The payment could not be started/)).toBeInTheDocument();
    expect(screen.getByText(/Mollie API key not configured/)).toBeInTheDocument();
  });
});

describe('the payment methods card asks before it answers (0039 T4)', () => {
  it('renders served rows — the old card said "none configured" without reading', async () => {
    methodsMock.mockResolvedValue({
      paymentMethods: [
        {
          id: 'pm-1',
          tenantId: 't1',
          type: 'card',
          brand: 'Visa',
          lastFour: '4242',
          expiryMonth: 12,
          expiryYear: 2028,
          isDefault: true,
          createdAt: '2026-08-01T00:00:00.000Z',
        },
      ],
    });

    renderBilling();

    expect(await screen.findByText('Visa •••• 4242')).toBeInTheDocument();
    expect(screen.getByText('Default')).toBeInTheDocument();
    expect(screen.queryByText('No payment methods stored.')).not.toBeInTheDocument();
    // The dead "Add Payment Method" button is gone, not dormant.
    expect(screen.queryByText('Add Payment Method')).not.toBeInTheDocument();
  });

  it("says Mollie's method type in words when the method has no brand", async () => {
    methodsMock.mockResolvedValue({
      paymentMethods: [
        {
          id: 'pm-2',
          tenantId: 't1',
          type: 'directdebit',
          brand: null,
          lastFour: '4321',
          expiryMonth: null,
          expiryYear: null,
          isDefault: false,
          createdAt: '2026-08-01T00:00:00.000Z',
        },
      ],
    });

    const { unmount } = renderBilling();
    // Not Mollie's raw 'directdebit'.
    expect(await screen.findByText('Direct debit •••• 4321')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Payment methods' })).toBeInTheDocument();
    expect(screen.queryByText(/directdebit/)).not.toBeInTheDocument();
    unmount();

    renderBillingInDutch();
    expect(await screen.findByText('Automatische incasso •••• 4321')).toBeInTheDocument();
  });

  it('keeps a type it has no words for as it came, rather than saying nothing', async () => {
    methodsMock.mockResolvedValue({
      paymentMethods: [
        {
          id: 'pm-3',
          tenantId: 't1',
          type: 'ideal',
          brand: null,
          lastFour: null,
          expiryMonth: null,
          expiryYear: null,
          isDefault: false,
          createdAt: '2026-08-01T00:00:00.000Z',
        },
      ],
    });

    renderBilling();
    expect(await screen.findByText('ideal')).toBeInTheDocument();
  });

  it('the true empty state renders only for a served empty list', async () => {
    renderBilling();

    expect(await screen.findByText('No payment methods stored.')).toBeInTheDocument();
  });
});

describe('the withdrawal, on the page (0111 T7, slice 7c)', () => {
  const OPEN = {
    open: true,
    since: '2026-10-05T09:30:00.000Z',
    until: '2026-10-20T00:00:00.000Z',
    tier: { id: 'small', name: 'Small' },
    name: 'Sam de Vries',
    confirmTo: 'sam@example.invalid',
    yesAsksToBegin: true,
  };
  const SAID = 'Withdrawn on October 11, 2026. Your organisation is on Free. A confirmation is on its way to sam@example.invalid.';

  beforeEach(() => {
    vi.mocked(billingApi.getWithdrawal).mockResolvedValue(OPEN);
    vi.mocked(billingApi.withdraw).mockReset();
    vi.mocked(billingApi.withdraw).mockResolvedValue({
      withdrawnAt: '2026-10-11T08:00:00.000Z',
      since: OPEN.since,
      tier: { id: 'small', name: 'Small' },
      credits: 1,
      beganOnRequest: false,
      confirmation: 'sent',
    });
  });

  // Found in a real browser: the page reads the tier and the invoices again
  // after a withdrawal, and a usage read that had failed before draws the
  // whole page as loading for a moment, which took the card, and what it said,
  // away; it came back offering the button again.
  it('keeps saying it was withdrawn while the page reads again, even after a failed read', async () => {
    usageMock
      .mockRejectedValueOnce(new Error('usage metrics store unavailable'))
      // The second read takes a moment, as one over the network does.
      .mockImplementationOnce(() => new Promise((answer) => setTimeout(() => answer(usageFixture), 50)));
    renderBilling();
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw from contract here' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm withdrawal' }));

    // Once the page has read everything again, the sentence is what the card says.
    await waitFor(() => expect(usageMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(invoicesMock).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(SAID)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Withdraw from contract here' })).not.toBeInTheDocument();
  });

  /**
   * HIGH ON THE PAGE WHILE THE FOURTEEN DAYS RUN (workplan 0189, small finding
   * q). The card stood under the invoice form, about four and a half phone
   * screens down. The directive asks that the function is easy to find through
   * the whole period. It stands right under the usage now, above the plans, the
   * year, the data ceiling and the invoice form.
   */
  it('stands right under the usage, above everything that can be ordered and the invoice form (0189, small finding q)', async () => {
    renderBilling();
    const heading = await screen.findByRole('heading', { name: 'Withdraw from your contract' });
    const follows = (other: HTMLElement) => Boolean(heading.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(await screen.findByRole('heading', { name: 'Current usage' })), 'the usage stands under the card').toBe(false);
    expect(follows(await screen.findByRole('heading', { name: 'Invoice details' })), 'the invoice form stands above the card').toBe(true);
    for (const name of ['Pick a plan', 'A year ahead', 'Your data ceiling', 'Invoices']) {
      const other = screen.queryByRole('heading', { name });
      if (other) expect(follows(other), `${name} stands above the card`).toBe(true);
    }
  });

  it('does not offer the button again to someone who comes back to the page', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 5 * 60 * 1000 }, mutations: { retry: false } },
    });
    const page = () => (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/billing']}>
          <Billing />
        </MemoryRouter>
      </QueryClientProvider>
    );
    const first = render(page());
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw from contract here' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm withdrawal' }));
    expect(await screen.findByText(SAID)).toBeInTheDocument();
    first.unmount();

    // Another page, and back: what the app keeps for five minutes is not the open window.
    render(page());
    expect(await screen.findByText(SAID)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Withdraw from contract here' })).not.toBeInTheDocument();
    expect(billingApi.withdraw).toHaveBeenCalledTimes(1);
  });

  it('says it only to the organisation that withdrew', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const page = () => (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/billing']}>
          <Billing />
        </MemoryRouter>
      </QueryClientProvider>
    );
    const first = render(page());
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw from contract here' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm withdrawal' }));
    expect(await screen.findByText(SAID)).toBeInTheDocument();
    first.unmount();

    // The same person, signed in to another organisation whose window is open.
    authState.tenantId = 't2';
    render(page());
    expect(await screen.findByRole('button', { name: 'Withdraw from contract here' })).toBeInTheDocument();
    expect(screen.queryByText(SAID)).not.toBeInTheDocument();
  });
});
