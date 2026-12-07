// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The billing schemas against the ROUTES' literal responses (0039 T3) —
 * the same fixture discipline as mapping-service.unit.test.ts. The invoice
 * fixture's money fields are STRINGS on purpose: the Postgres columns are
 * numeric and arrive as strings over JSON, which the old hand-written
 * `number` types hid behind implicit coercion.
 */
import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';
import { AxiosError, type AxiosResponse } from 'axios';
import {
  InvoiceSchema,
  UsageResponseSchema,
  PaymentMethodSchema,
  TierSchema,
  YearSchema,
  billingApi,
} from './billing-service.ts';
import apiClient, { serverMessage } from './api.ts';

vi.mock('./api.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api.ts')>()),
  default: { get: vi.fn() },
}));

/** GET /billing/invoices — a row as the route's Drizzle select serves it. */
const invoiceRow = {
  id: 'b2c3d4e5-0000-0000-0000-000000000001',
  tenantId: 'a1b2c3d4-0000-0000-0000-000000000001',
  periodStart: '2026-07-01',
  periodEnd: '2026-07-31',
  status: 'overdue',
  subtotal: '3599', // numeric column -> string over JSON
  taxRate: '0.21',
  taxAmount: '756',
  total: '4355',
  currency: 'EUR',
  paymentMethod: null,
  paymentId: null,
  paidAt: null,
  dueDate: '2026-08-14',
  sentAt: null,
  metadata: { costByDriver: { base: 999 } },
  createdAt: '2026-08-01T00:00:00.000Z',
  updatedAt: '2026-08-01T00:00:00.000Z',
};

describe('InvoiceSchema vs the invoices route', () => {
  it('parses a literal row, coercing the numeric-column strings to numbers', () => {
    const parsed = InvoiceSchema.parse(invoiceRow);
    expect(parsed.status).toBe('overdue');
    expect(parsed.total).toBe(4355);
    expect(parsed.subtotal + parsed.taxAmount).toBe(parsed.total);
    expect(parsed.periodStart).toBe('2026-07-01');
  });

  it("rejects Stripe's vocabulary — the words the old client typed and the server never sends", () => {
    for (const stripeStatus of ['open', 'uncollectible']) {
      expect(() => InvoiceSchema.parse({ ...invoiceRow, status: stripeStatus })).toThrow();
    }
  });

  it('accepts every word of the DB enum', () => {
    for (const status of ['draft', 'sent', 'paid', 'overdue', 'void']) {
      expect(InvoiceSchema.parse({ ...invoiceRow, status }).status).toBe(status);
    }
  });
});

describe('the four plans (the owner decided on 2026-11-24: Extra large goes)', () => {
  it('reads each of the four plans, and refuses Extra large', () => {
    for (const id of ['free', 'small', 'medium', 'large']) {
      expect(TierSchema.shape.id.safeParse(id).success, id).toBe(true);
    }
    expect(TierSchema.shape.id.safeParse('xl').success).toBe(false);
  });

  it('offers a year of the three paid plans, and of no other', () => {
    const offer = YearSchema.shape.tiers.element.shape.id;
    expect(offer.options).toEqual(['small', 'medium', 'large']);
  });
});

