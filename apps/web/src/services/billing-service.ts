// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Billing Service — API client, reconciled against the ROUTES' literal
 * responses (0039 T3), the same discipline as mapping-service.ts (whose
 * header documents exactly this drift failure mode).
 *
 * What the old file got wrong, all fixed here by parsing the real shapes:
 * the invoice type spoke Stripe vocabulary (`period`, `open`/`uncollectible`)
 * against a Mollie DB enum (`periodStart`/`periodEnd`,
 * `sent`/`overdue`) — every row rendered "Period:" followed by nothing and
 * the one status demanding action wore neutral gray; the money columns are
 * NUMERIC in Postgres and arrive as STRINGS, which the old `number` types
 * hid behind implicit coercion (z.coerce makes it explicit); and two
 * phantom methods — `recordUsage` (POSTs an endpoint that does not exist)
 * and `estimateCost` (types a shape the server does not send) — are deleted
 * per the 0026 T2 dead-surface precedent.
 */

import axios from 'axios';
import { z } from 'zod';
import apiClient from './api.ts';

/** A month as the year's rule reads it: `2026-11`. */
const Month = z.string().regex(/^\d{4}-\d{2}$/);

/**
 * ADR-0014's tier, as the usage route derives it — the answer to "what would
 * this cost me", which is a BAND, not a sum of metered lines.
 *
 * `null` past the end of the table is not an error and must not render as
 * one: it is the site's own published ending, "talk to us".
 */
export const TierSchema = z.object({
  // The four plans (the owner decided on 2026-11-24: Extra large goes).
  id: z.enum(['free', 'small', 'medium', 'large']),
  name: z.string(),
  paths: z.number(),
  dataGb: z.number(),
  /** Euro cents, VAT included. There is no setup fee (ADR-0014, 2026-10-03). */
  monthlyCents: z.number().int(),
  /** A year paid ahead, in euro cents: six months' price. */
  annualCents: z.number().int(),
});

/** The plan a year paid ahead keeps billing, and the last month it does. */
const KeptForAYearSchema = z.object({ id: z.string(), name: z.string(), to: Month });

/** Which axis forced the answer, and the observations behind it. */
export const TierEvidenceSchema = z.object({
  peakPaths: z.number(),
  peakAt: z.string().nullable(),
  gbMoved: z.number(),
});

export const UsageResponseSchema = z.object({
  usage: z.object({
    tenantId: z.string(),
    period: z.string(), // YYYY-MM
    storageUsedGB: z.number(),
    egressGB: z.number(),
    computeHours: z.number(),
    /** NAMED what it is upstream: the metering writes apiCallCount here. */
    syncCount: z.number(),
    lastUpdated: z.string(),
  }),
  // No `currentCost`: the route stopped serving a metered euro breakdown on
  // 2026-09-09, because ADR-0014 retired that model in August and this API
  // refuses to mint an invoice from it. Parsing a field the server no longer
  // sends would fail the whole screen, so it is gone from the shape too.
  /** What was used. Null past the end of the published table. */
  tier: TierSchema.nullable(),
  decidedBy: z.enum(['paths', 'data', 'both']),
  /** `gbMoved` as it counts: what the alpha moved does not (managed 0040). */
  evidence: TierEvidenceSchema,
  period: z.string(),
  /**
   * What the month bills: what it used, never above the agreed tier (0109 T6),
   * and why, when what was used is past it: bands bought cover the data, more
   * ran at the same time than the tier runs, or more moved than its ceiling.
   */
  billed: z.object({
    tier: TierSchema,
    // `room`: past the plan, within the room the operator set (workplan 0180 T4).
    beyond: z.array(z.enum(['bands', 'room', 'paths', 'data'])),
    /** True when a tier the person picked decides it, above what was used (0157 T6). */
    picked: z.boolean().optional(),
  }),
  /**
   * The tier the month bills again once a migration starts in it, where no
   * migration ran this month, so that what was copied before does not count
   * and a plan that was picked rests (ADR-0014; workplan 0189 T21). `by` says
   * whose tier it is: the data's, or the pick's. Null, or absent, where a
   * start changes nothing.
   */
  aPathBringsBack: TierSchema.extend({ by: z.enum(['data', 'picked']).optional() }).nullable().optional(),
  /**
   * The pick a year paid ahead keeps billing, a migration or none, and the
   * last month it does (the owner, 2026-12-29). Null, or absent, without one.
   */
  pickForAYear: KeptForAYearSchema.nullable().optional(),
  /** The data ceiling the data counts against, and the bands bought for it. */
  ceilingGb: z.number(),
  topUps: z.number(),
  /** Moved during the alpha, which never counts (the owner, 2026-10-04). */
  gbMovedInTheAlpha: z.number(),
  /** False during the alpha, where nothing is billed. */
  holds: z.boolean(),
});

