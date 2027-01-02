// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE OLD COPIES OF ALL FILES THAT MOVED, REMOVED AS SOMEBODY ORDERED THEM WITH ONE PRESS
 * (0058 T31, 2027-01-02; ADR-0030, amended). Which rows one press is for, and how an order is kept, is in
 * shared (`old-copies.ts`). This is the pass's half: both editions call it once a pass has read the files.
 *
 * - **Each through every gate of the press for one** (`applyRelocation`), and one more: both copies are of one file beyond
 *   doubt. So the two that are measured over the whole list are asked otherwise. Whether the list of what is gone looks wrong
 *   is asked once, before the first. How many moved at once is not asked, for it stands for a doubt that no pair here leaves.
 * - **A few at a time** (`OLD_COPIES_AT_ONCE`, T32), and never two that have to do with each other (`apartFromEachOther`): where two files changed
 *   places, each one's new copy stands where the other's old one did, and side by side each would be found there by the other.
 *   The next few go only once these have answered. One that gave no answer beside others is asked once more by itself, if nobody
 *   stopped it since and nothing else says that it is over.
 * - **Only the rows that the page showed**, by their keys. One that is beyond doubt since is for the next press.
 * - **A refusal stays, and is counted by its code.** The row is still on the list, with a press of its own. An order asks
 *   about each row once. How far it is, is kept after each few, and which ones are going before that. A pass can be killed: the next
 *   one counts in the books what went, and until then whoever tells the order does (`wentOf`).
 * - **It ends at an answer that is about all of them**: the switch, a list of deletions that looks wrong, a target that
 *   removes nothing or cannot be asked, a removal that could not be written down. And where the new account gave no answer
 *   several times in a row. Whoever pressed it reads why, and presses again.
 * - **It stops between two** when somebody says so, when the pass is told to stop, and when its time is up. The next pass goes
 *   on after the last one that was asked.
 */

import {
  DEFAULT_CONCURRENCY,
  NO_ANSWER,
  OLD_COPIES_AFTER_CUTOVER,
  OLD_COPIES_CHANGED,
  PASS_REREAD_EVERY_MS,
  canSayNamesAreApart,
  log,
  noteOldCopiesGone,
  oldCopiesCutOff,
  oldCopiesListed,
  oldCopiesOf,
  oldCopiesUnderWay,
  orderOldCopies,
  readOldCopiesOrder,
  type CursorStore,
  type Ledger,
  type MappingId,
  type OldCopiesAsked,
  type OldCopiesGone,
  type OldCopiesOrder,
  type RemovalKind,
  type TenantId,
} from '@openmig/shared';
import { applyRelocation, massDeletionCheck, type ApplyDeletionDeps, type ApplyDeletionOutcome, type ApplyRefusal } from './apply-deletion.ts';
import { CopiesOnADisk, nameOnADisk } from './two-names-in-one.ts';

/** How long one pass spends on them at most, so that the rest of a migration has its turn. */
export const OLD_COPIES_IN_ONE_PASS_MS = 15 * 60_000;

/** And when it stops with them in any case, counted from when the pass began: well within the hour that a pass has. */
export const OLD_COPIES_UNTIL_IN_A_PASS_MS = 55 * 60_000;

/** So many at a time, as a pass copies. */
export const OLD_COPIES_AT_ONCE = DEFAULT_CONCURRENCY;

/** So many in a row without an answer, and the order ends: then it is the new account, and not a file. */
export const SILENT_IN_A_ROW = 5;

/** The refusals that are about all of them, and not about the one that was asked. */
const ABOUT_ALL: ReadonlySet<ApplyRefusal> = new Set<ApplyRefusal>([
  'after_cutover',
  'target_cannot_remove',
  'target_cannot_confirm',
  'mass_deletion_suspected',
  'removed_not_recorded',
  'removed_record_pending',
]);

/** The copy is gone all the same, though we could not write it down, or somebody else had removed it. */
const GONE_ALL_THE_SAME: ReadonlySet<ApplyRefusal> = new Set<ApplyRefusal>(['removed_not_recorded', 'removed_record_pending', 'already_applied']);

export interface OldCopiesDeps extends Omit<ApplyDeletionDeps, 'oneOfMany'> {
  readonly cursors: CursorStore;
  /** Why this pass stops, or null where it goes on: paused, taken back, closed. Asked now and then. */
  readonly whyItStops?: () => Promise<string | null>;
  /**
   * Where the edition keeps a record of each removal. Several can come at once. With `since` it is one that a pass before this was cut off at:
   * that one can have written its record already, so it gets one only where it has none since then, and what became of it is not known any more.
   */
  readonly onRemoved?: (one: { readonly naturalKeyHash: string; readonly kind?: RemovalKind; readonly since?: string }) => Promise<void>;
  /** So many at a time, where a pass of this migration does fewer than `OLD_COPIES_AT_ONCE`. */
  readonly concurrency?: number;
}

