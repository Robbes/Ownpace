// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * *BEGIN OPNIEUW* / *START OVER* ON THE MANAGED API (workplan 0190 T6; ADR-0024, amended 2027-01-02).
 *
 * What a press is checked for and what it keeps is the ledger's, one for both editions (`a-migration-that-starts-over.ts` there). Here is
 * what only this edition has:
 *
 *  - WHO. An owner of the organisation orders and confirms, and no other role: these remove people's copies. *Stop* is for anybody of the organisation,
 *    as *Pause* and the *Stop* of old copies are. It only makes that less goes, and while an order stands each other door tells whoever presses to
 *    press it first. Anybody of the organisation may read how far it is too. A person's own link reaches none of these.
 *  - THE PASS that carries it out is asked for in the press, on the migration's own partition, so it waits for one that runs. A hold or a closed
 *    organisation stops it as it stops every pass. Free's pace does not: nobody waits a day for what they asked to be rid of. Where it
 *    cannot be asked for, the press did nothing, and is taken back.
 *  - NAMES. An account that a person granted through their own link is that person's (ADR-0035 decision 5), so what stays there
 *    is counted and not named.
 */

import { Router, type Response } from 'express';
import { and, eq } from 'drizzle-orm';
import * as schema from '@openmig/ledger';
import {
  pressConfirmStartOver,
  pressStartOver,
  pressStartOverPlaces,
  pressStopStartOver,
  readStartOverPage,
  takeBackStartOver,
  type PgDatabase,
  type StartOverOutcome,
  type StartOverPresser,
} from '@openmig/ledger';
import { log, startOverPlacesAsked, startOverWithoutNames, type StartOverResponse } from '@openmig/shared';
import { authenticate, getDbPool, requireRole, withTenantDb } from '../../middleware/auth.ts';
import { idsThatAreNoUuid } from '../../an-id-that-is-no-uuid.ts';
import { enqueueUnlessHeld } from '../../enqueue-unless-held.ts';
import { serverFault } from '../../server-fault.ts';
import type { AuthenticatedRequest } from '../../types/api.ts';
import { writeRefusal } from '../../write-refusal.ts';
import { NO_SUCH_MIGRATION, NOT_FOUND_BY_ID } from './not-found-by-id.ts';
import { enqueueAPass } from './sync-now.ts';
import { readsAPersonsGrant } from './whose-data.ts';

const router = idsThatAreNoUuid(Router({ mergeParams: true }), { answers: NOT_FOUND_BY_ID });

let _dbPool: ReturnType<typeof getDbPool> | null = null;
function pool() {
  if (!_dbPool) _dbPool = getDbPool();
  return _dbPool;
}

/** As this reader may have it: without names where the account is a person's own. */
async function asTheyMayRead(tenantId: string, mappingId: string, body: StartOverResponse): Promise<StartOverResponse> {
  if (body.startOver === undefined) return body;
  const [row] = await withTenantDb(tenantId, pool(), (db) =>
    db
      .select({ sourceSecretRef: schema.mailboxMapping.sourceSecretRef, grantWithdrawnAt: schema.mailboxMapping.grantWithdrawnAt })
      .from(schema.mailboxMapping)
      .where(and(eq(schema.mailboxMapping.id, mappingId), eq(schema.mailboxMapping.tenantId, tenantId))),
  );
  // Gone in between: whose it was is not known any more, so nothing is named.
  return row !== undefined && !readsAPersonsGrant(row) ? body : { ...body, startOver: startOverWithoutNames(body.startOver) };
}

router.get('/:mappingId/start-over', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { tenantId, mappingId } = who(req);
    const body = await withTenantDb(tenantId, pool(), (db) => readStartOverPage(db, tenantId, mappingId, new Date()));
    if (body === undefined) return void writeRefusal(res, 404, NO_SUCH_MIGRATION);
    res.json(await asTheyMayRead(tenantId, mappingId, body));
  } catch (error) {
    serverFault(res, 'start_over_failed', 'reading how far starting over is', error);
  }
});

/** The organisation, the migration and who asks. Sign-in has set the first and the last, and the router's check the other. */
const who = (req: AuthenticatedRequest) => ({ tenantId: req.tenantId!, mappingId: req.params.mappingId as string, actor: req.userId ?? 'unknown' });

interface Press {
  /** Of its fault, on the log and in the answer. */
  readonly code: string;
  readonly doing: string;
  /** Said in the log once it was taken. */
  readonly said: string;
  readonly press: (db: PgDatabase, tenantId: string, by: StartOverPresser, now: Date) => Promise<StartOverOutcome>;
  /** Whether this press asks for a pass, so that what stops one stops it. */
  readonly needsAPass: (body: unknown) => boolean;
  /** *Stop* is done with its answer. What the others ask for, a pass does later. */
  readonly doneAtOnce?: true;
}

const pressed = ({ code, doing, said, press, needsAPass, doneAtOnce }: Press) => async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { tenantId, mappingId, actor } = who(req);
    const enqueue = needsAPass(req.body) ? await enqueueUnlessHeld(res, tenantId, pool()) : undefined;
    if (enqueue === null) return;
    const by: StartOverPresser = { mappingId, actor, body: req.body };
    const outcome = await withTenantDb(tenantId, pool(), (db) => press(db, tenantId, by, new Date()));
    if (!outcome.ok) return void writeRefusal(res, outcome.status, outcome.refusal);
    const { body, forAPass } = outcome;
    if (forAPass && enqueue) {
      try {
        await enqueueAPass(enqueue, tenantId, mappingId, {});
      } catch (err) {
        // As every press whose job could not be queued: it did nothing, and says so as a fault of ours.
        await withTenantDb(tenantId, pool(), (db) => takeBackStartOver(db, tenantId, by, forAPass));
        throw err;
      }
    }
    log.warn(`[api] ${mappingId}: starting over, ${said}`);
    const told = await asTheyMayRead(tenantId, mappingId, body);
    if (doneAtOnce) res.json(told);
    else res.status(202).json(told);
  } catch (error) {
    serverFault(res, code, doing, error);
  }
};

router.post(
  '/:mappingId/start-over',
  authenticate,
  requireRole('owner'),
  pressed({
    code: 'start_over_order_failed',
    doing: 'starting over with this migration',
    said: 'ordered: its copies are counted first',
    press: pressStartOver,
    needsAPass: () => true,
  }),
);
router.post(
  '/:mappingId/start-over/confirm',
  authenticate,
  requireRole('owner'),
  pressed({
    code: 'start_over_confirm_failed',
    doing: 'confirming what may be removed',
    said: 'the count was confirmed, and its copies go from the new account',
    press: pressConfirmStartOver,
    needsAPass: () => true,
  }),
);
router.post(
  '/:mappingId/start-over/stop',
  authenticate,
  pressed({
    code: 'start_over_stop_failed',
    doing: 'stopping the removal',
    said: 'stopped',
    press: pressStopStartOver,
    needsAPass: () => false,
    doneAtOnce: true,
  }),
);
router.post(
  '/:mappingId/start-over/places',
  authenticate,
  requireRole('owner'),
  pressed({
    code: 'start_over_places_failed',
    doing: 'keeping which folders may go',
    said: 'answered which of the empty folders, calendars and lists may go',
    press: pressStartOverPlaces,
    needsAPass: (body) => (startOverPlacesAsked(body)?.length ?? 0) > 0,
  }),
);

export default router;
