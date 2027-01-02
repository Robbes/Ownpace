// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * BEGIN OPNIEUW / START OVER (workplan 0190; ADR-0024, amended 2027-01-02).
 *
 * The owner, 2027-01-02: *"One might then like to empty the target of only what one migrated there using Ownpace."* One press
 * takes out of the new account what this migration put there, and nothing else. Then the migration is a draft again.
 *
 * (`CursorStore.startOver` is another thing: it has the next pass list everything once more, and removes nothing.)
 *
 * IT IS AN ORDER, kept with the migration as the one for old copies is (`old-copies.ts`), and carried out by passes: the page can
 * be closed, and a large account gets to its end over several of them. It has two steps, and a person stands between them.
 *
 *  1. `counting`. The migration is paused and copies nothing. A pass reads the old account, and asks of each copy whether it goes.
 *     Then it is `counted`, and the page says how many go and how many stay, with the reason.
 *  2. `removing`. Somebody confirmed it with that number. A pass reads the old account AGAIN, asks the same of each copy, and
 *     removes what goes, one by one.
 *
 * Both steps are ONE function in core (`carryOutStartOver`), with a switch for which of the two. And what was counted as staying
 * stays, whatever is true of it by then: nothing goes that the confirmed number did not hold.
 *
 * THREE WRITERS, AND EACH HAS ITS OWN ENTRY beside the cursors, so none overwrites another: what was ordered, which the doors
 * write; what was counted; and how far the removal is. The last two a pass writes. Where one is lost or cannot be read, nothing
 * is removed.
 *
 * NO NAME AND NO PATH IS IN THOSE THREE. The hosted edition's tick reads them for every organisation (managed 0085). What is called by a name, for the page and
 * for the end of the removal, a pass keeps beside them under a key of its own (`START_OVER_NAMES_KEY`), and that goes once the migration runs again.
 *
 * WHILE IT STANDS (`standsInTheWay`) no pass of this migration copies, and *Start*, *Resume* and *Sync now* say so. And while its copies
 * go (`startOverTakesOut`) no other migration copies into the same new account either.
 */

import { DISCOVERY_DOMAINS, type DiscoveryDomain } from './discovery.ts';
import type { MappingId, TenantId } from './ids.ts';
import { dataTypesPastCutover, type PassPhases } from './path-phase.ts';
import {
  START_OVER_COUNTED_KEY, START_OVER_NAMES_KEY, START_OVER_ORDERED_KEY, START_OVER_REMOVED_KEY, STARTED_OVER_KEY, type CursorStore, type Ledger, type LedgerRecord, type PlaceMade,
} from './ports.ts';

/** Why a copy stays. One word for each thing that a person can do something with, and a sentence for each on the page. */
export type WhyItStays =
  /** It was in the new account before us, or its owner changed it there and a pass saw that (`adopted`: the books keep one word for both). */
  | 'theirs'
  /** Somebody changed it in the new account since we wrote it. */
  | 'changed_there'
  /** The old account does not have it any more, so this can be the only one left. */
  | 'only_copy'
  /** What it lies in could not be read to its end this time, so nobody knows whether the old account still has it. */
  | 'not_read'
  /**
   * The old account does not say which of its items this one is, as for mail without an id of its own. Or the new one gave a letter another id since, and
   * what is there can be another one (0092 T39).
   */
  | 'cannot_tell'
  /** An appointment with somebody else on it, whom this provider can mail that it is off (ADR-0043). */
  | 'guests'
  /** Another migration of theirs brought it there as well (0092 T24). */
  | 'another_migrations_too'
  /** No version was written down for it, or none that proves anything, so nobody knows whether it was changed. */
  | 'no_version'
  /** Its mail server cannot take out one letter alone: what else is marked as deleted there would go with it. */
  | 'others_go_too'
  /** It is not where we put it, and its provider does not say where it went: mail that was moved at an IMAP server. */
  | 'moved_there'
  /** The new account gave no answer that says what became of it. */
  | 'no_answer';

export const WHY_IT_STAYS: readonly WhyItStays[] = [
  'theirs', 'changed_there', 'only_copy', 'not_read', 'cannot_tell', 'guests', 'another_migrations_too', 'no_version', 'others_go_too', 'moved_there', 'no_answer',
];

/** Why an order ended before its end. */
export type WhyItEnded =
  | 'stopped_by_hand'
  /** A data type has switched over. That is for good: undoing the switch does not bring the order back. */
  | 'after_cutover'
  /** The old account has far less than we copied from it: the breaker of ADR-0024. Nothing went. */
  | 'old_account_has_less'
  /** What went from the new account was gone from the old one too. So the two are one account, as where the old one's name leads to the new one by now. */
  | 'one_account'
  /** A copy was removed, and we could not write that down. The next order finds it gone. */
  | 'not_written_down'
  /** One of the two accounts did not let us in, or gave no answer several times in a row. */
  | 'no_answer'
  /** What was counted is lost, so nobody knows what was confirmed. */
  | 'count_lost'
  /** The person whose account it is took their permission back. */
  | 'grant_withdrawn'
  /** An appliance's mapping file has switched off one of the chosen kinds since, so nobody can open it. */
  | 'switched_off';

/** Names on the page for each reason and kind, at most. The number beside them is always the whole one. */
export const NAMES_TOLD = 100;

/** Of one kind and one reason: how many stay, and the first of them by name. */
export interface Stays {
  readonly why: WhyItStays;
  readonly count: number;
  /** Left out where the account is another person's (ADR-0035 decision 5), who did not agree to being read by its organisation. */
  readonly names?: readonly string[];
}

/** One kind of data, as it is told. */
export interface StartOverKind {
  readonly domain: DiscoveryDomain;
  /** How many go, or went. */
  readonly goes: number;
  /** Of a count: how many of those that go the new account puts in no bin, so that they are gone for good. Absent where none goes, and for what went. */
  readonly forGood?: number;
  /** How many were gone from the new account already. They are neither removed nor left: their rows are forgotten. */
  readonly alreadyGone: number;
  readonly stays: readonly Stays[];
}

/** A folder, a calendar, an address book or a list in the new account. */
export interface StartOverPlace {
  readonly domain: DiscoveryDomain;
  /** What the writer knows it by (`PlaceMade.targetId`). */
  readonly id: string;
  readonly name?: string;
}

