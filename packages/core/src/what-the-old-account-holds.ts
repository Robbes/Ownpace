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
 *   the name of one that is gone, and then ours is the last. An email is known by its date as well, where several have one Message-ID.
 * - **What an item without an id of its own is, nobody can say from a list.** Where its collection has such items, a copy that was not
 *   found can be one of them.
 */

import { log, loggableWords, aboutThese, type DiscoveryDomain, type LedgerRecord, type ReconcileDeps } from '@openmig/shared';
import type { CalendarSyncDeps, ContactSyncDeps, FileSyncDeps } from './dav-sync.ts';
import { runCalendarSync, runContactSync, runFileSync, runTaskSync } from './dav-sync.ts';
import type { DomainSyncDeps } from './domain-sync.ts';
import { runShadowPass } from './reconcile.ts';
import type { IsItThere, WhatTheOldAccountHolds } from './start-over.ts';

/** What a kind's own pass is given. */
export type DepsOfAPass = ReconcileDeps | CalendarSyncDeps | ContactSyncDeps | FileSyncDeps;

/** The time that a reading may take. Past it the collections that had no turn are not read. */
export interface ReadingStops {
  readonly until?: number;
  readonly now?: () => number;
}

type ACollection = WhatTheOldAccountHolds['collections'][number];

/** When the email was sent that is listed under a key. `unsure` where one of that key says no date, or two say another. */
type SentAt = number | 'unsure';

interface Found {
  /** Every key that was listed, in whichever collection. */
  readonly keys: Map<string, SentAt>;
  /** And every number, where the provider gives one that stays with a file. */
  readonly numbers: Set<string> | undefined;
  /** Of a collection of what is still being written, its own keys: what is elsewhere by now says something else than our copy. */
  readonly drafts: Map<string, ReadonlySet<string>>;
  readonly readWhole: Set<string>;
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
  return { has: (row) => isItThere(read, row), collections: read.listed };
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

async function readAll(pass: DomainSyncDeps<unknown, unknown, unknown>, { until, now = Date.now }: ReadingStops): Promise<Found> {
  const { domain, listFolders, listSince, naturalKey, sourceRef, letters, furtherPlaces, leftOutCollection } = pass;
  const keys = new Map<string, SentAt>();
  const numbers = pass.refStaysWithItem && sourceRef ? new Set<string>() : undefined;
  const drafts = new Map<string, ReadonlySet<string>>();
  const [readWhole, withSomethingUnnamed] = [new Set<string>(), new Set<string>()];
  const listed: ACollection[] = [];
  let failed = 0;
  let lastFailure: unknown;

  const folders = await listFolders();
  for (const folder of folders) {
    const path = folder.path ?? folder.name ?? '';
    listed.push({ path, place: JSON.parse(await pass.ensureCollection(folder)) as ACollection['place'] });
    if (until !== undefined && now() >= until) continue;
    let answer: Awaited<ReturnType<typeof listSince>>;
    try {
      answer = await listSince(folder);
    } catch (err) {
      failed += 1;
      lastFailure = err;
      log.warn(`[start-over] ${domain}: a collection of the old account could not be read, so what was copied from it stays: ${loggableWords(aboutThese(err, [path]))}`);
      continue;
    }
    const isOfDrafts = furtherPlaces?.drafts?.(path) === true;
    const here = isOfDrafts ? new Set<string>() : undefined;
    const note = (key: string, sentAt: number | undefined): void => {
      const before = keys.get(key);
      keys.set(key, sentAt === undefined || (before !== undefined && before !== sentAt) ? 'unsure' : sentAt);
      here?.add(key);
    };
    // Those that a test migration sets aside are there as well.
    for (const item of [...answer.items, ...(answer.unmarked ?? [])]) {
      const number = numbers && sourceRef?.(item);
      if (number) numbers!.add(number);
      const key = naturalKey(item);
      if (key === undefined) withSomethingUnnamed.add(path);
      else note(key, letters?.sentAt(item));
    }
    for (const key of answer.alsoHere ?? []) note(key, undefined);
    if ((answer.unreadable ?? 0) > 0 || (answer.unreadableItems?.length ?? 0) > 0) withSomethingUnnamed.add(path);
    if (here) drafts.set(path, here);
    readWhole.add(path);
  }
  // Every collection refused is an account that does not answer, and no list of things that are gone.
  if (failed > 0 && readWhole.size === 0) throw lastFailure;
  return { keys, numbers, drafts, readWhole, withSomethingUnnamed, listed, leftOut: (collection) => leftOutCollection?.(collection) === true || furtherPlaces?.leftAlone?.(collection) === true };
}

function isItThere(found: Found, row: LedgerRecord): IsItThere {
  const { collection } = row;
  // A row that does not say where it came from, or from a collection that is not in scope any more: nobody looked there.
  if (collection === undefined || found.leftOut(collection)) return 'not_read';
  if (!found.readWhole.has(collection) && found.listed.some(({ path }) => path === collection)) return 'not_read';
  const notFound: IsItThere = found.withSomethingUnnamed.has(collection) ? 'cannot_tell' : 'not_there';

  if (found.numbers !== undefined) {
    // No number on the row is no proof, also where something has its name.
    if (!row.sourceRef) return 'cannot_tell';
    return found.numbers.has(row.sourceRef) ? 'there' : notFound;
  }
  // The copy in a second folder has a key of its own there. The item has the one of its first.
  const key = row.placeOf ?? row.naturalKeyHash;
  const ofDrafts = found.drafts.get(collection);
  if (ofDrafts !== undefined) return ofDrafts.has(key) ? 'there' : notFound;
  const sentAt = found.keys.get(key);
  if (sentAt === undefined) return notFound;
  // Under this id lies an email of another date alone, so it is another one.
  return row.sentAt !== undefined && sentAt !== 'unsure' && sentAt !== row.sentAt ? 'cannot_tell' : 'there';
}
