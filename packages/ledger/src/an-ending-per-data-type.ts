// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE ENDING OF ONE DATA TYPE (workplan 0128 T3, T5 slice 7; the owner's D3
 * and D8: *"the ending is chosen per data type"*).
 *
 * Where a migration ends, each data type is ended or kept on its own:
 *
 * - **End** makes it `done`. Its passes stop, its slot is let go, and what is
 *   copied stays. Its own failures still waiting on a decision hold it back
 *   unless the press is forced, as they hold back the whole migration's Finish.
 * - **Keep copying** puts it in the continuous lane (`continuous`). It goes on
 *   copying under the after-cutover rules, and holds a slot. Its failures do
 *   not hold it back: the lane goes on retrying them (D3).
 *
 * From before its cutover (`active`), either press is its cutover too, on the
 * attestation the Finish checklist asks for mail: End is one move, as the whole
 * migration's Finish is, and Keep is recorded as the cutover and then the lane
 * (D3). A data type ended can be kept later, and one kept can be ended.
 *
 * The migration's status is then its paths' roll-up (`writeTheRollUp`), in the
 * same transaction, as a cutover of one data type writes it: with every data
 * type ended, the migration is `done`. Each move is recorded as the path's own
 * (`path.phase`), and as the migration's (`mapping.status`) when the roll-up
 * moved it; an End pressed over open failures is recorded as forced, as the
 * whole migration's Finish is.
 *
 * Rows that do not add up to the status are not believed (`phasesOfThePaths`):
 * the status was written alone, by an operator setting it back by hand to
 * resume. The door then brings every row to the status first, as the whole
 * migration's doors do (`movePathsWithMapping`), so that ending one data type
 * of a migration resumed by hand does not end the rest with it.
 *
 * Refused while the migration is paused or never started, for a data type it
 * does not carry, and for Keep while its owner has it stopped: resume it first,
 * or end it. Ending a stopped data type clears the stop, which the ending
 * supersedes, so that it can be kept later. Refused too while the migration
 * copies only the last 90 days (2026-12-23): either press is a data type's
 * cutover, and such a migration is not switched over before it is broadened
 * (workplan 0170 D8), its contacts and tasks no more than the rest.
 */

import { sql } from 'drizzle-orm';
import {
  A_RECENT_ONLY_MIGRATION_IS_NOT_FINISHED,
  recentOnlyIsSwitchedOver,
  rollUpPhases,
  runsPasses,
  type Bilingual,
  type DiscoveryDomain,
  type MappingId,
  type PathEndingChoice,
  type TenantId,
} from '@openmig/shared';
import type { PgDatabase } from './db.ts';
import { PgLedger } from './ledger.ts';
import { holdsASlot, PgPathLifecycleStore, type PathState } from './path-lifecycle-store.ts';
import { readPathStopFacts, type PathStopFacts } from './a-stop-per-data-type.ts';
import { PATH_PHASE_ACTION, writeTheRollUp } from './a-cutover-of-one-data-type.ts';
import { readCopyingWindows, readGraceEnds, type CopyingWindow, type GraceEnds } from './cutover-grace.ts';
import type { MappingStatus, MappingStatusVia } from './mapping-status-audit.ts';

/** The two endings a data type is given at the Finish checklist's last step. */
export type PathEnding = 'end' | 'keep';

/** The phases a data type is ended or kept from: started, and not held by a pause. */
export const PHASES_A_DATA_TYPE_ENDS_FROM: readonly string[] = ['active', 'cutover', 'done', 'continuous'];

export interface PathEndingChange {
  readonly mappingId: string;
  readonly domain: DiscoveryDomain;
  readonly ending: PathEnding;
  /** Who pressed it: the signed-in user, or `'operator'` on the appliance. */
  readonly actor: string;
  /** This data type's failures still waiting on a decision: they hold End back. */
  readonly unresolvedFailures: number;
  /** End anyway, over them, knowingly. */
  readonly force?: boolean;
}

/** Why an ending was refused. Nothing was written. */
export type PathEndingRefusal =
  | { readonly refused: 'not_found' }
  | { readonly refused: 'not_running'; readonly status: string }
  | { readonly refused: 'not_a_path' }
  | { readonly refused: 'stopped' }
  /** It copies only the last 90 days (workplan 0170 D8). Never forced. */
  | { readonly refused: 'recent_only' }
  | { readonly refused: 'unresolved_failures'; readonly count: number };