/** An order and how far it is, as both editions tell it on the migration's page. */
export interface StartOver {
  readonly state: 'counting' | 'counted' | 'removing' | 'ended';
  readonly orderedAt: string;
  readonly kinds: readonly DiscoveryDomain[];
  /** Once it was counted. `at` is what a confirmation names it by. */
  readonly counted?: { readonly at: string; readonly goes: number; readonly kinds: readonly StartOverKind[] };
  /**
   * What is shared in the new account of the kinds that were chosen: of how many things Ownpace wrote down that they are shared,
   * and with how many people. They lose it when it goes.
   */
  readonly shared?: { readonly things: number; readonly people: number };
  /** Once somebody confirmed it: what went, and what stayed. */
  readonly removed?: { readonly goes: number; readonly kinds: readonly StartOverKind[]; readonly places: number };
  /**
   * At its end: what is empty now, goes by a name of the old account, and nobody wrote down who made. From before 2027-01-02 that
   * is every one of them. The page lists them and asks. Nothing waits for the answer.
   */
  readonly places?: readonly StartOverPlace[];
  /**
   * At its end: of each kind, how many more of those there are that nobody is asked about, for there are too many to name, or because whoever reads this may not
   * know what they are called. They stay, also once the question was answered.
   */
  readonly morePlaces?: Readonly<Partial<Record<DiscoveryDomain, number>>>;
  /** Somebody said of so many of those that they may go, and a pass is removing them: `removing` once more, and without `endedAt`. */
  readonly placesGoing?: number;
  readonly endedAt?: string;
  /** Why it ended before its end. Absent for one that came to it. */
  readonly because?: WhyItEnded;
}

/** The steps of an order that stands. What a list says of a migration that is starting over (`MigrationProgressReport.startingOver`). */
export const STARTING_OVER_STEPS = ['counting', 'counted', 'removing'] as const;
export type StartingOverStep = (typeof STARTING_OVER_STEPS)[number];

/** Why the button is not there. For each of these its press is refused, whatever kinds are chosen. */
export type WhyNotOffered = 'finished' | 'after_cutover' | 'nothing_copied' | 'grant_withdrawn' | 'switch_under_way';

/** What the doors answer, in both editions. */
export interface StartOverResponse {
  /** The last order. Not any more once the migration ran again after it. */
  readonly startOver?: StartOver;
  /** Whether the button stands there, and why not. */
  readonly offered: { readonly ok: true; readonly kinds: readonly DiscoveryDomain[] } | { readonly ok: false; readonly why: WhyNotOffered };
  /** Of which kinds there are copies too, and an appliance's mapping file has switched them off. They are named, and not offered: nobody can open them. */
  readonly switchedOff?: readonly DiscoveryDomain[];
  /** Whether the migration is a draft after what was removed, for the page to say so. Not while it runs, nor once it copied something again. */
  readonly isADraft?: true;
}

/**
 * What the doors refuse with, beside `after_cutover`. Each stands on a page beside how far it is by then, for the page reads that again. So none of
 * them says that nothing was removed where something can have gone: by an order before, or by the press of somebody else a moment ago.
 */
export const START_OVER_STANDS = {
  error: 'starting_over',
  message: 'This migration is starting over, so this cannot be done now. Wait until that is done, or press Stop under Start over, on the page of the migration.',
  messageNl: 'Deze migratie begint opnieuw, dus dit kan nu niet. Wacht tot dat klaar is, of kies Stoppen onder Begin opnieuw, op de pagina van de migratie.',
} as const;
/**
 * What *Sync now* gets while ANOTHER migration takes its copies out of the same new account. What this one has listed there can be gone by the
 * time it gets to it, and it would count that as copied. So it waits, and nobody has to press anything after that.
 */
export const ANOTHER_STARTS_OVER = {
  error: 'another_starts_over',
  message: 'Another migration into the same new account is starting over, and its copies are being removed there. Until that is done this one copies nothing. After that it goes on by itself.',
  messageNl: 'Een andere migratie naar hetzelfde nieuwe account begint opnieuw, en Ownpace haalt daar nu kopieën weg. Tot dat klaar is kopieert deze niets. Daarna gaat ze vanzelf verder.',
} as const;
/** And what a press gets that shares something there again: the folder can be one that goes. */
export const ANOTHER_STARTS_OVER_NOTHING_SHARED = {
  error: 'another_starts_over',
  message: 'Another migration into the same new account is starting over, and its copies are being removed there. Nothing was shared. Try again once that is done.',
  messageNl: 'Een andere migratie naar hetzelfde nieuwe account begint opnieuw, en Ownpace haalt daar nu kopieën weg. Er is niets gedeeld. Probeer het opnieuw als dat klaar is.',
} as const;
export const START_OVER_AFTER_CUTOVER = {
  error: 'after_cutover',
  message: 'You have switched over, so what is in the new account is in use. This migration can no longer start over. What you do not need there you can delete yourself.',
  messageNl: 'U bent overgestapt, dus wat in het nieuwe account staat, is in gebruik. Deze migratie kan niet meer opnieuw beginnen. Wat u daar niet nodig hebt, kunt u zelf verwijderen.',
} as const;
export const START_OVER_KINDS_REQUIRED = {
  error: 'kinds_required',
  message: 'Choose at least one kind of data that this migration copied.',
  messageNl: 'Kies minstens één soort gegevens die deze migratie heeft gekopieerd.',
} as const;
export const START_OVER_COUNT_CHANGED = {
  error: 'count_changed',
  message: 'It was counted again since you opened this page, or it was stopped. So this confirmation does not count. Look at how it stands now.',
  messageNl: 'Er is opnieuw geteld sinds u deze pagina opende, of het is gestopt. Deze bevestiging geldt dus niet. Kijk hoe het er nu voor staat.',
} as const;
/** What a press gets while somebody is switching over. */
export const START_OVER_SWITCH_UNDER_WAY = {
  error: 'switch_under_way',
  message: 'A switch is being prepared for this migration, so it cannot start over now. If you do not want to switch over, contact us.',
  messageNl: 'Voor deze migratie wordt een overstap voorbereid, dus opnieuw beginnen kan nu niet. Wilt u toch niet overstappen, neem dan contact met ons op.',
} as const;
/** And where the migration is finished. */
export const START_OVER_FINISHED = {
  error: 'finished',
  message: 'This migration is finished, so it cannot start over. What you do not need in the new account you can delete there yourself.',
  messageNl: 'Deze migratie is afgerond, dus ze kan niet opnieuw beginnen. Wat u in het nieuwe account niet nodig hebt, kunt u daar zelf verwijderen.',
} as const;
/** An answer about the places at the end that no longer fits: others are asked about, or the migration was started again. */
export const START_OVER_PLACES_CHANGED = {
  error: 'places_changed',
  message: 'This question was answered already, or the migration was started again. So nothing was done with this answer. Look at how it stands now.',
  messageNl: 'Deze vraag is al beantwoord, of de migratie is weer gestart. Met dit antwoord is dus niets gedaan. Kijk hoe het er nu voor staat.',
} as const;
/** And one that cannot be read. */
export const START_OVER_PLACES_REQUIRED = {
  error: 'places_required',
  message: 'Say which folders, calendars, address books and lists may go: which, a list of domain and id. An empty list leaves them all.',
} as const;

