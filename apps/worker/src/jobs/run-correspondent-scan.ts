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
  readCorrespondentList,
  requeueStoppedScan,
  waitUnderAHold,
  withTenant,
} from '@openmig/ledger';
import { memberOfMigrationsPerson, readOpenPause, readOrganisationHold } from '@openmig/managed';
import { buildDomainDepsFromMapping } from '@openmig/orchestration/build-deps-from-mapping';
import { readCorrespondentMailbox } from '@openmig/orchestration/correspondent-mailbox';
import {
  ledgerScanStore,
  scanCorrespondents,
  stopIsAnAnswer,
  stoppedBecauseOf,
} from '@openmig/orchestration/correspondent-scan';
import { PASS_SOFT_DEADLINE_MS, log, whoWritesAvailability } from '@openmig/shared';
import { openTaskPools } from './task-pools.ts';

export const CorrespondentScanJobSchema = z.object({
  tenantId: z.string().uuid(),
  mappingId: z.string().uuid(),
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
// key the API sets (`correspondents:<mappingId>`), and the row's own state
// refuses a second press before that (`markScanQueued`).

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
    const { tenantId, mappingId } = typed;
    // From when the job began, which is what the queue's hour is counted from.
    const startedAt = Date.now();

    /** The next part of the same reading, on this mailbox's own lane: it starts once this job has ended. */
    const nextPart = (startAfterSeconds?: number) =>
      context.runner.enqueue(
        'run-correspondent-scan',
        { tenantId, mappingId },
        {
          serializeBy: `correspondents:${mappingId}`,
          tags: [`tenant:${tenantId}`, `mapping:${mappingId}`],
          ...(startAfterSeconds !== undefined ? { startAfterSeconds } : {}),
          // One next part a job, however many of its attempts ask.
          ...(context.runId !== undefined
            ? { idempotency: { key: `after:${context.runId}`, ttlSeconds: ONE_NEXT_PART_WITHIN_SECONDS } }
            : {}),
        },
      );

    // Switched off where the reading runs: said on the row of a scan that
    // waits (and on no finished list's), and failed once.
    if (!whoWritesAvailability(process.env)) {
      await withTenant(pool, tenantId, (db) =>
        endScanLeftOpen(db, tenantId, mappingId, new Date(), 'switched_off'),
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
          requeueStoppedScan(db, tenantId, mappingId, new Date(), ['source_refused', 'failed', 'time', 'held']),
        );
      }

      const held = await heldNow();
      if (held !== null) {
        // The row says the scan waits, and is kept from reading as a run
        // that died. No row that waits (the yes was taken back): nothing is
        // put back.
        const waits = await withTenant(pool, tenantId, (db) => waitUnderAHold(db, tenantId, mappingId, new Date()));
        if (waits) await nextPart(HELD_AGAIN_SECONDS);
        log.info('[who-writes] an operator hold is open, so a scan reads nothing', {
          tenantId,
          mappingId,
          held,
          asksAgainInMinutes: waits ? HELD_AGAIN_SECONDS / 60 : null,
        });
        before = { go: false, answer: { started: false, reason: held } };
      } else {
        // No yes, no reading: nothing is built and no source is opened.
        const { list, mailbox, member } = await withTenant(pool, tenantId, async (db) => ({
          list: await readCorrespondentList(db, tenantId, mappingId),
          mailbox: await readCorrespondentMailbox(db, tenantId, mappingId),
          member: await memberOfMigrationsPerson(db, tenantId, mappingId),
        }));
        if (list === null || mailbox === null) {
          log.info('[who-writes] a scan found no yes on record and read nothing', { tenantId, mappingId });
          before = { go: false, answer: { ended: 'no_yes' } };
        } else if (list.scanState !== 'queued' && list.scanState !== 'reading') {
          // Nobody asked for a scan of this list: a job from before the list
          // was deleted and a yes given again, or one whose reading already ended.
          log.info('[who-writes] a scan found no reading asked for and read nothing', { tenantId, mappingId });
          before = { go: false, answer: { ended: 'not_asked_for' } };
        } else if (member !== list.consentedBy || !mailbox.copiesMail) {
          // The mailbox is not its yes's person's any more, or its mail is
          // not copied any more: what the door asked no longer holds, so
          // nothing more is read under that yes.
          await withTenant(pool, tenantId, (db) =>
            endScanLeftOpen(db, tenantId, mappingId, new Date(), 'access_ended'),
          );
          log.info('[who-writes] a scan found its mailbox no longer its yes\'s person\'s, and read nothing', {
            tenantId,
            mappingId,
          });
          before = { go: false, answer: { ended: 'stopped', because: 'access_ended', foldersRead: 0, messagesRead: 0 } };
        } else {
          before = { go: true, yesBy: list.consentedBy, ownKeys: mailbox.ownKeys };
        }
      }
    } catch (error) {
      // Best effort: where our database is what failed, this fails too, and
      // the row keeps waiting for the next attempt.
      await withTenant(pool, tenantId, (db) => endScanLeftOpen(db, tenantId, mappingId, new Date(), 'failed')).catch(
        () => undefined,
      );
      throw error;
    }
    if (!before.go) return before.answer;
    const { yesBy, ownKeys } = before;

    /** Does what the yes stands on still hold? The mailbox its person's, and its mail copied. */
    const basisStands = () =>
      withTenant(pool, tenantId, async (db) => {
        if ((await memberOfMigrationsPerson(db, tenantId, mappingId)) !== yesBy) return false;
        return (await readCorrespondentMailbox(db, tenantId, mappingId))?.copiesMail === true;
      });

    log.info('[who-writes] a scan starts', { tenantId, mappingId, attempt: context.attempt ?? 1 });
    // The mail source as a pass builds it: the marker of a test organisation
    // and Gmail's folder view are on it from there.
    const build = () => buildDomainDepsFromMapping(pool, tenantId, mappingId, 'mail');
    let deps: Awaited<ReturnType<typeof build>>;
    try {
      deps = await build();
    } catch (error) {
      // The source could not be built (a grant taken back, a closed
      // organisation, a credential refused): the row says a scan stopped and
      // why, and the run fails as what it was.
      const because = stoppedBecauseOf(error);
      await withTenant(pool, tenantId, (db) => endScanLeftOpen(db, tenantId, mappingId, new Date(), because));
      throw notTriedAgainWhenAnAnswer(error);
    }
    try {
      const ended = accessEndedNow(pool, tenantId, mappingId);
      let heldAskedAt = startedAt;
      const outcome = await scanCorrespondents({
        source: deps.source,
        store: ledgerScanStore(pool, tenantId, mappingId),
        ownAddress: ownKeys,
        deadline: new Date(startedAt + PASS_SOFT_DEADLINE_MS),
        accessEnded: async () => (await ended()) !== null || !(await basisStands()),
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
          requeueStoppedScan(db, tenantId, mappingId, new Date(), [outcome.because]),
        );
        if (waits) await nextPart(outcome.because === 'held' ? HELD_AGAIN_SECONDS : undefined);
      }
      log.info('[who-writes] a scan ended', { tenantId, mappingId, ended: outcome.ended });
      return outcome;
    } catch (error) {
      // The engine said on the row why it stopped, before it threw.
      throw notTriedAgainWhenAnAnswer(error);
    } finally {
      await deps.close();
    }
  },
);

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
