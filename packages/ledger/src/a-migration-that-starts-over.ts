// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * *BEGIN OPNIEUW* / *START OVER*, AT ITS DOORS (workplan 0190 T6; ADR-0024, amended 2027-01-02).
 *
 * What the doors of both editions ask and keep: whether the button is there, the press, the confirmation, the answer about the places at
 * the end, and *Stop*. One of each for the API and the appliance, so neither can take a press that the other refuses. How an order is
 * kept and told is in shared (`start-over.ts`). What a pass does with it is core's.
 *
 * EACH HOLDS THE MIGRATION'S ROW while it reads and writes, as every change of its status does. So of *Stop* and a confirmation in the
 * same moment one comes first, and the other is told how it stands by then. The same for *Start* and the press.
 * That nothing else has the migration run while an order stands is `nothing-runs-while-it-starts-over.ts`.
 */

import { and, eq, sql } from 'drizzle-orm';
import {
  DISCOVERY_DOMAINS,
  NO_SUCH_MIGRATION_HERE,
  START_OVER_AFTER_CUTOVER,
  START_OVER_COUNT_CHANGED,
  START_OVER_FINISHED,
  START_OVER_KINDS_REQUIRED,
  START_OVER_PLACES_CHANGED,
  START_OVER_PLACES_REQUIRED,
  START_OVER_SWITCH_UNDER_WAY,
  answerStartOverPlaces,
  confirmStartOver,
  dataTypeOfShare,
  grantWithdrawnRefusal,
  messagePair,
  orderStartOver,
  readStartOver,
  standsInTheWay,
  startOverConfirmation,
  startOverKindsAsked,
  startOverOrdered,
  startOverPlacesAsked, startOverRemoved,
  stopStartOver,
  withdrawStartOver,
  type DiscoveryDomain,
  type StartOver,
  type StartOverOf,
  type StartOverOrdered,
  type StartOverPlace,
  type StartOverResponse,
  type StartingOverStep,
  type TenantId,
  type WhyNotOffered,
} from '@openmig/shared';
import type { CutoverState } from '@openmig/core/cutover-state';
import type { PgDatabase } from './db.ts';
import { PgLedger } from './ledger.ts';
import { recordMappingStatusChange } from './mapping-status-audit.ts';
import { isBeforeEverySwitch, startOverOf } from './nothing-runs-while-it-starts-over.ts';
import { movePathsWithMapping } from './paths-follow-the-mapping.ts';
import * as schemaPg from './schema-pg.ts';

/** The records of what somebody pressed. Each has the migration, the kinds and a count, and never a name. */
export const START_OVER_ORDERED_ACTION = 'start_over.ordered';
export const START_OVER_CONFIRMED_ACTION = 'start_over.confirmed';
export const START_OVER_STOPPED_ACTION = 'start_over.stopped';
export const START_OVER_PLACES_ACTION = 'start_over.places';

/** A cutover that was prepared or approved, or is being carried out, and did not reach its switch. After that the data type's phase says it. */
const BEFORE_THE_SWITCH: readonly CutoverState[] = ['PREPARING', 'READY_FOR_CUTOVER', 'APPROVED', 'CUTOVER_IN_PROGRESS'];

/** A refusal, as a door writes it. */
export interface StartOverRefused {
  readonly ok: false;
  readonly status: 400 | 404 | 409;
  readonly refusal: { readonly error: string; readonly message: string; readonly messageNl?: string };
}
/** A press that was taken. */
export interface StartOverTaken {
  readonly ok: true;
  readonly body: StartOverResponse;
  /** There is something for a pass to do that there was not before. Absent where the press changed nothing, or ended it. */
  readonly forAPass?: StartOverPress;
}
/** What a press wrote, for a door that could then not have a pass begin with it (`takeBackStartOver`). */
export interface StartOverPress {
  readonly written: StartOverOrdered;
  readonly before?: StartOverOrdered;
  /** The press paused the migration, which ran. */
  readonly paused?: true;
}
export type StartOverOutcome = StartOverTaken | StartOverRefused;

const NO_SUCH: StartOverRefused = { ok: false, status: 404, refusal: { error: 'migration_not_found', message: NO_SUCH_MIGRATION_HERE.en, messageNl: NO_SUCH_MIGRATION_HERE.nl } };
const refused = (status: 400 | 409, refusal: StartOverRefused['refusal']): StartOverRefused => ({ ok: false, status, refusal });

