// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * START WHEN GRANTED, PER PERSON (ADR-0035's amendment; the owner, 2026-10-03).
 *
 * The owner: *"Yes, but after the move was started in the first place. After
 * preflight the start needs to be given at least once, the grant may arrive
 * later."* Asked whether that holds per person or per migration: *"Per
 * person"*. And asked whether the move must be running or only have been
 * started: *"was ever started"*.
 *
 * So when a grant lands, each migration it was written to that has never run
 * starts by itself, as long as its person's move was ever started: another
 * migration of theirs was started, which the owner did once its count was in,
 * and it counts though it is paused or finished since. Before that first
 * Start, a grant only makes the counts appear, and the owner presses Start.
 * Two things stay as they are:
 *
 *  - a move nothing of which was ever started;
 *  - a migration that ran before and was paused: the owner's pause stands.
 *
 * ## One that runs already is asked for a pass at once (2026-12-23)
 *
 * It was left to its next pass, which reads the new grant. But a migration whose
 * person's sign-in has ended fails every pass, and the back-off widens the gap
 * between them to as much as a day (`failing-backoff.ts`): the person signed in
 * again on a new link, and nothing ran, while their page still said that the
 * connection had stopped. So each migration the grant was written to that runs
 * gets a press of *Sync now* (`carryOnWhenGranted`), as a Reconnect on the
 * Accounts page gives one (`carryOnAfterRotation` in `routes/connections.ts`,
 * 2026-11-15): through `pressSyncNow`, the button's own gates and its one
 * enqueue. Never one that is paused, finished or closed, nor while a hold is on.
 *
 * ## And what they failed on is answered (2026-12-30)
 *
 * The status rows of those migrations may still say that this account's sign-in
 * ended, which was about the password or the permission from before. A pass
 * that begins keeps the failure before it, so the person's link asked them
 * again for what they had just given, for as long as that pass ran: hours, for
 * a large mailbox. So the failure goes with the grant (`signedInAgain`), on the
 * side the grant is for, before a pass is asked for. A pass the new sign-in does
 * not help fails, and says so again.
 *
 * ## After the grant, never inside it
 *
 * Called once the grant's own transaction has committed, as the progress link
 * is minted: a start that could not happen must never undo a consent that
 * landed. It never throws; what fails is logged, and the owner can still press
 * Start.
 *
 * ## As *Start* does
 *
 * The close and the operator hold are asked first (`enqueueIfFree`), and a
 * closed organisation starts nothing: the migration stays a draft. Then,
 * per migration and in its own transaction, the row is locked, the question is
 * asked again, and the migration moves as *Start* moves it: `active`, its paths
 * with the month's peak (`movePathsWithMapping`), and the change recorded
 * `via: 'grant'` by the link (`GRANT_ACTOR`), in the same transaction. Its
 * first pass is enqueued after, as *Start* enqueues it; one that cannot be is
 * logged, and the tick picks the active migration up on its own cadence.
 *
 * ## While a hold is on, it moves and no pass starts (2026-12-23)
 *
 * *Start* refuses during a hold, and the person who pressed it presses again.
 * Here nobody does: nothing comes back to a draft its grant has already landed
 * on, so it stayed a draft for good, though the person's page said that it
 * starts by itself. So the migration becomes active, and nothing is enqueued.
 * The tick starts nothing while the hold is on, and an active migration that
 * never ran is due on its first run after.
 *
 * ## Past the agreed tier, it waits (workplan 0109 T6)
 *
 * A start that would hold more slots than the organisation's agreed tier runs
 * is refused (`PathsNeedAYes`), here as at *Start*, and nobody is on the page
 * to be asked. That migration stays a draft and the rest are started; the
 * owner sees it unstarted and is asked at *Start*.
 *
 * Its tick for files a format would refuse is not asked: the owner chose to
 * have the rest of a move start after one count (*"at least once"*). What it
 * could not copy shows in its queues, as for any pass.
 *
 * ## Both sides (workplan 0174 §4.2, T1)
 *
 * Since alpha.21 a link also gives a migration's DESTINATION a way in, and a
 * source can wait for a password as well as a sign-in. So a migration starts
 * when granted only when both of its sides have a way in
 * (`hasAWayInOnBothSides`, the rule Start holds it to): a grant that lands on
 * the source while the destination still waits starts nothing, and the
 * grant that lands second starts it. Asked inside the migration's own locked
 * transaction, with the rest.
 *
 * ## Said before it happens
 *
 * The person's page says it beside each migration that waits for their grant
 * (`awaitingTheirGrant`), by the same two questions: whether it ever ran, and
 * whether their move was ever started. *Start* on such a migration says it too
 * (`startsWhenGrantedFor`).
 */