describe('UsageResponseSchema vs the usage route', () => {
  it('parses the literal response: measured quantities, the tier, and its evidence', () => {
    const parsed = UsageResponseSchema.parse({
      usage: {
        tenantId: 'a1b2c3d4-0000-0000-0000-000000000001',
        period: '2026-08',
        storageUsedGB: 50,
        egressGB: 100,
        computeHours: 20,
        syncCount: 7,
        lastUpdated: '2026-08-09T12:00:00.000Z',
      },
      tier: { id: 'medium', name: 'Medium', paths: 20, dataGb: 2000, monthlyCents: 1200, annualCents: 7200 },
      decidedBy: 'data',
      evidence: { peakPaths: 4, peakAt: '2026-08-12', gbMoved: 900 },
      period: '2026-08',
      billed: {
        tier: { id: 'small', name: 'Small', paths: 4, dataGb: 750, monthlyCents: 500, annualCents: 3000 },
        beyond: ['bands'],
      },
      ceilingGb: 1500,
      topUps: 1,
      gbMovedInTheAlpha: 600,
      holds: true,
    });
    // What the month bills, beside what was used, and what the alpha moved
    // (0109 T6; the owner, 2026-10-04).
    expect(parsed.billed).toMatchObject({ tier: { id: 'small' }, beyond: ['bands'] });
    expect(parsed.gbMovedInTheAlpha).toBe(600);
    // Whole EUROS, as ADR-0014's table publishes them — not cents. A schema
    // that shrugged here would let the screen print a hundredth of the price.
    expect(parsed.tier?.monthlyCents).toBe(1200);
    expect(parsed.tier?.annualCents).toBe(7200);
    expect(parsed.evidence.gbMoved).toBe(900);
  });

  it('accepts a null tier — past the table is an ANSWER, not a failure', () => {
    const parsed = UsageResponseSchema.parse({
      usage: {
        tenantId: 't',
        period: '2026-08',
        storageUsedGB: 0,
        egressGB: 0,
        computeHours: 0,
        syncCount: 0,
        lastUpdated: '2026-08-09T12:00:00.000Z',
      },
      tier: null,
      decidedBy: 'both',
      evidence: { peakPaths: 900, peakAt: null, gbMoved: 90000 },
      period: '2026-08',
      // Past the table, the month bills the agreed tier, and says why.
      billed: {
        tier: { id: 'large', name: 'Large', paths: 120, dataGb: 6000, monthlyCents: 4000, annualCents: 24000 },
        beyond: ['paths', 'data'],
      },
      ceilingGb: 6000,
      topUps: 0,
      gbMovedInTheAlpha: 0,
      holds: true,
    });
    // "Talk to us" is the site's published ending. A schema that rejected it
    // would blank the whole screen for exactly the largest customer.
    expect(parsed.tier).toBeNull();
  });

  it('rejects the RETIRED metered breakdown — the shape that quoted a dead price list', () => {
    expect(() =>
      UsageResponseSchema.parse({
        usage: {
          tenantId: 't',
          period: '2026-08',
          storageUsedGB: 0,
          egressGB: 0,
          computeHours: 0,
          syncCount: 0,
          lastUpdated: '2026-08-09T12:00:00.000Z',
        },
        // What the route served until 2026-09-09: base fee, per-GB storage and
        // egress, per-hour compute, VAT, total — every figure correct, none of
        // them a price anybody would be charged (ADR-0014 amended 2026-08-20).
        currentCost: {
          baseFee: 999,
          storage: 500,
          egress: 2000,
          compute: 100,
          subtotal: 3599,
          taxRate: 0.21,
          tax: 756,
          total: 4355,
        },
        period: '2026-08',
      }),
    ).toThrow();
  });

  it('rejects a tier whose id is not one of ADR-0014\'s five', () => {
    expect(() =>
      UsageResponseSchema.parse({
        usage: {
          tenantId: 't',
          period: '2026-08',
          storageUsedGB: 0,
          egressGB: 0,
          computeHours: 0,
          syncCount: 0,
          lastUpdated: '2026-08-09T12:00:00.000Z',
        },
        tier: { id: 'enterprise', name: 'Enterprise', paths: 500, dataGb: 50000, monthlyCents: 0, annualCents: 0 },
        decidedBy: 'paths',
        evidence: { peakPaths: 1, peakAt: null, gbMoved: 1 },
        period: '2026-08',
        // Everything else as the route serves it, so only the tier's id is wrong.
        billed: {
          tier: { id: 'free', name: 'Free', paths: 1, dataGb: 250, monthlyCents: 0, annualCents: 0 },
          beyond: ['paths'],
        },
        ceilingGb: 250,
        topUps: 0,
        gbMovedInTheAlpha: 0,
        holds: true,
      }),
    ).toThrow(/enterprise|invalid/i);
  });
});

describe('PaymentMethodSchema vs the payment-methods route', () => {
  it("parses a literal row — the route's column names (mollieId, lastFour), not the old client's (mollieCustomerId, last4)", () => {
    const parsed = z.array(PaymentMethodSchema).parse([
      {
        id: 'pm-1',
        tenantId: 't1',
        mollieId: 'cst_123',
        type: 'card',
        brand: 'Visa',
        lastFour: '4242',
        expiryMonth: 12,
        expiryYear: 2028,
        isDefault: true,
        status: 'active',
        createdAt: '2026-08-01T00:00:00.000Z',
        updatedAt: '2026-08-01T00:00:00.000Z',
      },
    ]);
    expect(parsed[0]!.lastFour).toBe('4242');
    expect(parsed[0]!.isDefault).toBe(true);
  });
});

describe("an invoice's document, as bytes (0111 T6)", () => {
  it('names the file as the server did, and asks for bytes', async () => {
    const blob = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    vi.mocked(apiClient.get).mockResolvedValue({
      data: blob,
      headers: { 'content-disposition': 'attachment; filename="Ownpace-invoice-2026_0007.pdf"' },
    });

    expect(await billingApi.downloadInvoicePdf('inv-1')).toEqual({ blob, filename: 'Ownpace-invoice-2026_0007.pdf' });
    expect(apiClient.get).toHaveBeenCalledWith('/billing/invoices/inv-1/pdf', { responseType: 'blob' });
  });

  it('reads back a refusal that arrived as bytes too, so its sentence is what the page shows', async () => {
    const message = 'This invoice is being prepared and has no document yet: it has one once it is numbered.';
    vi.mocked(apiClient.get).mockRejectedValue(
      new AxiosError('Request failed with status code 409', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: {},
        data: new Blob([JSON.stringify({ error: 'no_document_yet', message })], { type: 'application/json' }),
      } as AxiosResponse),
    );

    const err = await billingApi.downloadInvoicePdf('inv-1').catch((e: unknown) => e);
    expect(serverMessage(err)).toBe(message);
  });
});
