// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE PRESS FOR THE OLD COPIES OF ALL FILES THAT MOVED (0058 T31, 2027-01-02; ADR-0030, amended).
 *
 * *Remove the old copy* is for one row, and it is refused while more than a fifth of all files wait as moved: at that
 * scale it is in doubt how the pairs were made. So somebody who gives a large folder another name was left with thousands
 * of old copies and no way to be rid of them but by hand. So was everybody whose files from Dropbox an earlier version had
 * copied into a folder whose name had other capitals (0055 T4).
 *
 * WHERE THE OLD ACCOUNT GIVES A FILE A NUMBER, NOTHING OF THAT IS IN DOUBT. This press is for those rows alone
 * (`areOneFile`): both copies are ours, they have one number in the old account, and what is in them is the same. A file that
 * somebody keeps in two folders has a number in each, so neither of its copies is ever among them.
 *
 * WHAT IS PRESSED IS AN ORDER. It is kept with the migration, and a pass carries it out once it has read the files
 * (`removeOldCopiesAsOrdered` in core), each through the gates of the press for one. So the page can be closed, and a list of
 * any length gets to its end over several passes. It is three entries beside the cursors: what was ordered and for which rows,
 * which the doors write, and how far it is, which the pass writes, so neither overwrites the other. Where one of the first two
 * is lost, nothing is removed.
 */

import type { DiscoveryDomain } from './discovery.ts';
import type { MappingId, TenantId } from './ids.ts';
import { mayOfferRelocationApply } from './operating-contract.ts';
import { OLD_COPIES_LISTED_KEY, OLD_COPIES_ORDERED_KEY, OLD_COPIES_REMOVED_KEY, type CursorStore, type ItemMove } from './ports.ts';

/** A file's row, as far as it says which file it is and what is in our copy of it. */
export interface CopyOfAFile {
  readonly status?: string | undefined;
  readonly sourceRef?: string | null | undefined;
  readonly contentHash?: string | null | undefined;
}

const written = ({ status }: CopyOfAFile): boolean => status === 'copied' || status === 'updated';

/**
 * Whether these two are copies of ONE file beyond doubt: both written by this migration, with one number in the old account,
 * and with the same content. What is not recorded is never the same. The list says it only while the file is where the new one
 * stands, and not where it went on to a name under which something stood already (`listMoves`).
 */
export function areOneFile(old: CopyOfAFile, now: CopyOfAFile): boolean {
  return (
    written(old) && written(now) &&
    !!old.sourceRef && old.sourceRef === now.sourceRef &&
    !!old.contentHash && old.contentHash === now.contentHash
  );
}

/** What a press for all of them names: how many, and the newest of the rows that were on the page. */
export interface OldCopiesAsked {
  readonly count: number;
  /** The latest `recordedAt` among them. What is told as moved later was not among them, and waits for a press of its own. */
  readonly upTo: string;
}

/**
 * The rows that one press is for, out of those on *Moved*: open, and of one file beyond doubt. One rule for the page that
 * counts them, the door that checks the count, and the pass that removes them.
 */
export function oldCopiesOf(
  moves: readonly ItemMove[],
  { afterCutover = [], upTo }: { readonly afterCutover?: readonly DiscoveryDomain[]; readonly upTo?: string } = {},
): ItemMove[] {
  const until = upTo === undefined ? Number.POSITIVE_INFINITY : Date.parse(upTo);
  return moves.filter(
    (one) =>
      one.domain === 'file' && one.sameFile === true && mayOfferRelocationApply(one, afterCutover) &&
      one.recordedAt !== undefined && Date.parse(one.recordedAt) <= until,
  );
}

/** What the press of a page names of these rows, or undefined where there is none. */
export function askedFor(rows: readonly ItemMove[]): OldCopiesAsked | undefined {
  const newest = rows.reduce<string | undefined>(
    (latest, { recordedAt }) => (recordedAt !== undefined && (latest === undefined || Date.parse(recordedAt) > Date.parse(latest)) ? recordedAt : latest),
    undefined,
  );
  return newest === undefined ? undefined : { count: rows.length, upTo: newest };
}

/** A request for them as a door reads it: how many, and up to when. Or the refusal it gets. */
export type OldCopiesRequest =
  | { readonly ok: true; readonly asked: OldCopiesAsked }
  | { readonly ok: false; readonly refusal: { readonly error: 'count_required'; readonly message: string } };

