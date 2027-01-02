// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * D10's list, read from the ledger — once, for both editions (workplan 0117
 * T2).
 *
 * > ✅ D10 *"(a): a headline count, every row that is NOT verified, the total
 * > stated, and a full export."*
 *
 * The managed API had this inline when slice 8 shipped, because managed was the
 * only edition serving it. It is here now for the reason the fan-out is
 * (2026-09-11, owner option (b)): the appliance needs the same answer, and a
 * second copy of a per-domain walk is how this repository reported `tasks 0/4`
 * about a target the tasks were sitting on.
 *
 * **Everything edition-specific is the DRIVER**, which `withTenant` already
 * abstracts: managed hands over a pg `Pool`, the appliance its `LedgerDriver`
 * (PGlite included). Nothing else differs.
 *
 * ## Why it pages, and why it walks at all
 *
 * D7(a) authorised confirming EVERY item of a family file account, so this
 * reads the same rows a pass walks. One `SELECT` would load all of them into
 * the process serving the request; one `withTenant` around the whole walk would
 * hold a transaction open for it. So it pages on the store's own keyset, a
 * scope per page.
 *
 * And it walks rather than counting in SQL because **`verified` is derived**,
 * never stored — slice 1's rule, and the reason a stale word is not in the
 * database. Counting it in SQL would be a third place that decides what
 * "verified" means, which is what `countsAsVerified` exists to prevent. The
 * cost is real and stated on the contract: this is a page somebody opens, not
 * something to poll.
 */

import type { Pool } from 'pg';
import {
  ConfirmationStore,
  PgCursorStore,
  PgLedger,
  RunStore,
  readAddressChangeWaitsFor,
  withTenant,
  type LedgerDriver,
  type PgDatabase,
} from '@openmig/ledger';
import { and, desc, eq, sql } from 'drizzle-orm';
import * as schema from '@openmig/ledger';
import {
  addressTableDigest,
  CHECKS_TAKEN_BACK_KEY,
  READ_BACK_NEXT_PART_WITHIN_MS,
  READ_BACK_PART_LIMIT_MS,
  budgetPauseToReason,
  confirmedCountsCsv,
  confirmedCountsOf,
  confirmedListCsv,
  confirmedListOf,
  readBackPartOf,
  unnamedRowsOf,
  type AddressChangeWaitsFor,
  type BudgetPause,
  type ConfirmationPassState,
  type ConfirmedListQueue,
  type ConfirmedRowView,
  type MappingId,
  type MappingLifecycle,
  type PauseReason,
  type TenantId,
} from '@openmig/shared';

/** What every read here needs: a driver, and which mapping of which tenant. */
export interface ConfirmedListScope {
  /** A pg `Pool` (managed) or a `LedgerDriver` (the appliance, PGlite included). */
  readonly source: Pool | LedgerDriver;
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  /**
   * Whether a read-back of it goes on all the same, asked only before one is
   * called cut off. The appliance's own register: nothing ends a part there, so
   * one very large file can take it past `READ_BACK_PART_LIMIT_MS`. And the
   * managed edition's queue, where a next part can wait longer than
   * `READ_BACK_NEXT_PART_WITHIN_MS`: behind three other organisations' parts,
   * or an operator's hold.
   */
  readonly goesOn?: () => boolean | Promise<boolean>;
}

/** One database page. The store's own keyset batch. */
const PAGE = 500;

/**
 * How many non-verified rows a JSON body carries before it says so.
 *
 * Bounded because the WORST case is the ordinary one: before any pass has run,
 * not a single row is verified, so an un-confirmed account of any size would
 * otherwise be serialised whole into one response. `truncated` says it happened
 * and the export carries the rest — never a quietly short list, which on this
 * document would read as an account with less in it than there is (§7c).
 */
export const CONFIRMED_ROWS_SHOWN = 1000;

/**
 * Walk every row of the mapping, one keyset page at a time.
 *
 * `visit` is called once per row in `id` order — the SAME order both consumers
 * see, which is why `rowsFor` sorts. A list and an export that ordered rows
 * differently would look like two different accounts to somebody reconciling
 * one against the other.
 *
 * **The cursor is checked to have advanced**, and that is not defensive
 * padding. A `rowsFor` that ignored `after` would hand back the same full page
 * for ever, and this loop's only exit is a short page: a request thread
 * spinning on a database, holding a connection per page, until something else
 * falls over. The store's own guard covers that; this is the second line,
 * because the failure here is a live outage rather than a wrong number, and its
 * check is exact rather than an arbitrary cap — ids strictly increase or the
 * read is not what it says it is.
 */