/** The migration as a door finds it. With its row held, for a press: until the transaction ends nothing else changes its status. */
async function readIt(db: PgDatabase, tenantId: string, mappingId: string, held: boolean) {
  const { mailboxMapping } = schemaPg;
  const asked = db
    .select({ status: mailboxMapping.status, grantWithdrawnAt: mailboxMapping.grantWithdrawnAt })
    .from(mailboxMapping)
    .where(and(eq(mailboxMapping.id, mappingId), eq(mailboxMapping.tenantId, tenantId)));
  const [row] = await (held ? asked.for('no key update') : asked);
  if (row === undefined) return undefined;
  return { ...row, beforeEverySwitch: await isBeforeEverySwitch(db, tenantId, mappingId) };
}
type Migration = NonNullable<Awaited<ReturnType<typeof readIt>>>;

/** Which of these kinds have a row with one of these states. It stops at the first of each kind, however many there are. */
async function kindsWith(db: PgDatabase, tenantId: string, mappingId: string, which: 'ours' | 'known'): Promise<DiscoveryDomain[]> {
  const { item } = schemaPg;
  const found: DiscoveryDomain[] = [];
  for (const domain of DISCOVERY_DOMAINS) {
    const rows = await db
      .select({ id: item.id })
      .from(item)
      .where(
        and(
          eq(item.tenantId, tenantId),
          eq(item.mappingId, mappingId),
          eq(item.domain, domain),
          which === 'ours' ? sql`${item.status} IN ('copied', 'updated')` : sql`${item.status} <> 'tombstoned'`,
        ),
      )
      .limit(1);
    if (rows.length > 0) found.push(domain);
  }
  return found;
}

/** Whether a cutover was prepared or approved, or is being carried out, and did not reach its switch. */
async function aSwitchIsUnderWay(db: PgDatabase, tenantId: string, mappingId: string): Promise<boolean> {
  const { cutoverState } = schemaPg;
  const rows = await db
    .select({ state: cutoverState.state })
    .from(cutoverState)
    .where(and(eq(cutoverState.tenantId, tenantId), eq(cutoverState.mappingId, mappingId)));
  return rows.some(({ state }) => BEFORE_THE_SWITCH.includes(state));
}

/** Of these kinds: how many things are shared in the new account, as far as the checklist says that they are, and with how many people. */
async function sharedThere(db: PgDatabase, tenantId: string, mappingId: string, kinds: readonly DiscoveryDomain[]): Promise<{ things: number; people: number }> {
  const { shareGrant } = schemaPg;
  const rows = await db
    .select({ subject: shareGrant.subject, onLabel: shareGrant.onLabel, itemKey: shareGrant.itemKey, grantee: shareGrant.grantee })
    .from(shareGrant)
    .where(and(eq(shareGrant.tenantId, tenantId), eq(shareGrant.mappingId, mappingId), sql`${shareGrant.state} IN ('applied', 'done_manual')`));
  const ofThese = rows.filter(({ subject }) => {
    const kind = dataTypeOfShare(subject);
    return kind !== undefined && kinds.includes(kind);
  });
  return {
    things: new Set(ofThese.map(({ subject, itemKey, onLabel }) => JSON.stringify([subject, itemKey ?? onLabel]))).size,
    people: new Set(ofThese.flatMap(({ grantee }) => (grantee ? [grantee.trim().toLowerCase()] : []))).size,
  };
}

/**
 * The order as whoever looks now is told it. One that stands while a data type has switched over is ended here for good: a switch can be
 * undone, and nothing goes on then that somebody read was over.
 */
async function toldNow(of: StartOverOf, it: Migration, now: Date): Promise<StartOver | undefined> {
  const order = await readStartOver(of);
  return standsInTheWay(order) && !it.beforeEverySwitch ? stopStartOver(of, now, 'after_cutover') : order;
}

const whyNoPass = ({ grantWithdrawnAt }: Migration): StartOverRefused | undefined =>
  grantWithdrawnAt ? refused(409, { error: 'grant_withdrawn', ...messagePair(grantWithdrawnRefusal(grantWithdrawnAt)) }) : undefined;

/** Why the button is not there, for the page, and the refusal of its press. */
interface NotOffered {
  readonly ok: false;
  readonly why: WhyNotOffered;
  readonly refusal: StartOverRefused;
}

/**
 * WHETHER THE BUTTON IS THERE. The page is told this and the press goes by it, so no button stands there whose press is always refused. At first each
 * of the two asked for itself, and a switch that was made ready and a grant that was taken back were known to the press alone.
 */