export function oldCopiesAsked(body: unknown): OldCopiesRequest {
  const sent = (typeof body === 'object' && body !== null ? body : {}) as { readonly count?: unknown; readonly upTo?: unknown };
  const { count, upTo } = sent;
  if (typeof count === 'number' && Number.isSafeInteger(count) && count > 0 && typeof upTo === 'string' && upTo.length <= 64 && !Number.isNaN(Date.parse(upTo))) {
    return { ok: true, asked: { count, upTo } };
  }
  return {
    ok: false,
    refusal: {
      error: 'count_required',
      message:
        'Say how many old copies there are, and when the newest of them was told as moved: count, a whole number, and ' +
        'upTo, the latest recordedAt of the rows with sameFile on the list. Nothing was removed.',
    },
  };
}

/** What a press gets where the list is no longer the one that its page showed. */
export const OLD_COPIES_CHANGED = {
  error: 'list_changed',
  message: 'The list changed since you opened this page, so nothing was removed. Look at it again, and press once more.',
  messageNl: 'De lijst is veranderd sinds u deze pagina opende, dus er is niets verwijderd. Bekijk de lijst opnieuw en druk nog een keer.',
} as const;

/** What it gets once the files have switched over. */
export const OLD_COPIES_AFTER_CUTOVER = {
  error: 'after_cutover',
  message:
    'You have switched over for files, so what happens in the old account removes nothing in the new one any more. Nothing ' +
    'was removed. To be rid of an old copy, delete it in the new account yourself.',
  messageNl:
    'U bent overgestapt voor bestanden. Wat in het oude account gebeurt, verwijdert dus niets meer in het nieuwe. Er is niets ' +
    'verwijderd. Wilt u een oude kopie kwijt, verwijder die dan zelf in het nieuwe account.',
} as const;

/** And what it gets where no pass copies files: then nobody would carry it out. */
export const OLD_COPIES_NOT_RUNNING = {
  error: 'not_running',
  message: 'This migration does not copy files at the moment, and the old copies go while it does. Nothing was removed. Let it run again first.',
  messageNl: 'Deze migratie kopieert op dit moment geen bestanden, en daarbij gaan de oude kopieën weg. Er is niets verwijderd. Laat de migratie eerst weer lopen.',
} as const;

/** Why an order ended before each was asked, beside the refusal's codes: somebody stopped it. */
export const STOPPED_BY_HAND = 'stopped_by_hand';
/** And why an old copy stays, beside them: the new account gave no answer that says what became of it. Several in a row end an order. */
export const NO_ANSWER = 'no_answer';

/** An order and how far it is, as both editions tell it on *Moved in the old account*. */
export interface OldCopiesOrder {
  readonly orderedAt: string;
  /** How many it is for, as somebody confirmed it. */
  readonly count: number;
  /** How many of them are gone from the new account. */
  readonly removed: number;
  /** And how many stay, by why: a refusal's code, or `no_answer`. */
  readonly stayed: ReadonlyArray<{ readonly code: string; readonly count: number }>;
  /** `going`: a pass begins with it, or goes on. `done`: each was asked. `stopped`: it ended before that. */
  readonly state: 'going' | 'done' | 'stopped';
  /** Why it ended before that: `stopped_by_hand`, `no_answer`, or the code of a refusal that is about all of them. */
  readonly stoppedBecause?: string;
  readonly endedAt?: string;
  /** One that is going, while no pass copies files: the migration is paused, or files were stopped. It goes on once one does. */
  readonly waits?: true;
}

/**
 * What the three doors answer, in both editions, beside `…/moves`: `GET …/moves/old-copies` how far it is, `POST` with
 * `OldCopiesAsked` the order, and `POST …/moves/old-copies/stop` that nothing more goes. Absent where nobody pressed it.
 */
export interface OldCopiesResponse {
  readonly oldCopies?: OldCopiesOrder;
}

/** What was ordered, as the doors keep it. `at` is what a pass knows it by. */
interface Ordered extends OldCopiesAsked {
  readonly at: string;
  /** Ended before a pass was through with it: by somebody, or by what became of the migration (`because`). */
  readonly stoppedAt?: string;
  readonly because?: string;
}

/** For which rows, by their keys. An entry of its own: a pass asks before each file whether the order stands, and this one is long. */
interface Listed {
  readonly of: string;
  readonly keys: readonly string[];
}

/** How far it is, as a pass keeps it: of which order, and the key of the last row that was asked about. */
export interface OldCopiesGone {
  readonly of: string;
  readonly removed: number;
  readonly stayed: Readonly<Record<string, number>>;
  readonly after?: string;
  /** The keys of those that are being removed now. Only there while they are, so what stands here at a pass's begin is of one that was cut off. */
  readonly now?: readonly string[];
  /**
   * When a round got further with it and its time was up. The next round need not wait for the schedule then, and whoever has passes run asks
   * `goesOnAtOnce`. Not where a round ended for another reason, or came to none of them: that one has nothing to win by another at once.
   */
  readonly goesOnAt?: string;
  readonly endedAt?: string;
  readonly because?: string;
}

