// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The scan that makes the list of who writes to a mailbox (workplan 0188 T4;
 * ADR-0056, managed edition).
 *
 * Reads the header lines of one source mailbox, and nothing else of its
 * messages, into the list a person said yes to. Enqueued on demand from the
 * API (POST /api/correspondents/{mappingId}/scan), by a person's press and
 * never by a pass. The engine is `scanCorrespondents`
 * (`@openmig/orchestration`), which the appliance runs too.
 *
 * A MIGRATION'S LIST, OR AN ACCOUNT'S (workplan 0188 §12). A list hangs on a
 * migration, or on an account that is in no migration of mail
 * (POST /api/correspondents/accounts/{accountId}/scan). The payload names
 * exactly one of the two, and the list is read and written by that id: its
 * anchor. What differs is how the mailbox is opened and what the yes stands
 * on, and only that (`subjectOf`): a migration's mailbox is opened as a pass
 * opens it, and is its person's; an account's is opened from the account's
 * own row, and its yes is the member's own word, so what is asked again is
 * that the account is still one a list may be read from.
 *
 * As `app_user`, on the tenant pool `openTaskPools` builds from
 * `APP_DATABASE_URL`, so row security binds every read and write as well as
 * each query's own tenant filter (docs/rls-guide.md, "Where row security holds
 * today"). Its payload carries ids only (ADR-0004); no sender's name, no
 * folder's name and no provider's words reach its record or a log line.
 *
 * IT ASKS AGAIN, ITSELF, WHAT ITS DOOR ASKED. The door's answers are minutes
 * old by the time this runs, on a queue that serves one scan at a time across
 * every organisation:
 *
 * - that the list is switched on here;
 * - that a yes is on record, and that a scan was asked for under it
 *   (`beginScan` reads only a row marked for one, so a job left over from a
 *   list that was deleted reads nothing under the next yes);
 * - that the mailbox is still its yes's person's, and that its mail is still
 *   copied (`basisStands`): a reading in parts can go on for hours, and a
 *   migration can be given to another person meanwhile, whose mailbox it
 *   then is. Asked before it reads anything and before every part, with
 *   whether access ended;
 * - that no operator's hold is open, on the organisation or on everything.
 *   Under a hold it reads nothing and puts itself back for five minutes
 *   later, as a part of a read-back does (`run-confirmation.ts`). While it
 *   reads it asks before every part.
 *
 * IT GOES ON BY ITSELF. It stops taking work fifty minutes into its hour, as
 * a pass does (`PASS_SOFT_DEADLINE_MS`), says on the row how far it came
 * (hard rule 9), and puts its own next part on its queue: one reading of a
 * large mailbox is as many parts as it needs, and nobody has to press again.
 * The door's pace (Free: one scan a day) counts finished readings, not parts.
 *
 * WHAT IS TRIED AGAIN. A stop that is an answer (this kind of source cannot
 * be read this way; access is not there) fails the run once and is not tried
 * again: the next attempt would be told the same. A provider's other refusals
 * and our own faults are tried again as every job's are, and the next attempt
 * goes on from the folders' cursors: it first opens again a row its own
 * earlier attempt stopped, whichever of the stops that go on it was. A fault
 * before anything was read (the hold could not be asked after) is said on the
 * row too, so a job whose attempts are all spent leaves no row that waits for
 * nobody.
 *
 * Trigger: manual (API-initiated), and its own earlier part.
 */

// The rule for a host a tenant gives us, on before this run connects anywhere (0136 T1).
import './refuse-internal-addresses.ts';
import { z } from 'zod';
import { RunNotRetried, leavesAReference } from './what-a-run-leaves.ts';
import type { RunContext } from './run-context.ts';
import {
  accessEndedNow,
  endScanLeftOpen,
  organisationIsOpen,
  readCorrespondentList,
  requeueStoppedScan,
  waitUnderAHold,
  withTenant,
} from '@openmig/ledger';
import { memberOfMigrationsPerson, readOpenPause, readOrganisationHold, testMarkerOfOrganisation } from '@openmig/managed';
import { buildDomainDepsFromMapping, buildMailSourceForAccount } from '@openmig/orchestration/build-deps-from-mapping';
import { readCorrespondentAccount } from '@openmig/orchestration/correspondent-account';
import { readCorrespondentMailbox } from '@openmig/orchestration/correspondent-mailbox';
import {
  ledgerScanStore,
  scanCorrespondents,
  stopIsAnAnswer,
  stoppedBecauseOf,
} from '@openmig/orchestration/correspondent-scan';
import {
  PASS_SOFT_DEADLINE_MS,
  log,
  whoWritesAvailability,
  whoWritesFromAccountsAvailability,
  type CorrespondentListOf,
} from '@openmig/shared';
import { openTaskPools } from './task-pools.ts';