import { and, desc, eq } from 'drizzle-orm';
import type { Pool } from 'pg';
import * as schema from '@openmig/ledger';
import {
  PgMigrationStatusStore,
  isStartingOver,
  readPathPhases,
  recordMappingStatusChange,
  type LedgerDriver,
  type PgDatabase,
} from '@openmig/ledger';
import { person, personLink, personMigration } from '@openmig/managed/schema-managed';
import { personLinkStillAsks } from '@openmig/managed';
import { log, loggableError, loggableWords, type MappingId, type TenantId } from '@openmig/shared';
import { withTenantDb } from '../../middleware/auth.ts';
import { enqueueIfFree } from '../../enqueue-unless-held.ts';
import type { Answerable } from '../../types/api.ts';
import { GRANT_ACTOR } from './grant-ending.ts';
import { resolveSyncJob } from './job-resolution.ts';
import { PathsNeedAYes, movePathsWithMapping } from './path-lifecycle-wiring.ts';
import {
  PASSWORD_TRIES_PER_LINK,
  readPersonGrantSubject,
  type GrantRole,
  type GrantWay,
} from './person-grant-subject.ts';
import { pressSyncNow } from './sync-now.ts';
import { hasAWayInOnBothSides } from './withdrawal-hold.ts';

// `hasAWayInOnBothSides` lives in `withdrawal-hold.ts`, which the endings
// that lift a withdrawal's hold import without importing this file.
export { hasAWayInOnBothSides } from './withdrawal-hold.ts';

/**
 * Whose move this migration is part of, when that move was ever started (the
 * owner, 2026-10-03: *"was ever started"*): another migration of the same
 * person is no draft, so it was started once, though it may be paused or
 * finished since. Undefined when the migration belongs to nobody, or nothing
 * else of theirs was ever started. Read inside the caller's tenant
 * transaction.
 */
export async function personWhoseMoveStarted(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
): Promise<{ readonly personId: string } | undefined> {
  const [mine] = await db
    .select({ personId: personMigration.personId })
    .from(personMigration)
    .where(and(eq(personMigration.mappingId, mappingId), eq(personMigration.tenantId, tenantId)));
  if (!mine) return undefined;
  const theirs = await db
    .select({ id: schema.mailboxMapping.id, status: schema.mailboxMapping.status })
    .from(personMigration)
    .innerJoin(
      schema.mailboxMapping,
      and(
        eq(schema.mailboxMapping.id, personMigration.mappingId),
        eq(schema.mailboxMapping.tenantId, personMigration.tenantId),
      ),
    )
    .where(and(eq(personMigration.personId, mine.personId), eq(personMigration.tenantId, tenantId)));
  for (const other of theirs) {
    if (other.id === mappingId) continue;
    if (!(await isADraft(db, tenantId, other.id, other.status))) return { personId: mine.personId };
  }
  return undefined;
}

/**
 * Whether a migration has never run: `paused`, with no path row. A draft's
 * paths are `ready`, free and absent (`a-path-for-every-migration.ts`); the
 * first *Start* writes them, and they stay through every pause after.
 */
async function isADraft(db: PgDatabase, tenantId: string, mappingId: string, status: string): Promise<boolean> {
  if (status !== 'paused') return false;
  const paths = await db
    .select({ domain: schema.pathLifecycle.domain })
    .from(schema.pathLifecycle)
    .where(and(eq(schema.pathLifecycle.mappingId, mappingId), eq(schema.pathLifecycle.tenantId, tenantId)))
    .limit(1);
  return paths.length === 0;
}