/** GET /billing/invoices rows — the DB enum's words (`mollie`, not Stripe),
 *  money coerced explicitly (numeric columns arrive as strings). */
export const InvoiceSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  periodStart: z.string(),
  periodEnd: z.string(),
  status: z.enum(['draft', 'sent', 'paid', 'overdue', 'void']),
  subtotal: z.coerce.number(),
  taxRate: z.coerce.number(),
  taxAmount: z.coerce.number(),
  total: z.coerce.number(),
  currency: z.string(),
  paymentMethod: z.string().nullish(),
  paymentId: z.string().nullish(),
  paidAt: z.string().nullish(),
  dueDate: z.string().nullish(),
  sentAt: z.string().nullish(),
  metadata: z.record(z.string(), z.unknown()).nullish(),
  createdAt: z.string(),
  updatedAt: z.string().nullish(),
  /** Moneybird's legal number and its date (`YYYY-MM-DD`), once it numbered the invoice (0111 slice 5). */
  invoiceNumber: z.string().nullish(),
  invoiceDate: z.string().nullish(),
  /** A credit note corrects an invoice (0111 T7): credited, never paid. */
  kind: z.enum(['invoice', 'credit_note']).optional(),
  /** What its credit notes take off it, in cents (0111 slice 7d). */
  credited: z.coerce.number().optional(),
});

export const PaymentMethodSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  mollieId: z.string().nullish(),
  type: z.string(),
  brand: z.string().nullish(),
  lastFour: z.string().nullish(),
  expiryMonth: z.coerce.number().nullish(),
  expiryYear: z.coerce.number().nullish(),
  isDefault: z.boolean(),
  status: z.string().nullish(),
  createdAt: z.string(),
  updatedAt: z.string().nullish(),
});

export const PayResponseSchema = z.object({
  paymentUrl: z.string(),
  paymentId: z.string(),
  status: z.string(),
});

/** GET/PUT /billing/party (workplan 0111 T1). `party` is null until the
 *  customer provides it — a state the page renders as an ask, not an error. */
export const BillingPartySchema = z.object({
  tenantId: z.string(),
  kind: z.enum(['consumer', 'business']),
  name: z.string(),
  addressLine1: z.string(),
  addressLine2: z.string().nullish(),
  postalCode: z.string(),
  city: z.string(),
  countryCode: z.string(),
  vatNumber: z.string().nullish(),
  /** Where Moneybird e-mails the invoice (0111 decision 11). */
  invoiceEmail: z.string().nullish(),
  createdAt: z.string(),
  updatedAt: z.string().nullish(),
});

/** One VIES answer (0111 T2). `consultationNumber` null = the check was
 *  unqualified — it proves less, and the screen says so rather than hiding
 *  the difference. */
export const VatConsultationSchema = z.object({
  id: z.string(),
  countryCode: z.string(),
  vatNumber: z.string(),
  valid: z.boolean(),
  requestDate: z.string().nullish(),
  consultationNumber: z.string().nullish(),
  traderName: z.string().nullish(),
  traderAddress: z.string().nullish(),
  checkedAt: z.string(),
});

/** The server's VAT decision for this buyer (0111 T3) — a treatment, never a
 *  rate; what a rate is belongs to the bookkeeping system's own tables. */
