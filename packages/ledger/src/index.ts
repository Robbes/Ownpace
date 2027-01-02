// Copyright 2026 The Ownpace authors (Apache-2.0)
// T1 contracts live in @openmig/shared (see ports.ts); implement impls here per docs/workplans/0001-first-slice-jmap-mail.md.
export const packageName = '@openmig/ledger';

export * from './ledger.ts';
export { type IntoAFolder, type OthersInto } from './a-copy-of-two-migrations.ts';
export * from './cursor-store.ts';
export * from './app-event-store.ts';
export * from './audit-export-sink.ts';
export * from './audit-export-read.ts';
export * from './cutover-grace.ts';
export * from './path-phases.ts';
export * from './pass-phases.ts';
export * from './calendars-at-target.ts';
export * from './files-at-target.ts';
export * from './first-copy-facts.ts';
export * from './organisation-open.ts';
export * from './db.ts';
export * from './resilient-pool.ts';
// The connection seam (workplan 0015 T1) — what a PGlite driver would implement.
export * from './driver.ts';
// The PGlite implementation (workplan 0016). Imported explicitly by the
// appliance; the managed edition never touches it.
export * from './pglite-driver.ts';
// Before PGlite opens the appliance's directory: its lock, and a PostgreSQL 18
// directory carried over to 19 (workplan 0181). The carry-over itself,
// `pglite-carry-over.ts`, is NOT exported: it imports the old engine, which
// only its own process loads.
export * from './pglite-directory.ts';
export * from './pglite-lock.ts';
export * from './pglite-ready.ts';
export * from './db-types.ts';
export * from './schema-pg.ts';
export * from './cutover-store.ts';
// A mapping's status changes are recorded; moved here from the API for the worker's rollback (ADR-0047).
export * from './mapping-status-audit.ts';
export * from './verification-queries.ts';
export * from './migration-status-store.ts';
export { letInWhatWaitedForRoom } from './room-again.ts';
export * from './path-lifecycle-store.ts';
export * from './paths-follow-the-mapping.ts';
export * from './discovery-store.ts';
export * from './decision-store.ts';
export * from './policy-preset-store.ts';
export * from './group-def-store.ts';
// Usage metering and tenant pricing moved to @openmig/managed (ADR-0036).
// The appliance imports this index, so anything re-exported here is on the
// appliance whether it calls it or not.
export * from './run-store.ts';
// Where a confirmation pass's findings land (workplan 0117 T2).
export * from './confirmation-store.ts';
export * from './migrate.ts';
export * from './retention.ts';
export * from './operator-log.ts';
export * from './direct-url.ts';
export * from './pg-rate-budget.ts';
export * from './mapping-link-store.ts';
// Offboarding moved to @openmig/managed (ADR-0036). Closing an account, the
// purge window and the erasure receipt are things a SERVICE does for a
// customer; `purgeTenant` is executed only by apps/worker. The appliance's
// own ending is `apps/selfhost/src/forget-me.ts`, which revokes and nothing
// else, because that is the only part its operator cannot do themselves.
export * from './a-path-for-every-migration.ts';
export * from './a-stop-per-data-type.ts';
export * from './a-cutover-of-one-data-type.ts';
export * from './an-ending-per-data-type.ts';
export * from './failing-until-somebody-acts.ts';
export * from './address-change-store.ts';
export * from './correspondent-store.ts';
export * from './nothing-runs-while-it-starts-over.ts';
export * from './a-migration-that-starts-over.ts';