/**
 * Whether this migration would start by itself once its grant lands: it has
 * never run, and its person's move was ever started. Answers that person's name, for
 * *Start* to say so instead of only that it waits; undefined otherwise.
 */
export async function startsWhenGrantedFor(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
  status: string,
): Promise<string | undefined> {
  if (!(await isADraft(db, tenantId, mappingId, status))) return undefined;
  const started = await personWhoseMoveStarted(db, tenantId, mappingId);
  if (!started) return undefined;
  const [named] = await db
    .select({ displayName: person.displayName })
    .from(person)
    .where(and(eq(person.id, started.personId), eq(person.tenantId, tenantId)));
  return named?.displayName;
}

/**
 * What their grant does to a migration of a person's that waits for it, once
 * it lands:
 *
 *  - `starts_by_itself`: it never ran, and their move was started, so it starts
 *    (`startWhenGranted`);
 *  - `review_and_start`: it never ran, and nothing of theirs was ever started, so the
 *    owner reviews and starts it once its count is in;
 *  - `ran_before`: it ran, and has lost its way in since (the person took
 *    their grant back), so the grant gives it back.
 */
export type OnceGranted = 'starts_by_itself' | 'review_and_start' | 'ran_before';

/**
 * One account a migration waits for (workplan 0174 §4.6): its role, the
 * account as the owner named it, and, for a password the person types, the
 * refused tries on their live grant link. Never the server's words for a
 * refusal: the account is theirs (ADR-0035 decision 5), the count only.
 */
export interface WaitingAccount {
  readonly role: GrantRole;
  readonly way: GrantWay;
  readonly account: string;
  /** A password card, read on the person's live grant link: refused tries, tries left, locked. */
  readonly tries?: { readonly refused: number; readonly left: number; readonly locked: boolean };
}

/** A migration of a person's that waits for their grant, and what the grant does to it. */
export interface AwaitingTheirGrant {
  readonly mappingId: string;
  readonly then: OnceGranted;
  /** The accounts it waits for, sources first (0174 §4.6). */
  readonly waitsFor: readonly WaitingAccount[];
}

/**
 * The person's link that still asks, newest first: the one whose tries the
 * owner's page counts. A grant link, or the one link before its ask date
 * (workplan 0176 T4). Null when none does (spent, revoked, expired, past its
 * ask date, or never made): a new link starts at zero (0174 §5.5).
 */
async function liveGrantLinkOf(db: PgDatabase, tenantId: string, personId: string): Promise<string | null> {
  const [row] = await db
    .select({ id: personLink.id })
    .from(personLink)
    .where(
      and(
        eq(personLink.tenantId, tenantId),
        eq(personLink.personId, personId),
        personLinkStillAsks(new Date()),
      ),
    )
    .orderBy(desc(personLink.createdAt))
    .limit(1);
  return row?.id ?? null;
}

/**
 * Which of a person's migrations wait for their grant, each with what the
 * grant does when it lands, for their page. These are the migrations their
 * link asks for that have no way in, read as the grant page reads them
 * (`readPersonGrantSubject`), and judged by the rule `startWhenGranted`
 * applies. Left out: an account their link cannot ask (two Google
 * applications), as the grant page leaves it out, and a finished migration,
 * which waits for nothing. Read inside the caller's tenant transaction.
 */
