// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT THE OLD ACCOUNT STILL HOLDS, read whole and written down nowhere (workplan 0190; ADR-0024, amended 2027-01-02).
 *
 * Starting over removes a copy only while the old account has its item. So this is the question that a last copy hangs on, and each
 * answer but `there` keeps the copy where it is:
 *
 * - **It reads as a pass does.** Each kind's own pass hands over how its source is listed and how an item gets its key
 *   (`PassClock.insteadOfCopying`). A key that was made in another way would find nothing, or the wrong thing.
 * - **From the beginning, each collection to its end, now.** A cursor says what changed and not what there is. Where a listing fails, what
 *   is in that collection is not known. Where the time is up, so it is for the collections that had no turn.
 * - **The number goes before the name.** A file is known by the number that its provider gave it, where it gives one: another file can have
 *   the name of one that is gone, and then ours is the last. An email is known by its date as well, for several can have one Message-ID.
 *   Where a file has no number it is its path, and another file can have that by now. So there it has to be in the version that was copied.
 * - **Nothing is the same as nothing.** A server that gives no version, and an email that says no date, leave nothing to tell two by. So what
 *   is not said on either side answers that nobody can tell, and never that it is there.
 * - **What is on its way out is not there.** An email that its owner marked as deleted goes with the next word of any mail program.
 * - **One key in two calendars or address books can be two things.** Each keeps its own, and somebody can change the one and throw the other
 *   away. So gone from its own, an item is there where the other one has the very same version, or where a pass saw it move.
 * - **What an item without an id of its own is, nobody can say from a list.** Where its collection has such items, a copy that was not
 *   found can be one of them.
 */

import { log, type DiscoveryDomain, type ReconcileDeps, type WhichItem } from '@openmig/shared';
import type { CalendarSyncDeps, ContactSyncDeps, FileSyncDeps } from './dav-sync.ts';
import { runCalendarSync, runContactSync, runFileSync, runTaskSync } from './dav-sync.ts';
import { collectionPathOf, type DomainSyncDeps } from './domain-sync.ts';
import { runShadowPass } from './reconcile.ts';
import { withoutWhatIsTheirs, type IsItThere, type WhatTheOldAccountHolds } from './start-over.ts';

/** What a kind's own pass is given. */
export type DepsOfAPass = ReconcileDeps | CalendarSyncDeps | ContactSyncDeps | FileSyncDeps;

/** The time that a reading may take. Past it the collections that had no turn are not read. */
export interface ReadingStops {
  readonly until?: number;
  readonly now?: () => number;
  /** Those that have their turn before the others, by the path that a row has for each. */
  readonly first?: ReadonlySet<string>;
  /** This one and no other: to ask once more about something that lay there. */
  readonly alone?: string;
}

type ACollection = WhatTheOldAccountHolds['collections'][number];

/** Something that is listed: in which collection, when it was sent where it is an email, and else in which version. */
interface Listed {
  readonly at: string;
  readonly sentAt: number | undefined;
  readonly version: string | undefined;
}

interface Found {
  /** What is listed under each key. */
  readonly keys: Map<string, Listed[]>;
  /** And every number, where the provider gives one that stays with a file, with the collection that it lies in. */
  readonly numbers: Map<string, string> | undefined;
  /** Of a collection of what is still being written, its own keys: what is elsewhere by now says something else than our copy. */
  readonly drafts: Map<string, ReadonlySet<string>>;
  /** Those that were read to their end, and how long each took. */
  readonly readWhole: Map<string, number>;
  /** How many collections the old account refused. */
  readonly failed: number;
  /** Collections with something in them that the list could not say what it is. */
  readonly withSomethingUnnamed: Set<string>;
  readonly listed: ACollection[];
  readonly leftOut: (collection: string) => boolean;
}

/**
 * Read one kind in the old account, with what its own pass is given. Without a window: what is older than one is there all the same.
 * Throws where the collections cannot be listed at all, for then nothing is known of any.
 */