/**
 * Ids only (ADR-0004): the organisation, and what the list hangs on. Exactly
 * one of a migration and an account, never both and never neither.
 */
export const CorrespondentScanJobSchema = z.object({
  tenantId: z.string().uuid(),
  mappingId: z.string().uuid().optional(),
  accountId: z.string().uuid().optional(),
}).refine((job) => (job.mappingId === undefined) !== (job.accountId === undefined), {
  message: 'a scan names a migration or an account, exactly one',
});

export type CorrespondentScanJobPayload = z.infer<typeof CorrespondentScanJobSchema>;

/** How long after a hold was found open a scan asks again: as a read-back's part. */
export const HELD_AGAIN_SECONDS = 5 * 60;

/** A hold is asked after at most this often while a scan reads: a part can take less than a second. */
const HOLD_ASKED_EVERY_MS = 30_000;

/** How long the queue hands back the next part a job asked for before, instead of a second one. */
const ONE_NEXT_PART_WITHIN_SECONDS = 24 * 60 * 60;

// Its pools, from the one module that builds a per-tenant task's (0138 T1).
const { tenant: pool } = openTaskPools();

// One scan per mailbox at a time: the queue is `singleton`, serialised by the
// key the API sets (`correspondents:` and the migration's or the account's
// id), and the row's own state refuses a second press before that
// (`markScanQueued`).

/**
 * This task's run, as the pg-boss worker serves it (ADR-0054), with the
 * context `run-context.ts` describes.
 */