/** Whose order it is. */
export interface StartOverOf {
  readonly cursors: CursorStore;
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  /**
   * For whoever can end an order: the row of the one that was being removed then goes with it (`forgetTheOneUnderWay`). Handed over by the doors of
   * both editions and by the removal itself. Where it is not, the next pass does that before it copies.
   */
  readonly ledger?: Pick<Ledger, 'find' | 'forgetCopy'>;
}

/** What was ordered, as the doors keep it. `at` is what a pass knows it by. */
export interface StartOverOrdered {
  readonly at: string;
  readonly kinds: readonly DiscoveryDomain[];
  readonly shared?: StartOver['shared'];
  /** Who confirmed what: the count by its time, and the number that stood on the button. */
  readonly confirmed?: { readonly at: string; readonly countedAt: string; readonly goes: number };
  /** The places at the end that somebody said may go as well: each by its number in the list that the page asked about, from nought. What they are called is not in here. */
  readonly places?: { readonly at: string; readonly which: readonly number[] };
  readonly stoppedAt?: string;
  readonly because?: WhyItEnded;
  /** The migration ran again since (`theMigrationRunsAgain`). What went was copied again by then, or is about to be, so no page tells of this order any more. */
  readonly ranAgain?: true;
}

/** One kind, as a pass keeps it. */
export interface KindSoFar {
  readonly goes: number;
  readonly alreadyGone: number;
  /** The names are kept apart (`START_OVER_NAMES_KEY`). */
  readonly stays: Readonly<Partial<Record<WhyItStays, { readonly count: number; readonly names?: readonly string[] }>>>;
  /** The removal alone: how large the copies were that went, or were gone already. They were counted as a first copy once (ADR-0014), and are not again. */
  readonly bytes?: number;
  /** How many an order before this one took out that did not come to its end, as far as they did not come back since (`wentBefore`). */
  readonly wentBefore?: number;
  /** The count alone: how many of those that go lie in a bin after that, as their writer says it. */
  readonly toABin?: number;
  /** The key of the last row that was asked about. The next pass goes on after it. */
  readonly after?: string;
  /** Each row of it was asked about. */
  readonly done?: true;
  /** The removal alone: its old account was read once, and had what was copied, before the first copy of any kind went. */
  readonly read?: true;
  /**
   * The removal alone: how often it went over the rows by now, and that in this round something was passed over: what it lies in could not be read this time,
   * or the new account gave no answer about it. Then there is a next round, in a later run, which asks about each that is left.
   */
  readonly round?: number;
  readonly passedOver?: true;
  /**
   * The removal alone, and there once its folders, calendars, address books or lists were all looked into: how many of them are empty beside those that
   * `places.asked` has (`StartOver.morePlaces`).
   */
  readonly morePlaces?: number;
}

/** How much of a key says which one it is, in `staying` and in `gone`. */
export const SIGNS_OF_A_KEY = 16;

/** As much of a row as says which item of the old account its copy was made of. */
export type WhichItem = Pick<LedgerRecord, 'itemType' | 'naturalKeyHash' | 'placeOf' | 'collection' | 'movedToCollection' | 'sourceRef' | 'sourceVersion' | 'sentAt'>;

/** A collection of the old account, as the new one is asked for it. */
export interface CollectionOfStartOver {
  readonly place: { readonly path: string; readonly name?: string };
  readonly homes?: readonly string[];
}

/** What a pass keeps of a step. Of the count it is the whole answer, and of the removal how far it is. */
export interface StartOverSoFar {
  /** Of which step: the order's `at` for the count, its `confirmed.at` for the removal. */
  readonly of: string;
  readonly kinds: Readonly<Partial<Record<DiscoveryDomain, KindSoFar>>>;
  /**
   * The count alone: which copies stay, by the first sixteen signs of their keys. The removal leaves each of these where it is, for
   * the reason that the page told, also where it would go by now. Not those that are its owner's (`theirs`): their rows say so, and
   * there can be very many.
   */
  readonly staying?: Readonly<Partial<Record<DiscoveryDomain, Readonly<Partial<Record<WhyItStays, string>>>>>>;
  /**
   * The count alone: which copies were gone from the new account already, by the same signs. Nobody confirmed of these that they go, so one that its
   * owner took back out of the bin since stays. There can be very many of them, for whoever looked for this had emptied that account by hand. So they stand as runs, in
   * the order of their keys: `a-b` from the first to the last of some between which nothing goes, and `a` for one by itself, with a comma between two.
   */
  readonly gone?: Readonly<Partial<Record<DiscoveryDomain, string>>>;
  /**
   * The count alone: for each collection of the old account what the new one is asked to make for it, and where its copies were. At the
   * end, when the rows are gone, nothing else says which places were this migration's. Kept with the names.
   */
  readonly collections?: Readonly<Partial<Record<DiscoveryDomain, readonly CollectionOfStartOver[]>>>;
  /** How many runs in a row got no answer. */
  readonly tries?: number;
  /**
   * The removal alone: the one that is being removed, and the keys of the other rows that have this very copy. Written before it is sent, and gone once
   * it was written down. Where a pass finds it, an earlier one was killed in between. Then a copy that is not there is the one that we removed.
   * `first`: nobody has seen yet that the old account still has what went from the new one, and with this one that is asked (`witness`).
   */
  readonly sending?: { readonly domain: DiscoveryDomain; readonly key: string; readonly with?: readonly string[]; readonly first?: true };
  /**
   * The removal alone: of each kind the first one that went, and that the old account still had after that. By each later reading it still has to. Gone there as
   * well, the two are one account (`one_account`). Kept with the names, for it says where something lay.
   */
  readonly witness?: Readonly<Partial<Record<DiscoveryDomain, WhichItem>>>;
  /** The removal alone: how many folders, calendars, address books and lists went, and which are asked about. Those are kept with the names. */
  readonly places?: {
    readonly removed: number;
    readonly asked?: readonly Required<StartOverPlace>[];
    /** Of those that somebody ticked, how many were tried by now, in the order of their kinds. */
    readonly tried?: number;
    /** Which answer about those was carried out to its end: the order's `places.at`. While it is another one, a pass has that to do. */
    readonly answeredAt?: string;
  };
  /**
   * The removal alone, at its last step: how far it is with the places of one kind. A large account has more of them than a run has time for, and a run that began with
   * them anew would never come to their end. Kept with the names.
   */
  readonly looking?: {
    readonly domain: DiscoveryDomain;
    /** How many of those that we made were to go and stay. They are the first of those that are left (`Ledger.placesMade`). */
    readonly stayed: number;
    /** How many of the old account's collections were looked for in the new one. */
    readonly asked: number;
    /** What was found of them, with those that stayed. */
    readonly there: readonly PlaceMade[];
    /** By their ids, how those of ours were called that are another one by now. They are off the books. */
    readonly wasCalled?: readonly (readonly [string, string])[];
    /** How many of those were looked into, the deepest first, and which are empty, by their ids. */
    readonly looked: number;
    readonly empty: readonly string[];
  };
  readonly endedAt?: string;
  readonly because?: WhyItEnded;
}