export async function readTheOldAccount(domain: DiscoveryDomain, deps: DepsOfAPass, stops: ReadingStops = {}): Promise<WhatTheOldAccountHolds> {
  let found: Found | undefined;
  const insteadOfCopying = async (pass: object): Promise<void> => {
    found = await readAll(pass as DomainSyncDeps<unknown, unknown, unknown>, stops);
  };
  const looking = { ...deps, target: saysWhereItWouldGo(deps.target), window: undefined, insteadOfCopying };
  if (domain === 'email') await runShadowPass(looking as unknown as ReconcileDeps);
  // Nothing is written there, so nobody has to measure what this account does with what is (`recordTargetScheduling` writes).
  else if (domain === 'calendar') await runCalendarSync({ ...looking, recordTargetScheduling: undefined } as unknown as CalendarSyncDeps);
  else if (domain === 'task') await runTaskSync({ ...looking, recordTargetScheduling: undefined } as unknown as CalendarSyncDeps);
  else if (domain === 'contact') await runContactSync(looking as unknown as ContactSyncDeps);
  else if (domain === 'file') await runFileSync(looking as unknown as FileSyncDeps);
  else throw new Error(`Nothing reads what the old account holds of the kind ${String(domain satisfies never)}.`);
  if (found === undefined) throw new Error(`The pass for ${domain} did not hand over how its old account is read.`);
  const read = found;
  return {
    has: (row) => findIt(read, row).is,
    where: (row) => {
      const { at } = findIt(read, row);
      return at === undefined ? undefined : { collection: at, took: read.readWhole.get(at)! };
    },
    collections: read.listed,
    ...(read.failed > 0 ? { someWereRefused: true } : {}),
  };
}

/** What makes a place in the new account, for each kind. */
const MAKES_A_PLACE: ReadonlySet<PropertyKey> = new Set(['ensureMailbox', 'ensureCalendar', 'ensureContactFolder', 'ensureDirectory']);

/**
 * The same new account, but for this: asked to make a place, it makes nothing, and answers what it was asked to make. So the place of a
 * collection comes from the one rule that the passes have for it, with the migration's own folder and a folder's role in it.
 */
function saysWhereItWouldGo<Target extends object>(target: Target): Target {
  return new Proxy(target, {
    get: (real, name) => {
      if (MAKES_A_PLACE.has(name)) return (folder: object) => Promise.resolve(JSON.stringify(folder));
      const value = Reflect.get(real, name, real) as unknown;
      return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(real) : value;
    },
  });
}

