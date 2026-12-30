// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The three tables that only exist because somebody is being charged.
 *
 * They lived in `@openmig/ledger`'s `schema-pg.ts` until the edition boundary
 * was drawn (ADR-0036). Nothing in the appliance reads or writes them, but
 * every appliance imports `@openmig/ledger`'s index, so the appliance's own
 * type surface carried `invoice`, `payment_method` and `usage_metric` — and a
 * `db.select().from(schema.invoice)` written by mistake in shared code would
 * have compiled on both editions.
 *
 * WHAT DID **NOT** MOVE, and why:
 *
 *  - **`tenant.pricing`.** A table is declared in one place. `tenant` is core,
 *    and splitting one nullable jsonb column into a second declaration of the
 *    same physical table would give the drift guard two rows named `tenant`
 *    with different columns — a guard that quietly checks the wrong one. The
 *    money LOGIC moved (`tenant-pricing.ts`, retired on 2026-12-01 with the
 *    one route that read it, RSK-01 F12); the column stays declared beside
 *    its table.
 *
 *  - **The DDL.** These tables are created by `0001_baseline.sql`, which every
 *    install has already applied, and `offboarding.ts` — shared, and reached
 *    by the appliance's own `forget-me` — issues raw SQL against `invoice` to
 *    detach it at erasure. Dropping them on the appliance would be a
 *    destructive migration against hard rule 2 to reclaim three empty tables,
 *    and would break an erasure path that works today. They stay physically
 *    present and inert; what changes is that no shared code can name them.
 */

import {
  pgTable,
  uuid,
  text,
  timestamp,
  jsonb,
  boolean,
  integer,
  bigint,
  date,
  primaryKey,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { isNotNull } from 'drizzle-orm';
import { mailboxMapping, tenant } from '@openmig/ledger/schema-pg';

// ========================= Usage Metrics (for billing) =========================

export const usageMetric = pgTable(
  'usage_metric',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').notNull().references(() => tenant.id, { onDelete: 'cascade' }),
    periodStart: text('period_start').notNull(), // Using text for date
    periodEnd: text('period_end').notNull(),
    metricType: text('metric_type', {
      enum: ['storage', 'egress', 'compute', 'api_calls'],
    }).notNull(),
    resource: text('resource'),
    quantity: text('quantity').notNull(), // Using text for numeric
    unit: text('unit').notNull(),
    unitPrice: text('unit_price').notNull(),
    totalCost: text('total_cost').notNull(),
    metadata: jsonb('metadata').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('ix_usage_tenant_period').on(t.tenantId, t.periodStart),
    index('ix_usage_period_type').on(t.periodStart, t.metricType),
    uniqueIndex('uk_usage_metric').on(t.tenantId, t.periodStart, t.metricType, t.resource),
  ],
);

// ========================= Billing Invoices =========================

export const invoice = pgTable(
  'invoice',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // NULL once the tenant is erased: the invoice outlives it, because tax
    // retention outlives the customer relationship (0085).
    tenantId: uuid('tenant_id').references(() => tenant.id, { onDelete: 'set null' }),
    // Captured at issue time. An invoice records a moment, so a later rename
    // must not rewrite invoices already issued — and a detached invoice has to
    // be able to say who it was for at all.
    billedToName: text('billed_to_name'),
    periodStart: text('period_start').notNull(),
    periodEnd: text('period_end').notNull(),
    status: text('status', {
      enum: ['draft', 'sent', 'paid', 'overdue', 'void'],
    })
      .notNull()
      .default('draft'),
    subtotal: text('subtotal').notNull(),
    taxRate: text('tax_rate').notNull(),
    taxAmount: text('tax_amount').notNull(),
    total: text('total').notNull(),
    currency: text('currency').notNull().default('EUR'),
    paymentMethod: text('payment_method'),
    paymentId: text('payment_id'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    dueDate: text('due_date'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    metadata: jsonb('metadata').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    // The mirror (workplan 0111 T5, managed 0045). Ours when the row is made:
    // the reference a push is idempotent on (NULL only on the retired
    // generator's rows, which are never pushed), the kind, the invoice a
    // credit note corrects, and the evidence its line quotes.
    reference: text('reference'),
    kind: text('kind', { enum: ['invoice', 'credit_note'] }).notNull().default('invoice'),
    creditedInvoiceId: uuid('credited_invoice_id'),
    evidence: jsonb('evidence').notNull().default({}),
    // Written by the push while the row is a draft: what the document carries.
    vatTreatment: text('vat_treatment', {
      enum: ['domestic_standard', 'reverse_charge', 'destination_oss', 'outside_eu'],
    }),
    taxRateId: text('tax_rate_id'),
    lines: jsonb('lines').notNull().default([]),
    // Moneybird's, written once, at issue (draft -> sent); the database
    // refuses a step out of draft without the number and the id.
    moneybirdAdministrationId: text('moneybird_administration_id'),
    moneybirdId: text('moneybird_id'),
    invoiceNumber: text('invoice_number'),
    invoiceDate: text('invoice_date'),
    // Until when a push holds the draft (managed 0047): one writer talks to
    // Moneybird about it at a time. Cleared at issue.
    pushLeaseUntil: timestamp('push_lease_until', { withTimezone: true }),
    // A payment through Mollie, booked in the books (managed 0050, slice 5f):
    // what Mollie took, and when Moneybird held it.
    paidCents: bigint('paid_cents', { mode: 'number' }),
    moneybirdPaidAt: timestamp('moneybird_paid_at', { withTimezone: true }),
    // On a credit note, how its amount was made real, once (managed 0052,
    // slice 7d): refunded through Mollie, settled in the books, or by hand.
    moneyBack: text('money_back').$type<'refunded' | 'settled' | 'by_hand'>(),
    moneyBackAt: timestamp('money_back_at', { withTimezone: true }),
    refundId: text('refund_id'),
    refundCents: bigint('refund_cents', { mode: 'number' }),
    // That refund, followed until Mollie says it ended (managed 0053): its
    // last status, when it ended, and when it was said late. Written once.
    refundStatus: text('refund_status').$type<'queued' | 'pending' | 'processing' | 'refunded' | 'failed' | 'canceled'>(),
    refundEndedAt: timestamp('refund_ended_at', { withTimezone: true }),
    refundLateSaidAt: timestamp('refund_late_said_at', { withTimezone: true }),
  },
  (t) => [
    index('ix_invoice_tenant').on(t.tenantId, t.periodStart),
    index('ix_invoice_status').on(t.status, t.periodStart),
    // No (tenant_id, period_start) key since managed 0046: invoiced in
    // advance, a month has one invoice per step up. The reference is the key.
  ],
);

// ========================= Payment Methods =========================

export const paymentMethod = pgTable(
  'payment_method',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').notNull().references(() => tenant.id, { onDelete: 'cascade' }),
    mollieId: text('mollie_id').notNull().unique(),
    type: text('type').notNull(),
    brand: text('brand'),
    lastFour: text('last_four'),
    expiryMonth: integer('expiry_month'),
    expiryYear: integer('expiry_year'),
    isDefault: boolean('is_default').notNull().default(false),
    status: text('status', { enum: ['active', 'expired', 'revoked'] })
      .notNull()
      .default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('ix_payment_method_tenant').on(t.tenantId)],
);