export const runCorrespondentScanRun = leavesAReference(
  'run-correspondent-scan',
  async (payload: unknown, context: RunContext) => {
    const typed = payload as CorrespondentScanJobPayload;
    if (!typed.tenantId) {
      throw new Error('tenantId is required in job payload');
    }
    const { tenantId } = typed;
    // What the list hangs on, and its key: a migration, or an account in no migration of mail.
    const of: CorrespondentListOf = typed.accountId !== undefined ? 'account' : 'migration';
    const anchorId = typed.accountId ?? typed.mappingId;
    if (anchorId === undefined || (typed.accountId !== undefined && typed.mappingId !== undefined)) {
      throw new RunNotRetried('a scan names a migration or an account, exactly one');
    }
    /** The job's own names for what it reads: its payload, and what a log line says of it. */
    const named = of === 'account' ? { tenantId, accountId: anchorId } : { tenantId, mappingId: anchorId };
    const subject = subjectOf(of, tenantId, anchorId);
    // From when the job began, which is what the queue's hour is counted from.
    const startedAt = Date.now();

    /** The next part of the same reading, on this mailbox's own lane: it starts once this job has ended. */
    const nextPart = (startAfterSeconds?: number) =>
      context.runner.enqueue(
        'run-correspondent-scan',
        named,
        {
          serializeBy: `correspondents:${anchorId}`,
          tags: [`tenant:${tenantId}`, `${of === 'account' ? 'account' : 'mapping'}:${anchorId}`],
          ...(startAfterSeconds !== undefined ? { startAfterSeconds } : {}),
          // One next part a job, however many of its attempts ask.
          ...(context.runId !== undefined
            ? { idempotency: { key: `after:${context.runId}`, ttlSeconds: ONE_NEXT_PART_WITHIN_SECONDS } }
            : {}),
        },
      );

    // Switched off where the reading runs: said on the row of a scan that
    // waits (and on no finished list's), and failed once.
    // A list from an account has a switch of its own, which the worker asks as the door did.
    if (!(of === 'account' ? whoWritesFromAccountsAvailability(process.env) : whoWritesAvailability(process.env))) {
      await withTenant(pool, tenantId, (db) =>
        endScanLeftOpen(db, tenantId, anchorId, new Date(), 'switched_off'),
      );
      throw new RunNotRetried('the list of who writes is not switched on for the worker');
    }

    // A read that fails is not "no hold" (hard rule 9): it fails the job, which is tried again.
    const heldNow = () =>
      withTenant(pool, tenantId, async (db) => {
        // The organisation's own first, as the doors say it (`enqueueUnlessHeld`).
        if (await readOrganisationHold(db, tenantId)) return 'organisation_held' as const;
        return (await readOpenPause(db)) ? ('platform_held' as const) : null;
      });

    // Before anything is read: what a later attempt goes on from, the hold,
    // and the yes with what it stands on. A fault here is said on the row
    // before it fails the job, as the door says a queue it could not reach:
    // the next attempt opens the row again, and a job whose attempts are all
    // spent leaves no row waiting for a reading nobody will do.
    let before:
      | { readonly go: false; readonly answer: Record<string, unknown> }
      | { readonly go: true; readonly yesBy: string; readonly ownKeys: ReadonlyArray<string> };
    try {
      // A later attempt of a job whose earlier one stopped reads on: the
      // same reading, from the folders' cursors. Whichever stop it was of
      // those that go on: a refusal or a fault of ours, or a part that ended
      // (its time, a hold) and could not put its next one back.
      if ((context.attempt ?? 1) > 1) {
        await withTenant(pool, tenantId, (db) =>
          requeueStoppedScan(db, tenantId, anchorId, new Date(), ['source_refused', 'failed', 'time', 'held']),
        );
      }

      const held = await heldNow();
      if (held !== null) {
        // The row says the scan waits, and is kept from reading as a run
        // that died. No row that waits (the yes was taken back): nothing is
        // put back.
        const waits = await withTenant(pool, tenantId, (db) => waitUnderAHold(db, tenantId, anchorId, new Date()));
        if (waits) await nextPart(HELD_AGAIN_SECONDS);
        log.info('[who-writes] an operator hold is open, so a scan reads nothing', {
          ...named,
          held,
          asksAgainInMinutes: waits ? HELD_AGAIN_SECONDS / 60 : null,
        });
        before = { go: false, answer: { started: false, reason: held } };
      } else {
        // No yes, no reading: nothing is built and no source is opened.
        const { list, basis } = await withTenant(pool, tenantId, async (db) => {
          const row = await readCorrespondentList(db, tenantId, anchorId);
          // A row of the other kind under this key is no list of this job's.
          const list = row !== null && row.of === of ? row : null;
          return { list, basis: list === null ? ('gone' as const) : await subject.basis(db, list.consentedBy) };
        });
        if (list === null || basis === 'gone') {
          log.info('[who-writes] a scan found no yes on record and read nothing', named);
          before = { go: false, answer: { ended: 'no_yes' } };
        } else if (list.scanState !== 'queued' && list.scanState !== 'reading') {
          // Nobody asked for a scan of this list: a job from before the list
          // was deleted and a yes given again, or one whose reading already ended.
          log.info('[who-writes] a scan found no reading asked for and read nothing', named);
          before = { go: false, answer: { ended: 'not_asked_for' } };
        } else if (basis === null) {
          // The mailbox is not its yes's person's any more, or its mail is
          // not copied any more; or the account is no longer one a list may
          // be read from: what the door asked no longer holds, so nothing
          // more is read under that yes.
          await withTenant(pool, tenantId, (db) =>
            endScanLeftOpen(db, tenantId, anchorId, new Date(), 'access_ended'),
          );
          log.info('[who-writes] a scan found its mailbox no longer its yes\'s person\'s, and read nothing', {
            ...named,
          });
          before = { go: false, answer: { ended: 'stopped', because: 'access_ended', foldersRead: 0, messagesRead: 0 } };
        } else {
          before = { go: true, yesBy: list.consentedBy, ownKeys: basis.ownKeys };
        }
      }
    } catch (error) {
      // Best effort: where our database is what failed, this fails too, and
      // the row keeps waiting for the next attempt.
      await withTenant(pool, tenantId, (db) => endScanLeftOpen(db, tenantId, anchorId, new Date(), 'failed')).catch(
        () => undefined,
      );
      throw error;
    }
    if (!before.go) return before.answer;
    const { yesBy, ownKeys } = before;

    /** Does what the yes stands on still hold? Asked afresh, before every part (`subjectOf`). */
    const basisStands = () =>
      withTenant(pool, tenantId, async (db) => {
        const basis = await subject.basis(db, yesBy);
        return basis !== null && basis !== 'gone';
      });

    log.info('[who-writes] a scan starts', { ...named, attempt: context.attempt ?? 1 });
    // A migration's mail source as a pass builds it: the marker of a test
    // organisation and Gmail's folder view are on it from there. An
    // account's, from its own row (`buildMailSourceForAccount`).
    const build = () => subject.build();
    let deps: Awaited<ReturnType<typeof build>>;
    try {
      deps = await build();
    } catch (error) {
      // The source could not be built (a grant taken back, a closed
      // organisation, a credential refused): the row says a scan stopped and
      // why, and the run fails as what it was.
      const because = stoppedBecauseOf(error);
      await withTenant(pool, tenantId, (db) => endScanLeftOpen(db, tenantId, anchorId, new Date(), because));
      throw notTriedAgainWhenAnAnswer(error);
    }
    try {
      let heldAskedAt = startedAt;
      const outcome = await scanCorrespondents({
        source: deps.source,
        store: ledgerScanStore(pool, tenantId, anchorId),
        ownAddress: ownKeys,
        deadline: new Date(startedAt + PASS_SOFT_DEADLINE_MS),
        accessEnded: async () => (await subject.accessEnded()) || !(await basisStands()),
        held: async () => {
          if (Date.now() - heldAskedAt < HOLD_ASKED_EVERY_MS) return false;
          heldAskedAt = Date.now();
          return (await heldNow()) !== null;
        },
      });
      // Its time was up, or a hold was opened while it read: the same reading
      // goes on in a next part, and the row says it waits for it.
      if (outcome.ended === 'stopped' && (outcome.because === 'time' || outcome.because === 'held')) {
        const waits = await withTenant(pool, tenantId, (db) =>
          requeueStoppedScan(db, tenantId, anchorId, new Date(), [outcome.because]),
        );
        if (waits) await nextPart(outcome.because === 'held' ? HELD_AGAIN_SECONDS : undefined);
      }
      log.info('[who-writes] a scan ended', { ...named, ended: outcome.ended });
      return outcome;
    } catch (error) {
      // The engine said on the row why it stopped, before it threw.
      throw notTriedAgainWhenAnAnswer(error);
    } finally {
      await deps.close();
    }
  },
);