async function readAll(pass: DomainSyncDeps<unknown, unknown, unknown>, { until, now = Date.now, first, alone }: ReadingStops): Promise<Found> {
  const { domain, listFolders, listSince, naturalKey, sourceRef, letters, furtherPlaces, leftOutCollection, isOnItsWayOut } = pass;
  const keys = new Map<string, Listed[]>();
  const numbers = pass.refStaysWithItem && sourceRef ? new Map<string, string>() : undefined;
  const drafts = new Map<string, ReadonlySet<string>>();
  const [readWhole, withSomethingUnnamed] = [new Map<string, number>(), new Set<string>()];
  const listed: ACollection[] = [];
  let failed = 0;
  let lastFailure: unknown;

  const isLater = (folder: Parameters<typeof collectionPathOf>[0]): number => (first?.has(collectionPathOf(folder)) ? 0 : 1);
  const folders = (await listFolders()).filter((folder) => alone === undefined || collectionPathOf(folder) === alone).sort((a, b) => isLater(a) - isLater(b));
  for (const folder of folders) {
    // As a row has it: the top folder is '/' there, and some sources call it nothing.
    const path = collectionPathOf(folder);
    listed.push({ path, place: JSON.parse(await pass.ensureCollection(folder)) as ACollection['place'] });
    const began = now();
    if (until !== undefined && began >= until) continue;
    let answer: Awaited<ReturnType<typeof listSince>>;
    try {
      answer = await listSince(folder);
    } catch (err) {
      failed += 1;
      lastFailure = err;
      log.warn(`[start-over] ${domain}: a collection of the old account could not be read, so what was copied from it stays: ${withoutWhatIsTheirs(err, [path, folder.name])}`);
      continue;
    }
    const isOfDrafts = furtherPlaces?.drafts?.(path) === true;
    const here = isOfDrafts ? new Set<string>() : undefined;
    const note = (key: string, sentAt: number | undefined, version?: string): void => {
      // A draft says something else than what was sent, so it is no proof of any email but itself.
      if (here) return void here.add(key);
      const one: Listed = { at: path, sentAt, version };
      const others = keys.get(key);
      if (others === undefined) keys.set(key, [one]);
      else others.push(one);
    };
    // Those that a test migration sets aside are there as well.
    for (const item of [...answer.items, ...(answer.unmarked ?? [])]) {
      if (isOnItsWayOut?.(item)) continue;
      const number = numbers && sourceRef?.(item);
      if (number) numbers!.set(number, path);
      const key = naturalKey(item);
      if (key === undefined) withSomethingUnnamed.add(path);
      // Where the number says which file it is, nobody asks for its path, and a large account has very many of those.
      else if (numbers === undefined) note(key, letters?.sentAt(item), pass.sourceVersion?.(item));
    }
    for (const key of answer.alsoHere ?? []) note(key, undefined);
    if ((answer.unreadable ?? 0) > 0 || (answer.unreadableItems?.length ?? 0) > 0) withSomethingUnnamed.add(path);
    if (here) drafts.set(path, here);
    readWhole.set(path, now() - began);
  }
  // Every collection refused is an account that does not answer, and no list of things that are gone.
  if (failed > 0 && readWhole.size === 0) throw lastFailure;
  return { keys, numbers, drafts, readWhole, failed, withSomethingUnnamed, listed, leftOut: (collection) => leftOutCollection?.(collection) === true || furtherPlaces?.leftAlone?.(collection) === true };
}

/** Whether the item of a row is there, and where it was found. */
interface FoundOrNot {
  readonly is: IsItThere;
  readonly at?: string;
}

function findIt(found: Found, row: WhichItem): FoundOrNot {
  const { collection } = row;
  // A row that does not say where it came from, or from a collection that is not in scope any more: nobody looked there.
  if (collection === undefined || found.leftOut(collection)) return { is: 'not_read' };
  if (!found.readWhole.has(collection) && found.listed.some(({ path }) => path === collection)) return { is: 'not_read' };
  const notFound: FoundOrNot = { is: found.withSomethingUnnamed.has(collection) ? 'cannot_tell' : 'not_there' };

  if (found.numbers !== undefined) {
    // No number on the row is no proof, also where something has its name.
    if (!row.sourceRef) return { is: 'cannot_tell' };
    const at = found.numbers.get(row.sourceRef);
    return at === undefined ? notFound : { is: 'there', at };
  }
  // The copy in a second folder has a key of its own there. The item has the one of its first.
  const key = row.placeOf ?? row.naturalKeyHash;
  const ofDrafts = found.drafts.get(collection);
  if (ofDrafts !== undefined) return ofDrafts.has(key) ? { is: 'there', at: collection } : notFound;
  const under = found.keys.get(key);
  if (under === undefined) return notFound;
  const same = under.filter((one) => isTheSame(row, collection, one));
  // Where this copy was made of it, before any other place that has it as well.
  const one = same.find(({ at }) => at === collection) ?? same[0];
  return one === undefined ? { is: 'cannot_tell' } : { is: 'there', at: one.at };
}

/** Whether what is listed under its key is the item that this row's copy was made of. What nothing tells apart from another one is not. */
function isTheSame(row: WhichItem, collection: string, { at, sentAt, version }: Listed): boolean {
  // Under one id can lie emails of other dates, and those are other ones. It is the same letter in whichever folder it lies.
  if (row.itemType === 'email') return row.sentAt !== undefined && sentAt === row.sentAt;
  // In its own calendar or address book a key is one item's. A path is not: another file can have it by now.
  if (row.itemType !== 'file' && (at === collection || at === row.movedToCollection)) return true;
  return row.sourceVersion !== undefined && row.sourceVersion !== '' && version === row.sourceVersion;
}