async function kept<T>({ cursors, tenantId, mappingId }: StartOverOf, key: string, isOne: (found: Partial<T>) => boolean): Promise<T | undefined> {
  const value = (await cursors.get(tenantId, mappingId, key))?.value;
  if (typeof value !== 'string') return undefined;
  try {
    const found = JSON.parse(value) as Partial<T> | null;
    return found !== null && typeof found === 'object' && isOne(found) ? (found as T) : undefined;
  } catch {
    return undefined;
  }
}

const isSoFar = ({ of, kinds }: Partial<StartOverSoFar>): boolean => typeof of === 'string' && typeof kinds === 'object' && kinds !== null;
const keep = ({ cursors, tenantId, mappingId }: StartOverOf, key: string, what: object): Promise<void> =>
  cursors.set(tenantId, mappingId, key, { value: JSON.stringify(what) });

/** What was ordered. Undefined where nobody did, or where it cannot be read, and then nothing is removed. */
export const startOverOrdered = (of: StartOverOf): Promise<StartOverOrdered | undefined> =>
  kept<StartOverOrdered>(of, START_OVER_ORDERED_KEY, ({ at, kinds }) => typeof at === 'string' && Array.isArray(kinds));
/** Whether what things are called goes with it: read beside it, or written. How far an order is, is asked far more often than that. */
export interface WithNames {
  readonly names?: boolean;
}
/** What was counted for this order, or undefined. */
export async function startOverCounted(of: StartOverOf, order: StartOverOrdered, { names = true }: WithNames = {}): Promise<StartOverSoFar | undefined> {
  const counted = await kept<StartOverSoFar>(of, START_OVER_COUNTED_KEY, isSoFar);
  return counted?.of !== order.at ? undefined : names ? named(of, counted) : counted;
}
/** How far the removal of this order is, or undefined where it did not begin. */
export async function startOverRemoved(of: StartOverOf, order: StartOverOrdered, { names = true }: WithNames = {}): Promise<StartOverSoFar | undefined> {
  const removed = await kept<StartOverSoFar>(of, START_OVER_REMOVED_KEY, isSoFar);
  return removed === undefined || removed.of !== order.confirmed?.at ? undefined : names ? named(of, removed) : removed;
}
/**
 * WHAT AN ORDER BEFORE THIS ONE TOOK OUT without coming to its end: somebody stopped it, or it gave up. It was copied as much as what is left, and the breaker of
 * ADR-0024 measures against what was copied. Against what is left alone, a second order is refused for the few that its owner threw away long ago.
 * Whatever is on the books since `since` came back, or is new. Undefined where there was no such order: one that came to its end left a draft.
 */
export async function wentBefore(
  of: StartOverOf,
  order: StartOverOrdered,
): Promise<{ readonly since: number; readonly kinds: Readonly<Partial<Record<DiscoveryDomain, number>>> } | undefined> {
  const removed = await kept<StartOverSoFar>(of, START_OVER_REMOVED_KEY, isSoFar);
  if (removed === undefined || removed.of === order.confirmed?.at || (removed.endedAt !== undefined && removed.because === undefined)) return undefined;
  const since = Date.parse(removed.of);
  if (Number.isNaN(since)) return undefined;
  const went = ({ goes, alreadyGone, wentBefore: before = 0 }: KindSoFar): number => goes + alreadyGone + before;
  return { since, kinds: Object.fromEntries(DISCOVERY_DOMAINS.flatMap((domain) => (removed.kinds[domain] === undefined ? [] : [[domain, went(removed.kinds[domain])]]))) };
}

/** What is called by a name in one step of an order, as it is kept under `START_OVER_NAMES_KEY`: there under the `of` of its step. */
interface Names {
  readonly stays: Readonly<Partial<Record<DiscoveryDomain, Readonly<Partial<Record<WhyItStays, readonly string[]>>>>>>;
  readonly collections?: StartOverSoFar['collections'];
  readonly witness?: StartOverSoFar['witness'];
  readonly looking?: StartOverSoFar['looking'];
  readonly asked?: NonNullable<StartOverSoFar['places']>['asked'];
}
const namesKept = async (of: StartOverOf): Promise<Readonly<Record<string, Names>>> => (await kept<Record<string, Names>>(of, START_OVER_NAMES_KEY, () => true)) ?? {};

/** The same of each kind, with something else beside the number of each reason. */
const withStays = (kinds: StartOverSoFar['kinds'], what: (domain: DiscoveryDomain, why: WhyItStays) => { readonly names?: readonly string[] }): StartOverSoFar['kinds'] =>
  Object.fromEntries(
    DISCOVERY_DOMAINS.flatMap((domain) => {
      const kind = kinds[domain];
      if (kind === undefined) return [];
      return [[domain, { ...kind, stays: Object.fromEntries(Object.entries(kind.stays).map(([why, { count }]) => [why, { count, ...what(domain, why as WhyItStays) }])) }]];
    }),
  );