export async function awaitingTheirGrant(
  db: PgDatabase,
  tenantId: string,
  personId: string,
): Promise<readonly AwaitingTheirGrant[]> {
  const linkId = await liveGrantLinkOf(db, tenantId, personId);
  const subject = await readPersonGrantSubject(db, tenantId, personId, process.env, linkId === null ? {} : { linkId });
  if (!subject) return [];
  // Which accounts each migration waits for, sources first, as the subject orders them.
  const waiting = new Map<string, WaitingAccount[]>();
  for (const account of subject.accounts) {
    if (!account.ask.ok) continue;
    const tries =
      account.way === 'password' && account.tries !== undefined
        ? {
            refused: PASSWORD_TRIES_PER_LINK - account.tries.left,
            left: account.tries.left,
            locked: account.tries.locked,
          }
        : undefined;
    for (const { mappingId, granted } of account.migrations) {
      if (granted) continue;
      const list = waiting.get(mappingId) ?? [];
      list.push({ role: account.role, way: account.way, account: account.account, ...(tries ? { tries } : {}) });
      waiting.set(mappingId, list);
    }
  }
  const out: AwaitingTheirGrant[] = [];
  // Each migration once, though both of its sides may wait (workplan 0174).
  const seen = new Set<string>();
  for (const account of subject.accounts) {
    if (!account.ask.ok) continue;
    for (const { mappingId, granted } of account.migrations) {
      if (granted || seen.has(mappingId)) continue;
      seen.add(mappingId);
      const [row] = await db
        .select({ status: schema.mailboxMapping.status })
        .from(schema.mailboxMapping)
        .where(and(eq(schema.mailboxMapping.id, mappingId), eq(schema.mailboxMapping.tenantId, tenantId)));
      if (!row || row.status === 'done') continue;
      const then: OnceGranted = !(await isADraft(db, tenantId, mappingId, row.status))
        ? 'ran_before'
        : (await personWhoseMoveStarted(db, tenantId, mappingId))
          ? 'starts_by_itself'
          : 'review_and_start';
      out.push({ mappingId, then, waitsFor: waiting.get(mappingId) ?? [] });
    }
  }
  return out;
}

/**
 * A sign-in was stored on this side of these migrations: a failure that said it
 * had ended is about the one before. First, before any pass is asked for, so
 * it can never take away what that pass finds. Never throws, like the rest: the
 * old line then stands until a pass ends well.
 */
async function answerTheFailure(
  source: Pool | LedgerDriver,
  input: { readonly tenantId: string; readonly mappingIds: readonly string[]; readonly side: GrantRole },
): Promise<void> {
  try {
    await withTenantDb(input.tenantId, source, (db) =>
      new PgMigrationStatusStore(db).signedInAgain(
        input.tenantId as TenantId,
        input.mappingIds as readonly MappingId[],
        input.side,
      ),
    );
  } catch (error) {
    log.error('[api] a grant landed, and the failure that asked for it could not be cleared:', loggableError(error));
  }
}

/**
 * Start each of these migrations that has never run, when its person's move was
 * ever started, and ask for a pass of each that runs already; the grant has just
 * landed on them, for the account on `side`. Answers the ones it started. Never
 * throws: see the header.
 */
export async function startWhenGranted(
  source: Pool | LedgerDriver,
  input: { readonly tenantId: string; readonly mappingIds: readonly string[]; readonly side: GrantRole },
): Promise<readonly string[]> {
  const { tenantId } = input;
  if (input.mappingIds.length === 0) return [];
  await answerTheFailure(source, input);
  try {
    const free = await enqueueIfFree(tenantId, source);
    if ('stopped' in free && free.stopped === 'closed') {
      log.info('[api] a grant landed while the organisation was closed: nothing starts by itself');
      return [];
    }

    const started: string[] = [];
    for (const mappingId of input.mappingIds) {
      const moved = await withTenantDb(tenantId, source, async (db) => {
        const [row] = await db
          .select({ status: schema.mailboxMapping.status })
          .from(schema.mailboxMapping)
          .where(and(eq(schema.mailboxMapping.id, mappingId), eq(schema.mailboxMapping.tenantId, tenantId)))
          .for('update');
        if (!row || !(await isADraft(db, tenantId, mappingId, row.status))) return false;
        // One that starts over is no draft yet: its copies are still being removed (workplan 0190 T6).
        if (await isStartingOver(db, tenantId, mappingId)) return false;
        if (!(await personWhoseMoveStarted(db, tenantId, mappingId))) return false;
        // The other side may still wait for its own grant (0174): the one that lands last starts it.
        if (!(await hasAWayInOnBothSides(db, tenantId, mappingId))) return false;

        await db
          .update(schema.mailboxMapping)
          .set({ status: 'active', updatedAt: new Date() })
          .where(and(eq(schema.mailboxMapping.id, mappingId), eq(schema.mailboxMapping.tenantId, tenantId)));
        await recordMappingStatusChange(db, tenantId, {
          mappingId,
          from: row.status,
          to: 'active',
          actor: GRANT_ACTOR,
          via: 'grant',
        });
        await movePathsWithMapping(db, tenantId, mappingId, { from: row.status, to: 'active' });
        return true;
      }).catch((error: unknown) => {
        // Past the agreed tier: this one waits, rolled back, and the rest go on.
        if (!(error instanceof PathsNeedAYes)) throw error;
        log.info(`[api] mapping ${mappingId} did not start when granted: ${loggableWords(error)}`);
        return false;
      });
      if (moved) started.push(mappingId);
    }
    if ('stopped' in free) {
      log.info(`[api] a grant landed while a hold was on: ${started.length} migration(s) start once it is lifted`);
      return started;
    }

    for (const mappingId of started) {
      // As *Start*: no `domains`, so the pass reads the migration's own scope.
      const { taskId, payload } = resolveSyncJob(tenantId, mappingId, {});
      try {
        await free.enqueue(taskId, payload, {
          tags: [`tenant:${tenantId}`, `mapping:${mappingId}`],
          concurrencyKey: mappingId,
        });
      } catch (error) {
        log.error(`[api] mapping ${mappingId} started when granted, and its first pass could not be enqueued:`, error);
      }
    }
    await carryOnWhenGranted(source, {
      tenantId,
      mappingIds: input.mappingIds.filter((mappingId) => !started.includes(mappingId)),
    });
    return started;
  } catch (error) {
    log.error('[api] starting the migrations a grant landed on failed:', error);
    return [];
  }
}