export type PathEndingOutcome =
  | {
      /** False when it already was as asked: nothing was written. */
      readonly changed: false;
      readonly phase: string;
    }
  | {
      readonly changed: true;
      readonly from: string;
      readonly to: 'done' | 'continuous';
      /** The migration's status, when the roll-up moved it. */
      readonly migration?: { readonly from: string; readonly to: MappingStatus };
      /** True when the data type took a slot it did not hold: the month's peak may rise. */
      readonly slotsTaken: boolean;
    }
  | PathEndingRefusal;

/** What the door would do: refuse, change nothing, or move the data type through `steps`. */
export type PathEndingDecision =
  | Exclude<PathEndingRefusal, { readonly refused: 'not_found' }>
  | { readonly changes: false; readonly phase: string }
  | {
      readonly changes: true;
      readonly phase: string;
      readonly stopped: boolean;
      /** Rows that do not add up to the status: every row is brought to it first. */
      readonly believeTheStatus: boolean;
      readonly steps: ReadonlyArray<'cutover' | 'done' | 'continuous'>;
      /** An End pressed over open failures: the record says so, as Finish's does. */
      readonly forced: boolean;
    };

/**
 * Rows that do not add up to the status are not believed (`phasesOfThePaths`):
 * the status is then every data type's phase.
 */
function theStatusOverTheRows(facts: PathStopFacts): boolean {
  const rows = facts.carried.flatMap((p) => (p.phase === undefined ? [] : [p.phase]));
  return rows.length > 0 && rollUpPhases(rows) !== facts.status;
}

/** One data type's phase as the reader believes it: its own row, or the status. */
function believedPhase(facts: PathStopFacts, path: PathStopFacts['carried'][number]): string {
  return path.phase === undefined || theStatusOverTheRows(facts) ? facts.status : path.phase;
}

/**
 * The one rule: whether this press is accepted, from the facts alone.
 */
export function decidePathEnding(
  facts: PathStopFacts,
  domain: DiscoveryDomain,
  ending: PathEnding,
  { unresolvedFailures, force = false }: { readonly unresolvedFailures: number; readonly force?: boolean },
): PathEndingDecision {
  if (!PHASES_A_DATA_TYPE_ENDS_FROM.includes(facts.status)) return { refused: 'not_running', status: facts.status };
  const path = facts.carried.find((p) => p.domain === domain);
  if (path === undefined) return { refused: 'not_a_path' };
  const believeTheStatus = theStatusOverTheRows(facts);
  const phase = believedPhase(facts, path);
  if (!PHASES_A_DATA_TYPE_ENDS_FROM.includes(phase)) return { refused: 'not_running', status: phase };

  if (phase === (ending === 'end' ? 'done' : 'continuous')) return { changes: false, phase };
  if (!recentOnlyIsSwitchedOver(facts.recentOnly === true)) return { refused: 'recent_only' };
  if (ending === 'end') {
    if (unresolvedFailures > 0 && !force) return { refused: 'unresolved_failures', count: unresolvedFailures };
    return { changes: true, phase, stopped: path.stopped, believeTheStatus, steps: ['done'], forced: unresolvedFailures > 0 };
  }
  if (path.stopped) return { refused: 'stopped' };
  return {
    changes: true,
    phase,
    stopped: false,
    believeTheStatus,
    steps: phase === 'active' ? ['cutover', 'continuous'] : ['continuous'],
    forced: false,
  };
}

/** How each step is recorded: a cutover as one, End as a finish, Keep as the lane's update. */
const VIA: Record<'cutover' | 'done' | 'continuous', MappingStatusVia> = {
  cutover: 'cutover',
  done: 'finish',
  continuous: 'update',
};

/**
 * End or keep one data type. Call it inside the caller's own tenant
 * transaction; it writes nothing when it refuses.
 */