export async function walkConfirmedRows(
  scope: ConfirmedListScope,
  visit: (row: ConfirmedRowView) => void | Promise<void>,
  /**
   * What a copy that waits for an address change waits for, per data type,
   * read once for the walk (`addressWaitsForOf`; ADR-0055, workplan 0168 S3).
   * Given, every row is marked by the address table; absent, none is.
   */
  addressWaitsFor?: (domain: string) => AddressChangeWaitsFor,
): Promise<void> {
  let after: string | undefined;
  for (;;) {
    const page = await withTenant(scope.source, scope.tenantId, (db: PgDatabase) =>
      new ConfirmationStore(db).rowsFor({
        tenantId: scope.tenantId,
        mappingId: scope.mappingId,
        batch: PAGE,
        ...(after ? { after } : {}),
        ...(addressWaitsFor !== undefined ? { addressWaitsFor } : {}),
      }),
    );
    if (page.length === 0) return;
    const last = page[page.length - 1]!.itemId;
    if (after !== undefined && last <= after) {
      throw new Error(
        `confirmed list paging did not advance past ${after} — the keyset cursor is being ignored`,
      );
    }
    for (const row of page) {
      await visit({
        state: row.state,
        claim: row.claim,
        domain: row.domain,
        collection: row.collection,
        naturalKey: row.naturalKey,
        // Left OFF when there is none rather than sent as null: the view's
        // field is optional, and a screen asking `?? naturalKey` must see
        // undefined for the fall-back to fire.
        ...(row.displayName ? { displayName: row.displayName } : {}),
        confirmedAt: row.confirmedAt ? row.confirmedAt.toISOString() : null,
        ...(row.address ? { address: row.address } : {}),
        ...(row.waitsFor ? { waitsFor: row.waitsFor } : {}),
      });
    }
    after = last;
    if (page.length < PAGE) return;
  }
}

/**
 * The organisation's confirmed address table's digest now (ADR-0055; workplan
 * 0168 T5), or null for an empty table: what every row of the list is judged
 * against, read once per read of the list.
 */
export async function currentAddressDigest(scope: ConfirmedListScope): Promise<string | null> {
  const rows = await withTenant(scope.source, scope.tenantId, (db: PgDatabase) =>
    new PgLedger(db).listConfirmedAddressChanges(scope.tenantId),
  );
  return addressTableDigest(rows);
}

/**
 * What a copy that waits for an address change waits for, per data type of
 * this migration (`readAddressChangeWaitsFor`; workplan 0168 D5, S3): the next
 * pass, or the press past its cutover. Read once per read of the list.
 */
export async function addressWaitsForOf(scope: ConfirmedListScope): Promise<(domain: string) => AddressChangeWaitsFor> {
  return withTenant(scope.source, scope.tenantId, (db: PgDatabase) =>
    readAddressChangeWaitsFor(db, scope.tenantId, scope.mappingId),
  );
}

/**
 * Where the last confirmation pass got to, and why it stopped if it stopped
 * early.
 *
 * The run row is the pass's own (`kind: 'confirm'`), so this only reads. A
 * `succeeded` run carrying a `budgetPause` in its stats is NOT a failure —
 * 0090 T4's rule, that a scheduled stop is a stop and not an error — and it
 * becomes the sentence `budgetPauseToReason` already writes for the customer,
 * rather than a pile of bytes only an engineer can read. Nor is a run that
 * stopped because the access ended (`stopped`, workplan 0139 T7).
 *
 * A READ-BACK HAS SEVERAL ROWS (2026-12-23, `read-back.ts`), one a part, and
 * this answers for the read-back: since its own beginning, and going on while
 * the newest part continues in a next one. And a row may outlive its process.
 * One that says `running` and is older than a part may be, one that somebody
 * closed for a part that was killed, and one whose next part never came, all
 * say the same: the read-back was cut off. Not where whoever runs it says that
 * it goes on (`goesOn`): "press again" would stand beside a button that only
 * joins it.
 */