/** What a reading reads with, and what its yes stands on: the two things that differ by what the list hangs on. */
interface Subject {
  /**
   * What the yes stands on, read afresh inside the caller's transaction:
   * `gone` where the migration or the account is no longer there, null where
   * it is there and the yes no longer stands, or the mailbox's own addresses.
   */
  readonly basis: (
    db: Parameters<Parameters<typeof withTenant>[2]>[0],
    yesBy: string,
  ) => Promise<{ readonly ownKeys: ReadonlyArray<string> } | null | 'gone'>;
  /** The mailbox's mail source, and how to let go of it. */
  readonly build: () => Promise<{
    readonly source: Parameters<typeof scanCorrespondents>[0]['source'];
    readonly close: () => Promise<void>;
  }>;
  /** Did access end since: the organisation closed, or, for a migration, its grant was taken back. */
  readonly accessEnded: () => Promise<boolean>;
}

/**
 * A MIGRATION'S LIST OR AN ACCOUNT'S (workplan 0188 §12): how the mailbox is
 * opened, and what is asked again before every part.
 *
 *  - A migration: opened as a pass opens it, which carries a test migration's
 *    marker; the yes stands while the migration is with the person whose
 *    member gave it, and its mail is still copied.
 *  - An account in no migration: opened from the account's own row. Its yes
 *    is the member's own word that the mailbox is theirs, which no row can be
 *    asked after; what is asked again is that the account is still one a
 *    list may be read from: one mail is copied from, that carries mail and
 *    holds its own sign-in, in no test organisation. That it was put into a
 *    migration meanwhile does not stop a reading that began: the list moves
 *    into that migration afterwards, and what was read goes with it.
 */
function subjectOf(of: CorrespondentListOf, tenantId: string, id: string): Subject {
  if (of === 'account') {
    return {
      basis: async (db) => {
        const account = await readCorrespondentAccount(db, tenantId, id, {
          testOrganisation: (await testMarkerOfOrganisation(db, tenantId)) !== undefined,
        });
        if (account === null) return 'gone';
        const stands = account.isSource && account.carriesMail && account.holdsItsSignIn && !account.testOrganisation;
        return stands ? { ownKeys: account.ownKeys } : null;
      },
      build: () => buildMailSourceForAccount(pool, tenantId, id),
      accessEnded: async () => !(await withTenant(pool, tenantId, (db) => organisationIsOpen(db, tenantId))),
    };
  }
  const ended = accessEndedNow(pool, tenantId, id);
  return {
    basis: async (db, yesBy) => {
      const mailbox = await readCorrespondentMailbox(db, tenantId, id);
      if (mailbox === null) return 'gone';
      const member = await memberOfMigrationsPerson(db, tenantId, id);
      return member === yesBy && mailbox.copiesMail ? { ownKeys: mailbox.ownKeys } : null;
    },
    build: () => buildDomainDepsFromMapping(pool, tenantId, id, 'mail'),
    accessEnded: async () => (await ended()) !== null,
  };
}

/**
 * What a scan fails with: an answer that the next attempt would get again
 * fails the run once, as a verdict; anything else as what it was, which the
 * queue tries again.
 */
function notTriedAgainWhenAnAnswer(error: unknown): unknown {
  const because = stoppedBecauseOf(error);
  if (!stopIsAnAnswer(because)) return error;
  return new RunNotRetried(`a scan for the list of who writes stopped on an answer (${because})`, { cause: error });
}