/**
 * What is kept of a step under its own key: how many, how far and which, by their keys, and nothing by name. For who writes one in the transaction in
 * which a copy's row goes (`Ledger.forgetCopy`).
 */
export function startOverInNumbers({ collections: _paths, witness: _item, looking: _folders, kinds, places, ...soFar }: StartOverSoFar): StartOverSoFar {
  const { asked: _asked, ...numbers } = places ?? { removed: 0 };
  return { ...soFar, kinds: withStays(kinds, () => ({})), ...(places !== undefined ? { places: numbers } : {}) };
}
function inNames({ kinds, collections, witness, looking, places }: StartOverSoFar): Names {
  const named = (domain: DiscoveryDomain) => Object.entries(kinds[domain]?.stays ?? {}).flatMap(([why, { names = [] }]) => (names.length > 0 ? [[why, names]] : []));
  return {
    stays: Object.fromEntries(DISCOVERY_DOMAINS.flatMap((domain) => (named(domain).length > 0 ? [[domain, Object.fromEntries(named(domain))]] : []))),
    ...(collections !== undefined ? { collections } : {}),
    ...(witness !== undefined ? { witness } : {}),
    ...(looking !== undefined ? { looking } : {}),
    ...(places?.asked !== undefined ? { asked: places.asked } : {}),
  };
}
/** And the two put together, as one step knows them. */
async function named(of: StartOverOf, soFar: StartOverSoFar): Promise<StartOverSoFar> {
  const { stays = {}, collections, witness, looking, asked } = (await namesKept(of))[soFar.of] ?? {};
  return {
    ...soFar,
    kinds: withStays(soFar.kinds, (domain, why) => ({ names: stays[domain]?.[why] ?? [] })),
    ...(collections !== undefined ? { collections } : {}),
    ...(witness !== undefined ? { witness } : {}),
    ...(looking !== undefined ? { looking } : {}),
    ...(asked !== undefined ? { places: { removed: 0, ...soFar.places, asked } } : {}),
  };
}

/** Keep what was counted so far, and what it knows by name in the place of what an order before it did. */
export async function noteStartOverCounted(of: StartOverOf, counted: StartOverSoFar, { names = true }: WithNames = {}): Promise<void> {
  await keep(of, START_OVER_COUNTED_KEY, startOverInNumbers(counted));
  if (names) await keep(of, START_OVER_NAMES_KEY, { [counted.of]: inNames(counted) } satisfies Record<string, Names>);
}
/** Keep how far the removal is, and what it knows by name beside that of the count. */
export async function noteStartOverRemoved(of: StartOverOf, removed: StartOverSoFar, { names = true }: WithNames = {}): Promise<void> {
  await keep(of, START_OVER_REMOVED_KEY, startOverInNumbers(removed));
  if (names) await keep(of, START_OVER_NAMES_KEY, { ...(await namesKept(of)), [removed.of]: inNames(removed) } satisfies Record<string, Names>);
}
/**
 * The migration runs again, and no page tells of its last order any more. So nothing of it is kept by name either.
 *
 * THAT IT RAN IS WRITTEN WITH THE ORDER (2027-01-02). The page went by the status alone, and had the whole result once more as soon as somebody paused
 * the migration, weeks later: so many items were removed, and *once you start it again Ownpace copies again what is gone*, while all of it was back.
 */
export async function theMigrationRunsAgain(of: StartOverOf): Promise<void> {
  const { cursors, tenantId, mappingId } = of;
  const order = await startOverOrdered(of);
  if (order !== undefined && order.ranAgain !== true) await keep(of, START_OVER_ORDERED_KEY, { ...order, ranAgain: true } satisfies StartOverOrdered);
  if (!(await cursors.get(tenantId, mappingId, START_OVER_NAMES_KEY))?.value) return;
  await cursors.set(tenantId, mappingId, START_OVER_NAMES_KEY, { value: '' });
}

/** `andBefore` are those that the count left: the removal passes them by, and notes only what it finds beside them. */
function kindsTold(soFar: StartOverSoFar, order: StartOverOrdered, andBefore?: StartOverSoFar): StartOverKind[] {
  return order.kinds.map((domain) => {
    const [kind, before] = [soFar.kinds[domain], andBefore?.kinds[domain]];
    return {
      domain,
      goes: kind?.goes ?? 0,
      alreadyGone: kind?.alreadyGone ?? 0,
      stays: WHY_IT_STAYS.flatMap((why) => {
        const both = [before?.stays[why], kind?.stays[why]].flatMap((one) => (one === undefined ? [] : [one]));
        const count = both.reduce((sum, one) => sum + one.count, 0);
        return count === 0 ? [] : [{ why, count, names: both.flatMap(({ names = [] }) => names).slice(0, Math.min(count, NAMES_TOLD)) }];
      }),
    };
  });
}

/** For whoever confirms a count: of those that go, how many lie in no bin after that. */
const withForGood = (kinds: readonly StartOverKind[], counted: StartOverSoFar): StartOverKind[] =>
  kinds.map((kind) => (kind.goes === 0 ? kind : { ...kind, forGood: kind.goes - (counted.kinds[kind.domain]?.toABin ?? 0) }));

const allThatGo = (kinds: readonly StartOverKind[]): number => kinds.reduce((sum, { goes }) => sum + goes, 0);

/**
 * For the pass: which of the places (`places.asked`) somebody said may go, while that was not carried out. Undefined where there is nothing of it to do. Once
 * each was asked about, the pass writes the answer's `at` down as `places.answeredAt` (`noteStartOverRemoved`), with the new `removed`,
 * whatever became of each. Until then the order stands, and nothing copies.
 */
export function startOverPlacesToRemove(order: StartOverOrdered, removed: StartOverSoFar | undefined): NonNullable<StartOverOrdered['places']> | undefined {
  const { places } = order;
  if (places === undefined || places.which.length === 0 || removed?.endedAt === undefined || removed.places?.answeredAt === places.at) return undefined;
  return order.stoppedAt !== undefined && order.stoppedAt >= places.at ? undefined : places;
}