export const VatTreatmentSchema = z.object({
  treatment: z.enum(['domestic_standard', 'reverse_charge', 'destination_oss', 'outside_eu']),
  rationale: z.string(),
});

/**
 * GET /billing/ceiling (workplan 0109 T6): the data ceiling, the data moved,
 * and the two ways on, moving up or a one-off top-up (ADR-0014's amendment
 * of 2026-10-03). `holds` is false during the alpha: the ceiling warns, and
 * no yes is taken.
 */
export const CeilingSchema = z.object({
  tier: z.object({ id: TierSchema.shape.id, name: z.string(), paths: z.number(), monthly: z.number() }),
  ceilingGb: z.number(),
  topUps: z.number(),
  gbMoved: z.number(),
  /** Moved during the alpha, which never counts against the ceiling (the owner, 2026-10-04). */
  gbMovedInTheAlpha: z.number(),
  share: z.number(),
  state: z.enum(['under', 'near', 'reached']),
  holds: z.boolean(),
  moveUp: z
    .object({
      tierId: TierSchema.shape.id,
      name: z.string(),
      paths: z.number(),
      monthlyEur: z.number(),
      ceilingGb: z.number(),
    })
    .nullable(),
  topUp: z
    .object({ tierId: TierSchema.shape.id, bandGb: z.number(), priceEur: z.number(), ceilingGb: z.number() })
    .nullable(),
  breakEven: z
    .object({ extraOnceEur: z.number(), savedMonthlyEur: z.number(), paysBackInDays: z.number() })
    .nullable(),
});

/** A tier as the question at *Start* names it: how many at the same time, and its monthly in whole euros. */
const PathsTierSchema = z.object({
  id: TierSchema.shape.id,
  name: z.string(),
  paths: z.number(),
  monthlyEur: z.number(),
});

/**
 * GET /billing/paths?starting=… (workplan 0109 T6, the path axis): what
 * starting these migrations would hold against the agreed tier, the smallest
 * tier that runs it all, and which fit now. `holds` is false during the
 * alpha: nothing waits for a yes.
 */
export const PathsAtStartSchema = z.object({
  holds: z.boolean(),
  tier: PathsTierSchema,
  held: z.number(),
  after: z.number(),
  past: z.boolean(),
  /**
   * The tier the month bills again because a migration runs in it, and whose
   * it is: the data's, which counts again, or the plan's that was picked
   * (0189 T21). Said before the press. Null, or absent, where the start
   * changes nothing.
   */
  aPathBringsBack: PathsTierSchema.extend({ gbCounted: z.number(), by: z.enum(['data', 'picked']).optional() })
    .nullable()
    .optional(),
  /** Null when not past, and past Large, the last plan ("talk to us"). */
  needs: PathsTierSchema.nullable(),
  reason: z.string().nullable(),
  fits: z.array(z.string()),
});

export type PathsAtStart = z.infer<typeof PathsAtStartSchema>;

/** A tier as a pick names it: its room, and its prices in whole euros. */
const PickTierSchema = z.object({
  id: TierSchema.shape.id,
  name: z.string(),
  paths: z.number(),
  dataGb: z.number(),
  monthlyEur: z.number(),
  annualEur: z.number(),
});

/**
 * GET /billing/pick (workplan 0157 T6): the tiers a person may pick, at once
 * (`raise`) or from the next month (`lower`), and the pick standing now and
 * for the next month. `holds` is false during the alpha: no pick is taken.
 */
export const PickSchema = z.object({
  holds: z.boolean(),
  billed: PickTierSchema,
  picked: z.object({
    now: PickTierSchema.nullable(),
    next: PickTierSchema.nullable(),
    /** When the next month begins, UTC: when a lower pick counts. */
    nextFrom: z.string(),
    /** What a year paid ahead keeps billing of it, a migration or none; null, or absent, without one. */
    forAYear: KeptForAYearSchema.nullable().optional(),
  }),
  raise: z.array(PickTierSchema),
  lower: z.array(PickTierSchema),
});

/**
 * GET /billing/withdrawal (workplan 0111 T7, terms §7): whether the paid
 * contract may be withdrawn from now, until when, at which tier, and what the
 * form fills in for the person to confirm. `reason` says why it is closed.
 */
