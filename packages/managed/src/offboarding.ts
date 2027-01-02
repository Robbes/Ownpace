// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Ending the service: close, wait, purge (workplan 0085).
 *
 * ## Two acts, not one
 *
 * Ending the service is commercial; erasing the data is legal. They must not be
 * the same button, because the first is reversible and routine and the second
 * is neither. So **closing** stops syncs and billing, and nothing uses the
 * access the customer gave from then on, and the **purge** happens later, when
 * the window the customer chose has run out.
 *
 * ## What closing stops, and how (workplan 0085 T2, 2026-09-28)
 *
 * `closeTenant` sets `tenant.status` to `closed` and leaves every migration as
 * it was. Everything that would start work or use the stored access reads the
 * status: the sync tick starts no pass, a pass under way stops before its next
 * data type, the credential builders refuse, and every door that would start
 * work, re-arm it or use the access answers 409 `account_closed`
 * (`readOrganisationClosure` below). Reading stays open, and so does the
 * reopen, which sets the status back and so gives back everything as it ran.
 *
 * ## What survives, and why that is not a loophole
 *
 * Invoice NUMBERS survive. Dutch tax law wants invoices kept for years, and
 * since workplan 0111 the record that keeps them is the books (Moneybird,
 * ADR-0044): an invoice row here is our copy. So the purge deletes every copy
 * the books hold, credit notes and drafts with them, and keeps only their
 * Moneybird numbers on the erasure record (0111 T10; the owner, 2026-10-03:
 * "delete the copy, keep the numbers"). An issued invoice the books do not
 * hold, one from before them, is the only record of itself: it survives,
 * detached from the tenant, under the GDPR art. 17(3)(b) carve-out, since a
 * literal "erase everything" would trade one legal obligation for another.
 * Everything about what was migrated goes.
 *
 * ## What this NEVER touches
 *
 * **The source.** Nothing, ever — hard rule 2, and the reason the source is the
 * rollback path in the first place.
 *
 * **The target.** Also nothing, ever. The migrated mail is the customer's, in
 * the customer's own system. We forget our record of it; we do not reach into
 * their new mailbox. That deserves saying loudly, because *"delete my data"* is
 * exactly the phrase a person could reasonably expect to mean the opposite.
 */

import { sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import {
  DEFAULT_BACKUP_RETENTION_DAYS,
  erasureTimeline,
  type CloseWindowDays,
  type OrganisationClosure,
  type RevocationOutcome,
} from '@openmig/shared';
import { OPEN_ORGANISATION_STATUS, organisationIsOpen, type PgDatabase } from '@openmig/ledger';

// The windows a customer may choose, defined in `@openmig/shared` beside the
// timeline they feed, so the operator's screen offers the list the routes
// accept (0139 T7 (b)). Re-exported here, where the close's callers import it.
export { CLOSE_WINDOWS_DAYS, isCloseWindow, type CloseWindowDays } from '@openmig/shared';

/**
 * The tables purged when a tenant is erased, in dependency order.
 *
 * **Written out rather than derived from the cascade**, which is the whole
 * point. Relying on `ON DELETE CASCADE` is how `invoice` and `audit_log` came
 * to be destroyed by a single `DELETE FROM tenant` — the cascade does whatever
 * the schema happens to say, and nobody reviews a schema for what it deletes.
 * A list is reviewable, and the test asserts against this exact list, so
 * adding a table to the schema without deciding its fate fails a test rather
 * than silently inheriting a decision.
 */
export const PURGED_TABLES = [
  'run_event',
  'run',
  'item',
  'sync_checkpoint',
  'cursor',
  'collection_mapping',
  // The path lifecycle, beside the scope selection it is the sibling of
  // (workplan 0109 T1a). Both its foreign keys
  // CASCADE, so an erasure would remove these rows either way — and that is
  // precisely why the name belongs here. The comment above this list says it:
  // relying on the cascade is how `invoice` and `audit_log` came to be
  // destroyed by a single `DELETE FROM tenant`. Named explicitly, the rows are
  // deleted BEFORE the tenant row and counted, so `erasure_record.purged_counts`
  // says how many there were. Left to the cascade, the receipt would under-report
  // what the erasure actually removed, which is the one thing a receipt is for.
  'path_lifecycle',
  'scope_selection',
  // Before `verification` AND before `mailbox_mapping`: a run references both.
  //
  // Its foreign keys used to name no ON DELETE action — so they RESTRICTED,
  // and absent from this list a tenant with a single verification run could
  // not be erased at all: `purgeTenant` threw `verification_run_mapping_id_fkey`
  // partway through, leaving a tenant marked `deleting` and half emptied.
  // Found 2026-08-27 by seeding the fixture with the rows a real tenant has.
  //
  // Migrations 0042 and 0043 gave both keys a stated fate, so the restriction
  // is gone — and this entry STAYS, for the reason the header above gives: a
  // row swept by a cascade is a row `erasure_record.purged_counts` cannot
  // count, and under-reporting what an erasure removed is the one thing a
  // receipt must not do. What those migrations removed was the trap for every
  // OTHER caller. Fixing it here in August fixed erasure and left the same
  // default in front of the customer's own Delete button, which answered a
  // 500 with no way forward until 0042.
  'verification_run',
  'verification',
  'cutover_event',
  'cutover_state',
  'cutover',
  'migration_status',
  'migration_discovery',
  'decision',
  'policy_preset',
  'group_def',
  'share_grant',
  'apply_receipt',
  'setup_step',
  'backup_target',
  // The people being moved (ADR-0050, managed migration 0031): a name, and an
  // address when somebody gave one, which is exactly what an erasure erases.
  // Which person a migration is for goes first, then the person, and both
  // before `mailbox_mapping`, which a membership references. Both keys would
  // cascade; named so the receipt counts them.
  'person_migration',
  // Whose old address an address change is (workplan 0168, managed 0063):
  // before `person`, which it references, and before `address_change`, which
  // it is about. Both keys would cascade; named so the receipt counts it.
  'address_change_person',
  // The organisation's addresses that change, old to new (ADR-0055, ledger
  // 0071): other people's addresses, which is exactly what an erasure erases
  // (0168 §5). The tenant key would cascade; named so the receipt counts it.
  'address_change',
  // The lists of who writes to a mailbox (ADR-0056, ledger 0078): what a
  // person marked for a sender, then the senders, then the list with its yes,
  // each before what it references, and all before `mailbox_mapping`. Every
  // key would cascade; named so the receipt counts them.
  'correspondent_action',
  'correspondent',
  'correspondent_list',
  // The gifts made from this organisation (workplan 0172, managed 0065): who
  // gave a place, and a fingerprint of its code. The request a gift became is
  // the recipient's, not this organisation's, and stays. The tenant key would
  // cascade; named so the receipt counts them.
  'gift',
  // A password tried on a person's link, and which person connected a
  // destination themselves (workplan 0174, managed 0064): before
  // `person_link`, `person` and `connection`, which they reference. Every key
  // would cascade; named so the receipt counts them.
  'person_link_try',
  'person_granted_connection',
  // A person's links (0153 T5 (b), managed migration 0034) go before the
  // person they open: the person's key would cascade, and naming them counts
  // them on the receipt.
  'person_link',
  'person',
  // When each migration was last visited (0157 T7, managed migration 0042):
  // a time keyed to a migration, which goes with it. Before `mailbox_mapping`,
  // which it references; the key would cascade, and naming it counts it.
  'migration_visit',
  // A slower step, once said (0157 T7, managed migration 0043): keyed to a
  // migration, and gone with it, as the visit is.
  'migration_cadence_said',
  // The folders and calendars a migration made in the new account (workplan
  // 0190 T2, ledger 0084): their names are their owner's. Both keys would
  // cascade; named so the receipt counts them.
  'place_made',
  // Before `mailbox_mapping`: a link references the mapping it opens.
  'mapping_link',
  'mailbox_mapping',
  'mailbox',
  'connection',
  // The buyer's identity (workplan 0111 T1): for a consumer, a person's name
  // and home address — exactly what an erasure erases. Deleted AFTER the
  // invoice detach above has stamped the buyer's name onto the invoices, which
  // is the only part of this row an invoice is allowed to keep needing; the
  // legal document itself lives in the bookkeeping system (ADR-0044).
  'billing_party',
  // The VIES consultation log (0111 T2). Purged with the buyer it is about,
  // consistent with T10's "purge the mirror, keep the pointer": the
  // consultation that justified a retained invoice's treatment belongs ON the
  // invoice document in the bookkeeping system (T4 carries the consultation
  // number there), not in a log outliving the customer here. The request path
  // could not delete these rows if it wanted to — INSERT and SELECT only —
  // so this list is the one deleter.
  'vat_consultation',
  // The month's peak occupancy (0109 T2). Carries no personal data — counts
  // and dates keyed to the tenant — but the tier evidence for a RETAINED
  // invoice belongs on the invoice document (T5 quotes the peak and its
  // date), the same "purge the mirror, keep the pointer" shape as the VIES
  // log above. The FK would cascade; named so the receipt counts it.
  'occupancy_peak',
  // The cumulative first-copy meter (0109 T3) — same reasoning as the peak
  // above: a count keyed to the tenant, quoted onto retained invoices, with
  // no reason to outlive its subject.
  'bytes_moved',
  // Each yes to a step up at the data ceiling (0109 T6, managed 0037): an
  // agreement with a customer who is gone has nobody to apply to, and a
  // retained invoice carries what it charged on its own document. The key
  // would cascade; named so the receipt counts it.
  'data_allowance',
  // Each tier a person picked (0157 T6, managed 0044): the same reasoning as a
  // yes above, whose pick it may carry. The key would cascade; named so the
  // receipt counts it.
  'tier_pick',
  // Each withdrawal from a paid contract (0111 T7, managed 0049): it names the
  // person who withdrew and where their confirmation went, and the credit notes
  // that carried the money out are documents of their own, retained with the
  // invoices. The key would cascade; named so the receipt counts it.
  'contract_withdrawal',
  // What each month took from a year paid ahead (0111 T11, managed 0056):
  // amounts by month and tier, no person in them. The year's own invoice is a
  // document the books hold, purged as every copy is; what it paid for goes
  // with it. The key would cascade; named so the receipt counts it.
  'credit_draw',
  // That a year's credit runs out, once said (0111 T11, managed 0057): a
  // reference and a month, no person in them. The key would cascade; named so
  // the receipt counts it.
  'credit_notice',
  // The operator's number of live grant links for this organisation (0108
  // T8 (d), managed 0028): a setting about the customer, with nobody left to
  // apply it to. The key would cascade; named so the receipt counts it.
  'grant_link_allowance',
  // The room past its plan the operator gave this organisation (workplan 0180
  // T4, managed 0069): a setting about the customer, as the allowance above
  // is, with nobody left to apply it to. The key would cascade; named so the
  // receipt counts it.
  'ceiling_override',
  // That the organisation is a test, and its marker (0162 T1, managed 0062):
  // the operator's setting about the customer, as the allowance above is, with
  // nobody left to apply it to. The key would cascade; named so the receipt
  // counts it.
  'test_organisation',
  // The holds an operator put on the organisation, open and ended (0143 T2d,
  // managed 0075): our record of when its migrations stood still and what its
  // members were told, with nobody left to hold. The key would cascade; named
  // so the receipt counts it.
  'organisation_hold',
  'payment_method',
  'usage_metric',
  // Which versions of the texts each member accepted, and when (workplan 0139
  // T3, managed 0032). Privacy §4.4 puts it in "your account with us", and §9
  // keeps the account until the data is erased and then erases it, so it goes
  // with the organisation (0139 open question 4, the owner's answer of
  // 2026-09-29: "Ok"). Before `tenant_member`, whose members it names. The
  // request path may not delete these rows, so this list is the one deleter;
  // the key would cascade, and it is named so the receipt counts it. Removing
  // a member does not delete theirs: the organisation keeps who agreed to what
  // until this purge, and privacy §9 says so (review of 2026-09-29).
  'legal_acceptance',
  'tenant_member',
  'tenant_pricing',
  'tenant_closure',
  'audit_log',
  // The application's own errors and warnings about this customer (workplan
  // 0129 T1): metadata only, and an erasure's to remove like every row that
  // names the tenant. The key would cascade; named so the receipt counts it.
  'app_event',
  'rate_budget',
  'byte_budget',
  // The support read log (workplan 0110 T1). It exists so a customer can be
  // SHOWN what an operator looked at — that is the accountability standing
  // where a consent row would have been. Once the customer is erased there is
  // nobody left to show it to, and rows naming a tenant id that no longer
  // exists are precisely what an erasure removes; `erasure_record` goes to the
  // trouble of hashing the id for exactly this reason.
  //
  // Only the rows naming this tenant. A read of the tenant LIST carries a NULL
  // `tenant_id` and stays: it is not about any one customer, and deleting it
  // would erase the record of an operator having surveyed everybody.
  'support_read',
  // The request that created this tenant, and the SECOND thing that made an
  // erasure impossible.
  //
  // Migration 0007 gave `access_request.tenant_id` an ON DELETE **RESTRICT**
  // foreign key, deliberately, and said so in as many words: *"delete the
  // requests before you delete a tenant. Nothing in the product deletes
  // tenants — non-destructive by default (ADR-0024) — so this is for operators
  // clearing up by hand, and for tests."*
  //
  // That was true when 0007 was written and stopped being true when offboarding
  // shipped: `apps/worker/src/jobs/managed-purge-closed.ts` deletes tenants on
  // a schedule now. The service is invite-only, so EVERY managed customer has a
  // granted request pointing at their tenant — the erasure of any real customer
  // would have failed on this constraint. This line is 0007's own instruction,
  // finally carried out by the code that needs it.
  //
  // Purged rather than detached (the treatment `invoice` gets): an invoice is
  // kept for tax retention and can say who it billed without a tenant, while a
  // request kept after erasure is somebody's name, email and organisation held
  // for no reason anybody could give them.
  'access_request',
] as const;

/**
 * Tables keyed on a PERSON rather than an organisation, erased with the
 * organisation's people: the purge deletes the rows of every subject who is a
 * member of the organisation it erases, before `tenant_member` goes, and
 * counts them on the receipt beside the tables above.
 *
 * `gift_allowance` is the operator's number of gifts for one person (workplan
 * 0172, managed 0065; the owner, 2026-11-25: deleted with the organisation,
 * like the gifts). It has no `tenant_id`, so the loop over `PURGED_TABLES`
 * cannot reach it. **A person who is also a member of another organisation
 * keeps theirs**: the number is about them, they are still here, and the
 * other organisation's gifts are still counted against it.
 *
 * Exported so the guards that hold `PURGED_TABLES` hold these too: the system
 * role's DELETE grant (`a-table-the-purge-could-not-empty`) and the receipt.
 */
export const PURGED_BY_MEMBER = ['gift_allowance'] as const;

/**
 * Tables that deliberately SURVIVE an erasure, with the reason.
 *
 * Exported so the test can assert on it and so the reason travels with the
 * decision rather than living in a commit message.
 */
export const RETAINED_TABLES: Readonly<Record<string, string>> = {
  invoice:
    'Tax retention outlives the customer relationship, and the books keep each invoice they hold: ' +
    'that copy is deleted and its number kept on the erasure record (0111 T10). Only an issued ' +
    'invoice the books do not hold survives, detached from the tenant (tenant_id becomes NULL) ' +
    'and carrying billed_to_name captured at issue time.',
  erasure_record:
    'The proof the erasure happened. It holds a one-way hash of the tenant id, ' +
    'never the id, so it cannot be read back into a list of former customers.',
};

/** The stable reference an auditor can recompute; never the tenant id itself. */
export function tenantRef(tenantId: string): string {
  return createHash('sha256').update(tenantId).digest('hex');
}

/**
 * An erasure record whose request stands: it was not withdrawn (0006 §X: an
 * outside, read-only check of 2026-12-01, RSK-01 F11; managed 0070).
 *
 * A reopen withdraws the request and says when, in `withdrawn_at`, leaving the
 * promised `window_days` as it was. Before 0070 a reopen overwrote the window
 * with -1 instead and kept no time; such a record is withdrawn too, and keeps
 * both as they were written. The one test, in both statements that ask it: the
 * reopen marks only a record that stands, so an earlier withdrawal keeps its
 * time, and the purge completes only a record that stands, so a request that
 * was withdrawn and then asked again leaves one completed record, not two.
 */
const REQUEST_STANDS = sql`withdrawn_at IS NULL AND window_days <> -1`;

export interface CloseResult {
  readonly purgeAfter: Date;
  readonly windowDays: CloseWindowDays;
  /**
   * When the last backup that could still contain this tenant's data ages out
   * — i.e. when erasure actually completes (T5). `purgeAfter` is when the LIVE
   * database stops holding it; these are not the same day, and telling a
   * customer only the first one is telling them something untrue.
   */
  readonly backupsExpireAt: Date;
  /** This deployment's backup retention window, as it stood at close time. */
  readonly backupRetentionDays: number;
}

/**
 * A close of an organisation that is closed already (0006 §X, RSK-01 F11's
 * first edge, alpha.27). Its window stands until a reopen undoes it, as the
 * support page has said since it could close one: the reopen withdraws the
 * request that stood, and the close after it asks again, each on the record
 * with its own time. A second close in place of the two wrote a second request
 * beside the first, and the purge completed both; moving the first would have
 * changed a promise the customer was given, and calling it withdrawn would say
 * the organisation reopened when it did not. Each door answers it in its own
 * words: 409 at both routes, this sentence at `operator.sh close`.
 */
export class OrganisationClosedAlready extends Error {
  readonly tenantId: string;
  constructor(tenantId: string) {
    super(
      `${tenantId} is closed already: its window stands until a reopen undoes it. ` +
        'For another window, reopen it while its window is open, then close it again. Nothing was changed.',
    );
    this.name = 'OrganisationClosedAlready';
    this.tenantId = tenantId;
  }
}

/**
 * A close the organisation cannot take: it is not there, or its purge has
 * begun, so there is nothing left to close. Each door says it in its own
 * words, as it says `OrganisationClosedAlready`: 409 `not_open` at the support
 * page's Close, which knows it by this type and no longer by its message
 * (workplan 0182 T3). The message names the organisation by its id and is for
 * the log and `operator.sh close`.
 */
export class OrganisationNotClosable extends Error {
  readonly tenantId: string;
  constructor(tenantId: string) {
    super(`Cannot close tenant ${tenantId}: it does not exist, or its purge has already started.`);
    this.name = 'OrganisationNotClosable';
    this.tenantId = tenantId;
  }
}

/**
 * Close a tenant: stop the service now, schedule the purge for later.
 *
 * Immediate (window 0) sets `purgeAfter` to now rather than purging inline, so
 * **one code path serves every window**. A separate "delete straight away"
 * branch would be the one that runs least often and gets tested least, while
 * being the one with no window in which to catch a mistake.
 */
export async function closeTenant(
  db: PgDatabase,
  tenantId: string,
  windowDays: CloseWindowDays,
  closedBy: string,
  now: Date,
  /**
   * This deployment's backup retention, in days. Passed in rather than read
   * from the environment here so the promise made to one customer can be
   * recomputed from the record later, and so a test can state the number it
   * is testing instead of arranging for `process.env` to say it.
   */
  backupRetentionDays: number = DEFAULT_BACKUP_RETENTION_DAYS,
): Promise<CloseResult> {
  const timeline = erasureTimeline({ closedAt: now, windowDays, backupRetentionDays });
  const purgeAfter = timeline.purgeAfter;

  // The STATUS is on `tenant`, in the shared chain; the DATES are in
  // `tenant_closure`, in the managed one (ADR-0036). What state a tenant is in
  // is a fact about the tenant; when we promised to delete it is a promise made
  // to a customer, and an appliance has no customers to promise anything to.
  //
  // The status is read FIRST, and it decides whether this close is allowed to
  // happen, before any date is written. The tenant's row is held from this
  // read until the close commits (`FOR NO KEY UPDATE`, the lock the UPDATE
  // below would take anyway): a reopen, a purge or another close writing the
  // row is waited for, and what it committed is what is read. So the answer is
  // decided on the row as it stands, and not on a read that a reopen could
  // overtake between two statements. Two closes at the same moment: the
  // second waits for the first, then finds it closed.
  const found = resultRows<{ status: string }>(
    await db.execute(sql`SELECT status FROM tenant WHERE id = ${tenantId}::uuid FOR NO KEY UPDATE`),
  );
  const status = found[0]?.status;
  // Gone, or its purge has begun: there is nothing left to close.
  if (status === undefined || status === 'deleting') throw new OrganisationNotClosable(tenantId);
  // Closed, with its dates: its window stands until a reopen undoes it. The
  // dates are read in a statement of their own, once the row is held, so they
  // are the ones the close that was waited for committed; neither a close nor
  // a reopen commits while the row is held. A tenant marked closed with no
  // closure row has no window ("no row = not closed", managed 0001, which left
  // a half-written close's status as it was), and no door writes one: it is
  // closed here as an open one is, which gives it the dates no purge could find
  // it without, as a close always did.
  if (status === 'closed') {
    const closure = await db.execute(sql`SELECT 1 FROM tenant_closure WHERE tenant_id = ${tenantId}::uuid`);
    if (resultRows(closure).length > 0) throw new OrganisationClosedAlready(tenantId);
  }
  await db.execute(sql`UPDATE tenant SET status = 'closed' WHERE id = ${tenantId}::uuid`);

  // Upsert, not insert: a closure row left beside an open tenant, which a
  // reopen deletes, is replaced rather than failing on a primary key.
  await db.execute(sql`
    INSERT INTO tenant_closure (tenant_id, closed_at, purge_after, closed_by)
    VALUES (${tenantId}::uuid, ${now}, ${purgeAfter}, ${closedBy})
    ON CONFLICT (tenant_id) DO UPDATE
       SET closed_at = EXCLUDED.closed_at,
           purge_after = EXCLUDED.purge_after,
           closed_by = EXCLUDED.closed_by
  `);

  // The record is written at CLOSE, not at purge. A purge that never runs —
  // because the job is broken, or the process died — must still leave evidence
  // that somebody asked, and when. `purged_at` staying NULL is exactly the
  // signal that something owed did not happen.
  // The retention window is recorded as a NUMBER as well as a date. The number
  // can change when the backup schedule changes; the date the customer was
  // given cannot. Storing only the date would leave nobody able to say how it
  // was arrived at, and storing only the number would leave the date to be
  // recomputed under whatever retention happens to be current.
  //
  // One record per close, and so one request standing per erasure: a close
  // reaches here only for a tenant with no window standing, whose request a
  // reopen withdrew if it ever had one (0006 §X, RSK-01 F11).
  await db.execute(sql`
    INSERT INTO erasure_record (
      tenant_ref, requested_at, window_days, backup_retention_days, backups_expire_at
    )
    VALUES (
      ${tenantRef(tenantId)}, ${now}, ${windowDays},
      ${timeline.backupRetentionDays}, ${timeline.backupsExpireAt}
    )
  `);

  return {
    purgeAfter,
    windowDays,
    backupsExpireAt: timeline.backupsExpireAt,
    backupRetentionDays: timeline.backupRetentionDays,
  };
}

/**
 * A reopen the organisation cannot take: it is not closed, or its window has
 * run out, which a window of 0 has from the moment it closed (0085 T2). The
 * reopen is one DELETE that matches neither, so here the two are one refusal.
 * Each door says it in its own words, as it says `OrganisationClosedAlready`:
 * 409 `cannot_reopen` at both routes, and never this message, which names the
 * organisation by its id and is for the log (workplan 0182 §3: a refusal's
 * sentence is ours, never an error's own text).
 */
export class OrganisationNotReopenable extends Error {
  readonly tenantId: string;
  constructor(tenantId: string) {
    super(`Cannot reopen tenant ${tenantId}: it is not closed, or its purge window has already passed.`);
    this.name = 'OrganisationNotReopenable';
    this.tenantId = tenantId;
  }
}

/**
 * Undo a close, while the window is still open.
 *
 * The reason the staged flow exists at all: somebody closes by mistake, or a
 * card dispute resolves, or a bug in the purge is spotted. Once `deleting` has
 * begun there is nothing to come back to and this refuses
 * (`OrganisationNotReopenable`).
 */
export async function reopenTenant(db: PgDatabase, tenantId: string, now: Date): Promise<void> {
  // Deleting the closure row IS the reopen, and it carries the whole condition:
  // there has to be a row (the tenant is closed) and its `purge_after` has to
  // be in the future (the window is still open). Doing it in this order means a
  // tenant can never be left `active` with a purge still scheduled against it —
  // the failure that would have the purge job delete a live account.
  const rows = await db.execute(sql`
    DELETE FROM tenant_closure
     WHERE tenant_id = ${tenantId}::uuid AND purge_after > ${now}
    RETURNING tenant_id
  `);
  if (resultRows(rows).length === 0) throw new OrganisationNotReopenable(tenantId);
  await db.execute(sql`
    UPDATE tenant SET status = 'active' WHERE id = ${tenantId}::uuid AND status = 'closed'
  `);
  // The request is withdrawn, and when: the window it promised stays on the
  // record, which is the promise as made (0006 §X, RSK-01 F11; managed 0070).
  await db.execute(sql`
    UPDATE erasure_record SET withdrawn_at = ${now}
     WHERE tenant_ref = ${tenantRef(tenantId)} AND purged_at IS NULL AND ${REQUEST_STANDS}
  `);
}

/**
 * Whether this organisation is closed, and the two days its refusals name, or
 * null while it is open (workplan 0085 T2; the owner's report of 2026-09-28).
 *
 * What every door that starts work, re-arms it, or uses the stored access asks
 * before it does anything: `enqueueUnlessHeld`, and each such door in
 * `apps/api` by itself. Beside `readOpenPause` in spirit, a thing a door
 * reads before it acts, and here because this module writes both rows.
 *
 * Open means `tenant.status` is `active`, read as the tick and the pass read
 * it (`organisationIsOpen`), so the doors, the tick and the pass cannot
 * disagree. The days come from `tenant_closure`, read only once the
 * organisation is not open. Both reads run inside the organisation's own
 * transaction, under row security, which lets its members read both rows.
 * `closeTenant` writes the status and the closure in one transaction, so a
 * closed organisation has both; one whose closure row is missing (nothing
 * writes `suspended`) is still refused, without the days.
 *
 * Never asked in `authenticate`: the owner reopens through it.
 */
export async function readOrganisationClosure(
  db: PgDatabase,
  tenantId: string,
): Promise<OrganisationClosure | null> {
  if (await organisationIsOpen(db, tenantId)) return null;
  const rows = await db.execute(sql`
    SELECT closed_at, purge_after FROM tenant_closure WHERE tenant_id = ${tenantId}::uuid
  `);
  const row = resultRows<{ closed_at: unknown; purge_after: unknown }>(rows)[0];
  return { closedAt: asDate(row?.closed_at), purgeAfter: asDate(row?.purge_after) };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** A timestamp as a driver hands it back, node-postgres's `Date` or a string. */
function asDate(value: unknown): Date | null {
  return value === null || value === undefined ? null : value instanceof Date ? value : new Date(String(value));
}

/**
 * A close that stands, with the promise it was made under (workplan 0144 T8):
 * what the organisation's own screens show after a close, to whoever opens
 * them, and not only to the person who pressed it.
 */
export interface StandingClosure extends OrganisationClosure {
  /**
   * The window and the last backup's day, or null for an organisation that is
   * not open and has no closure row: it was given no days, so there are none
   * to show (`findClosuresThatDisagree`).
   */
  readonly promise: {
    readonly windowDays: number;
    /** The retention as it stood at the close, which the day below was reckoned with. */
    readonly backupRetentionDays: number;
    readonly backupsExpireAt: Date;
  } | null;
}

/**
 * The close that stands for this organisation, or null while it is open.
 *
 * The same days `readOrganisationClosure` reads, and beside them the promise
 * as it was MADE, from the erasure record the close wrote: the window chosen,
 * and the retention that then held. A later change of `BACKUP_RETENTION_DAYS`
 * must not change a day a customer has already been told, so the setting, which
 * the caller passes, is used only where the record holds no number: a record
 * from before the retention was recorded, or none at all.
 *
 * One statement, so one moment: a reopen between two reads would answer closed
 * with no days. Open is `organisationIsOpen`'s rule, `active` and nothing
 * else, and an organisation that is not there is not open. Runs in the
 * organisation's own transaction, under row security, which lets its members
 * read `tenant` and `tenant_closure`; `erasure_record` has no organisation to
 * be read by, and is found by the hash of this one's id.
 */
export async function readStandingClosure(
  db: PgDatabase,
  tenantId: string,
  backupRetentionDays: number,
): Promise<StandingClosure | null> {
  const rows = resultRows<{
    status: string;
    closed_at: unknown;
    purge_after: unknown;
    window_days: number | null;
    backup_retention_days: number | null;
    backups_expire_at: unknown;
  }>(
    await db.execute(sql`
      SELECT t.status, c.closed_at, c.purge_after,
             e.window_days, e.backup_retention_days, e.backups_expire_at
        FROM tenant t
        LEFT JOIN tenant_closure c ON c.tenant_id = t.id
        LEFT JOIN LATERAL (
          SELECT window_days, backup_retention_days, backups_expire_at
            FROM erasure_record
           WHERE tenant_ref = ${tenantRef(tenantId)} AND purged_at IS NULL AND ${REQUEST_STANDS}
           ORDER BY requested_at DESC
           LIMIT 1
        ) e ON true
       WHERE t.id = ${tenantId}::uuid
    `),
  );
  const row = rows[0];
  if (row?.status === OPEN_ORGANISATION_STATUS) return null;
  const closedAt = asDate(row?.closed_at);
  const purgeAfter = asDate(row?.purge_after);
  if (!row || !closedAt || !purgeAfter) return { closedAt, purgeAfter, promise: null };
  const windowDays = row.window_days ?? Math.round((purgeAfter.getTime() - closedAt.getTime()) / DAY_MS);
  const retention = row.backup_retention_days ?? backupRetentionDays;
  return {
    closedAt,
    purgeAfter,
    promise: {
      windowDays,
      backupRetentionDays: retention,
      backupsExpireAt: asDate(row.backups_expire_at) ?? new Date(purgeAfter.getTime() + retention * DAY_MS),
    },
  };
}

/**
 * The sign-in accounts an erasure leaves at the identity provider, by subject:
 * its members', and those of the members removed from it, whose record
 * (`member.removed`) the purge deletes with the rest. The operator removes
 * each by hand after the purge (`idp-strays.sh --subject`; the runbook's
 * Tenant offboarding, section 4, whose statement asks the same as the
 * database's owner). An invitation nobody accepted holds a `pending:`
 * placeholder and names no account.
 *
 * Runs in the organisation's own transaction, under row security.
 */
export async function signInAccountsOf(db: PgDatabase, tenantId: string): Promise<string[]> {
  const rows = await db.execute(sql`
    SELECT user_id AS subject FROM tenant_member
     WHERE tenant_id = ${tenantId}::uuid AND user_id NOT LIKE 'pending:%'
    UNION
    SELECT detail->>'userId' FROM audit_log
     WHERE tenant_id = ${tenantId}::uuid AND action = 'member.removed' AND detail->>'userId' <> ''
     ORDER BY subject
  `);
  return resultRows<{ subject: string }>(rows).map((r) => r.subject);
}

/** An organisation the purge passes by because its two halves disagree. */
export interface ClosureDisagreement {
  readonly tenantId: string;
  readonly status: string;
  /** Whether it has a `tenant_closure` row, the dates of a close. */
  readonly hasClosure: boolean;
}

/**
 * The organisations whose status and closure disagree, which the purge job
 * names every hour (0006 §AF, question 7: an outside, read-only check of
 * 2026-12-22).
 *
 * The purge erases an organisation only when both halves say so: its status
 * is `closed` AND its closure row's `purge_after` has passed. `closeTenant`
 * writes the two in one transaction and `reopenTenant` removes them in one,
 * so they agree once either has committed, and one where they disagree was
 * changed some other way. The job used to pass such an organisation by
 * without a word. Three kinds:
 *
 * - **Closed with no closure row.** No day, so no purge ever reaches it:
 *   the data of somebody who asked to be forgotten stays. Managed 0001 made
 *   no row for a close it found half-written ("no row = not closed").
 *   Closing it again gives it its dates (`closeTenant`).
 * - **A closure row beside one that is not closed.** Its day is still on
 *   the row, and the hour its status said `closed` again, by any hand, the
 *   purge would erase it with no close and no window. A reopen removes the
 *   row while that day is ahead.
 * - **Left `deleting`.** A purge sets that status and deletes the row in the
 *   same transaction, so it is never seen committed; one that is was set
 *   some other way, and neither a close nor the purge takes it.
 *
 * Read-only, on purpose: which half is right is the customer's choice, and
 * a job cannot know it. A person reads the line and decides.
 */
export async function findClosuresThatDisagree(db: PgDatabase): Promise<ClosureDisagreement[]> {
  const rows = await db.execute(sql`
    SELECT t.id::text AS tenant_id, t.status, (c.tenant_id IS NOT NULL) AS has_closure
      FROM tenant t
      LEFT JOIN tenant_closure c ON c.tenant_id = t.id
     WHERE t.status = 'deleting' OR (t.status = 'closed') <> (c.tenant_id IS NOT NULL)
     ORDER BY t.id
  `);
  return resultRows<{ tenant_id: string; status: string; has_closure: boolean }>(rows).map((r) => ({
    tenantId: r.tenant_id,
    status: r.status,
    hasClosure: r.has_closure,
  }));
}

/**
 * What the purge job says of one, every hour until a person has decided,
 * because the purge never decides it.
 */
export function closureDisagreementSentence(d: ClosureDisagreement): string {
  const what =
    d.status === 'deleting'
      ? 'is left deleting, which neither a close nor the purge takes'
      : d.hasClosure
        ? `has a closure row but its status is ${d.status}: the purge passes it by, and once its ` +
          "status says closed it erases it on the row's day, which may have passed"
        : 'is closed with no closure row: it has no day, so the purge never erases it';
  return (
    `tenant ${d.tenantId} ${what}. Its status and closure disagree, and a person decides which ` +
    'is right (operator runbook, "An organisation the purge passes by").'
  );
}

export interface PurgeResult {
  readonly tenantRef: string;
  readonly counts: Readonly<Record<string, number>>;
  readonly retainedInvoiceIds: readonly string[];
  /** The Moneybird numbers of the invoices and credit notes whose copies were deleted (0111 T10). */
  readonly invoiceNumbers: readonly string[];
  /** What happened when each stored credential was revoked at its provider. */
  readonly revocations: readonly RevocationOutcome[];
}

/**
 * Erase one closed tenant whose window has run out.
 *
 * Ordered, explicit, and inside ONE transaction: a half-purged tenant is worse
 * than an un-purged one, because it is neither a customer nor gone and nothing
 * downstream expects it.
 *
 * The caller is responsible for having quiesced the tenant's passes first —
 * see `assertNoRunningPasses`. Purging `item` under a running pass would tell
 * the next one to copy everything again, **into the leaving customer's target**.
 */
export async function purgeTenant(
  db: PgDatabase,
  tenantId: string,
  now: Date,
  /**
   * The outcome of attempting provider-side revocation, done by the CALLER
   * before this runs (T4a).
   *
   * Passed in rather than performed here for two reasons. This module talks to
   * one database and nothing else, and a network call inside the purge
   * transaction would hold it open across an unbounded wait. And revocation
   * must happen while the `connection` rows still exist — it needs the
   * credentials this function is about to delete — so the ordering is the
   * caller's to get right, and making it a parameter is what forces them to.
   *
   * Defaults to empty, which the receipt reports honestly as "no attempt was
   * recorded" rather than as "nothing needed revoking".
   */
  revocations: readonly RevocationOutcome[] = [],
): Promise<PurgeResult> {
  const ref = tenantRef(tenantId);
  const counts: Record<string, number> = {};

  // The copies the books hold go first, and their numbers stay (0111 T10):
  // the credit notes, then the invoices they correct, then the drafts, which
  // were never a document. Only the erasure may delete an invoice, and only
  // while the organisation is `deleting` (managed 0054's trigger); the purge
  // task sets that before it calls this.
  const numbers: string[] = [];
  let deleted = 0;
  for (const kind of ['credit_note', 'invoice'] as const) {
    const gone = await db.execute(sql`
      DELETE FROM invoice
       WHERE tenant_id = ${tenantId}::uuid AND kind = ${kind}
         AND (moneybird_id IS NOT NULL OR status = 'draft')
      RETURNING invoice_number
    `);
    const rows = resultRows<{ invoice_number: string | null }>(gone);
    deleted += rows.length;
    for (const row of rows) if (row.invoice_number) numbers.push(row.invoice_number);
  }
  counts['invoice'] = deleted;
  const invoiceNumbers = [...numbers].sort();

  // Detach what is left, an issued invoice the books do not hold, BEFORE
  // deleting the tenant, and stamp what it was for. After the tenant row is
  // gone there is nothing left to read the name from, and an invoice that
  // cannot say who it billed is not a record.
  //
  // The BUYER's name over the tenant's display name (workplan 0111 T1): since
  // billing_party exists, the tenant name is a workspace label somebody typed
  // ("Jansen thuis"), while billing_party.name is who invoices are addressed
  // to. The label stays as the fallback for tenants that never provided
  // details — an approximate name beats an invoice that says nobody. Runs
  // before the PURGED_TABLES loop, so billing_party still exists to read.
  const invoices = await db.execute(sql`
    UPDATE invoice
       SET billed_to_name = COALESCE(
             billed_to_name,
             (SELECT name FROM billing_party WHERE tenant_id = ${tenantId}::uuid),
             (SELECT name FROM tenant WHERE id = ${tenantId}::uuid)),
           tenant_id = NULL
     WHERE tenant_id = ${tenantId}::uuid
    RETURNING id
  `);
  const retainedInvoiceIds = resultRows<{ id: string }>(invoices).map((r) => r.id);

  // The organisation's people's rows in the tables keyed on a person
  // (`PURGED_BY_MEMBER`): before the loop, which deletes `tenant_member`,
  // whose rows say who they are. Not a person's who is a member elsewhere too.
  const allowances = await db.execute(sql`
    DELETE FROM gift_allowance a
     WHERE a.user_id IN (SELECT m.user_id FROM tenant_member m WHERE m.tenant_id = ${tenantId}::uuid)
       AND NOT EXISTS (SELECT 1 FROM tenant_member o
                        WHERE o.user_id = a.user_id AND o.tenant_id <> ${tenantId}::uuid)
  `);
  counts['gift_allowance'] = rowCount(allowances);

  for (const table of PURGED_TABLES) {
    const res = await db.execute(
      sql`DELETE FROM ${sql.identifier(table)} WHERE tenant_id = ${tenantId}::uuid`,
    );
    counts[table] = rowCount(res);
  }

  const tenantRows = await db.execute(sql`DELETE FROM tenant WHERE id = ${tenantId}::uuid RETURNING id`);
  counts['tenant'] = resultRows(tenantRows).length;

  // Only the request that stands: one the organisation withdrew by reopening
  // stays as it was, uncompleted (0006 §X, RSK-01 F11; managed 0070).
  await db.execute(sql`
    UPDATE erasure_record
       SET purged_at = ${now},
           retained_invoice_ids = ${sql.raw(pgUuidArray(retainedInvoiceIds))},
           invoice_numbers = ${sql.raw(pgTextArray(invoiceNumbers))},
           purged_counts = ${JSON.stringify(counts)}::jsonb,
           revocations = ${JSON.stringify(revocations)}::jsonb
     WHERE tenant_ref = ${ref} AND purged_at IS NULL AND ${REQUEST_STANDS}
  `);

  return { tenantRef: ref, counts, retainedInvoiceIds, invoiceNumbers, revocations };
}

/** A literal `uuid[]`, because a parameterised array is driver-specific here. */
function pgUuidArray(ids: readonly string[]): string {
  for (const id of ids) {
    // Defence in depth: these come from a RETURNING on a uuid column, so they
    // cannot be anything else — but this string is interpolated, and an
    // interpolated string with no check is how that stops being true later.
    if (!/^[0-9a-fA-F-]{36}$/.test(id)) throw new Error(`Not a uuid: ${id}`);
  }
  return `ARRAY[${ids.map((i) => `'${i}'::uuid`).join(',')}]::uuid[]`;
}

/**
 * A literal `text[]` of invoice numbers, for the reason `pgUuidArray` gives.
 * Moneybird's numbers are its workflow's pattern (`2026-0007`): letters,
 * digits and a few separators. Anything else is refused, never quoted.
 */
function pgTextArray(values: readonly string[]): string {
  for (const value of values) {
    if (!/^[0-9A-Za-z][0-9A-Za-z ./_-]{0,63}$/.test(value)) throw new Error(`Not an invoice number: ${value}`);
  }
  return `ARRAY[${values.map((v) => `'${v}'`).join(',')}]::text[]`;
}

function resultRows<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  const rows = (result as { rows?: unknown } | null)?.rows;
  return Array.isArray(rows) ? (rows as T[]) : [];
}

function rowCount(result: unknown): number {
  const count = (result as { rowCount?: unknown } | null)?.rowCount;
  return typeof count === 'number' ? count : 0;
}