export async function endOrKeepPath(
  db: PgDatabase,
  tenantId: string,
  change: PathEndingChange,
): Promise<PathEndingOutcome> {
  const { mappingId, domain, ending } = change;
  const facts = await readPathStopFacts(db, tenantId, mappingId, { lock: true });
  if (facts === undefined) return { refused: 'not_found' };
  const decision = decidePathEnding(facts, domain, ending, change);
  if ('refused' in decision) return decision;
  if (!decision.changes) return { changed: false, phase: decision.phase };

  const t = tenantId as TenantId;
  const m = mappingId as MappingId;
  const store = new PgPathLifecycleStore(db);
  if (decision.believeTheStatus) {
    for (const path of facts.carried) {
      if (path.phase === undefined || path.phase === facts.status) continue;
      if (facts.status === 'active') await store.activate(t, m, path.domain);
      else await store.moveTo(t, m, path.domain, facts.status as Exclude<PathState, 'active'>);
    }
  }

  const ledger = new PgLedger(db);
  const forced = decision.forced ? { forced: true } : {};
  let from = decision.phase;
  for (const to of decision.steps) {
    await store.moveTo(t, m, domain, to);
    await ledger.recordAuditEvent(t, {
      actor: change.actor,
      action: PATH_PHASE_ACTION,
      entity: 'mapping',
      detail: { mappingId, domain, from, to, via: VIA[to], ...forced },
    });
    from = to;
  }
  if (decision.stopped) {
    await db.execute(sql`
      UPDATE path_lifecycle SET stopped_at = NULL, updated_at = now()
       WHERE mapping_id = ${mappingId} AND domain = ${domain}`);
  }

  const to = decision.steps[decision.steps.length - 1] as 'done' | 'continuous';
  const migration = await writeTheRollUp(db, tenantId, mappingId, { actor: change.actor, via: VIA[to], ...forced });
  return {
    changed: true,
    from: decision.phase,
    to,
    ...(migration === undefined ? {} : { migration }),
    slotsTaken: to === 'continuous' && !holdsASlot(decision.phase as PathState, false),
  };
}

/**
 * Each data type's ending as the Finish page offers it (0128 T3, T5 slice
 * 7b): its phase as the reader believes it, and the presses the door accepts
 * now, by the door's own rule, so the page cannot offer one the door refuses.
 * End is offered without counting the data type's open failures, which the
 * door answers with a refusal the page can force. None while the migration is
 * paused or never started: the page says where the migration is.
 *
 * A TEST MIGRATION'S DATA TYPES ARE OFFERED NEITHER (workplan 0162 T1, the
 * fifth thing T3 left to settle): it is never finished, and the managed door
 * refuses its End and Keep (`endOrKeepDataType`, T3). So with the facts'
 * `testMarker` each data type is listed, where it is, with no press, and the
 * page's banner says why.
 *
 * With `graceEnds`, a data type still in its cutover whose grace period
 * ended carries when (`graceEndedAt`, slice 7c): nobody chose, and it no
 * longer copies (D7).
 */
export function pathEndingChoices(facts: PathStopFacts, graceEnds?: GraceEnds): PathEndingChoice[] {
  if (!PHASES_A_DATA_TYPE_ENDS_FROM.includes(facts.status)) return [];
  const aTest = facts.testMarker !== undefined;
  return facts.carried.map((path) => {
    const phase = believedPhase(facts, path);
    const graceEnded = phase === 'cutover' ? (graceEnds?.of(path.domain) ?? null) : null;
    return {
      domain: path.domain,
      phase,
      stopped: path.stopped,
      offers: (['end', 'keep'] as const).filter((ending) => {
        if (aTest) return false;
        const decision = decidePathEnding(facts, path.domain, ending, { unresolvedFailures: 0 });
        return 'changes' in decision && decision.changes;
      }),
      ...(graceEnded === null ? {} : { graceEndedAt: graceEnded.toISOString() }),
    };
  });
}

/**
 * Each data type's ending as the Finish page offers it, read in the caller's
 * tenant transaction: the facts the door decides by, and when each grace
 * period ended. Empty for a migration that is gone.
 */
export async function readPathEndingChoices(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
  now: Date = new Date(),
): Promise<PathEndingChoice[]> {
  const facts = await readPathStopFacts(db, tenantId, mappingId);
  if (facts === undefined) return [];
  return pathEndingChoices(facts, await readGraceEnds(db, tenantId, mappingId, now));
}

/**
 * The data types whose grace period ended while nobody chose (0128 D7, T5
 * slice 7c): each still in its cutover, no longer copying, and waiting on its
 * owner's End or Keep copying. What the digest names, from the rows the
 * Finish page offers.
 */