export const WithdrawalStateSchema = z.object({
  open: z.boolean(),
  reason: z.enum(['nothing_paid', 'business', 'past']).optional(),
  since: z.string().nullable(),
  /** The moment it is too late, UTC, exclusive: the end of the last day. */
  until: z.string().nullable(),
  tier: z.object({ id: z.string(), name: z.string() }).nullable(),
  name: z.string().nullable(),
  confirmTo: z.string().nullable(),
  /** Whether a yes given now begins within a withdrawal window: the order buttons then say so (0111 slice 7e). */
  yesAsksToBegin: z.boolean().default(false),
});

/** What POST /billing/withdrawal answers: when, and whether the acknowledgement went. */
export const WithdrawnSchema = z.object({
  withdrawnAt: z.string(),
  since: z.string(),
  tier: z.object({ id: z.string(), name: z.string() }),
  credits: z.number(),
  beganOnRequest: z.boolean(),
  confirmation: z.enum(['sent', 'off', 'failed']),
});

export type WithdrawalState = z.infer<typeof WithdrawalStateSchema>;
export type Withdrawn = z.infer<typeof WithdrawnSchema>;

/** What POST /billing/pick answers: when the pick counts, and what may be picked now. */
export const PickedSchema = PickSchema.extend({ from: z.enum(['now', 'next_month']) });

export type PickTier = z.infer<typeof PickTierSchema>;
export type PickOffer = z.infer<typeof PickSchema>;
export type Picked = z.infer<typeof PickedSchema>;

/**
 * A year paid ahead, as `GET /api/billing/year` serves it (workplan 0111 T11):
 * the tiers it may be bought for at six months of their monthly price, where it
 * would fall, the credit left, and the years bought.
 */
export const YearSchema = z.object({
  holds: z.boolean(),
  billed: z.object({ id: z.string(), name: z.string() }),
  tiers: z.array(
    z.object({
      id: z.enum(['small', 'medium', 'large']),
      name: z.string(),
      monthlyCents: z.number().int(),
      yearCents: z.number().int(),
      priceFrom: z.enum(['agreed', 'list']),
      /** Whether ordering it is a pick of its plan too. */
      picks: z.boolean().optional(),
      /** The plan it would keep billing in each of its months, a migration or none; null for none. */
      keeps: z.object({ id: z.string(), name: z.string() }).nullable().optional(),
    }),
  ),
  placement: z.object({ creditFrom: Month, halfFrom: Month, halfTo: Month }),
  credit: z.object({ leftCents: z.number().int(), yearMonth: z.boolean() }),
  /** The credit held, whether or not its first month has come: what the card calls the credit left. */
  heldCents: z.number().int(),
  years: z.array(
    z.object({ tierId: z.string(), cents: z.number().int(), creditFrom: Month, halfFrom: Month, halfTo: Month }),
  ),
  yearsBefore: z.number().int(),
});

export const YearOrderedSchema = YearSchema.extend({
  ordered: z.object({ tierId: z.string(), cents: z.number().int(), creditFrom: Month, halfFrom: Month, halfTo: Month }),
});

export type YearOffer = z.infer<typeof YearSchema>;
export type YearOfferTier = YearOffer['tiers'][number];
export type YearOrdered = z.infer<typeof YearOrderedSchema>;

/** The yes the page sends back: the offer it showed, tier and price. */
export interface CeilingYes {
  choice: 'move_up' | 'top_up';
  tierId: string;
  priceEur: number;
  /** The order button said that we begin at once, within the fourteen days (0111 slice 7e). */
  beginNow?: true;
}

export type UsageResponse = z.infer<typeof UsageResponseSchema>;
export type Ceiling = z.infer<typeof CeilingSchema>;
export type Invoice = z.infer<typeof InvoiceSchema>;
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;
export type BillingParty = z.infer<typeof BillingPartySchema>;
export type VatConsultation = z.infer<typeof VatConsultationSchema>;
export type VatTreatment = z.infer<typeof VatTreatmentSchema>;