/** An order as the page reads it. Names are in it: a door for somebody who may not read them takes them out (`startOverWithoutNames`). */
export async function readStartOver(of: StartOverOf, names: WithNames = {}): Promise<StartOver | undefined> {
  const order = await startOverOrdered(of);
  if (order === undefined) return undefined;
  const [counted, removed] = [await startOverCounted(of, order, names), await startOverRemoved(of, order, names)];
  const countedWhole = counted?.endedAt !== undefined && counted.because === undefined;
  const ended = removed?.endedAt !== undefined ? removed : counted?.endedAt !== undefined && counted.because !== undefined ? counted : undefined;
  const places = startOverPlacesToRemove(order, removed);
  // Stopped while it removed the places that somebody had ticked: that is the last thing that happened to it.
  const stoppedLast = order.places !== undefined && order.stoppedAt !== undefined && order.stoppedAt >= order.places.at && removed?.places?.answeredAt !== order.places.at;
  const endedAt = places !== undefined ? undefined : stoppedLast ? order.stoppedAt : (ended?.endedAt ?? order.stoppedAt);
  const because = places !== undefined ? undefined : ended !== undefined && !stoppedLast ? ended.because : order.stoppedAt !== undefined ? (order.because ?? 'stopped_by_hand') : undefined;
  const [told, went] = [counted && countedWhole ? withForGood(kindsTold(counted, order), counted) : undefined, removed ? kindsTold(removed, order, counted) : undefined];
  const more = Object.fromEntries(order.kinds.flatMap((domain) => ((removed?.kinds[domain]?.morePlaces ?? 0) > 0 ? [[domain, removed!.kinds[domain]!.morePlaces!]] : [])));
  return {
    state: endedAt !== undefined ? 'ended' : order.confirmed !== undefined ? 'removing' : countedWhole ? 'counted' : 'counting',
    orderedAt: order.at,
    kinds: order.kinds,
    ...(told ? { counted: { at: counted!.endedAt!, goes: allThatGo(told), kinds: told } } : {}),
    ...(order.shared !== undefined && order.shared.things > 0 ? { shared: order.shared } : {}),
    ...(went ? { removed: { goes: allThatGo(went), kinds: went, places: removed?.places?.removed ?? 0 } } : {}),
    ...(endedAt !== undefined && order.places === undefined && (removed?.places?.asked?.length ?? 0) > 0 ? { places: removed!.places!.asked! } : {}),
    // Not of an order that ended before its end: then not each kind was looked into, and the page would tell a number that is too low.
    ...(endedAt !== undefined && removed?.endedAt !== undefined && removed.because === undefined && Object.keys(more).length > 0 ? { morePlaces: more } : {}),
    ...(places !== undefined ? { placesGoing: places.which.length } : {}),
    ...(endedAt !== undefined ? { endedAt } : {}),
    ...(because !== undefined ? { because } : {}),
  };
}

/** Whether an order is going on, or waits for its owner. Then nothing else of this migration runs. */
export const standsInTheWay = (order: Pick<StartOver, 'state'> | undefined): boolean => order !== undefined && order.state !== 'ended';

/** The same, asked of the books, for whoever is about to start something. */
export const startOverStands = async (of: StartOverOf): Promise<boolean> => standsInTheWay(await readStartOver(of, { names: false }));

/**
 * What an order asks of a pass: to count, to remove, or to remove the places that somebody said may go as well, which is asked after
 * its end. `waits` while it waits for its owner: then a pass does nothing, and copies nothing. Undefined where a pass is a pass.
 *
 * The places are open for as long as the removal's own entry still asks about them (`places.asked`): a pass that carried the answer out
 * takes that off.
 */
export type StartOverStep = 'count' | 'removal' | 'places';
export async function startOverAsksOfAPass(of: StartOverOf): Promise<StartOverStep | 'waits' | undefined> {
  const told = await readStartOver(of, { names: false });
  if (told === undefined || told.state === 'ended') return undefined;
  if (told.placesGoing !== undefined) return 'places';
  return ({ counting: 'count', counted: 'waits', removing: 'removal' } as const)[told.state];
}

/**
 * Whether its copies go from the new account: somebody confirmed it, or ticked places at its end, and that was not carried out. From the
 * confirmation on, whether or not a run has begun with it. Meanwhile no other migration copies into that account.
 *
 * Not while it is counted, and not while it waits for its owner, which can be for weeks: then nothing is taken away. The removal asks about
 * each copy anew, so what another migration has found there by then stays.
 *
 * As `startOverAsksOfAPass` has it (`removal` and `places`), without the count: that can be a large one, and this is asked again and again.
 */
export async function startOverTakesOut(of: StartOverOf): Promise<boolean> {
  const order = await startOverOrdered(of);
  if (order?.confirmed === undefined) return false;
  const removed = await startOverRemoved(of, order);
  return startOverPlacesToRemove(order, removed) !== undefined || (removed?.endedAt === undefined && order.stoppedAt === undefined);
}

/**
 * WHAT WAS COPIED ONCE, AND IS COPIED AGAIN (ADR-0014: nobody pays twice for one item), as it is kept under `STARTED_OVER_KEY`. That entry
 * says two things: that this migration started over, and how many bytes of each kind may be copied again without being counted.
 */
interface StartedOver {
  /** What is left to copy again, of each kind. */
  readonly again: Readonly<Partial<Record<DiscoveryDomain, number>>>;
  /**
   * The removal that was added last (`StartOverSoFar.of`), and how many of its bytes are in `again`. Kept in the same entry, and written
   * with it in one write: so a worker that is killed adds each byte once, and a removal that went on since adds only what is new.
   */
  readonly added?: { readonly of: string; readonly bytes: Readonly<Partial<Record<DiscoveryDomain, number>>> };
}

const bytesOf = (of: Readonly<Partial<Record<DiscoveryDomain, number>>> | undefined, domain: DiscoveryDomain): number => {
  const bytes = of?.[domain];
  return typeof bytes === 'number' && Number.isFinite(bytes) && bytes > 0 ? Math.trunc(bytes) : 0;
};

/** What is kept of it, or nothing where it did not start over, or where it cannot be read: then what is copied counts, as it would have. */
const startedOver = async (of: StartOverOf): Promise<StartedOver> =>
  (await kept<StartedOver>(of, STARTED_OVER_KEY, ({ again }) => typeof again === 'object' && again !== null)) ?? { again: {} };

/**
 * How many bytes of each kind this migration may copy again without their being counted: what its removals took out of the new account,
 * less what came back since.
 *
 * A removal writes how much went as it goes, and this takes it over. So it has to be asked before the next removal writes its own entry
 * over the last one's (`noteStartOverRemoved`), and before a pass copies. Asked twice, or during a removal, it is right as well.
 */