export async function latestConfirmationPass(
  scope: ConfirmedListScope,
  now: Date = new Date(),
): Promise<{ lastPass: ConfirmationPassState; pausedAt?: PauseReason }> {
  const rows = await withTenant(scope.source, scope.tenantId, (db: PgDatabase) =>
    db
      .select({
        status: schema.run.status,
        startedAt: schema.run.startedAt,
        finishedAt: schema.run.finishedAt,
        stats: schema.run.stats,
      })
      .from(schema.run)
      .where(
        and(
          eq(schema.run.tenantId, scope.tenantId),
          eq(schema.run.mappingId, scope.mappingId),
          eq(schema.run.kind, 'confirm'),
        ),
      )
      .orderBy(desc(schema.run.startedAt))
      .limit(1),
  );
  const row = rows[0];
  if (!row) return { lastPass: { state: 'never-run' } };

  // `startedAt` is nullable in the schema (a queued row has none yet). A run
  // with no start time has not started, which is what `never-run` says — and is
  // a truer answer than inventing `new Date()` for it (hard rule 9).
  if (!row.startedAt) return { lastPass: { state: 'never-run' } };
  const part = readBackPartOf(row.stats);
  const startedAt = part?.since ?? row.startedAt.toISOString();
  const finishedAt = (row.finishedAt ?? row.startedAt).toISOString();
  const going = { lastPass: { state: 'running', startedAt } } as const;
  const cutOff = async () =>
    (await scope.goesOn?.())
      ? going
      : ({ lastPass: { state: 'stopped', startedAt, finishedAt, because: 'cut-off' } } as const);
  if (row.status === 'queued' || row.status === 'running') {
    const age = now.getTime() - row.startedAt.getTime();
    return age > READ_BACK_PART_LIMIT_MS ? cutOff() : going;
  }
  if (part?.continues === true) {
    const waited = now.getTime() - Date.parse(finishedAt);
    return waited > READ_BACK_NEXT_PART_WITHIN_MS ? cutOff() : going;
  }
  const stats = (row.stats ?? {}) as { budgetPause?: unknown; stoppedBecause?: unknown; cutOff?: unknown };
  const pause = stats.budgetPause;
  const reason = isBudgetPause(pause) ? budgetPauseToReason(pause) : undefined;

  // Stopped because the access ended (workplan 0139 T7, the pass's rule 5):
  // `cancelled`, with the reason in its stats: the close, or the grant taken
  // back (2026-12-23). Not a failure, and it says so, to the members who can
  // still read this list. A `cancelled` row without such a reason is not this,
  // and stays `failed`.
  const because = STOPPED_BECAUSE.get(stats.stoppedBecause);
  if (row.status === 'cancelled' && because !== undefined) {
    return {
      lastPass: { state: 'stopped', startedAt, finishedAt, because },
      ...(reason ? { pausedAt: reason } : {}),
    };
  }
  // Its process was killed, and somebody closed the row for it: said apart from
  // a failure, which is a thing the read-back found.
  if (row.status === 'failed' && stats.cutOff !== undefined) return cutOff();
  if (row.status !== 'succeeded') {
    return { lastPass: { state: 'failed', startedAt, finishedAt } };
  }

  return {
    lastPass: { state: 'done', startedAt, finishedAt },
    ...(reason ? { pausedAt: reason } : {}),
  };
}

/** A run row's own word for why the pass stopped, as the list says it. */
const STOPPED_BECAUSE: ReadonlyMap<unknown, 'organisation-closed' | 'grant-withdrawn'> = new Map([
  ['organisation_closed', 'organisation-closed'],
  ['grant_withdrawn', 'grant-withdrawn'],
]);

/**
 * Is this jsonb value a `BudgetPause`?
 *
 * CHECKED, never cast — the same rule `isPauseReason` states for its own side
 * of the boundary. This is a column an older or newer build wrote, and a cast
 * would put `undefined` into a sentence a customer reads as the reason their
 * account is only part checked.
 */
function isBudgetPause(value: unknown): value is BudgetPause {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.provider === 'string' &&
    typeof v.ceilingBytes === 'number' &&
    typeof v.spentBytes === 'number' &&
    (v.windowResetsAt === null || typeof v.windowResetsAt === 'string')
  );
}

/**
 * One mapping's entry in the confirmed list.
 *
 * Counted over EVERY row, kept up to the bound, and neither number is computed
 * here: `confirmedListOf` is the shared shaper, so both editions carry the same
 * arithmetic. A count assembled at an edge is a second opinion about somebody's
 * data.
 */
