// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ORDER TO START OVER, IN THE PLACE OF A PASS (workplan 0190 T5; ADR-0024, amended 2027-01-02).
 *
 * What is counted and removed is core's (`carryOutStartOver`). Here is what both editions do around it, whichever of them runs the pass:
 *
 * - **It is asked first, and a run that finds an order copies nothing**, also where the order waits for its owner.
 * - **Each kind is opened as its pass opens it**: by the edition's own builder, so with a test migration's marker, the folder that
 *   all goes into, and the refusal of an access that ended.
 * - **One record in the audit log for each run**, with how many went in it, and of each kind how many did so far: so what a run did that was
 *   killed is in the next one's. Never which. And one line for the run's own log. There is no
 *   receipt for each item, as the press for one has: a receipt answers for a row, and here the row goes, with the receipts of earlier
 *   presses under its key.
 * - **Nothing is taken out while another migration writes into the same new account** (2027-01-02). A pass goes by a list of that account which was made as it
 *   began, and would call copied what goes meanwhile. So before the first copy goes the edition is asked what the others do (`othersWriteThere`).
 *   Where one is at work this run ends, and the next one asks again. A count takes nothing out, and waits for nobody.
 * - **An order that stays as it was is a fault.** Where core says that it came to an end, and the books still ask for the same step,
 *   every next run would do it all again. So that run fails, and the back-off sees it.
 */

import { ANOTHER_WRITES_THERE, carryOutStartOver, readTheOldAccount, type OpenedForStartingOver, type StartOverDeps, type StartOverInThisPass } from '@openmig/core';
import {
  DISCOVERY_DOMAINS,
  forgetTheOneUnderWay,
  log,
  loggableWords,
  startOverAsksOfAPass,
  startOverCounted,
  startOverOrdered,
  startOverRemoved,
  type DiscoveryDomain,
  type StartOverOf,
  type StartOverStep,
} from '@openmig/shared';

/** Who the audit log names for what a run did: nobody pressed anything then. Who ordered and who confirmed it, the doors write. */
export const STARTING_OVER_ACTOR = 'system:starting-over';

/**
 * How long the next run waits after one in which an account gave no answer. Core ends an order after ten such runs in a row, and one a minute
 * would be a server that was away for ten minutes.
 */
export const AFTER_NO_ANSWER_MS = 15 * 60_000;

/** What a run that found an order did of it, for its edition to say and to close its run row with. */
export interface RanForAnOrder {
  /** What the order asked of it as it began. */
  readonly step: StartOverStep | 'waits';
  /** Undefined where the order waits for its owner, or where it was over before core got to it. */
  readonly did?: StartOverInThisPass;
  /** One line for the run's log. Counts alone. */
  readonly line: string;
}

/** The dependencies that a kind's own pass has, as its edition built them. */
type OfAPass = Parameters<typeof readTheOldAccount>[1] & { readonly target: unknown; readonly close: () => Promise<void> };

/** A kind, opened for core: the same source and the same writer as its pass has, and no window. */
export const openedAsItsPass = (domain: DiscoveryDomain, deps: OfAPass): OpenedForStartingOver => ({
  read: (until, which) => readTheOldAccount(domain, deps, { until, ...which }),
  target: deps.target,
  ...(deps.targetFolderPrefix !== undefined ? { targetFolderPrefix: deps.targetFolderPrefix } : {}),
  close: () => deps.close(),
});

/** How far the step is that a run is about, of each kind that was asked about: counts, and no names. */
async function soFar(of: StartOverOf, step: RanForAnOrder['step']) {
  const order = await startOverOrdered(of);
  const entry = order === undefined ? undefined : await (step === 'count' || step === 'waits' ? startOverCounted : startOverRemoved)(of, order, { names: false });
  return DISCOVERY_DOMAINS.flatMap((domain) => {
    const kind = entry?.kinds[domain];
    const stays = Object.values(kind?.stays ?? {}).reduce((all, one) => all + (one?.count ?? 0), 0);
    return kind === undefined ? [] : [{ domain, goes: kind.goes, stays, alreadyGone: kind.alreadyGone }];
  });
}

/**
 * Carry out what was ordered of this migration, until `until` at most. Undefined where nothing was: then, and only then, the caller's pass
 * may copy.
 */