async function whatIsOffered(db: PgDatabase, tenantId: string, mappingId: string, it: Migration): Promise<Extract<StartOverResponse['offered'], { ok: true }> | NotOffered> {
  const not = (why: WhyNotOffered, refusal: StartOverRefused): NotOffered => ({ ok: false, why, refusal });
  if (it.status === 'done') return not('finished', refused(409, START_OVER_FINISHED));
  if (!it.beforeEverySwitch) return not('after_cutover', refused(409, START_OVER_AFTER_CUTOVER));
  const kinds = await kindsWith(db, tenantId, mappingId, 'ours');
  if (kinds.length === 0) return not('nothing_copied', refused(400, START_OVER_KINDS_REQUIRED));
  const noPass = whyNoPass(it);
  if (noPass) return not('grant_withdrawn', noPass);
  if (await aSwitchIsUnderWay(db, tenantId, mappingId)) return not('switch_under_way', refused(409, START_OVER_SWITCH_UNDER_WAY));
  return { ok: true, kinds };
}

/** What the page reads. */
async function asServed(db: PgDatabase, tenantId: string, mappingId: string, it: Migration, startOver: StartOver | undefined): Promise<StartOverResponse> {
  const asked = await whatIsOffered(db, tenantId, mappingId, it);
  const offered: StartOverResponse['offered'] = asked.ok ? asked : { ok: false, why: asked.why };
  if (startOver === undefined || startOver.state !== 'ended') return { ...(startOver ? { startOver } : {}), offered };
  const known = it.status === 'paused' ? await kindsWith(db, tenantId, mappingId, 'known') : undefined;
  const of = startOverOf(db, tenantId, mappingId);
  const order = await startOverOrdered(of);
  const removed = order && (await startOverRemoved(of, order, { names: false }));
  // By the removal itself. Somebody can have stopped it after that, while the folders went that they had ticked: then it says that it was stopped, and
  // the migration is at its beginning all the same. An appliance goes by this as well, where its file names another account.
  const cameToItsEnd = removed?.endedAt !== undefined && removed.because === undefined;
  const isADraft = cameToItsEnd && known?.length === 0 ? { isADraft: true as const } : {};
  if (order?.ranAgain) return { offered, ...isADraft };
  // What was asked about the places is asked no more once the migration copied something again: by then they can hold that.
  const { places, ...rest } = startOver;
  const stillAsked = places !== undefined && cameToItsEnd && it.beforeEverySwitch && known !== undefined && !startOver.kinds.some((kind) => known.includes(kind));
  return { startOver: stillAsked ? startOver : rest, offered, ...isADraft };
}

/** What there is to read: whether it can be pressed, and how far the last order is. Undefined for a migration that is not there. */
export async function readStartOverPage(db: PgDatabase, tenantId: string, mappingId: string, now: Date): Promise<StartOverResponse | undefined> {
  const it = await readIt(db, tenantId, mappingId, false);
  if (it === undefined) return undefined;
  const of = startOverOf(db, tenantId, mappingId);
  // Held only where there is something to write: a page asks every few seconds.
  const over = standsInTheWay(await readStartOver(of)) && !it.beforeEverySwitch;
  const held = over ? await readIt(db, tenantId, mappingId, true) : it;
  return held === undefined ? undefined : asServed(db, tenantId, mappingId, held, await toldNow(of, held, now));
}

/** Whether it is starting over, asked at the door of anything else. As the page is told it, so one that a switch ended does not stand in the way. */
export const isStartingOver = async (db: PgDatabase, tenantId: string, mappingId: string): Promise<boolean> =>
  (await startingOverStep(db, tenantId, mappingId)) !== undefined;

/** And at which step that is, for a list of migrations. */
export async function startingOverStep(db: PgDatabase, tenantId: string, mappingId: string, now: Date = new Date()): Promise<StartingOverStep | undefined> {
  const of = startOverOf(db, tenantId, mappingId);
  if (!standsInTheWay(await readStartOver(of))) return undefined;
  const it = await readIt(db, tenantId, mappingId, false);
  const told = it && (await toldNow(of, it, now));
  return told === undefined || told.state === 'ended' ? undefined : told.state;
}

/** Who presses, and on what. */
export interface StartOverPresser {
  readonly mappingId: string;
  /** Who pressed it: a sign-in's subject, or `operator`. */
  readonly actor: string;
  /** What was sent. */
  readonly body?: unknown;
}