export async function readConfirmedList(
  scope: ConfirmedListScope,
  lifecycle: MappingLifecycle,
  /** Count, and name nothing: the account is the person's own (ADR-0035 decision 5). */
  options: { readonly withoutNames?: boolean } = {},
): Promise<ConfirmedListQueue> {
  const addressDigest = await currentAddressDigest(scope);
  const counts = options.withoutNames === true ? confirmedCountsOf() : undefined;
  // None is kept, rather than emptied afterwards: no row is held that must not
  // be sent.
  const list = confirmedListOf<ConfirmedRowView>({ limit: counts ? 0 : CONFIRMED_ROWS_SHOWN, addressDigest });
  await walkConfirmedRows(
    scope,
    (row) => {
      list.add(row);
      counts?.add(row);
    },
    await addressWaitsForOf(scope),
  );
  const shaped = list.result();
  const namesWithheld = counts?.result();
  const pass = await latestConfirmationPass(scope);
  return {
    migrationStatus: lifecycle,
    verified: shaped.verified,
    total: shaped.total,
    rows: namesWithheld ? unnamedRowsOf(namesWithheld) : shaped.rows,
    // Every state counted, so the screen can account for the items the
    // headline does not claim — six thousand `yours` rows behind a headline of
    // nought is what the owner met on 2026-09-17. From the shaper, never
    // recomputed here: the arithmetic has one home.
    byState: shaped.byState,
    // The address table's part of the account, named by its digest (ADR-0055).
    ...(shaped.addressChanges ? { addressChanges: shaped.addressChanges } : {}),
    // Never both: *truncated* says that the export has the rest, and the export
    // of an account that is only counted has no row either.
    ...(namesWithheld ? { namesWithheld } : shaped.truncated ? { truncated: true } : {}),
    ...pass,
  };
}

/**
 * The full export — EVERY row, verified ones included — written out in chunks.
 *
 * The difference from the list is the point rather than a convenience. The
 * screen shows what is actionable; a person reconciling against the account
 * they are about to empty needs to search for one file and see the word
 * `verified` beside it, which the screen by design never shows them.
 *
 * `write` may return a promise, and this AWAITS it: on a real HTTP response
 * that is how backpressure is honoured, and ignoring it would pile a
 * family-sized account into memory unsent — the failure the paging exists to
 * avoid, with an extra step.
 */
export async function streamConfirmedListCsv(
  scope: ConfirmedListScope,
  write: (chunk: string) => void | Promise<void>,
): Promise<void> {
  // The header comes out of the same renderer as the rows, from an empty list,
  // so the columns and their order cannot drift from what fills them.
  await write(confirmedListCsv([]));
  let batch: ConfirmedRowView[] = [];
  const flush = async (): Promise<void> => {
    if (batch.length === 0) return;
    const chunk = stripCsvHeader(confirmedListCsv(batch));
    batch = [];
    await write(chunk);
  };
  await walkConfirmedRows(
    scope,
    async (row) => {
      batch.push(row);
      if (batch.length >= PAGE) await flush();
    },
    await addressWaitsForOf(scope),
  );
  await flush();
}

/**
 * The export of an account that is only counted (ADR-0035 decision 5): how many
 * items of each data type are in each state, and no row of them.
 */
export async function confirmedCountsExport(scope: ConfirmedListScope): Promise<string> {
  const counts = confirmedCountsOf();
  await walkConfirmedRows(scope, (row) => counts.add(row), await addressWaitsForOf(scope));
  return confirmedCountsCsv(counts.result());
}

/** Drop the BOM and header line a fresh render carries, for a continuation. */
function stripCsvHeader(csv: string): string {
  const firstBreak = csv.indexOf('\r\n');
  return firstBreak === -1 ? '' : csv.slice(firstBreak + 2);
}

/**
 * Is a confirmation pass already under way for this mapping?
 *
 * Both editions join rather than stack, for the same reason: a second pass over
 * the same account would pay for every byte twice to answer a question already
 * being answered.
 *
 * NEVER A ROW OLDER THAN A PART MAY BE (2026-12-23). A read-back that was
 * killed left its row `running`, and every press after it joined that row, so
 * the button did nothing any more. The queue ends a part's job within the
 * hour, and the job opens its row after it began, so an older row has nobody
 * working at it: the press that finds one closes it, and starts a read-back.
 */
