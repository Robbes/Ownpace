// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The operator's support surface, from the browser (workplan 0110 T4).
 *
 * Every call here is authorised by the VIEWS behind it, not by this file and
 * not by the screens that use it. A non-operator calling `listTenants()` gets
 * `[]`, and asking for an organisation gets a 404 — because to the database
 * those rows are invisible, and "not found" is the honest answer about a row
 * you cannot see. So there is nothing to check client-side that would mean
 * anything; `Me.operator` decides whether to SHOW the screens, never whether
 * they work.
 *
 * The same doctrine `access-requests.ts` states, and for the same reason: a
 * client-side check that is then trusted is the copy that rots.
 *
 * ## Every one of these calls is recorded
 *
 * The server writes a `support_read` row in the same transaction it serves the
 * answer. That is not a detail of the API — it is what stands in place of the
 * consent switch the owner decided against on 2026-08-27. A screen that
 * re-fetched on every keystroke would fill that record with noise, so the
 * queries below are deliberately plain: one fetch per screen, no polling, no
 * background refetch.
 */

import apiClient from './api.ts';
import { AUDIT_EXPORT_PAGE_MAX } from '@openmig/shared';
import type { DiscoveryDomain, OperatorLogEntry, OperatorLogPage } from '@openmig/shared';

/** One organisation, as an operator sees it. Metadata only, by construction. */
export interface SupportTenant {
  readonly tenant_id: string;
  readonly tenant_name: string;
  readonly tenant_status: string;
  readonly joined_at: string;
  readonly migration_count: number | string;
  readonly failing_domain_count: number | string;
  /**
   * Pending decisions across the whole organisation, INCLUDING the ones that
   * belong to no migration yet (workplan 0110 T5). Deliberately does not add
   * up with the per-migration counts — a newly discovered mailbox belongs to
   * no migration, and that difference is the interesting part.
   */
  readonly pending_decision_count: number | string;
  // ---- Whether anybody uses it, and when a closed one goes (managed 0060).
  /** Its connections, sources and targets. */
  readonly connection_count: number | string;
  /** Its ACTIVE members: people who signed in and are in it. An unclaimed invitation is not one. */
  readonly member_count: number | string;
  /** When its latest pass began, or null if none ever did. */
  readonly last_pass_at: string | null;
  /** When it was closed, or null while it is open. */
  readonly closed_at: string | null;
  /** The day the purge erases it, or null while it is open. Reopenable until then. */
  readonly purge_after: string | null;
  /**
   * Its test marker, when an operator marked it as a test (workplan 0162 T1,
   * managed 0062), or null. Optional: a server older than it sends none, which
   * says nothing either way.
   */
  readonly test_marker?: string | null;
  /**
   * Since when an operator holds it, and what its members read (workplan 0143
   * T2d, managed 0075): both null while it is not held, and `hold_message` null
   * too for a hold nobody typed a sentence for. The list of organisations sends
   * the first alone. Optional, as the marker above and for the same reason.
   */
  readonly held_since?: string | null;
  readonly hold_message?: string | null;
}