export async function bytesToCopyAgain(of: StartOverOf): Promise<Readonly<Partial<Record<DiscoveryDomain, number>>>> {
  const [now, removed] = [await startedOver(of), await kept<StartOverSoFar>(of, START_OVER_REMOVED_KEY, isSoFar)];
  if (removed === undefined) return now.again;
  const before = now.added?.of === removed.of ? now.added.bytes : {};
  const went = Object.fromEntries(DISCOVERY_DOMAINS.map((domain) => [domain, bytesOf({ [domain]: removed.kinds[domain]?.bytes }, domain)]));
  const more = (domain: DiscoveryDomain): number => Math.max(0, bytesOf(went, domain) - bytesOf(before, domain));
  if (now.added?.of === removed.of && DISCOVERY_DOMAINS.every((domain) => more(domain) === 0)) return now.again;
  const again = Object.fromEntries(
    DISCOVERY_DOMAINS.map((domain) => [domain, bytesOf(now.again, domain) + more(domain)] as const).filter(([, bytes]) => bytes > 0),
  );
  await keep(of, STARTED_OVER_KEY, { again, added: { of: removed.of, bytes: went } } satisfies StartedOver);
  return again;
}

/**
 * This migration starts over: kept from now on (`STARTED_OVER_KEY`), with what an earlier removal took out taken over. For the removal, before
 * it writes its own entry and before the first copy goes.
 */
export async function noteStartedOver(of: StartOverOf): Promise<void> {
  await bytesToCopyAgain(of);
  await keep(of, STARTED_OVER_KEY, await startedOver(of));
}

/**
 * So many bytes of a kind were copied as first copies. Takes off what was copied before, and answers how many of them are new, which is
 * what counts. Called in the transaction that counts those, so that neither is written without the other.
 */
export async function copiedAgain(of: StartOverOf, domain: DiscoveryDomain, bytes: number): Promise<number> {
  const left = bytesOf(await bytesToCopyAgain(of), domain);
  const back = Math.min(left, Math.max(0, Math.trunc(bytes)));
  if (back === 0) return bytes;
  const now = await startedOver(of);
  await keep(of, STARTED_OVER_KEY, { ...now, again: { ...now.again, [domain]: left - back } } satisfies StartedOver);
  return bytes - back;
}

/**
 * From here on these kinds are copied from another folder, or from or to another account, so nothing of them is copied for the second time any more
 * (ADR-0014 counts the first copy of each item). Kept, what was taken out paid for what comes instead of it, and its owner can have the first
 * back from the bin of the new account. For the door that changes it, in the same transaction.
 */
export async function nothingToCopyAgain(of: StartOverOf, domains: readonly DiscoveryDomain[]): Promise<void> {
  // Asked first, for that takes over what the last removal wrote. Else it would be added after this.
  const again = await bytesToCopyAgain(of);
  if (!domains.some((domain) => bytesOf(again, domain) > 0)) return;
  const ofTheOthers = Object.fromEntries(DISCOVERY_DOMAINS.filter((domain) => !domains.includes(domain) && bytesOf(again, domain) > 0).map((domain) => [domain, again[domain]]));
  await keep(of, STARTED_OVER_KEY, { ...(await startedOver(of)), again: ofTheOthers } satisfies StartedOver);
}

/** The switch ends it: one data type past its own is enough. What cannot be read is no yes. */
export const beforeEverySwitch = (phases: PassPhases): boolean => phases !== null && dataTypesPastCutover(phases).length === 0;

/** Without asking about these places. They stay, and it says how many there are of each kind. */
export function notAskingAbout({ places = [], ...order }: StartOver, which: (place: StartOverPlace) => boolean): StartOver {
  const more: Partial<Record<DiscoveryDomain, number>> = { ...order.morePlaces };
  for (const { domain } of places.filter(which)) more[domain] = (more[domain] ?? 0) + 1;
  const asked = places.filter((one) => !which(one));
  return { ...order, ...(asked.length > 0 ? { places: asked } : {}), ...(Object.keys(more).length > 0 ? { morePlaces: more } : {}) };
}

/**
 * Without the name of anything, for an account that is another person's. And without the places that it would ask about: what a writer
 * knows a folder by is its path, and nobody can say of a folder without a name whether it may go. So those stay, and it says how many.
 */
export function startOverWithoutNames(startOver: StartOver): StartOver {
  const order = notAskingAbout(startOver, () => true);
  const bare = (kinds: readonly StartOverKind[]): StartOverKind[] =>
    kinds.map((kind) => ({ ...kind, stays: kind.stays.map(({ why, count }) => ({ why, count })) }));
  return {
    ...order,
    ...(order.counted ? { counted: { ...order.counted, kinds: bare(order.counted.kinds) } } : {}),
    ...(order.removed ? { removed: { ...order.removed, kinds: bare(order.removed.kinds) } } : {}),
  };
}

const asRecord = (body: unknown): Readonly<Record<string, unknown>> => (typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {});

/** A press on the button, as a door reads it: which kinds. Undefined where it names none that there is, and the door refuses it. */
export function startOverKindsAsked(body: unknown, offered: readonly DiscoveryDomain[]): readonly DiscoveryDomain[] | undefined {
  const { kinds } = asRecord(body);
  if (!Array.isArray(kinds) || kinds.length === 0 || !kinds.every((one) => offered.includes(one as DiscoveryDomain))) return undefined;
  return DISCOVERY_DOMAINS.filter((domain) => kinds.includes(domain));
}

/** And a confirmation: which count, and the number that its button had. */
export function startOverConfirmation(body: unknown): { readonly countedAt: string; readonly goes: number } | undefined {
  const { countedAt, goes } = asRecord(body);
  return typeof countedAt === 'string' && countedAt.length <= 64 && typeof goes === 'number' && Number.isSafeInteger(goes) && goes >= 0 ? { countedAt, goes } : undefined;
}

/** An answer about the places at the end: which of them may go. An empty list leaves them all. Undefined where it cannot be read. */
export function startOverPlacesAsked(body: unknown): ReadonlyArray<Pick<StartOverPlace, 'domain' | 'id'>> | undefined {
  const { which } = asRecord(body);
  if (!Array.isArray(which)) return undefined;
  const read = which.map(asRecord).flatMap(({ domain, id }) =>
    DISCOVERY_DOMAINS.includes(domain as DiscoveryDomain) && typeof id === 'string' && id !== '' ? [{ domain: domain as DiscoveryDomain, id }] : [],
  );
  return read.length === which.length ? read : undefined;
}

