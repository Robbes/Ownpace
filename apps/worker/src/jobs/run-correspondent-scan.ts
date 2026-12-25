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
 * It asks again, itself, what its door asked: that the list is switched on
 * here, and that a yes is on record. The door's answer is minutes old by the
 * time this runs, and the yes can have been taken back since. The engine
 * stops at once when the yes goes while it reads.
 *
 * It stops taking work ten minutes before its hour ends, as a pass does, and
 * says on the row how far it came (hard rule 9).
 *
 * Trigger: manual (API-initiated).
 */

// The rule for a host a tenant gives us, on before this run connects anywhere (0136 T1).
import './refuse-internal-addresses.ts';
import { z } from 'zod';
import { RunNotRetried, leavesAReference } from './what-a-run-leaves.ts';
import type { RunContext } from './run-context.ts';
import { accessEndedNow, endScan, readCorrespondentList, withTenant } from '@openmig/ledger';
import { buildDomainDepsFromMapping } from '@openmig/orchestration/build-deps-from-mapping';
import { readCorrespondentMailbox } from '@openmig/orchestration/correspondent-mailbox';
import { ledgerScanStore, scanCorrespondents, stoppedBecauseOf } from '@openmig/orchestration/correspondent-scan';
import { log, whoWritesAvailability } from '@openmig/shared';
import { openTaskPools } from './task-pools.ts';

export const CorrespondentScanJobSchema = z.object({
  tenantId: z.string().uuid(),
  mappingId: z.string().uuid(),
});

type CorrespondentScanJobPayload = z.infer<typeof CorrespondentScanJobSchema>;

/**
 * How long a scan takes work: fifty minutes of the job's hour, as a pass
 * (arch doc §12). The next scan goes on from the folders' cursors.
 */
export const SCAN_TAKES_WORK_FOR_MS = 50 * 60_000;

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
  async (payload: unknown, _context: RunContext) => {
    const typed = payload as CorrespondentScanJobPayload;
    if (!typed.tenantId) {
      throw new Error('tenantId is required in job payload');
    }
    const { tenantId, mappingId } = typed;
    const startedAt = Date.now();

    // Switched off where the reading runs: said on the row, and failed once.
    if (!whoWritesAvailability(process.env)) {
      await withTenant(pool, tenantId, (db) =>
        endScan(db, tenantId, mappingId, { state: 'stopped', because: 'switched_off', now: new Date() }),
      );
      throw new RunNotRetried('the list of who writes is not switched on for the worker');
    }

    // No yes, no reading: nothing is built and no source is opened.
    const { list, mailbox } = await withTenant(pool, tenantId, async (db) => ({
      list: await readCorrespondentList(db, tenantId, mappingId),
      mailbox: await readCorrespondentMailbox(db, tenantId, mappingId),
    }));
    if (list === null || mailbox === null) {
      log.info('[who-writes] a scan found no yes on record and read nothing', { tenantId, mappingId });
      return { ended: 'no_yes' as const };
    }

    log.info('[who-writes] a scan starts', { tenantId, mappingId });
    // The mail source as a pass builds it: the marker of a test organisation
    // and Gmail's folder view are on it from there.
    const build = () => buildDomainDepsFromMapping(pool, tenantId, mappingId, 'mail');
    let deps: Awaited<ReturnType<typeof build>>;
    try {
      deps = await build();
    } catch (error) {
      // The source could not be built (a grant taken back, a closed
      // organisation, a credential refused): the row says a scan stopped,
      // and the run fails as what it was.
      await withTenant(pool, tenantId, (db) =>
        endScan(db, tenantId, mappingId, { state: 'stopped', because: stoppedBecauseOf(error), now: new Date() }),
      );
      throw error;
    }
    try {
      const ended = accessEndedNow(pool, tenantId, mappingId);
      const outcome = await scanCorrespondents({
        source: deps.source,
        store: ledgerScanStore(pool, tenantId, mappingId),
        ownAddress: mailbox.ownKeys,
        deadline: new Date(startedAt + SCAN_TAKES_WORK_FOR_MS),
        accessEnded: async () => (await ended()) !== null,
      });
      log.info('[who-writes] a scan ended', { tenantId, mappingId, ended: outcome.ended });
      return outcome;
    } finally {
      await deps.close();
    }
  },
);