export interface SupportConnection {
  readonly connection_id: string;
  readonly role: 'source' | 'target';
  readonly kind: string;
  readonly display_name: string | null;
  readonly status: string;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface SupportMigration {
  readonly tenant_id?: string;
  readonly mapping_id: string;
  readonly name: string | null;
  readonly lifecycle: string;
  readonly mode: string | null;
  readonly pattern: string | null;
  readonly schedule: string | null;
  readonly created_at: string;
  readonly updated_at: string;
  /** THIS migration's pending decisions — a count, never the decisions. */
  readonly pending_decision_count?: number | string;
  /** Its own test marker (workplan 0162 T1), or null for a migration that is not a test. */
  readonly test_marker?: string | null;
}

export interface SupportInvoice {
  readonly invoice_id: string;
  readonly period_start: string;
  readonly period_end: string;
  readonly status: string;
  /** In cents, as every money column holds it. */
  readonly total: string;
  readonly currency: string;
  readonly paid_at: string | null;
  /** Moneybird's number, the one the customer quotes (managed 0058); none on a draft. */
  readonly invoice_number: string | null;
  readonly kind: 'invoice' | 'credit_note';
}

/**
 * One domain of one migration.
 *
 * `last_error_category` and NOT `last_error`: the view does not select the
 * prose, so there is nothing here to accidentally render. The category is the
 * actionable half (workplan 0110 T3) and it is the same one the customer is
 * shown on their own screen — which is the point of an operator being able to
 * see it.
 */
export interface SupportMigrationDomain {
  readonly domain: DiscoveryDomain;
  readonly state: string;
  readonly started_at: string | null;
  readonly updated_at: string;
  readonly completed_at: string | null;
  readonly last_error_category: string | null;
  readonly last_pass_metrics: unknown;
  /** Which side the pass named (0094 T5). Absent on a view that predates it. */
  readonly failed_side?: string | null;
}

/**
 * The tier this month has earned so far, with the evidence an invoice would
 * quote (ADR-0014's two axes; 0109 T4 surfaced on this screen).
 *
 * Derived read-only on the server: the recorded peak and the live count of
 * slot-holding paths are folded together exactly as the tier calculator's
 * true-up would write them — so this and a bill drawn at the same moment
 * agree — but LOOKING at it moves no billing mark. `tier` is null past the
 * published table's end, the same deliberate "talk to us" the pricing page
 * has. Counts, one data total and two timestamps; nothing here names what is
 * moving.
 */
export interface SupportTenantUsage {
  readonly tier: {
    readonly id: 'free' | 'small' | 'medium' | 'large';
    readonly name: string;
    readonly paths: number;
    readonly data_gb: number;
    /** Euro cents, VAT included; there is no setup fee (ADR-0014). */
    readonly monthly_cents: number;
    readonly annual_cents: number;
  } | null;
  /** Which axis forced the answer — the higher one wins. */
  readonly decided_by: 'paths' | 'data' | 'both';
  /** Exactly what an invoice would quote; `peak_paths` is the EFFECTIVE peak. */
  readonly evidence: { readonly peak_paths: number; readonly gb_moved: number };
  /** The month's recorded high-water mark; 0 when nothing raised it. */
  readonly recorded_peak_paths: number;
  readonly recorded_peak_at: string | null;
  /** Paths holding a slot right now — `active` and `paused`. */
  readonly paths_now: number;
  /** Every path row counted per lifecycle state, e.g. `{"active": 2}`. */
  readonly paths_by_state: Readonly<Record<string, number>>;
}

/**
 * Who may act on an organisation (migration 0018).
 *
 * `user_id` is the identity provider's SUBJECT, not an Ownpace id — it is what
 * makes a link to the right account possible, and it is opaque to anybody who
 * cannot already sign in to that provider.
 */
export interface SupportTenantMember {
  readonly user_id: string;
  readonly email: string;
  readonly role: string;
  readonly status: string;
  readonly invited_at: string | null;
  readonly joined_at: string | null;
}

export interface SupportTenantDetail {
  readonly tenant: SupportTenant;
  readonly connections: SupportConnection[];
  readonly migrations: SupportMigration[];
  readonly invoices: SupportInvoice[];
  /** Absent only from an API older than this screen — render nothing then. */
  readonly members: ReadonlyArray<SupportTenantMember>;
  readonly usage?: SupportTenantUsage;
  /**
   * The organisation's address changes, COUNTED (workplan 0168 D7): how many
   * rows and how many confirmed. Never an address: the view behind it has no
   * address column. Absent from an API older than this screen.
   */
  readonly addressChanges?: { readonly rows: number; readonly confirmed: number };
  /**
   * The organisation's lists of who writes to a mailbox, COUNTED (workplan
   * 0188 D4): how many lists and how many senders. Never a sender's name.
   * Absent from an API older than this screen.
   */
  readonly correspondents?: { readonly lists: number; readonly senders: number };
}

export interface SupportMigrationDetail {
  readonly migration: SupportMigration;
  readonly domains: SupportMigrationDomain[];
}

/**
 * A page of a support list and where the next one starts: `next` is an opaque
 * cursor to hand back as `after`, and `null` on the last page (workplan 0006
 * §P). Each page fetched is a read the operator chose, and the log records it.
 */
export interface SupportTenantsPage {
  readonly tenants: SupportTenant[];
  readonly next: string | null;
}

/** Level 1, a page at a time. Empty for anybody who is not a platform operator. */
export async function listSupportTenants(after?: string): Promise<SupportTenantsPage> {
  const response = await apiClient.get<{ tenants: SupportTenant[]; next?: string | null }>(
    '/support/tenants',
    after ? { params: { after } } : undefined,
  );
  return { tenants: response.data.tenants, next: response.data.next ?? null };
}

/** Level 2. A 404 for an id that does not exist AND for one you may not see. */
export async function getSupportTenant(tenantId: string): Promise<SupportTenantDetail> {
  const response = await apiClient.get<SupportTenantDetail>(`/support/tenants/${tenantId}`);
  return response.data;
}

/**
 * An invoice that outlived the customer it billed.
 *
 * `tenant_ref` is a sha256 of the tenant id and never the id: `erasure_record`
 * holds a hash precisely so it cannot be read back into a list of former
 * customers, and this screen inherits that. `billed_to_name` is the only thing
 * here that says who an invoice was for, captured when the purge ran rather
 * than read from a tenant that no longer exists.
 */
export interface SupportRetainedInvoice {
  readonly tenant_ref: string;
  readonly erasure_requested_at: string;
  readonly purged_at: string | null;
  readonly invoice_id: string;
  readonly billed_to_name: string | null;
  readonly period_start: string;
  readonly period_end: string;
  readonly status: string;
  readonly total: string;
  readonly currency: string;
  readonly paid_at: string | null;
}

/**
 * The Moneybird numbers of the invoice copies one erasure deleted (workplan
 * 0111 T10): the books keep the invoices, so these are what to look up there.
 * Keyed on the erasure's hash, like the invoices above.
 */
export interface SupportErasedInvoiceNumbers {
  readonly tenant_ref: string;
  readonly erasure_requested_at: string;
  readonly purged_at: string | null;
  readonly invoice_numbers: readonly string[];
}

/**
 * What an erasure left, one page of it: the numbers the books hold, and an
 * invoice they do not, kept here. `next` continues whichever of the two has
 * more, and is `null` once neither has.
 */
export interface SupportKeptAfterErasure {
  readonly invoices: SupportRetainedInvoice[];
  readonly numbers: SupportErasedInvoiceNumbers[];
  readonly next: string | null;
}

/**
 * What erasures kept. Not a level — a different grain.
 *
 * Every other call here hangs off a tenant. This one cannot: the tenants it
 * concerns are deleted, so it is keyed on the erasure instead.
 */
export async function listRetainedInvoices(after?: string): Promise<SupportKeptAfterErasure> {
  const response = await apiClient.get<{
    invoices: SupportRetainedInvoice[];
    numbers?: SupportErasedInvoiceNumbers[];
    next?: string | null;
  }>('/support/retained-invoices', after ? { params: { after } } : undefined);
  return {
    invoices: response.data.invoices,
    numbers: response.data.numbers ?? [],
    next: response.data.next ?? null,
  };
}

/** Why a credit note is on the list of money to give back. */
export type MoneyReason = 'by_hand' | 'refund_failed' | 'refund_canceled' | 'refund_late';

/**
 * A credit note whose money the operator gives back by hand, or watches
 * (workplan 0111; managed migration 0055). As `listMoneyToGiveBack` serves it.
 */
export interface MoneyToGiveBack {
  readonly creditNoteId: string;
  readonly tenantId: string;
  readonly organisation: string;
  readonly creditNoteNumber: string | null;
  readonly invoiceNumber: string | null;
  readonly reason: MoneyReason;
  readonly cents: number;
  readonly currency: string;
  readonly refundId: string | null;
  readonly refundStatus: string | null;
  readonly refundInTheBooks: boolean;
  readonly saidAt: string;
  readonly givenBackAt: string | null;
  readonly givenBackBy: string | null;
}

/** Everything on the list: what is still owed or watched first, then what was marked. */
export async function listMoneyToGiveBack(): Promise<MoneyToGiveBack[]> {
  const response = await apiClient.get<{ items: MoneyToGiveBack[] }>('/support/money-to-give-back');
  return response.data.items;
}

/** Mark one paid back by hand, once, in the signed-in operator's name. */
export async function markMoneyGivenBack(creditNoteId: string): Promise<void> {
  await apiClient.post(`/support/money-to-give-back/${encodeURIComponent(creditNoteId)}/given-back`);
}

/** One thing that keeps working after the erasure, and where its owner removes it. */
export interface OutlivingAccess {
  readonly heading: string;
  readonly body: string;
  readonly where: string;
}

/**
 * What a close answers (`closeAccount`, the same answer at every door): both
 * dates, and what to tell the people it was closed for, in both languages.
 */
export interface SupportClosedAccount {
  readonly status: 'closed';
  /** The day the purge erases it from the live service. */
  readonly purgeAfter: string;
  readonly windowDays: number;
  /** The day the last backup that could hold it ages out. */
  readonly backupsExpireAt: string;
  readonly erasureCompletesText: { readonly en: string; readonly nl: string };
  /** Until when it can be reopened, or null for a window of 0. */
  readonly canReopenUntil: string | null;
  /** How many passes in flight the orchestrator was asked to stop. */
  readonly passesStopped: number;
  /**
   * Whether its own owners and admins were mailed the same sentences (0189
   * T22), or it is the operator's to write them. Absent from a server before
   * that.
   */
  readonly notified?: 'sent' | 'off' | 'failed' | 'nobody' | 'limited';
  readonly outlivingAccess: {
    readonly en: ReadonlyArray<OutlivingAccess>;
    readonly nl: ReadonlyArray<OutlivingAccess>;
  };
}

/**
 * Close an organisation, in the signed-in operator's name, for the request
 * `reference` names (0139 T7 (b)): the close `operator.sh close` makes,
 * recorded in the audit log as `tenant.closed`.
 */
export async function closeSupportTenant(
  tenantId: string,
  close: { windowDays: number; reference: string },
): Promise<SupportClosedAccount> {
  const response = await apiClient.post<SupportClosedAccount>(
    `/support/tenants/${encodeURIComponent(tenantId)}/close`,
    close,
  );
  return response.data;
}

/** Reopen a closed organisation while its window is open, recorded as `tenant.reopened`. */
export async function reopenSupportTenant(tenantId: string, reference: string): Promise<void> {
  await apiClient.post(`/support/tenants/${encodeURIComponent(tenantId)}/reopen`, { reference });
}

/**
 * Mark an organisation as a test, with the marker typed, or replace its
 * marker (workplan 0162 T1): recorded as `tenant.test_marker_set`. Refused
 * while the organisation holds a migration, or is not open, in the API's own
 * sentence. The marker it already had answers `unchanged`, and records nothing.
 */
export async function setSupportTestMarker(
  tenantId: string,
  marker: string,
): Promise<{ testMarker: string; replaced?: string; unchanged?: true }> {
  const response = await apiClient.post<{ testMarker: string; replaced?: string; unchanged?: true }>(
    `/support/tenants/${encodeURIComponent(tenantId)}/test`,
    { marker },
  );
  return response.data;
}

/** Clear an organisation's test marker (workplan 0162 T1): recorded as `tenant.test_marker_cleared`. */
export async function clearSupportTestMarker(tenantId: string): Promise<void> {
  await apiClient.delete(`/support/tenants/${encodeURIComponent(tenantId)}/test`);
}

/**
 * Hold one organisation (workplan 0143 T2d): its migrations stop and everybody
 * else's go on, recorded as `tenant.held`. The sentence is what its members
 * read, as typed; without one each of them reads ours. Refused, in the API's
 * own sentence, while it is not open and while it is held already.
 */
export async function holdSupportTenant(tenantId: string, message?: string): Promise<void> {
  await apiClient.post(
    `/support/tenants/${encodeURIComponent(tenantId)}/hold`,
    message === undefined ? {} : { message },
  );
}

/** Lift an organisation's hold (workplan 0143 T2d): recorded as `tenant.hold_lifted`. */
export async function liftSupportTenantHold(tenantId: string): Promise<void> {
  await apiClient.delete(`/support/tenants/${encodeURIComponent(tenantId)}/hold`);
}

/**
 * One row of the log (workplan 0129 T2), and one page of it: the shared shape
 * both editions serve, so the page reads either (0129 D5).
 */
export type SupportLogEntry = OperatorLogEntry;
export type SupportLogPage = OperatorLogPage;

/** What the log can be narrowed by. Every one is optional. */
export interface SupportLogFilters {
  readonly level?: 'error' | 'warn' | 'info';
  readonly tenantId?: string;
  readonly mappingId?: string;
  readonly event?: string;
  readonly category?: string;
  readonly reference?: string;
  readonly since?: string;
  readonly before?: string;
  readonly beforeId?: string;
}

/** One page of the log, newest first. Every call is recorded as a search. */
export async function readSupportLog(filters: SupportLogFilters): Promise<SupportLogPage> {
  const response = await apiClient.get<SupportLogPage>('/support/log', { params: filters });
  return response.data;
}

/** One page of the audit export: its lines as served, and where the next page starts. */
export interface AuditExportPage {
  /** The page's lines, one JSON object each, exactly as the API sent them. */
  readonly text: string;
  readonly lines: number;
  /** `Ownpace-Next-After`: the cursor the next page starts after. */
  readonly next: string;
  /** `Ownpace-Caught-Up`: nothing settled follows this page. */
  readonly caughtUp: boolean;
}

/**
 * One page of the audit export (workplan 0129 T4, the managed half; the owner:
 * "an operator-only route using your own session"). Every page served is
 * recorded as one read of every customer, so it asks for the largest page
 * there is, and the fewest reads.
 */
export async function readAuditExportPage(after: string): Promise<AuditExportPage> {
  const response = await apiClient.get<string>('/support/audit-export', {
    params: { ...(after ? { after } : {}), limit: AUDIT_EXPORT_PAGE_MAX },
    responseType: 'text',
    // A page is one JSON object a line, which is not one JSON document: it is
    // kept as it came. A refusal is one, and is read as one, so the sentence
    // naming what was wrong reaches the screen (`serverMessage`).
    transformResponse: (data: unknown, _headers: unknown, status?: number) =>
      status === 200 || typeof data !== 'string' ? data : parsedOrAsIs(data),
  });
  const next = response.headers['ownpace-next-after'];
  const caughtUp = response.headers['ownpace-caught-up'];
  if (typeof next !== 'string' || (caughtUp !== 'true' && caughtUp !== 'false')) {
    // Without them there is no knowing where the next page starts, and asking
    // again from the same place would fetch the same page for ever.
    throw new Error('The audit export answered without saying where the next page starts.');
  }
  const text = typeof response.data === 'string' ? response.data : '';
  return {
    text,
    lines: text.split('\n').filter((line) => line.trim() !== '').length,
    next,
    caughtUp: caughtUp === 'true',
  };
}

function parsedOrAsIs(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/** Level 3. There is deliberately no level 4 — see the route's own comment. */
export async function getSupportMigration(mappingId: string): Promise<SupportMigrationDetail> {
  const response = await apiClient.get<SupportMigrationDetail>(
    `/support/migrations/${mappingId}`,
  );
  return response.data;
}

/**
 * One person, found across every organisation (owner request 2026-08-31).
 *
 * Carries the organisation's NAME as well as its id, because a result whose
 * only context is a uuid answers half the question — "who are they" is not
 * separable from "and what are they on".
 */
export interface SupportPerson {
  readonly tenant_id: string;
  readonly tenant_name: string;
  readonly user_id: string;
  readonly email: string;
  readonly role: string;
  readonly status: string;
  readonly joined_at: string | null;
}

export async function searchSupportPeople(
  q: string,
): Promise<{ people: SupportPerson[]; limit: number }> {
  const response = await apiClient.get<{ people: SupportPerson[]; limit: number }>(
    '/support/people',
    { params: { q } },
  );
  return response.data;
}

/**
 * Say that an operator followed a result through to the provider.
 *
 * FIRE AND FORGET, and it must stay that way: the link opens in another tab, so
 * nothing is waiting on this, and a log write that failed must not be allowed
 * to stop somebody reaching the account they were going to. The failure is not
 * swallowed — it reaches the console where an operator can see it — it just
 * does not become the user's problem. The write itself is the server's, and it
 * refuses a pair that was never related (0019).
 */
export function recordPersonOpened(tenantId: string, userId: string): void {
  void apiClient
    .post(`/support/people/${tenantId}/${encodeURIComponent(userId)}/opened`)
    .catch((err: unknown) => {
      console.error('could not record that an account was opened', err);
    });
}

/** One of readiness's two checks, or the status page's answer for one endpoint. */
export type PlatformCheck = 'up' | 'down' | 'off';

/**
 * The platform status the customer sees (workplan 0110 T5): readiness and
 * the status page's endpoints — group, name, state and when, the four things
 * the public page shows. Never a probed hostname: the route builds those four
 * fields and nothing else. `off` is a deployment without a page (the
 * self-host edition); `unreachable` is a page that did not answer.
 */
export interface PlatformStatus {
  readonly ready: {
    readonly status: 'ok' | 'degraded' | 'down';
    readonly database: PlatformCheck;
    readonly signIn: PlatformCheck;
  };
  readonly statusPage:
    | {
        readonly state: 'up';
        readonly endpoints: ReadonlyArray<{
          readonly group: string;
          readonly name: string;
          readonly state: 'up' | 'down' | 'unchecked';
          readonly checkedAt: string | null;
        }>;
      }
    | { readonly state: 'off' }
    | { readonly state: 'unreachable' };
}

/**
 * Not a level and not a customer: the one call here that writes no
 * `support_read` row, because what it reads is of nobody.
 */
export async function getSupportPlatform(): Promise<PlatformStatus> {
  const response = await apiClient.get<PlatformStatus>('/support/platform');
  return response.data;
}
