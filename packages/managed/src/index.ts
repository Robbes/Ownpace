// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The managed edition. Everything that exists because we run this as a service
 * for customers (ADR-0036).
 *
 * Nothing an appliance runs may import this package, and nothing here may be
 * re-exported from `@openmig/shared` or `@openmig/ledger`, because those two
 * ARE the appliance. `apps/selfhost/src/no-managed-leakage.unit.test.ts` walks
 * the appliance's real import graph and fails on any specifier that reaches
 * here, so the rule is enforced rather than remembered.
 *
 * THE SPLIT IS BY WHO IS BEING SERVED, not by subject matter. This package
 * started out called `@openmig/billing`, on the theory that money was the
 * whole of the difference. It was not: within a day the same boundary caught
 * accounts (`tenant_member`), closing an account, and the erasure receipts we
 * produce as somebody's processor — none of which is money, and all of which
 * exists only because there is a customer on the other side. An appliance has
 * an owner, not customers. The owner needs no invoice, no seat, no window in
 * which to change their mind, and no receipt from us proving we deleted what
 * was already on their own disk.
 *
 * WHAT STAYED BEHIND, deliberately: `apps/selfhost/src/forget-me.ts`. It looks
 * like the same subject and is not. Deleting an appliance destroys OUR copy of
 * a credential and does nothing whatever to the grant — a refresh token still
 * mints access tokens after the disk is gone, and revoking it needs the
 * credential the wipe destroyed. That is not a service obligation; it is the
 * one part of "ending it" the operator cannot do for themselves.
 */

export * from './pricing.ts';
export * from './usage-metering.ts';
export * from './offboarding.ts';
export * from './migrate-managed.ts';
export * as managedSchema from './schema-managed.ts';
export * from './support-read-log.ts';
export * from './platform-pause.ts';
// A hold on one organisation, while every other goes on (workplan 0143 T2d, managed migration 0075).
export * from './organisation-hold.ts';
export * from './tick-beat.ts';
export * from './access-request-retention.ts';
export * from './vies.ts';
export * from './vat-treatment.ts';
export * from './vat-standing.ts';
export * from './moneybird-http.ts';
export * from './moneybird-config.ts';
export * from './moneybird-tax-rates.ts';
export * from './moneybird-workflows.ts';
export * from './moneybird-check.ts';
export * from './moneybird-proof.ts';
export * from './moneybird-nightly.ts';
export * from './moneybird-sales-invoices.ts';
export * from './line-price.ts';
export * from './moneybird-push.ts';
export * from './moneybird-documents.ts';
export * from './moneybird-credit-invoices.ts';
export * from './moneybird-credit-push.ts';
export * from './moneybird-financial-accounts.ts';
export * from './occupancy-peak.ts';
export * from './bytes-moved.ts';
export * from './tier-calculator.ts';
export * from './data-ceiling.ts';
export * from './path-ceiling.ts';
export * from './billed-tier.ts';
export * from './pace.ts';
export * from './tier-pick.ts';
export * from './billing-from.ts';
export * from './month-invoice-words.ts';
export * from './month-invoice.ts';
export * from './year-credit.ts';
export * from './year-offer.ts';
export * from './credit-notice.ts';
export * from './invoice-push.ts';
export * from './credit-note.ts';
export * from './payment-book.ts';
export * from './money-back.ts';
export * from './mollie-refunds.ts';
export * from './refund-follow.ts';
export * from './money-to-give-back.ts';
export * from './books-read-back.ts';
export * from './since-a-withdrawal.ts';
export * from './withdrawal.ts';
export * from './grant-link-allowance.ts';
// The room past Large the operator gives one organisation (workplan 0180 T4, managed migration 0069).
export * from './ceiling-override.ts';
export * from './people.ts';
export * from './address-change-person.ts';
// Whose mailbox a list of who writes is, and the Free pace of its scan (workplan 0188 T5).
export * from './correspondent-person.ts';
export * from './person-link-store.ts';
export * from './links-a-removed-member-made.ts';
export * from './who-invited-leaves-with-its-member.ts';
// Sign-ins ended by signing out, which the token verification asks (workplan 0158, managed migration 0077).
export * from './ended-sign-ins.ts';
// A destination a person connected themselves, and the doors it holds (workplan 0174 §4.3, T5).
export * from './person-granted-connection.ts';
export * from './legal-versions.ts';
export * from './legal-acceptance.ts';
// An organisation marked as a test, and its marker (workplan 0162 T1, managed migration 0062).
export * from './test-organisation.ts';
export * from './gift-store.ts';
// The language a new organisation's mails are in: its first person's.
export * from './mail-language.ts';
// Whom a mail about an organisation's migrations is for, and its language (workplan 0189 T22).
export * from './whom-to-tell.ts';
// Keep it, or finish it? The question of terms §8 on a migration with nothing left to do (workplan 0189 T21).
export * from './keep-or-finish.ts';
// No bill beyond twelve months without a confirmation: the rule, what was said of it, and the stop (terms §8; 0189 T21).
export {
  announceStops,
  CONFIRMATION_DUE,
  CONFIRMATION_MAILED,
  isConfirmed,
  LAST_MAIL_DAYS_BEFORE,
  LEAST_DAYS_OF_NOTICE,
  MIGRATION_UNCONFIRMED,
  MONTHS_A_CHOICE_STANDS,
  readStopped,
  readStops,
  recordStopsMailed,
  stopWhatNobodyConfirmed,
  type ChoicesMade,
  type Stop,
  type StopMail,
  type Stopped,
} from './twelve-months.ts';