/**
 * WHETHER THE NEXT ROUND OF AN ORDER NEED NOT WAIT FOR THE SCHEDULE (0058 T32): the last one got further with it, its time was up, and no pass
 * has begun since. `kept` is what the passes keep of the order, as the books have it.
 *
 * So each round that wants another has removed something, or has been told why it may not. One that fails, or comes to none of them, leaves the
 * time of the round before it, and by then a pass has begun since: then the schedule decides again.
 */
export function goesOnAtOnce(kept: string | undefined, lastBegan: Date | null): boolean {
  if (kept === undefined || !kept.includes('goesOnAt')) return false;
  try {
    const gone = JSON.parse(kept) as Partial<OldCopiesGone> | null;
    return typeof gone?.goesOnAt === 'string' && gone.endedAt === undefined && Date.parse(gone.goesOnAt) > (lastBegan?.getTime() ?? 0);
  } catch {
    return false;
  }
}

/** Whose order it is. */
export interface OfAMigration {
  readonly cursors: CursorStore;
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  /**
   * How many of the old copies under these keys are gone, by the books. For whoever tells an order: a pass that is cut off has not
   * counted those that it was removing, and where nobody goes on with the order, no other pass does.
   */
  readonly wentOf?: (keys: readonly string[]) => Promise<number>;
}

/** What stands under this key, where it can be read. What cannot be is no order, and then nothing is removed. */
async function kept<T>({ cursors, tenantId, mappingId }: OfAMigration, key: string, isOne: (found: Partial<T>) => boolean): Promise<T | undefined> {
  const value = (await cursors.get(tenantId, mappingId, key))?.value;
  if (typeof value !== 'string') return undefined;
  try {
    const found = JSON.parse(value) as Partial<T> | null;
    return found !== null && typeof found === 'object' && isOne(found) ? (found as T) : undefined;
  } catch {
    return undefined;
  }
}

const orderOf = (of: OfAMigration) =>
  kept<Ordered>(of, OLD_COPIES_ORDERED_KEY, ({ at, upTo, count }) => typeof at === 'string' && typeof upTo === 'string' && typeof count === 'number');
const goneOf = (of: OfAMigration) =>
  kept<OldCopiesGone>(of, OLD_COPIES_REMOVED_KEY, ({ of: order, removed, stayed }) => typeof order === 'string' && typeof removed === 'number' && typeof stayed === 'object' && stayed !== null);

function asServed(order: Ordered, gone: OldCopiesGone | undefined): OldCopiesOrder {
  const endedAt = gone?.endedAt ?? order.stoppedAt;
  const because = gone?.endedAt !== undefined ? gone.because : order.stoppedAt !== undefined ? (order.because ?? STOPPED_BY_HAND) : undefined;
  return {
    orderedAt: order.at,
    count: order.count,
    removed: gone?.removed ?? 0,
    stayed: Object.entries(gone?.stayed ?? {}).map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count || (a.code < b.code ? -1 : 1)),
    state: endedAt === undefined ? 'going' : because === undefined ? 'done' : 'stopped',
    ...(because !== undefined ? { stoppedBecause: because } : {}),
    ...(endedAt !== undefined ? { endedAt } : {}),
  };
}

/** The last order for the old copies of this migration, and how far it is. Undefined where nobody pressed it. */
export async function readOldCopiesOrder(of: OfAMigration): Promise<OldCopiesOrder | undefined> {
  const order = await orderOf(of);
  if (order === undefined) return undefined;
  const gone = await goneOf(of);
  if (gone?.of !== order.at) return asServed(order, undefined);
  return asServed(order, gone.now === undefined || of.wentOf === undefined ? gone : { ...gone, removed: gone.removed + (await of.wentOf(gone.now)) });
}

/**
 * An order as it stands for whoever looks now, by what the migration says of its files: whether the old account still decides what
 * there is, and whether a pass copies them. Nothing carries out one whose files have switched over, or whose migration is finished,
 * so that one has ended. Where no pass copies files for a while, it waits.
 */
export function oldCopiesNow(
  order: OldCopiesOrder | undefined,
  now: { readonly decides: boolean; readonly runs: boolean; readonly finished: boolean },
): OldCopiesOrder | undefined {
  if (order?.state !== 'going' || (now.decides && now.runs)) return order;
  const because = now.finished ? OLD_COPIES_NOT_RUNNING.error : now.decides ? undefined : OLD_COPIES_AFTER_CUTOVER.error;
  return because === undefined ? { ...order, waits: true } : { ...order, state: 'stopped', stoppedBecause: because };
}