/** A time that no order before it has: a pass knows an order by it. */
const after = (now: Date, before: string | undefined): string =>
  (before !== undefined && Date.parse(before) >= now.getTime() ? new Date(Date.parse(before) + 1) : now).toISOString();

/** Keep what somebody ordered. One that stands stays what it was, and is the answer. The door has paused the migration, in the same transaction. */
export async function orderStartOver(of: StartOverOf, what: Pick<StartOverOrdered, 'kinds' | 'shared'>, now: Date): Promise<StartOver> {
  const before = await readStartOver(of);
  if (before !== undefined && standsInTheWay(before)) return before;
  await keep(of, START_OVER_ORDERED_KEY, { at: after(now, before?.orderedAt), ...what } satisfies StartOverOrdered);
  return (await readStartOver(of))!;
}

/**
 * Keep that somebody confirmed this count, by its time and its number. Undefined where the page showed another one, or where it does
 * not stand there to be confirmed.
 */
export async function confirmStartOver(of: StartOverOf, asked: { readonly countedAt: string; readonly goes: number }, now: Date): Promise<StartOver | undefined> {
  const [order, told] = [await startOverOrdered(of), await readStartOver(of)];
  if (order === undefined || told?.state !== 'counted' || told.counted?.at !== asked.countedAt || told.counted.goes !== asked.goes) return undefined;
  await keep(of, START_OVER_ORDERED_KEY, { ...order, confirmed: { at: after(now, order.at), ...asked } } satisfies StartOverOrdered);
  return readStartOver(of);
}

/**
 * Keep which of the places that the page asked about may go as well. Undefined where one of them is not among those, or where nothing is
 * asked: then nothing was kept. The names come from what the pass kept, and not from whoever answers.
 */
export async function answerStartOverPlaces(of: StartOverOf, which: ReadonlyArray<Pick<StartOverPlace, 'domain' | 'id'>>, now: Date): Promise<StartOver | undefined> {
  const [order, told] = [await startOverOrdered(of), await readStartOver(of)];
  const asked = told?.places;
  if (order === undefined || asked === undefined) return undefined;
  const isOneOf = (some: ReadonlyArray<Pick<StartOverPlace, 'domain' | 'id'>>, one: Pick<StartOverPlace, 'domain' | 'id'>) =>
    some.some(({ domain, id }) => domain === one.domain && id === one.id);
  if (!which.every((one) => isOneOf(asked, one))) return undefined;
  const at = after(now, order.stoppedAt ?? told?.endedAt);
  await keep(of, START_OVER_ORDERED_KEY, { ...order, places: { at, which: asked.flatMap((one, n) => (isOneOf(which, one) ? [n] : [])) } } satisfies StartOverOrdered);
  return readStartOver(of);
}

/** Nothing more goes: what was removed by then is gone, and the rest stays as it is. By somebody, unless it says why. */
export async function stopStartOver(of: StartOverOf, now: Date, because?: WhyItEnded): Promise<StartOver | undefined> {
  const [order, before] = [await startOverOrdered(of), await readStartOver(of)];
  if (order === undefined || !standsInTheWay(before)) return before;
  await keep(of, START_OVER_ORDERED_KEY, { ...order, stoppedAt: after(now, order.places?.at), ...(because !== undefined ? { because } : {}) } satisfies StartOverOrdered);
  await forgetTheOneUnderWay(of);
  return readStartOver(of);
}

/**
 * AN ORDER ENDS WHILE ONE COPY WAS BEING REMOVED (`sending`): a worker was killed then, or the new account said nothing any more. The copy can be gone
 * while its row says that it is there, and a pass passes by what is there. So that one never came back, and no list said so. Therefore whoever ends
 * an order has that row go with it. The next pass then finds the copy where it is, or makes it once more.
 *
 * Its bytes count as those that went (ADR-0014): made once more, it is no first copy. Asked twice, or where a run wrote it down in the meantime,
 * it changes nothing. An order that stands asks this of nobody, for its next run looks whether the copy went.
 */
export async function forgetTheOneUnderWay(of: StartOverOf): Promise<void> {
  const { ledger, tenantId, mappingId } = of;
  const readNow = () => kept<StartOverSoFar>(of, START_OVER_REMOVED_KEY, isSoFar);
  let soFar = await readNow();
  if (ledger?.forgetCopy === undefined || soFar?.sending === undefined) return;
  const { domain, key, with: others = [] } = soFar.sending;
  const without = ({ sending: _over, ...rest }: StartOverSoFar): StartOverSoFar => rest;
  // The row of the item itself as the last one: with that one the note goes that it was being removed.
  for (const each of [...others, key]) {
    const row = await ledger.find(tenantId, mappingId, domain, each);
    if (row === undefined) continue;
    const kind: KindSoFar = soFar.kinds[domain] ?? { goes: 0, alreadyGone: 0, stays: {} };
    const note: StartOverSoFar = { ...(each === key ? without(soFar) : soFar), kinds: { ...soFar.kinds, [domain]: { ...kind, bytes: (kind.bytes ?? 0) + (row.sizeBytes ?? 0) } } };
    const was = { targetId: row.targetId, ...(row.targetVersion !== undefined ? { targetVersion: row.targetVersion } : {}) };
    if (await ledger.forgetCopy(tenantId, mappingId, domain, each, was, { key: START_OVER_REMOVED_KEY, value: JSON.stringify(note) })) soFar = note;
  }
  // No row of ours to forget. Left standing, this would be asked of the one that the next pass writes.
  const now = await readNow();
  if (now?.of === soFar.of && now.sending?.key === key) await keep(of, START_OVER_REMOVED_KEY, without(now));
}

/**
 * As if it was never pressed: for a door that kept an order, or an answer to it, and could then not have a pass begin with it. `before` is
 * what was ordered until then, and absent where nothing was.
 */
export async function withdrawStartOver(of: StartOverOf, before?: StartOverOrdered): Promise<void> {
  if (before !== undefined) return keep(of, START_OVER_ORDERED_KEY, before);
  await of.cursors.set(of.tenantId, of.mappingId, START_OVER_ORDERED_KEY, { value: '' });
}