/** What one pass did of an order. */
export interface OldCopiesInThisPass {
  readonly removed: number;
  /** Asked about, and left where they are. */
  readonly stayed: number;
  /** `goes_on`: its time was up, or the pass was told to stop. `done` and `stopped`: the order has ended. `by_hand`: somebody stopped it. */
  readonly ended: 'goes_on' | 'done' | 'stopped' | 'by_hand';
  readonly because?: string;
}

/**
 * Carry out what was ordered, until `until` at most (milliseconds since 1970). Undefined where nothing was.
 */
export async function removeOldCopiesAsOrdered(deps: OldCopiesDeps, until: number): Promise<OldCopiesInThisPass | undefined> {
  const { tenantId, mappingId, domain, ledger, cursors, whyItStops, onRemoved } = deps;
  const of = { cursors, tenantId, mappingId };
  const late = await takeDownTheCutOff(deps);
  const underWay = await oldCopiesUnderWay(of);
  if (underWay === undefined) return undefined;

  let gone: OldCopiesGone = underWay.gone;
  // Those of a pass that was cut off are in this one's report, for that one never gave any.
  const [removedBefore, stayedBefore] = [gone.removed - (late?.of === gone.of ? late.went : 0), sum(gone.stayed)];
  const said = (ended: OldCopiesInThisPass['ended'], because?: string): OldCopiesInThisPass => {
    const report = { removed: gone.removed - removedBefore, stayed: sum(gone.stayed) - stayedBefore, ended, ...(because !== undefined ? { because } : {}) };
    log.warn(
      `[old-copies] ${domain}: ${report.removed} old cop${report.removed === 1 ? 'y' : 'ies'} of files that moved removed by one press of their ` +
        `owner, ${report.stayed} left where they are. ${IN_WORDS[ended]}${because !== undefined ? ` (${because})` : ''}`,
    );
    return report;
  };
  /** The order is over, and why where that is before its end. */
  const end = async (because?: string): Promise<OldCopiesInThisPass> => {
    gone = { ...gone, endedAt: new Date().toISOString(), ...(because !== undefined ? { because } : {}) };
    await noteOldCopiesGone(of, gone);
    return said(because === undefined ? 'done' : 'stopped', because);
  };

  // Once for all of them, before the first. `applyRelocation` asks the switch again for each.
  if (!(await deps.stillTheAuthority())) return end('after_cutover');
  const wrong = await massDeletionCheck(deps);
  if (wrong) return end(wrong.code);

  const listed = await oldCopiesListed(of, gone.of);
  // Lost, and then nothing says for which rows somebody pressed.
  if (listed === undefined) return end(OLD_COPIES_CHANGED.error);

  // HOW MANY WENT, THE BOOKS SAY, and not what was noted last: somebody can have pressed again while a pass still had a few of the order before.
  const moves = await ledger.listMoves(tenantId, mappingId, domain);
  gone = { ...gone, removed: Math.max(gone.removed, moves.filter(({ decided, naturalKeyHash }) => decided === 'applied' && listed.has(naturalKeyHash)).length) };
  await noteOldCopiesGone(of, gone);

  const rows = oldCopiesOf(moves, { upTo: underWay.upTo })
    .map(({ naturalKeyHash }) => naturalKeyHash)
    .sort()
    .filter((key) => listed.has(key) && (gone.after === undefined || key > gone.after));

  const onADisk = new CopiesOnADisk(ledger, tenantId, mappingId, domain, canSayNamesAreApart(deps.target));
  /** One of them, through the gates. What was thrown, where what became of it is not known: it is still on the list. */
  const ask = async (naturalKeyHash: string): Promise<ApplyDeletionOutcome | { readonly threw: unknown }> => {
    let outcome: ApplyDeletionOutcome;
    try {
      outcome = await applyRelocation({ ...deps, oneOfMany: true, onADisk }, naturalKeyHash);
    } catch (threw) {
      return { threw };
    }
    if (outcome.ok) await onRemoved?.({ naturalKeyHash, kind: outcome.kind });
    return outcome;
  };

  let [silent, askedAt, next] = [0, Date.now(), 0];
  let stops: string | null = null;
  /**
   * Whether nothing more is to be sent, and why. Asked before each few, and before each one that is asked once more, so that a *Stop* is
   * one: what was sent is over, and nothing more is. Where it was pressed again since, that is another order, and the next pass begins
   * with it.
   */
  const isOver = async (): Promise<'by_hand' | 'goes_on' | undefined> => {
    if ((await oldCopiesUnderWay(of))?.gone.of !== gone.of) return 'by_hand';
    if (stops === null && whyItStops && Date.now() - askedAt >= PASS_REREAD_EVERY_MS) {
      askedAt = Date.now();
      stops = await whyItStops();
    }
    return stops !== null || Date.now() >= until ? 'goes_on' : undefined;
  };
  const atOnce = Math.max(1, Math.min(OLD_COPIES_AT_ONCE, deps.concurrency ?? OLD_COPIES_AT_ONCE));
  while (next < rows.length) {
    const over = await isOver();
    if (over === 'goes_on' && stops === null && next > 0) {
      gone = { ...gone, goesOnAt: new Date().toISOString() };
      await noteOldCopiesGone(of, gone);
    }
    if (over !== undefined) return said(over, over === 'goes_on' ? (stops ?? undefined) : undefined);

    const few = await apartFromEachOther(deps, rows.slice(next, next + atOnce));
    next += few.length;
    await noteOldCopiesGone(of, { ...gone, now: few });
    const answered = await Promise.allSettled(few.map(ask));
    // A removal whose record could not be kept fails the pass, as it did, once none of them is on its way any more.
    for (const one of answered) if (one.status === 'rejected') throw one.reason;
    const answers = answered.flatMap((one) => (one.status === 'fulfilled' ? [one.value] : []));
    const endsAll = (one: ApplyDeletionOutcome | { readonly threw: unknown }): boolean => 'ok' in one && !one.ok && ABOUT_ALL.has(one.code);
    // A server can say no to one for the sake of another beside it: both are in one folder, say, and it locks that. So it is asked by itself,
    // and only while there is still somebody who wants it.
    for (const [nth, answer] of few.length > 1 ? answers.entries() : []) {
      if (!('threw' in answer)) continue;
      if (answers.some(endsAll) || (await isOver()) !== undefined) break;
      answers[nth] = await ask(few[nth]!);
    }

    let aboutAll: ApplyRefusal | undefined;
    for (const [nth, answer] of answers.entries()) {
      if ('threw' in answer) log.error(`[old-copies] ${domain}: no answer about the old copy of ${few[nth]!.slice(0, 12)}:`, answer.threw);
      const outcome = 'threw' in answer ? undefined : answer;
      const isGone = outcome !== undefined && (outcome.ok || GONE_ALL_THE_SAME.has(outcome.code));
      const why = outcome === undefined ? NO_ANSWER : outcome.ok ? undefined : outcome.code;
      gone = {
        ...gone,
        after: few[nth]!,
        ...(isGone ? { removed: gone.removed + 1 } : { stayed: { ...gone.stayed, [why!]: (gone.stayed[why!] ?? 0) + 1 } }),
      };
      silent = outcome === undefined ? silent + 1 : 0;
      if (outcome !== undefined && !outcome.ok && ABOUT_ALL.has(outcome.code)) aboutAll ??= outcome.code;
    }
    await noteOldCopiesGone(of, gone);
    if (aboutAll !== undefined) return end(aboutAll);
    if (silent >= SILENT_IN_A_ROW) return end(NO_ANSWER);
  }
  return end();
}