export async function startOverInThePlaceOfAPass(
  // Each edition knows by its own means what else runs, and none may leave it out.
  deps: StartOverDeps & Required<Pick<StartOverDeps, 'othersWriteThere'>>,
  until: number,
): Promise<RanForAnOrder | undefined> {
  const of: StartOverOf = { cursors: deps.cursors, tenantId: deps.tenantId, mappingId: deps.mappingId, ledger: deps.ledger };
  const step = await startOverAsksOfAPass(of);
  if (step === undefined) {
    // Before this pass copies: an order that ended while one copy was being removed, where whoever ended it could not take that one's row off the books.
    await forgetTheOneUnderWay(of);
    return undefined;
  }
  const order = (await startOverOrdered(of))?.at;
  const record = async (ended: StartOverInThisPass['ended'] | 'failed', did?: StartOverInThisPass): Promise<void> => {
    const kinds = await soFar(of, step);
    await deps.ledger.recordAuditEvent(deps.tenantId, {
      actor: STARTING_OVER_ACTOR,
      action: step === 'count' || step === 'waits' ? 'start_over.counted' : 'start_over.removed',
      entity: 'mapping',
      detail: {
        mappingId: deps.mappingId,
        step,
        ...(did !== undefined ? { count: did.went } : {}),
        kinds: kinds.map(({ domain, goes, stays, alreadyGone }) => ({ domain, goes, stays, alreadyGone })),
        ended,
        ...(did?.because !== undefined ? { because: did.because } : {}),
      },
    });
  };

  let did: Awaited<ReturnType<typeof carryOutStartOver>>;
  try {
    did = await carryOutStartOver(deps, until);
  } catch (err) {
    // What went before it failed is gone, so the audit log has it all the same. And where that cannot be written either, it is the
    // failure itself that the run fails with.
    await record('failed').catch((unwritten: unknown) => log.error(`[start-over] ${deps.mappingId}: this run is not in the audit log:`, loggableWords(unwritten)));
    throw err;
  }
  if (did === 'waits_for_its_owner') {
    // Core ends an order once a data type has switched over, and asks that before anything. Left standing, it would hold a migration
    // that somebody uses by now.
    if (!(await deps.beforeEverySwitch())) throw new Error('An order to start over still waits for its owner, though a data type has switched over.');
    return { step, line: 'starting over: it is counted, and waits for its owner to confirm it. Nothing was copied, and nothing was removed' };
  }
  // It ended, or was stopped, between the question and the answer. That is no reason to copy: the next run asks afresh.
  if (did === undefined) {
    if ((await startOverAsksOfAPass(of)) === step) throw new Error(`Nothing carries out what an order to start over asks for (${step}).`);
    return { step, line: 'starting over: there was nothing left to do for it. Nothing was copied, and nothing was removed' };
  }
  // Nothing was done for it, so there is nothing to record.
  if (did.because === ANOTHER_WRITES_THERE) {
    return { step: did.step, line: 'starting over: another migration is still at work in the same new account, so nothing was removed yet. The next run looks again' };
  }
  await record(did.ended, did);
  const line = `starting over: ${SAID[did.step](did)}${ENDED[did.ended]}${did.because !== undefined ? ` (${did.because})` : ''}`;

  const same = (await startOverOrdered(of))?.at === order && (await startOverAsksOfAPass(of)) === step;
  if (same && (did.ended === 'done' || did.ended === 'stopped')) {
    throw new Error(`An order to start over came to its end and still asks for the same step (${step}). Nothing more is done for it in this run.`);
  }
  return { step, did, line };
}

const SAID: Record<StartOverInThisPass['step'], (did: StartOverInThisPass) => string> = {
  count: ({ went, stayed }) => `${went} cop${went === 1 ? 'y' : 'ies'} counted that go, and ${stayed} that stay`,
  removal: ({ went, stayed }) => `${went} cop${went === 1 ? 'y' : 'ies'} removed from the new account, and ${stayed} left there`,
  places: ({ went, stayed }) => `${went} empty folder(s), calendar(s) or list(s) removed from the new account, and ${stayed} left there`,
};
const ENDED: Record<StartOverInThisPass['ended'], string> = {
  goes_on: '. The next run goes on with the rest',
  done: '. Each was asked about',
  stopped: '. It ended before the rest',
  by_hand: '. Somebody stopped it',
};