/**
 * THE PRESS. It pauses the migration where it runs, and keeps the order, both or neither. One that stands already is the answer of a
 * second press. What stops a pass for the whole organisation (a hold, its closing) the door has asked before.
 */
export async function pressStartOver(db: PgDatabase, tenantId: string, { mappingId, actor, body }: StartOverPresser, now: Date): Promise<StartOverOutcome> {
  const it = await readIt(db, tenantId, mappingId, true);
  if (it === undefined) return NO_SUCH;
  const of = startOverOf(db, tenantId, mappingId);
  const stands = await toldNow(of, it, now);
  if (standsInTheWay(stands)) return { ok: true, body: await asServed(db, tenantId, mappingId, it, stands) };
  const offered = await whatIsOffered(db, tenantId, mappingId, it);
  if (!offered.ok) return offered.refusal;
  const kinds = startOverKindsAsked(body, offered.kinds);
  if (kinds === undefined) return refused(400, START_OVER_KINDS_REQUIRED);

  const before = await startOverOrdered(of);
  const runs = it.status !== 'paused';
  // First the pause: with the order kept, nothing may change the status any more.
  if (runs) await setStatus(db, tenantId, mappingId, { from: it.status, to: 'paused', actor });
  const shared = await sharedThere(db, tenantId, mappingId, kinds);
  const startOver = await orderStartOver(of, { kinds, ...(shared.things > 0 ? { shared } : {}) }, now);
  await record(db, tenantId, { action: START_OVER_ORDERED_ACTION, actor, mappingId, kinds });
  return {
    ok: true,
    body: await asServed(db, tenantId, mappingId, { ...it, status: 'paused' }, startOver),
    forAPass: { written: (await startOverOrdered(of))!, ...(before ? { before } : {}), ...(runs ? { paused: true as const } : {}) },
  };
}

/**
 * THE CONFIRMATION, with the number that stood on the button. Refused where that is no longer what was counted.
 *
 * THE SAME ONE ONCE MORE is no other answer, from a second window or from somebody whose first answer was lost on the way. It is told how far the
 * order is by now. Refused, it read that nothing was removed, while the copies were going.
 */
export async function pressConfirmStartOver(db: PgDatabase, tenantId: string, { mappingId, actor, body }: StartOverPresser, now: Date): Promise<StartOverOutcome> {
  const it = await readIt(db, tenantId, mappingId, true);
  if (it === undefined) return NO_SUCH;
  const of = startOverOf(db, tenantId, mappingId);
  const stands = await toldNow(of, it, now);
  const asked = startOverConfirmation(body);
  const before = await startOverOrdered(of);
  if (asked !== undefined && before?.confirmed?.countedAt === asked.countedAt && before.confirmed.goes === asked.goes) {
    return { ok: true, body: await asServed(db, tenantId, mappingId, it, stands) };
  }
  if (!it.beforeEverySwitch) return refused(409, it.status === 'done' ? START_OVER_FINISHED : START_OVER_AFTER_CUTOVER);
  const noPass = whyNoPass(it);
  if (noPass) return noPass;
  const startOver = asked && (await confirmStartOver(of, asked, now));
  if (asked === undefined || before === undefined || startOver === undefined) return refused(409, START_OVER_COUNT_CHANGED);
  await record(db, tenantId, { action: START_OVER_CONFIRMED_ACTION, actor, mappingId, kinds: startOver.kinds, count: asked.goes });
  return {
    ok: true,
    body: await asServed(db, tenantId, mappingId, it, startOver),
    forAPass: { written: (await startOverOrdered(of))!, before },
  };
}

/** *STOP*, at any step. What went by then is gone, and the migration stays paused. Without an order it is no refusal. */
export async function pressStopStartOver(db: PgDatabase, tenantId: string, { mappingId, actor }: StartOverPresser, now: Date): Promise<StartOverOutcome> {
  const it = await readIt(db, tenantId, mappingId, true);
  if (it === undefined) return NO_SUCH;
  const of = startOverOf(db, tenantId, mappingId);
  const before = await toldNow(of, it, now);
  if (!standsInTheWay(before)) return { ok: true, body: await asServed(db, tenantId, mappingId, it, before) };
  const startOver = await stopStartOver(of, now);
  await record(db, tenantId, { action: START_OVER_STOPPED_ACTION, actor, mappingId, kinds: before!.kinds, count: before!.removed?.goes ?? 0 });
  return { ok: true, body: await asServed(db, tenantId, mappingId, it, startOver) };
}