/**
 * THE FIRST OF THESE THAT HAVE NOTHING TO DO WITH EACH OTHER, in their order and at least one (0058 T32).
 *
 * That a new copy is there is looked at right before its old one goes. So it must not go in the meantime, and it would where it is the old
 * copy of another file: two files that changed places, or a file that went on from there. So no row stands twice among these, neither as
 * the old copy nor as the new one, and no place either. Places count as one where a disk can take them for one (`nameOnADisk`), for the
 * same reason: then they can be one file. What the books do not say goes by itself, and the gates say why it stays.
 */
export async function apartFromEachOther(
  { tenantId, mappingId, domain, ledger }: Pick<OldCopiesDeps, 'tenantId' | 'mappingId' | 'domain' | 'ledger'>,
  keys: readonly string[],
): Promise<readonly string[]> {
  const rows = await Promise.all(
    keys.map(async (key) => {
      const old = await ledger.find(tenantId, mappingId, domain, key);
      const now = old?.movedToNaturalKeyHash === undefined ? undefined : await ledger.find(tenantId, mappingId, domain, old.movedToNaturalKeyHash);
      return old && now ? [key, now.naturalKeyHash, `/${nameOnADisk(old.targetId)}`, `/${nameOnADisk(now.targetId)}`] : undefined;
    }),
  );
  const taken = new Set<string>();
  let many = 0;
  for (const row of rows) {
    if (row === undefined || row.some((one) => taken.has(one))) break;
    for (const one of row) taken.add(one);
    many++;
  }
  return keys.slice(0, Math.max(1, many));
}