export async function readGraceEndedWithoutAChoice(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
  now: Date = new Date(),
): Promise<Array<{ readonly domain: DiscoveryDomain; readonly endedAt: string }>> {
  return (await readPathEndingChoices(db, tenantId, mappingId, now)).flatMap((c) =>
    c.graceEndedAt === undefined ? [] : [{ domain: c.domain, endedAt: c.graceEndedAt }],
  );
}

/** What a migration stops copying soon, because a grace period ends and nobody chose. */
export interface CopyingStops {
  /** Each data type it is about, in the product's order, with its period. */
  readonly stops: ReadonlyArray<CopyingWindow & { readonly domain: DiscoveryDomain }>;
  /** Another data type of it goes on copying after that moment. */
  readonly partly: boolean;
}

/**
 * The data types whose copying stops by itself before `before` (workplan 0189
 * T22): each still in its cutover, copying until its grace period ends, with
 * nobody having chosen. What is ended, kept, or stopped by its owner is not
 * among them, nor what was paused when it was switched over, which copies
 * nothing now. `readGraceEndedWithoutAChoice` names them once it is over.
 */
export async function readCopyingStopsBefore(
  db: PgDatabase,
  tenantId: string,
  mappingId: string,
  { now, before }: { readonly now: Date; readonly before: Date },
): Promise<CopyingStops> {
  const facts = await readPathStopFacts(db, tenantId, mappingId);
  if (facts === undefined) return { stops: [], partly: false };
  const windows = await readCopyingWindows(db, tenantId, mappingId);
  const stops: Array<CopyingWindow & { readonly domain: DiscoveryDomain }> = [];
  let partly = false;
  for (const { domain, phase, stopped } of pathEndingChoices(facts)) {
    if (stopped) continue;
    if (runsPasses(phase)) partly = true;
    if (phase !== 'cutover') continue;
    const window = windows.of(domain);
    if (window === null || window.until.getTime() <= now.getTime()) continue;
    if (window.until.getTime() < before.getTime()) stops.push({ domain, ...window });
    else partly = true;
  }
  return { stops, partly };
}

/** The data types by their Dutch names, for the sentences below; the English says the code. */
const NAME_NL: Record<DiscoveryDomain, string> = {
  email: 'e-mail',
  calendar: "agenda's",
  contact: 'contacten',
  file: 'bestanden',
  task: 'taken',
};

/**
 * The refusal in words, the same on both editions, and in both languages: the
 * Finish page shows it as served, in its reader's own.
 */
export function pathEndingRefusalReason(refusal: PathEndingRefusal, domain: DiscoveryDomain): Bilingual {
  const name = NAME_NL[domain];
  switch (refusal.refused) {
    case 'not_found':
      return { en: 'Mapping not found', nl: 'Deze migratie is niet gevonden.' };
    case 'not_running':
      return {
        en:
          `${domain} is ended or kept once it has started, and it is paused now or has not started ` +
          'yet. Choose Review and start first.',
        nl:
          `Het kopiëren beëindigen of blijven kopiëren (${name}) kan pas als het kopiëren ervan is gestart. Dat ` +
          'is nu gepauzeerd of nog niet begonnen. Kies eerst Controleer en start.',
      };
    case 'not_a_path':
      return { en: `This migration does not carry ${domain}.`, nl: `Deze migratie kopieert geen ${name}.` };
    case 'stopped':
      return {
        en: `${domain} is stopped. Resume it first to keep copying it, or end it.`,
        nl: `Het kopiëren van ${name} is gestopt. Hervat het eerst om het te laten doorgaan, of beëindig het.`,
      };
    case 'recent_only':
      return A_RECENT_ONLY_MIGRATION_IS_NOT_FINISHED;
    case 'unresolved_failures':
      return {
        en:
          `${refusal.count} item(s) of ${domain} could not be copied and are awaiting a decision. ` +
          'Resolve them first (retry each item, or accept it to leave it behind), or end it anyway, ' +
          'which leaves them uncopied, knowingly.',
        nl:
          (refusal.count === 1
            ? `1 item (${name}) kon niet worden gekopieerd en wacht op uw beslissing. `
            : `${refusal.count} items (${name}) konden niet worden gekopieerd en wachten op uw beslissing. `) +
          'Beslis eerst per item: probeer het opnieuw, of migreer zonder dit item. Of beëindig het toch: ' +
          `dan laat u ${refusal.count === 1 ? 'dit' : 'ze'} bewust achter.`,
      };
  }
}
