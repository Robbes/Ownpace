// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE OLD COPIES OF ALL FILES THAT MOVED, REMOVED AS SOMEBODY ORDERED THEM WITH ONE PRESS
 * (0058 T31, 2027-01-02; ADR-0030, amended). Which rows one press is for, and how an order is kept, is in
 * shared (`old-copies.ts`). This is the pass's half: both editions call it once a pass has read the files.
 *
 * - **Each through every gate of the press for one** (`applyRelocation`), and one more: both copies are of one file beyond
 *   doubt. So the two that are measured over the whole list are asked otherwise. Whether the list of what is gone looks wrong
 *   is asked once, before the first. How many moved at once is not asked, for it stands for a doubt that no pair here leaves.
 * - **In turn**, the next only once the one before it has answered (ADR-0024).
 * - **Only the rows that the page showed**, by their keys. One that is beyond doubt since is for the next press.
 * - **A refusal stays, and is counted by its code.** The row is still on the list, with a press of its own. An order asks
 *   about each row once. How far it is, is kept after each of them: a pass can be killed, and the count is right all the same.
 * - **It ends at an answer that is about all of them**: the switch, a list of deletions that looks wrong, a target that
 *   removes nothing or cannot be asked, a removal that could not be written down. And where the new account gave no answer
 *   several times in a row. Whoever pressed it reads why, and presses again.
 * - **It stops between two** when somebody says so, when the pass is told to stop, and when its time is up. The next pass goes
 *   on after the last one that was asked.
 */

import {
  NO_ANSWER,
  OLD_COPIES_AFTER_CUTOVER,
  OLD_COPIES_CHANGED,
  PASS_REREAD_EVERY_MS,
  log,
  noteOldCopiesGone,
  oldCopiesListed,
  oldCopiesOf,
  oldCopiesUnderWay,
  orderOldCopies,
  readOldCopiesOrder,
  type CursorStore,
  type OldCopiesAsked,
  type OldCopiesGone,
  type OldCopiesOrder,
  type RemovalKind,
} from '@openmig/shared';
import { applyRelocation, massDeletionCheck, type ApplyDeletionDeps, type ApplyDeletionOutcome, type ApplyRefusal } from './apply-deletion.ts';

/** How long one pass spends on them at most, so that the rest of a migration has its turn. */
export const OLD_COPIES_IN_ONE_PASS_MS = 15 * 60_000;

/** And when it stops with them in any case, counted from when the pass began: well within the hour that a pass has. */
export const OLD_COPIES_UNTIL_IN_A_PASS_MS = 55 * 60_000;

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
  /** Where the edition keeps a record of each removal. */
  readonly onRemoved?: (one: { readonly naturalKeyHash: string; readonly kind: RemovalKind }) => Promise<void>;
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
  const underWay = await oldCopiesUnderWay(of);
  if (underWay === undefined) return undefined;

  let gone: OldCopiesGone = underWay.gone;
  const [removedBefore, stayedBefore] = [gone.removed, sum(gone.stayed)];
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

  const rows = oldCopiesOf(await ledger.listMoves(tenantId, mappingId, domain), { upTo: underWay.upTo })
    .map(({ naturalKeyHash }) => naturalKeyHash)
    .sort()
    .filter((key) => listed.has(key) && (gone.after === undefined || key > gone.after));

  let [silent, askedAt] = [0, Date.now()];
  for (const naturalKeyHash of rows) {
    const now = Date.now();
    // Asked before each, so that a *Stop* is one: what was sent is over, and nothing more is. Where it was pressed again since,
    // that is another order, and the next pass begins with it.
    if ((await oldCopiesUnderWay(of))?.gone.of !== gone.of) return said('by_hand');
    let stops: string | null = null;
    if (whyItStops && now - askedAt >= PASS_REREAD_EVERY_MS) {
      stops = await whyItStops();
      askedAt = now;
    }
    if (stops !== null || now >= until) return said('goes_on', stops ?? undefined);

    let outcome: ApplyDeletionOutcome | undefined;
    try {
      outcome = await applyRelocation({ ...deps, oneOfMany: true }, naturalKeyHash);
    } catch (err) {
      // What became of it is not known. It is still on the list, and the next press finds out.
      log.error(`[old-copies] ${domain}: no answer about the old copy of ${naturalKeyHash.slice(0, 12)}:`, err);
    }
    const isGone = outcome !== undefined && (outcome.ok || GONE_ALL_THE_SAME.has(outcome.code));
    const why = outcome === undefined ? NO_ANSWER : outcome.ok ? undefined : outcome.code;
    gone = {
      ...gone,
      after: naturalKeyHash,
      ...(isGone ? { removed: gone.removed + 1 } : { stayed: { ...gone.stayed, [why!]: (gone.stayed[why!] ?? 0) + 1 } }),
    };
    await noteOldCopiesGone(of, gone);
    if (outcome?.ok) await onRemoved?.({ naturalKeyHash, kind: outcome.kind });

    silent = outcome === undefined ? silent + 1 : 0;
    if (outcome !== undefined && !outcome.ok && ABOUT_ALL.has(outcome.code)) return end(outcome.code);
    if (silent >= SILENT_IN_A_ROW) return end(NO_ANSWER);
  }
  return end();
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