/** Which of these went, by the books. In turn, for a door asks it on the one connection that it has. */
async function wentOfThese(ledger: Pick<Ledger, 'find'>, tenantId: TenantId, mappingId: MappingId, keys: readonly string[]): Promise<readonly string[]> {
  const went: string[] = [];
  for (const key of keys) if ((await ledger.find(tenantId, mappingId, 'file', key))?.deletionAppliedAt !== undefined) went.push(key);
  return went;
}

/** How many of these went: for whoever tells an order (`OfAMigration.wentOf`). */
export const wentByTheBooks =
  (ledger: Pick<Ledger, 'find'>, tenantId: TenantId, mappingId: MappingId) =>
  async (keys: readonly string[]): Promise<number> =>
    (await wentOfThese(ledger, tenantId, mappingId, keys)).length;

/**
 * What a pass that was cut off left open, of whichever order, also one that was stopped after that: those of its last few that went are
 * counted, and get their record. The record first, and the note that they were on their way after it, so that a second cut loses neither.
 */
async function takeDownTheCutOff({ tenantId, mappingId, ledger, cursors, onRemoved }: OldCopiesDeps): Promise<{ readonly of: string; readonly went: number } | undefined> {
  const of = { cursors, tenantId, mappingId };
  const cutOff = await oldCopiesCutOff(of);
  if (cutOff === undefined) return undefined;
  const { now, ...noted } = cutOff;
  const went = await wentOfThese(ledger, tenantId, mappingId, now);
  for (const naturalKeyHash of went) await onRemoved?.({ naturalKeyHash, since: cutOff.of });
  await noteOldCopiesGone(of, { ...noted, removed: noted.removed + went.length });
  return { of: cutOff.of, went: went.length };
}

/** What the press gets at the door of either edition: the order, or why there is none. */
export type OldCopiesPressed =
  | { readonly ok: true; readonly oldCopies: OldCopiesOrder; /** False where one was going already, and is the answer. */ readonly isNew: boolean }
  | { readonly ok: false; readonly status: 403 | 409; readonly refusal: { readonly error: string; readonly message: string; readonly messageNl?: string } };

/**
 * THE PRESS, as both editions' doors take it. Whether a pass runs for these files at all, the door asks first. An order is kept
 * only for what the page showed: as many rows, up to the same moment. And not where the first pass would end it at once.
 */
export async function pressForOldCopies(
  deps: Omit<ApplyDeletionDeps, 'target' | 'oneOfMany'> & { readonly cursors: CursorStore },
  asked: OldCopiesAsked,
  { decidedBy, now = new Date() }: { readonly decidedBy: string; readonly now?: Date },
): Promise<OldCopiesPressed> {
  const { tenantId, mappingId, domain, ledger, cursors } = deps;
  const of = { cursors, tenantId, mappingId };
  const going = await readOldCopiesOrder(of);
  if (going?.state === 'going') return { ok: true, oldCopies: going, isNew: false };
  if (!(await deps.stillTheAuthority())) return { ok: false, status: 403, refusal: OLD_COPIES_AFTER_CUTOVER };
  const wrong = await massDeletionCheck(deps);
  if (wrong) return { ok: false, status: 403, refusal: { error: wrong.code, message: wrong.reason } };
  const rows = oldCopiesOf(await ledger.listMoves(tenantId, mappingId, domain), { upTo: asked.upTo });
  if (rows.length !== asked.count) return { ok: false, status: 409, refusal: OLD_COPIES_CHANGED };
  const oldCopies = await orderOldCopies(of, rows, now);
  // Who ordered it, and for how many. Each removal has a record of its own where the edition keeps one.
  await ledger.recordAuditEvent(tenantId, { actor: decidedBy, action: 'apply_relocation.all_ordered', entity: 'mapping', detail: { mappingId, count: asked.count } });
  return { ok: true, oldCopies, isNew: true };
}

const sum = (counts: Readonly<Record<string, number>>): number => Object.values(counts).reduce((all, one) => all + one, 0);

const IN_WORDS: Record<OldCopiesInThisPass['ended'], string> = {
  goes_on: 'The next pass goes on with the rest',
  done: 'Each was asked about',
  stopped: 'It ended before the rest',
  by_hand: 'Somebody stopped it',
};