/**
 * The order as whoever looks now is told it (`oldCopiesNow`). One that has ended by what became of the migration is ended here for
 * good: a switch can be undone, and nothing goes on then that somebody read was over.
 */
export async function tellOldCopies(of: OfAMigration, order: OldCopiesOrder, now: Parameters<typeof oldCopiesNow>[1], at: Date): Promise<OldCopiesOrder | undefined> {
  const told = oldCopiesNow(order, now);
  return order.state === 'going' && told?.state === 'stopped' ? stopOldCopies(of, at, told.stoppedBecause) : told;
}

/** Keep what somebody ordered, and for which rows. One that is still going stays what it was, and is the answer. */
export async function orderOldCopies(of: OfAMigration, rows: readonly ItemMove[], now: Date): Promise<OldCopiesOrder> {
  const before = await readOldCopiesOrder(of);
  if (before?.state === 'going') return before;
  const asked = askedFor(rows);
  if (asked === undefined) throw new Error('An order for old copies names at least one of them.');
  // A pass knows an order by its time, so no two have the same.
  const at = (before !== undefined && Date.parse(before.orderedAt) >= now.getTime() ? new Date(Date.parse(before.orderedAt) + 1) : now).toISOString();
  const listed: Listed = { of: at, keys: rows.map(({ naturalKeyHash }) => naturalKeyHash) };
  await of.cursors.set(of.tenantId, of.mappingId, OLD_COPIES_LISTED_KEY, { value: JSON.stringify(listed) });
  const order: Ordered = { at, ...asked };
  await of.cursors.set(of.tenantId, of.mappingId, OLD_COPIES_ORDERED_KEY, { value: JSON.stringify(order) });
  return asServed(order, undefined);
}

/** Nothing more goes: what was removed by then is gone, and the rest stays as it is. By somebody, unless it says why. */
export async function stopOldCopies(of: OfAMigration, now: Date, because?: string): Promise<OldCopiesOrder | undefined> {
  const order = await orderOf(of);
  const before = await readOldCopiesOrder(of);
  if (order === undefined || before?.state !== 'going') return before;
  const stopped: Ordered = { ...order, stoppedAt: now.toISOString(), ...(because !== undefined ? { because } : {}) };
  await of.cursors.set(of.tenantId, of.mappingId, OLD_COPIES_ORDERED_KEY, { value: JSON.stringify(stopped) });
  return readOldCopiesOrder(of);
}

/** As if it was never pressed: for a door that kept an order and could then not have a pass begin with it. */
export async function withdrawOldCopies({ cursors, tenantId, mappingId }: OfAMigration): Promise<void> {
  await cursors.set(tenantId, mappingId, OLD_COPIES_ORDERED_KEY, { value: '' });
}

/** For the pass: the order that is going, and how far it is. Undefined where there is none to carry out. */
export async function oldCopiesUnderWay(of: OfAMigration): Promise<{ readonly upTo: string; readonly gone: OldCopiesGone } | undefined> {
  const order = await orderOf(of);
  if (order === undefined || order.stoppedAt !== undefined) return undefined;
  const gone = await goneOf(of);
  if (gone?.of !== order.at) return { upTo: order.upTo, gone: { of: order.at, removed: 0, stayed: {} } };
  return gone.endedAt === undefined ? { upTo: order.upTo, gone } : undefined;
}

/** For the pass: for which rows the order is that was given at this time. Undefined where that is lost, and then it is for none. */
export async function oldCopiesListed(of: OfAMigration, at: string): Promise<ReadonlySet<string> | undefined> {
  const listed = await kept<Listed>(of, OLD_COPIES_LISTED_KEY, ({ of: order, keys }) => typeof order === 'string' && Array.isArray(keys));
  return listed?.of === at ? new Set(listed.keys) : undefined;
}

/** For the pass: what the one before it was cut off at, whichever order that was for, and also where somebody stopped it since. */
export async function oldCopiesCutOff(of: OfAMigration): Promise<(OldCopiesGone & { readonly now: readonly string[] }) | undefined> {
  const gone = await goneOf(of);
  return gone?.now === undefined ? undefined : { ...gone, now: gone.now };
}

/** For the pass: how far it is. */
export async function noteOldCopiesGone({ cursors, tenantId, mappingId }: OfAMigration, gone: OldCopiesGone): Promise<void> {
  await cursors.set(tenantId, mappingId, OLD_COPIES_REMOVED_KEY, { value: JSON.stringify(gone) });
}