/** Which places these are, whatever they are called and in whatever order somebody sent them. */
const whichOnes = (places: ReadonlyArray<Pick<StartOverPlace, 'domain' | 'id'>>): string =>
  [...new Set(places.map(({ domain, id }) => JSON.stringify([domain, id])))].sort().join();

/**
 * THE ANSWER ABOUT THE PLACES at the end: which may go. Only ones that the page asks about, and only while the migration is the draft that it was then.
 * The same answer once more is told how far it is, as a confirmation is.
 */
export async function pressStartOverPlaces(db: PgDatabase, tenantId: string, { mappingId, actor, body }: StartOverPresser, now: Date): Promise<StartOverOutcome> {
  const it = await readIt(db, tenantId, mappingId, true);
  if (it === undefined) return NO_SUCH;
  const which = startOverPlacesAsked(body);
  const of = startOverOf(db, tenantId, mappingId);
  const before = await startOverOrdered(of);
  // What was answered is kept as numbers in the list that was asked about, and that list goes once a run has carried the answer out.
  const wasAsked = before?.places === undefined ? [] : ((await startOverRemoved(of, before))?.places?.asked ?? []);
  if (which !== undefined && before?.places !== undefined && whichOnes(before.places.which.flatMap((n) => wasAsked[n] ?? [])) === whichOnes(which)) {
    return { ok: true, body: await asServed(db, tenantId, mappingId, it, await toldNow(of, it, now)) };
  }
  if (!it.beforeEverySwitch) return refused(409, it.status === 'done' ? START_OVER_FINISHED : START_OVER_AFTER_CUTOVER);
  if (which === undefined) return refused(400, START_OVER_PLACES_REQUIRED);
  // To leave them where they are needs no pass, so nothing that stops one stands in its way.
  const noPass = which.length > 0 ? whyNoPass(it) : undefined;
  if (noPass) return noPass;
  const { startOver: asked } = await asServed(db, tenantId, mappingId, it, await readStartOver(of));
  const startOver = before !== undefined && asked?.places !== undefined ? await answerStartOverPlaces(of, which, now) : undefined;
  if (before === undefined || startOver === undefined) return refused(409, START_OVER_PLACES_CHANGED);
  const going = startOver.placesGoing ?? 0;
  await record(db, tenantId, { action: START_OVER_PLACES_ACTION, actor, mappingId, kinds: startOver.kinds, count: going });
  return {
    ok: true,
    body: await asServed(db, tenantId, mappingId, it, startOver),
    ...(going > 0 ? { forAPass: { written: (await startOverOrdered(of))!, before } } : {}),
  };
}

/**
 * No pass could be asked for with it, so the press did nothing: what was ordered before it stands again, and a migration that it paused
 * runs again. Nothing where somebody pressed something else since.
 */
export async function takeBackStartOver(db: PgDatabase, tenantId: string, { mappingId, actor }: StartOverPresser, press: StartOverPress): Promise<void> {
  const it = await readIt(db, tenantId, mappingId, true);
  if (it === undefined) return;
  const of = startOverOf(db, tenantId, mappingId);
  if (JSON.stringify(await startOverOrdered(of)) !== JSON.stringify(press.written)) return;
  await withdrawStartOver(of, press.before);
  if (press.paused && it.status === 'paused') await setStatus(db, tenantId, mappingId, { from: 'paused', to: 'active', actor });
}

/** As every door changes a migration's status: the row, its data types, and the record of it. */
async function setStatus(db: PgDatabase, tenantId: string, mappingId: string, change: { from: string; to: 'paused' | 'active'; actor: string }): Promise<void> {
  const { from, to, actor } = change;
  await db
    .update(schemaPg.mailboxMapping)
    .set({ status: to, updatedAt: new Date() })
    .where(and(eq(schemaPg.mailboxMapping.id, mappingId), eq(schemaPg.mailboxMapping.tenantId, tenantId)));
  await movePathsWithMapping(db, tenantId, mappingId, { from, to });
  await recordMappingStatusChange(db, tenantId, { mappingId, from, to, actor, via: 'start_over' });
}

/** Who pressed it: ids, kinds and a number. */
async function record(
  db: PgDatabase,
  tenantId: string,
  { action, actor, mappingId, kinds, count }: { action: string; actor: string; mappingId: string; kinds: readonly DiscoveryDomain[]; count?: number },
): Promise<void> {
  await new PgLedger(db).recordAuditEvent(tenantId as TenantId, {
    actor,
    action,
    entity: 'mapping',
    detail: { mappingId, kinds, ...(count !== undefined ? { count } : {}) },
  });
}