/**
 * Ask for a pass of each of these migrations that runs, by *Sync now*'s own
 * press, and leave the rest alone: a grant they were failing without has just
 * been stored (see the header). Whether one runs is asked as the pass itself
 * asks it (`readPathPhases`, its `anyRuns`), because the button's gates let a
 * finished migration through. What a gate refuses waits for the tick, and is
 * logged by its code. Never throws, and one press that fails stops no other.
 */
async function carryOnWhenGranted(
  source: Pool | LedgerDriver,
  input: { readonly tenantId: string; readonly mappingIds: readonly string[] },
): Promise<void> {
  const { tenantId } = input;
  for (const mappingId of input.mappingIds) {
    try {
      const phases = await withTenantDb(tenantId, source, (db) => readPathPhases(db, tenantId, mappingId));
      if (!phases?.anyRuns) continue;
      // What a gate wrote, kept instead of sent: nobody is answered here.
      let refusal: unknown;
      const kept: Answerable = {
        status: () => ({
          json: (body) => {
            refusal = body;
            return undefined;
          },
        }),
      };
      if (await pressSyncNow(kept, tenantId, mappingId, {}, source)) continue;
      const { error: code } = refusal as { error?: string };
      log.info(`[api] a grant landed on mapping ${mappingId}, and its pass waits for the tick: ${code}`);
    } catch (error) {
      log.error(
        `[api] a grant landed on mapping ${mappingId}, and a pass could not be asked for:`,
        loggableError(error),
      );
    }
  }
}

/**
 * The same for a grant the OWNER stored on a destination, with *Connect Cirrux
 * Drive* on the Accounts page: each running migration that writes into that
 * account. The page says there that the files carry on from where they stopped.
 */
export async function carryOnIntoAccount(
  source: Pool | LedgerDriver,
  input: { readonly tenantId: string; readonly connectionId: string },
): Promise<void> {
  const { tenantId, connectionId } = input;
  let into: ReadonlyArray<{ readonly id: string }>;
  try {
    into = await withTenantDb(tenantId, source, (db) =>
      db
        .select({ id: schema.mailboxMapping.id })
        .from(schema.mailboxMapping)
        .innerJoin(schema.mailbox, eq(schema.mailbox.id, schema.mailboxMapping.targetMailboxId))
        .where(and(eq(schema.mailbox.connectionId, connectionId), eq(schema.mailboxMapping.tenantId, tenantId))),
    );
  } catch (error) {
    log.error(`[api] a grant is stored on ${connectionId}, and what runs into it could not be read:`, loggableError(error));
    return;
  }
  const mappingIds = into.map((m) => m.id);
  await answerTheFailure(source, { tenantId, mappingIds, side: 'target' });
  await carryOnWhenGranted(source, { tenantId, mappingIds });
}