export async function runningConfirmation(
  scope: ConfirmedListScope,
  now: Date = new Date(),
): Promise<{ runId: string } | undefined> {
  const rows = await withTenant(scope.source, scope.tenantId, async (db: PgDatabase) => {
    await new RunStore(db).closeCutOff({
      tenantId: scope.tenantId,
      mappingId: scope.mappingId,
      kind: 'confirm',
      startedBefore: new Date(now.getTime() - READ_BACK_PART_LIMIT_MS),
    });
    return db
      .select({ id: schema.run.id, startedAt: schema.run.startedAt })
      .from(schema.run)
      .where(
        and(
          eq(schema.run.tenantId, scope.tenantId),
          eq(schema.run.mappingId, scope.mappingId),
          eq(schema.run.kind, 'confirm'),
          eq(schema.run.status, 'running'),
        ),
      )
      .orderBy(desc(schema.run.startedAt))
      .limit(1);
  });
  const row = rows[0];
  return row ? { runId: row.id } : undefined;
}

/**
 * The id of the newest read-back when it is over: it read everything it was
 * about, or its access ended. A press may still find a job of it on the queue
 * (2026-12-23): its last part's own, in the moment before that settles, or a
 * next part it turned out not to need. Joining that one would read nothing.
 */
export async function readBackThatIsOver(scope: ConfirmedListScope): Promise<string | undefined> {
  const [row] = await withTenant(scope.source, scope.tenantId, (db: PgDatabase) =>
    db
      .select({ status: schema.run.status, stats: schema.run.stats })
      .from(schema.run)
      .where(
        and(
          eq(schema.run.tenantId, scope.tenantId),
          eq(schema.run.mappingId, scope.mappingId),
          eq(schema.run.kind, 'confirm'),
        ),
      )
      .orderBy(desc(schema.run.startedAt))
      .limit(1),
  );
  const part = readBackPartOf(row?.stats);
  const over = (row?.status === 'succeeded' || row?.status === 'cancelled') && part?.continues !== true;
  return over ? part?.id : undefined;
}

/**
 * Has a read-back of this migration finished? What *Confirmed* says it is done
 * by, on the list of steps before a switch (workplan 0189 T1, F22; the owner,
 * 2026-12-29). For the reads those pages poll, so it reads a few run rows and
 * walks no item, inside the caller's own tenant transaction.
 *
 * Any read-back, not the newest: one that was cut off later takes nothing back
 * from the list an earlier one filled. Finished is a row that succeeded, that
 * asked for no next part (`continues`), and that no spent budget stopped
 * half way. A run row goes after its retention, and the Confirmed page then
 * says too that nothing was read back (`latestConfirmationPass`).
 *
 * NOT ONE THAT BEGAN BEFORE THE MIGRATION STARTED OVER (workplan 0190, 2027-01-02).
 * What it read is removed since, or is to be. Its row stays, for the bill counts
 * it, so when that was stands with the cursors (`CHECKS_TAKEN_BACK_KEY`). A
 * read-back that was under way then is from before it too, also in a part that
 * began later: each part knows since when it reads.
 */
export async function hasBeenReadBack(db: PgDatabase, tenantId: TenantId, mappingId: MappingId): Promise<boolean> {
  const takenBack = await new PgCursorStore(db).get(tenantId, mappingId, CHECKS_TAKEN_BACK_KEY);
  const rows = await db
    .select({ startedAt: schema.run.startedAt, stats: schema.run.stats })
    .from(schema.run)
    .where(
      and(
        eq(schema.run.tenantId, tenantId),
        eq(schema.run.mappingId, mappingId),
        eq(schema.run.kind, 'confirm'),
        eq(schema.run.status, 'succeeded'),
        sql`${schema.run.stats} -> 'readBack' ->> 'continues' IS DISTINCT FROM 'true'`,
        sql`${schema.run.stats} ->> 'budgetPause' IS NULL`,
      ),
    )
    // Any will do where nothing was taken back. Else it is the newest that can be from after that.
    .orderBy(desc(schema.run.startedAt))
    .limit(takenBack === undefined ? 1 : 20);
  return rows.some(({ startedAt, stats }) => {
    if (takenBack === undefined) return true;
    const began = readBackPartOf(stats)?.since ?? startedAt?.toISOString();
    return began !== undefined && Date.parse(began) > Date.parse(takenBack.value);
  });
}

/** Re-exported so a caller needs one import for the whole read. */
export { ConfirmationStore, RunStore };