/** What GET /billing/party serves: the statement, the consultation that
 *  speaks for it (null when the stored number was never checked), and the
 *  treatment the two decide (null while no party is stored). */
export interface BillingPartyRead {
  party: BillingParty | null;
  vatConsultation: VatConsultation | null;
  vatTreatment: VatTreatment | null;
}

/** What PUT /billing/party accepts. `kind` may be omitted — the server
 *  defaults it to `consumer`, which is T1's whole point — but the form always
 *  says it, because a form has to show the choice it is making. */
export interface BillingPartyInput {
  kind: 'consumer' | 'business';
  name: string;
  addressLine1: string;
  addressLine2?: string;
  postalCode: string;
  city: string;
  countryCode: string;
  vatNumber?: string;
  invoiceEmail?: string;
}

export const billingApi = {
  // Get current usage
  getCurrentUsage: async (): Promise<UsageResponse> => {
    const response = await apiClient.get('/billing/usage');
    return UsageResponseSchema.parse(response.data);
  },

  // Get usage history
  getUsageHistory: async () => {
    const response = await apiClient.get('/billing/usage/history');
    return response.data;
  },

  // List invoices
  listInvoices: async (): Promise<{ invoices: Invoice[] }> => {
    const response = await apiClient.get('/billing/invoices');
    return { invoices: z.array(InvoiceSchema).parse(response.data.invoices) };
  },

  // Get invoice details
  getInvoice: async (invoiceId: string): Promise<{ invoice: Invoice }> => {
    const response = await apiClient.get(`/billing/invoices/${invoiceId}`);
    return { invoice: InvoiceSchema.parse(response.data.invoice) };
  },

  /**
   * The invoice's document, Moneybird's own PDF (0111 T6), as bytes with the
   * name the server gives it. Fetched through the client, since a plain link
   * carries no `Authorization` header. A refusal arrives as a Blob as well, so
   * its JSON is read back: the sentence is what the page shows (rule 9).
   */
  downloadInvoicePdf: async (invoiceId: string): Promise<{ blob: Blob; filename: string }> => {
    try {
      const response = await apiClient.get<Blob>(`/billing/invoices/${invoiceId}/pdf`, { responseType: 'blob' });
      const named = /filename="([^"]+)"/.exec(String(response.headers['content-disposition'] ?? ''))?.[1];
      return { blob: response.data, filename: named ?? `Ownpace-invoice-${invoiceId}.pdf` };
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data instanceof Blob) {
        try {
          err.response.data = JSON.parse(await err.response.data.text());
        } catch {
          // Not JSON: the status says what there is to say.
        }
      }
      throw err;
    }
  },

  /** Create a Mollie payment for an invoice. `paymentUrl` is Mollie's
   *  checkout, which the caller follows only once `checkoutToFollow` passes
   *  it (0163 T4). Owner/admin only server-side (0039 T1). */
  createPayment: async (invoiceId: string) => {
    const response = await apiClient.post(`/billing/invoices/${invoiceId}/pay`);
    return PayResponseSchema.parse(response.data);
  },

  /** Who invoices are addressed to (null while nobody has said, 0111 T1),
   *  with the VIES consultation for the number as currently stored (T2). */
  getBillingParty: async (): Promise<BillingPartyRead> => {
    const response = await apiClient.get('/billing/party');
    const party: unknown = response.data.party;
    const consultation: unknown = response.data.vatConsultation;
    const treatment: unknown = response.data.vatTreatment;
    return {
      party: party == null ? null : BillingPartySchema.parse(party),
      vatConsultation: consultation == null ? null : VatConsultationSchema.parse(consultation),
      vatTreatment: treatment == null ? null : VatTreatmentSchema.parse(treatment),
    };
  },

  /** Upsert — the server converges repeated sends onto one row. Owner/admin. */
  putBillingParty: async (input: BillingPartyInput): Promise<BillingParty> => {
    const response = await apiClient.put('/billing/party', input);
    return BillingPartySchema.parse(response.data.party);
  },

  /** Ask VIES and store the answer (0111 T2). 200 either way — invalid is an
   *  answer; 409/503 carry a `message` sentence the card renders verbatim. */
  checkVat: async (): Promise<VatConsultation> => {
    const response = await apiClient.post('/billing/party/check-vat');
    return VatConsultationSchema.parse(response.data.consultation);
  },

  /** The data ceiling and the two ways on (0109 T6). Owner/admin. */
  getCeiling: async (): Promise<Ceiling> => {
    const response = await apiClient.get('/billing/ceiling');
    return CeilingSchema.parse(response.data);
  },

  /** Say yes to the offer shown. A 409 carries a `message` sentence and, when
   *  the offer changed, the ceiling as it stands now. Owner/admin. */
  sayYesToCeiling: async (yes: CeilingYes): Promise<Ceiling> => {
    const response = await apiClient.post('/billing/ceiling/yes', yes);
    return CeilingSchema.parse(response.data);
  },

  /** The question at *Start* for these migrations (0109 T6, the path axis). Owner/admin. */
  getPathsAtStart: async (mappingIds: ReadonlyArray<string>): Promise<PathsAtStart> => {
    const response = await apiClient.get('/billing/paths', { params: { starting: mappingIds.join(',') } });
    return PathsAtStartSchema.parse(response.data);
  },

  /** Say yes, at *Start*, to the tier shown at the monthly shown. A 409 carries a `message`. Owner/admin. */
  sayYesToPaths: async (yes: { tierId: string; priceEur: number; beginNow?: true }): Promise<void> => {
    await apiClient.post('/billing/paths/yes', yes);
  },

  /** The tiers a person may pick, and the pick that stands (0157 T6). */
  getPick: async (): Promise<PickOffer> => {
    const response = await apiClient.get('/billing/pick');
    return PickSchema.parse(response.data);
  },

  /** What a year paid ahead would be (0111 T11). Owner/admin only server-side. */
  getYear: async (): Promise<YearOffer> => {
    const response = await apiClient.get('/billing/year');
    return YearSchema.parse(response.data);
  },

  /** Order a year, at the price the page showed, having seen `yearsBefore` years. */
  orderYear: async (order: { tierId: string; yearCents: number; yearsBefore: number; beginNow?: true }): Promise<YearOrdered> => {
    const response = await apiClient.post('/billing/year', order);
    return YearOrderedSchema.parse(response.data);
  },

  /** Pick a tier, at the monthly price the page showed. Owner/admin only server-side. */
  pickTier: async (pick: { tierId: string; priceEur: number; beginNow?: true }): Promise<Picked> => {
    const response = await apiClient.post('/billing/pick', pick);
    return PickedSchema.parse(response.data);
  },

  /** Whether the paid contract may be withdrawn from now (0111 T7). */
  getWithdrawal: async (): Promise<WithdrawalState> => {
    const response = await apiClient.get('/billing/withdrawal');
    return WithdrawalStateSchema.parse(response.data);
  },

  /** Withdraw from the paid contract, with the name and address confirmed. A 409 carries a `message`. Owner/admin. */
  withdraw: async (statement: { name: string; confirmTo: string }): Promise<Withdrawn> => {
    const response = await apiClient.post('/billing/withdrawal', statement);
    return WithdrawnSchema.parse(response.data);
  },

  // List payment methods
  getPaymentMethods: async (): Promise<{ paymentMethods: PaymentMethod[] }> => {
    const response = await apiClient.get('/billing/payment-methods');
    return { paymentMethods: z.array(PaymentMethodSchema).parse(response.data.paymentMethods) };
  },

  // No add: the API's POST stored what it was sent and asked Mollie nothing,
  // and was retired (0006 §AD). Adding one needs Mollie's own flow first.

  // Set default payment method (owner/admin only server-side)
  setDefaultPaymentMethod: async (paymentMethodId: string): Promise<{ paymentMethod: PaymentMethod }> => {
    const response = await apiClient.patch(`/billing/payment-methods/${paymentMethodId}/default`);
    return { paymentMethod: PaymentMethodSchema.parse(response.data.paymentMethod) };
  },
};