// ========================= The buyer =========================

/**
 * Who invoices are addressed to (workplan 0111 T1, migration 0012).
 *
 * Consumer-shaped first, per the owner's 2026-08-28 decision that consumers —
 * families rationalising themselves onto EU services — are the primary market:
 * `kind` defaults to `'consumer'`, and the business case is the VARIANT. The
 * database enforces the half of that a route could get wrong (a consumer row
 * cannot carry a VAT number; `billing_party_vat_number_check`).
 *
 * One row per tenant, keyed like `tenant_pricing`: NO ROW means "not yet
 * provided", the billing page says so, and nothing may be invoiced against it.
 * Deliberately NOT validation: whether `vatNumber` is real is a VIES
 * consultation (0111 T2), and `countryCode` is the customer's statement, not
 * the place-of-supply decision (0111 T3).
 *
 * Purged on erasure (`PURGED_TABLES`): for a consumer this is a person's name
 * and home address. What an invoice must keep saying about its buyer is
 * stamped onto the invoice at detach time, and the legal document lives in the
 * bookkeeping system (ADR-0044).
 */
export const billingParty = pgTable('billing_party', {
  tenantId: uuid('tenant_id')
    .primaryKey()
    .references(() => tenant.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['consumer', 'business'] }).notNull().default('consumer'),
  /** A person's full name or a legal entity's registered name — never the
   *  tenant's display label, which nobody chose as the name on a tax document. */
  name: text('name').notNull(),
  addressLine1: text('address_line1').notNull(),
  addressLine2: text('address_line2'),
  postalCode: text('postal_code').notNull(),
  city: text('city').notNull(),
  /** ISO 3166-1 alpha-2, uppercase (CHECK-pinned in the migration). */
  countryCode: text('country_code').notNull(),
  vatNumber: text('vat_number'),
  /** Where Moneybird e-mails the invoice (0111 decision 11, managed 0048); optional. */
  invoiceEmail: text('invoice_email'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One VIES consultation: what was asked, what VIES answered (workplan 0111
 * T2, migration 0013).
 *
 * APPEND-ONLY EVIDENCE beside `billingParty`'s mutable statement — `app_user`
 * holds SELECT and INSERT and nothing else, because a consultation that can
 * be edited afterwards proves nothing. A row is always an ANSWER (valid or
 * invalid); an unreachable VIES stores nothing and the caller is told to try
 * later. `consultationNumber` NULL marks an unqualified check — VIES issues
 * the number only when the deployment supplies its own VAT number
 * (`VIES_REQUESTER_MEMBER_STATE` / `VIES_REQUESTER_VAT_NUMBER`).
 *
 * `countryCode` here is the member state AS VIES SPEAKS IT (EL not GR, XI
 * exists, GB does not) — what was actually sent, so the row replays against
 * VIES's own re-verification page. Which row speaks for the currently stored
 * number is a read-side question: the latest one matching what
 * `billing_party` says now. Purged on erasure (see the migration header —
 * T4 must carry the consultation number onto the Moneybird document, where
 * evidence belongs once the invoice is the record).
 */
export const vatConsultation = pgTable(
  'vat_consultation',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').notNull().references(() => tenant.id, { onDelete: 'cascade' }),
    countryCode: text('country_code').notNull(),
    vatNumber: text('vat_number').notNull(),
    valid: boolean('valid').notNull(),
    /** VIES's own stamp, verbatim — their statement, never reformatted. */
    requestDate: text('request_date'),
    consultationNumber: text('consultation_number'),
    traderName: text('trader_name'),
    traderAddress: text('trader_address'),
    checkedAt: timestamp('checked_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('ix_vat_consultation_lookup').on(t.tenantId, t.countryCode, t.vatNumber, t.checkedAt),
  ],
);

// ========================= Accounts =========================

export const tenantMember = pgTable(
  'tenant_member',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id').notNull().references(() => tenant.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    email: text('email').notNull(),
    // Owner or admin, and no other, with no default: every row that is written
    // says which (managed migration 0078; until then also member and viewer).
    role: text('role', { enum: ['owner', 'admin'] }).notNull(),
    status: text('status', { enum: ['active', 'invited', 'declined', 'suspended', 'removed'] })
      .notNull()
      .default('active'),
    /**
     * Where this membership came from (migration 0021, owner decision
     * 2026-09-01).
     *
     * `invited` — somebody inside an organisation added this address to it.
     * Workplan 0099 says ask, and it is right: being joined to a stranger's
     * organisation by reading your own account is a real defect.
     *
     * `requested` — this address asked for an organisation and an operator
     * granted it. Nobody pulled anybody anywhere, so asking again is asking
     * the same question twice, in somebody else's words.
     *
     * Defaults to `invited`, which is the safe direction: a row whose origin
     * nobody recorded still asks.
     */
    origin: text('origin', { enum: ['invited', 'requested'] }).notNull().default('invited'),
    invitedAt: timestamp('invited_at', { withTimezone: true }),
    joinedAt: timestamp('joined_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    /**
     * The member's name as the people they send a person's link to know them,
     * and their own number (workplan 0176 T3, D11; managed migration 0067).
     * Written only by that member (`PUT …/members/me`), each held to a shape
     * there (`senderNameFrom`, `senderPhoneFrom`) and by the migration's
     * CHECKs. NULL: the page names them by their address, and shows the
     * organisation's number, as the organisation's.
     */
    displayName: text('display_name'),
    phone: text('phone'),
    /**
     * On an OPEN invitation: who invited, as the page where it is answered
     * says it (workplan 0189 T18, small finding i; managed migration 0081).
     * The inviter's sign-in address, and the name they gave on the Team page
     * where they gave one: a copy on the invitation's own row, because the
     * invited person may read no row but that one. Written when the
     * invitation is made and when it is sent again; emptied when it is
     * answered, and when the member who invited is removed. Each held to a
     * shape (`whoInvitedFrom`) and by the migration's CHECKs, with no name
     * without an address. NULL: the page names nobody.
     */
    invitedByEmail: text('invited_by_email'),
    invitedByName: text('invited_by_name'),
  },
  (t) => [
    index('ix_tenant_member_tenant').on(t.tenantId),
    index('ix_tenant_member_user').on(t.userId),
    uniqueIndex('uk_tenant_member').on(t.tenantId, t.userId),
  ],
);

// ========================= Asking to be let in =========================

/**
 * Somebody who asked for an account, before there is a tenant to hold them
 * (workplan 0093 T1, migration 0002).
 *
 * **The one table in either chain with no `tenant_id` on the way in**, because
 * a request precedes a tenant by definition. That is not an oversight in the
 * isolation model, it is what the row IS — and `0002`'s comment carries the
 * access rule that stands in for `tenant_isolation_*`: RLS on, exactly one
 * policy (INSERT), so anyone may knock and nobody holding a tenant token can
 * read what anyone else wrote. `tenant_id` here is the RESULT of granting one,
 * filled in when the owner provisions.
 *
 * Managed-only for the obvious reason (ADR-0036, hard rule 5): an appliance has
 * an owner who already has it, not applicants.
 */
/**
 * Who may answer the door (workplan 0093 T6, migration 0005).
 *
 * NOT a tenant role. `tenant_member.role` says what somebody may do INSIDE an
 * organisation; an operator acts BEFORE any organisation exists, which is a
 * different question and gets a different table rather than a magic value in an
 * existing column.
 *
 * `app_user` holds SELECT and nothing else, and the row-level policy narrows
 * even that to YOUR OWN row — so the check can answer "am I an operator" and
 * never "who else is". Rows are written by the owner connection only
 * (`pnpm --filter @openmig/api operator:add`): an operator who could appoint
 * another one would mean the owner is no longer the one deciding who decides.
 */
export const platformOperator = pgTable('platform_operator', {
  /** The OIDC subject, the same identifier `tenant_member.user_id` holds. */
  userId: text('user_id').primaryKey(),
  /** For the human reading `operator:list`. Not an identity — the subject is. */
  email: text('email').notNull(),
  /** Why this person. Read by whoever inherits the deployment. */
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const accessRequest = pgTable(
  'access_request',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    /** Optional, all of it: a family moving one mailbox has no organisation. */
    name: text('name'),
    organisation: text('organisation'),
    /** What they said they are moving, in their own words. Read by a human. */
    note: text('note'),
    /** Indicative only — the tier is DERIVED from what runs, never picked (ADR-0014). */
    tier: text('tier'),
    /** The language they asked in, so the reply comes back in it (ADR-0013). */
    locale: text('locale', { enum: ['en', 'nl'] }).notNull().default('en'),
    state: text('state', { enum: ['open', 'granted', 'declined'] }).notNull().default('open'),
    /**
     * The tenant provisioned for this request; null unless granted.
     *
     * RESTRICT, not SET NULL (migration 0007). Nulling this on a granted row is
     * exactly what `access_request_granted_tenant_check` forbids, so the two
     * were contradicting each other — deleting such a tenant failed with a
     * confusing message about a constraint on another table. The queue is a
     * record: a request that was granted was granted, and deleting the
     * organisation later does not unmake that.
     */
    tenantId: uuid('tenant_id').references(() => tenant.id, { onDelete: 'restrict' }),
    decidedBy: text('decided_by'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionNote: text('decision_note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('ix_access_request_email').on(t.email)],
);

// ========================= Erasure receipts =========================

/**
 * Proof that an erasure happened, holding no personal data of its own —
 * migration 0025, workplan 0085.
 *
 * `tenantRef` is a sha256 of the tenant id, never the id: an auditor holding
 * the id can verify the record, and the table cannot be read back into a list
 * of former customers. No tenant foreign key (a record that cascades away with
 * its subject is not a record) and no RLS (system-level code reads it, with no
 * tenant context to key a policy on).
 */
export const erasureRecord = pgTable('erasure_record', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantRef: text('tenant_ref').notNull(),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull(),
  // The window as the close promised it, also once withdrawn. -1 only on a
  // request withdrawn before managed 0070, when a reopen overwrote it.
  windowDays: integer('window_days').notNull(),
  // When the organisation's reopen withdrew the request; NULL while it stands
  // (managed 0070, RSK-01 F11). The purge completes only a record that stands.
  withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }),
  // Nullable on purpose: records written before 0085 T5 carry no promise about
  // backups, and inventing one for them retroactively would be writing a
  // commitment nobody gave.
  backupRetentionDays: integer('backup_retention_days'),
  backupsExpireAt: timestamp('backups_expire_at', { withTimezone: true }),
  purgedAt: timestamp('purged_at', { withTimezone: true }),
  retainedInvoiceIds: uuid('retained_invoice_ids').array().notNull().default([]),
  // The Moneybird numbers of the copies the purge deleted (managed 0054, 0111 T10).
  invoiceNumbers: text('invoice_numbers').array().notNull().default([]),
  revocations: jsonb('revocations').notNull().default({}),
  purgedCounts: jsonb('purged_counts').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});


// ========================= What a tenant agreed to pay =========================

/**
 * The agreement, not the current price list (migration `0001_the_managed_service`).
 *
 * Was a nullable `tenant.pricing` column until ADR-0036. `tenant` is the RLS
 * anchor every other table keys on, so it is core by definition and cannot
 * move; a price on it put money in the one table an appliance certainly has.
 *
 * NO ROW means "nothing agreed yet". As a column this needed a comment saying
 * NULL was not zero — a distinction a reader could get wrong exactly once, on
 * an invoice.
 *
 * Since 2026-12-01 nothing in the product reads or writes it: its one reader,
 * `POST /api/billing/estimate` through `resolveTenantPricing`, was retired
 * (0006 §X, RSK-01 F12; the owner's decision). The table and its rows stay as
 * they were, and the purge still empties an erased organisation's.
 */
export const tenantPricing = pgTable('tenant_pricing', {
  tenantId: uuid('tenant_id')
    .primaryKey()
    .references(() => tenant.id, { onDelete: 'cascade' }),
  pricing: jsonb('pricing').notNull(),
  agreedAt: timestamp('agreed_at', { withTimezone: true }).notNull().defaultNow(),
});

// ========================= When we promised to delete them =========================

/**
 * A closed tenant's dates. No row means not closed.
 *
 * Split off `tenant` in ADR-0036 for the same reason as the pricing: the window
 * a customer chose is a promise made to a customer. An appliance's operator has
 * root and ends the service with `forget-me`, which revokes the credentials the
 * wipe is about to destroy and does not wait for anything.
 */
export const tenantClosure = pgTable(
  'tenant_closure',
  {
    tenantId: uuid('tenant_id')
      .primaryKey()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    closedAt: timestamp('closed_at', { withTimezone: true }).notNull(),
    /** now() for an immediate close, so one code path serves every window. */
    purgeAfter: timestamp('purge_after', { withTimezone: true }).notNull(),
    closedBy: text('closed_by'),
  },
  (t) => [index('ix_tenant_closure_due').on(t.purgeAfter)],
);

// ========================= The month's peak occupancy =========================

/**
 * Per-tenant, per-calendar-month high-water mark of slot-holding paths
 * (workplan 0109 T2, migration 0015; ADR-0014's path axis).
 *
 * Raised in the same transaction as a path activation
 * (`PgOccupancyPeakStore.recordCurrentOccupancy`); a BEFORE UPDATE trigger in
 * the migration refuses any lowering, for every role — a high-water mark that
 * can fall proves nothing at invoice time. `peak_at` is the evidence date the
 * invoice quotes ("6 paths at the same time on 12 August"); a tie later in
 * the month keeps the first date. Absence means nothing raised the mark that
 * month, NOT that nothing ran — the tier calculator (T4) trues up the current
 * month from live occupancy before reading.
 */
/**
 * Cumulative first-copy bytes per tenant (workplan 0109 T3, migration 0016;
 * ADR-0014's data axis).
 *
 * Raised by the managed worker from each pass's `firstCopyBytes` (a neutral
 * engine statistic — see `DomainSyncResult`); a BEFORE UPDATE trigger in the
 * migration refuses any lowering, for every role, because the data axis sets
 * the FLOOR the pricing page announces. Never the same query as 0090's
 * `byte_budget` (daily, per-provider, protective) — different meter,
 * different question. Absence means nothing has moved.
 */
export const bytesMoved = pgTable('bytes_moved', {
  tenantId: uuid('tenant_id')
    .primaryKey()
    .references(() => tenant.id, { onDelete: 'cascade' }),
  bytes: bigint('bytes', { mode: 'bigint' }).notNull(),
  /** What the alpha moved, which never counts (managed 0040): what counts is `bytes - alphaBytes`. */
  alphaBytes: bigint('alpha_bytes', { mode: 'bigint' }).notNull().default(0n),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Each yes to a step up at the data ceiling (workplan 0109 T6, managed
 * migration 0037): a move up to a tier, or a top-up band of the tier the
 * customer was on. Append-only: the ceiling is the highest tier moved up to
 * plus every band bought, and a top-up raises the ceiling without rewinding
 * `bytes_moved`. Free (Tiny in 0037's text) is no row (`allowanceOf` in
 * `data-ceiling.ts`).
 *
 * `price_eur` is the price the customer was shown, in whole euros. Since the
 * list of 2026-09-29 (0152 T6 (d)): for a move up, the new tier's monthly
 * price, as there is no setup fee; for a top-up, the tier's monthly, once.
 * 0037's own comment still says the setup difference, the price before.
 */
export const dataAllowance = pgTable(
  'data_allowance',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull().$type<'tier' | 'top_up'>(),
    tierId: text('tier_id').notNull().$type<'small' | 'medium' | 'large' | 'xl'>(),
    bandGb: integer('band_gb').notNull(),
    priceEur: integer('price_eur').notNull(),
    consentedBy: text('consented_by').notNull(),
    consentedAt: timestamp('consented_at', { withTimezone: true }).notNull().defaultNow(),
    /**
     * Which limit asked for the yes (managed 0039): the data ceiling, or a start
     * past the agreed tier's paths; or `pick`, a tier the person picked above
     * the agreed one (managed 0044).
     */
    axis: text('axis').notNull().default('data').$type<'data' | 'paths' | 'pick'>(),
    /**
     * Whether the order button this yes was given at said that we begin at
     * once, within the fourteen days, and what a withdrawal then costs
     * (managed 0051, 0111 slice 7e; terms §7).
     */
    beganOnRequest: boolean('began_on_request').notNull().default(false),
  },
  (t) => [index('data_allowance_tenant_idx').on(t.tenantId, t.consentedAt)],
);

/**
 * Each tier a person picked (workplan 0157 T6, managed migration 0044): a
 * month in which a migration runs bills at least the pick standing when it
 * began and every pick made during it, so a raise counts at once and a lower
 * pick from the next month. In a month in which none runs a pick rests, unless
 * a year was paid ahead for it (tier-pick.ts).
 * Free is the pick of no floor. Append-only, as a yes is; a pick above the
 * agreed tier is recorded as a yes as well (`data_allowance`, axis `pick`).
 * `price_eur` is the monthly price shown, in whole euros.
 */
export const tierPick = pgTable(
  'tier_pick',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    tierId: text('tier_id').notNull().$type<'free' | 'small' | 'medium' | 'large' | 'xl'>(),
    priceEur: integer('price_eur').notNull(),
    pickedBy: text('picked_by').notNull(),
    pickedAt: timestamp('picked_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('tier_pick_tenant_idx').on(t.tenantId, t.pickedAt)],
);

/**
 * What a month took from the credit of a year paid ahead (workplan 0111 T11;
 * managed migration 0056): one row per step of the month, as an invoice would
 * have been, at half the monthly price within a year's twelve months and at
 * the full price after them. The credit left is what the years' invoices gave
 * less what was drawn. Append-only.
 */
export const creditDraw = pgTable(
  'credit_draw',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    month: date('month', { mode: 'string' }).notNull(),
    tierId: text('tier_id').notNull().$type<'small' | 'medium' | 'large' | 'xl'>(),
    cents: integer('cents').notNull(),
    rate: text('rate').notNull().$type<'half' | 'full'>(),
    evidence: jsonb('evidence').notNull(),
    drawnAt: timestamp('drawn_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('credit_draw_step_key').on(t.tenantId, t.month, t.tierId)],
);

/**
 * The email that a year's credit runs out, once said (workplan 0111 T11, slice
 * Y3; managed migration 0057): one row per year bought, keyed by the latest
 * year's invoice reference, claimed by the month task before it mails, the
 * month before the first month the credit does not pay in full. Append-only.
 */
export const creditNotice = pgTable(
  'credit_notice',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    yearReference: text('year_reference').notNull(),
    month: date('month', { mode: 'string' }).notNull(),
    evidence: jsonb('evidence').notNull(),
    noticedAt: timestamp('noticed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: 'credit_notice_pkey', columns: [t.tenantId, t.yearReference] })],
);

/**
 * Each withdrawal from a paid contract (workplan 0111 T7, decision 15; managed
 * migration 0049): from its moment the yeses and picks before it count for
 * nothing, so the organisation is on Free. Append-only. What article 11a's
 * withdrawal function asks for and the confirmation repeats: the name given,
 * the contract (concluded when, at which tier) and where the confirmation
 * goes; whether the consumer had asked us to begin before the fourteen days
 * were over (terms §7).
 */
export const contractWithdrawal = pgTable(
  'contract_withdrawal',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }).notNull().defaultNow(),
    withdrawnBy: text('withdrawn_by').notNull(),
    name: text('name').notNull(),
    confirmTo: text('confirm_to').notNull(),
    contractSince: timestamp('contract_since', { withTimezone: true }).notNull(),
    tierId: text('tier_id').notNull().$type<'small' | 'medium' | 'large' | 'xl'>(),
    beganOnRequest: boolean('began_on_request').notNull(),
    language: text('language').notNull().$type<'en' | 'nl'>(),
    via: text('via').notNull().default('screen').$type<'screen' | 'support'>(),
  },
  (t) => [index('contract_withdrawal_tenant_idx').on(t.tenantId, t.withdrawnAt)],
);

export const occupancyPeak = pgTable(
  'occupancy_peak',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    /** First day of the calendar month, UTC (CHECK-pinned in the migration). */
    month: date('month').notNull(),
    peakPaths: integer('peak_paths').notNull(),
    peakAt: timestamp('peak_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: 'occupancy_peak_pkey', columns: [t.tenantId, t.month] })],
);

/**
 * Operator holds on starting new sync passes — migration 0023.
 *
 * A log rather than a switch: the OPEN hold is the row with `endedAt` null,
 * and the migration's partial unique index means at most one may exist, so no
 * reader ever has to choose which sentence is the real one. Closed rows stay,
 * because "when were we down, and what did we tell people" gets asked
 * afterwards.
 *
 * Managed-only by construction. The appliance's operator IS the customer:
 * there is nobody to tell, and stopping the container is the whole drain.
 *
 * The migration's two indexes are PARTIAL (`WHERE ended_at IS NULL`) — one of
 * them the unique index that enforces "at most one open hold". Neither is
 * declared here: this builder cannot express the predicate, and a declaration
 * that dropped it would describe a different index from the one that exists.
 * The guard over this file compares column names, which is what drifts.
 */
export const platformPause = pgTable('platform_pause', {
    id: uuid('id').primaryKey().defaultRandom(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    /** Null while the hold is on. Set when it is lifted; never unset. */
    endedAt: timestamp('ended_at', { withTimezone: true }),
    /**
     * The operator's own words, shown to customers VERBATIM (the prose
     * boundary, ADR-0024). Null is fine — the screen carries a default
     * sentence, so a hold is never wordless.
     */
    message: text('message'),
    /** The OIDC subject that started it — this row IS the record of who. */
    startedBy: text('started_by').notNull(),
    endedBy: text('ended_by'),
});

/**
 * Operator holds on ONE organisation (workplan 0143 T2d; managed migration
 * 0075): the platform's hold with an organisation on it. A log rather than a
 * switch, as that one is, with at most one open per organisation.
 *
 * `organisation-hold.ts` reads and writes it. It is purged with the
 * organisation (`PURGED_TABLES`). Its partial unique index is the SQL's alone,
 * for the reason given above `platformPause`.
 */
export const organisationHold = pgTable('organisation_hold', {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    /** Null while the hold is on. Set when it is lifted; never unset. */
    endedAt: timestamp('ended_at', { withTimezone: true }),
    /** The operator's own words, shown to the organisation's members VERBATIM. */
    message: text('message'),
    /** The OIDC subject that started it. */
    startedBy: text('started_by').notNull(),
    endedBy: text('ended_by'),
});

/**
 * When each scheduled task last completed a run (workplan 0142 T2, managed
 * migration 0030). The sync tick writes its row at the end of every run, over
 * the owner connection; `GET /api/ready/scheduler` reads it as `app_user`,
 * which may SELECT and nothing else. No row security, and no personal data:
 * the migration says why where the table is created.
 */
export const syncTickBeat = pgTable('sync_tick_beat', {
    /** The task's id, held to a name's shape by the migration's CHECK. */
    task: text('task').primaryKey(),
    beatAt: timestamp('beat_at', { withTimezone: true }).notNull(),
});

/**
 * Sign-ins ended by signing out (workplan 0158, managed migration 0077): the
 * SHA-256 of the token's signed part, and when the token would have ended by
 * itself. The token verification asks it on every request
 * (`ended-sign-ins.ts`). No organisation owns a row and none holds personal
 * data; who may ask, write and remove is the migration's, said where the table
 * is created.
 */
export const endedSignIn = pgTable(
  'ended_sign_in',
  {
    /** SHA-256 of `header.claims` as signed, in hexadecimal. */
    tokenSha256: text('token_sha256').primaryKey(),
    endedAt: timestamp('ended_at', { withTimezone: true }).notNull().defaultNow(),
    /** When the token itself ends; from then the row may be removed. */
    tokenEndsAt: timestamp('token_ends_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('ix_ended_sign_in_token_ends_at').on(table.tokenEndsAt)],
);

// ========================= The person a migration is for =========================

/**
 * A person being moved (ADR-0050, amended by the owner on 2026-09-28; managed
 * migration 0031). A name, and optionally an address for grant links. It has
 * no state of its own: `people.ts` reads what the page says about one from
 * their migrations. Purged on erasure (`PURGED_TABLES`).
 *
 * The appliance has no such table: it moves one person, and answers the same
 * shapes with an implicit one (`implicitPeople`, `@openmig/shared`).
 */
export const person = pgTable(
  'person',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    email: text('email'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /**
     * When the email saying their first copy is done was claimed (workplan
     * 0154 T7, migration 0038): once per person, by the pass that found the
     * last first copy in. NULL until then, and again after *Copy everything*
     * on a migration of theirs (2026-12-23): the older items are a first copy
     * still to come, and the mail is sent when they are in.
     */
    firstCopyAnnouncedAt: timestamp('first_copy_announced_at', { withTimezone: true }),
    /**
     * The member this person is, by their sign-in subject (`tenant_member.user_id`;
     * ADR-0050, amended 2026-11-19; migration 0061). Written only by that member,
     * from their own sign-in, and never sent to a browser: `GET /api/people`
     * says `you` instead. NULL for a person who is no member's.
     *
     * Its key to `tenant_member (tenant_id, user_id)` is the SQL's alone:
     * `ON DELETE SET NULL (user_id)`, so removing the member clears it, names
     * one column, which Drizzle cannot say. Drizzle authors no DDL here (ADR-0045).
     */
    userId: text('user_id'),
    /**
     * How this person's own pages speak to them, as a member chose it
     * (workplan 0176 T7, D8 (a); managed migration 0068): `nl-u`, `nl-je` or
     * `en` (`PERSON_VOICES`). NULL: the browser's language, with *u*.
     */
    voice: text('voice'),
  },
  (t) => [
    index('person_tenant_idx').on(t.tenantId, t.createdAt),
    // One person per member in an organisation.
    uniqueIndex('person_one_per_member').on(t.tenantId, t.userId).where(isNotNull(t.userId)),
  ],
);

/**
 * Which person a migration is for: at most one, because the migration is the
 * key. Deleting either side deletes only this row. The migration's key names
 * `mailbox_mapping`, which gains no column (hard rule 5); the policy in 0031
 * holds the migration to the organisation the row is written in.
 */
export const personMigration = pgTable(
  'person_migration',
  {
    mappingId: uuid('mapping_id')
      .primaryKey()
      .references(() => mailboxMapping.id, { onDelete: 'cascade' }),
    personId: uuid('person_id').notNull(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('person_migration_person_idx').on(t.personId)],
);

/**
 * A person's bearer link to all of their migrations (ADR-0035, amended
 * 2026-09-29; workplan 0153 T5 (b); managed migration 0034): one grant link
 * and one progress link per person rather than per migration. Shaped as the
 * ledger's `mapping_link` is, with the person where the migration was, and
 * managed-only because the person is. The person's key is `(person_id,
 * tenant_id)` in the migration, so a link cannot name another organisation's
 * person. Purged on erasure (`PURGED_TABLES`).
 */
export const personLink = pgTable(
  'person_link',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    personId: uuid('person_id').notNull(),
    purpose: text('purpose', { enum: ['grant', 'view'] }).notNull(),
    secretHash: text('secret_hash').notNull(),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    /**
     * What a member asked for again on the link (managed migration 0036): a
     * name for each account, or for each of an account's two ways in
     * (`namesOf` in the API's `what-a-link-asks.ts`), and on a link made before
     * 2026-12-30 the ids of its migrations. Each leaves as it is connected
     * through the link. NULL: the link asks only for what is not connected.
     */
    asksAgain: uuid('asks_again').array(),
    /**
     * A progress link the ending handed over after a sign-in: the grant link
     * it was signed in through, whose member its page names (workplan 0176
     * T6; managed migration 0067). Its key to `(id, tenant_id)` is the SQL's.
     * NULL for every other link.
     */
    madeFrom: uuid('made_from'),
    /**
     * For the one link (workplan 0176 T4; managed migration 0082): until when
     * this page also asks for permission. A `view` row with a date is the one
     * link. NULL: it never asks, as every link made before. The SQL holds it
     * to a page, and to no later than `expiresAt`.
     */
    asksUntil: timestamp('asks_until', { withTimezone: true }),
  },
  (t) => [index('person_link_person_idx').on(t.personId, t.createdAt)],
);

/**
 * Whose old address an address change is (ADR-0055; workplan 0168 §4.2;
 * managed migration 0063): at most one person per row of the shared chain's
 * `address_change`, keyed by that row. A managed row of its own, because
 * `person` is managed-only (hard rule 5). Its keys are the SQL's: to
 * `address_change (tenant_id, old_key)` and to `person (id, tenant_id)`, both
 * cascading, so deleting either side deletes only this link. Purged on
 * erasure (`PURGED_TABLES`).
 */
export const addressChangePerson = pgTable(
  'address_change_person',
  {
    tenantId: uuid('tenant_id').notNull(),
    oldKey: text('old_key').notNull(),
    personId: uuid('person_id').notNull(),
    linkedAt: timestamp('linked_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.oldKey] }),
    index('address_change_person_person_idx').on(t.personId),
  ],
);

/**
 * Refused password logins per account on a person's grant link (workplan
 * 0174 §5.5, D4, D5; managed migration 0064): five lock that account's card
 * on that link. Keyed by the card's `ref`, a hash, never the address, and
 * never the password. Purged on erasure (`PURGED_TABLES`).
 */
export const personLinkTry = pgTable(
  'person_link_try',
  {
    linkId: uuid('link_id').notNull(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    accountRef: text('account_ref').notNull(),
    refused: integer('refused').notNull().default(0),
    lastAt: timestamp('last_at', { withTimezone: true }).notNull().defaultNow(),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.linkId, t.accountRef] }), index('person_link_try_tenant_idx').on(t.tenantId)],
);

/**
 * Which person connected a destination with their own password through a
 * grant link (workplan 0174 §4.3, D1 (a); managed migration 0064). One
 * person per connection, the key. Its keys to `connection`, `person (id,
 * tenant_id)` and `person_link` are the SQL's. Purged on erasure
 * (`PURGED_TABLES`).
 */
export const personGrantedConnection = pgTable(
  'person_granted_connection',
  {
    connectionId: uuid('connection_id').primaryKey(),
    tenantId: uuid('tenant_id').notNull(),
    personId: uuid('person_id').notNull(),
    linkId: uuid('link_id'),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('person_granted_connection_person_idx').on(t.personId),
    index('person_granted_connection_tenant_idx').on(t.tenantId),
    index('person_granted_connection_link_idx').on(t.linkId),
  ],
);

/**
 * When a migration was last visited: its page opened, or *Sync now* pressed
 * (workplan 0157 T7, managed migration 0042). A migration with no schedule of
 * its own looks every hour for 14 days from the later of this and its first
 * copy, then every 6 hours, then once a day from 30 days
 * (`automaticScheduleFor`). One row per migration; never who visited.
 */
export const migrationVisit = pgTable(
  'migration_visit',
  {
    mappingId: uuid('mapping_id')
      .primaryKey()
      .references(() => mailboxMapping.id, { onDelete: 'cascade' }),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    visitedAt: timestamp('visited_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('migration_visit_tenant_idx').on(t.tenantId)],
);

/**
 * The slower step of a migration's automatic cadence, once said by email
 * (workplan 0157 T7, managed migration 0043): every 6 hours, or daily, and what
 * its days counted from. The morning job claims it before the mail, so each
 * step is said once; a visit deletes it, as the visit brings back the hour,
 * and the job deletes one no longer in force.
 */
export const migrationCadenceSaid = pgTable(
  'migration_cadence_said',
  {
    mappingId: uuid('mapping_id')
      .primaryKey()
      .references(() => mailboxMapping.id, { onDelete: 'cascade' }),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    /** `AutomaticStep` in sync-due.ts, never the hourly one. */
    step: text('step', { enum: ['six-hourly', 'daily'] }).notNull(),
    countedFrom: timestamp('counted_from', { withTimezone: true }).notNull(),
    saidAt: timestamp('said_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('migration_cadence_said_tenant_idx').on(t.tenantId)],
);

// ========================= What a person accepted =========================

/**
 * Which version of the Alpha conditions, the privacy policy and the terms a
 * person accepted, in which language, and when (workplan 0139 T3; managed
 * migration 0032). One row per person, text and version: a new version is a
 * new row, and accepting the same one again adds nothing. The request path
 * appends and reads, and may not change or delete a row. Purged on erasure
 * with the organisation (`PURGED_TABLES`).
 *
 * The appliance has no such table: it has no terms, and asks nobody.
 */
export const legalAcceptance = pgTable(
  'legal_acceptance',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    /** The signed-in person, as `tenant_member.user_id` holds them. */
    subject: text('subject').notNull(),
    /** `alpha`, `privacy` or `terms` (`LEGAL_DOCUMENTS`). */
    document: text('document').notNull(),
    /** The number on the text's Version line, never a draft marker. */
    version: text('version').notNull(),
    /** `nl` or `en`: the language the screen showed the text in. */
    language: text('language').notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('legal_acceptance_once').on(t.tenantId, t.subject, t.document, t.version),
    index('legal_acceptance_subject_idx').on(t.tenantId, t.subject),
  ],
);

/**
 * An operator's mark that a credit note's money was paid back by hand (0111;
 * managed migration 0055): who and when, once. The list it marks is the view
 * `support_money_to_give_back`, read by `money-to-give-back.ts`.
 */
export const moneyGivenBack = pgTable('money_given_back', {
  invoiceId: uuid('invoice_id')
    .primaryKey()
    .references(() => invoice.id, { onDelete: 'cascade' }),
  givenBackAt: timestamp('given_back_at', { withTimezone: true }).notNull().defaultNow(),
  /** The operator's subject. */
  givenBackBy: text('given_back_by').notNull(),
});

// ========================= Gifts (workplan 0172) =========================

/**
 * A place in the alpha given as a present (managed migration 0065). The code is
 * shown once and kept as `codeHash`; nothing about the recipient is a column,
 * which `a-gift-that-keeps-no-recipient.unit.test.ts` holds. Read and written
 * by `gift-store.ts`.
 */
export const gift = pgTable(
  'gift',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** The giver's organisation when they gave it; the purge's key. */
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id, { onDelete: 'cascade' }),
    /** The giver, as `tenant_member.user_id` holds them. */
    giverUserId: text('giver_user_id').notNull(),
    codeHash: text('code_hash').notNull().unique('gift_code_hash_key'),
    /** The card's language, for the operator. */
    locale: text('locale', { enum: ['en', 'nl'] }).notNull().default('en'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    redeemedAt: timestamp('redeemed_at', { withTimezone: true }),
    redeemedRequestId: uuid('redeemed_request_id').references(() => accessRequest.id, {
      onDelete: 'set null',
    }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedBy: text('revoked_by'),
    /** When the operator declined the request it became: it no longer counts (§7, question 2). */
    requestDeclinedAt: timestamp('request_declined_at', { withTimezone: true }),
  },
  (t) => [
    index('gift_giver_idx').on(t.giverUserId, t.createdAt),
    index('gift_request_idx').on(t.redeemedRequestId),
    index('gift_tenant_idx').on(t.tenantId),
  ],
);

/**
 * How many gifts each person may hold, and the Alpha's two ceilings: one row
 * (managed migrations 0065 and 0066; workplan 0177 §20.2).
 */
export const giftRule = pgTable('gift_rule', {
  id: boolean('id').primaryKey().default(true),
  giftsPerPerson: integer('gifts_per_person').notNull().default(1),
  setBy: text('set_by'),
  setAt: timestamp('set_at', { withTimezone: true }).notNull().defaultNow(),
  /** The most people the owner lets in: granted requests no card points to (0066). */
  ownerCeiling: integer('owner_ceiling').notNull().default(50),
  /** The most people let in by a recommendation: requests a card points to, granted or waiting (0066). */
  recommendationCeiling: integer('recommendation_ceiling').notNull().default(50),
});

/** The operator's number of gifts for one person (managed migration 0065). */
export const giftAllowance = pgTable('gift_allowance', {
  userId: text('user_id').primaryKey(),
  gifts: integer('gifts').notNull(),
  setBy: text('set_by').notNull(),
  setAt: timestamp('set_at', { withTimezone: true }).notNull().defaultNow(),
  note: text('note'),
});
