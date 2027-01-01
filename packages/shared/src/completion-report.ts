// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The migration completion report (workplan 0047) — the document an owner
 * hands their customer when a migration is done, or reads themselves to
 * decide it is.
 *
 * Nothing in it is new information: every number already lives on some screen
 * — per-domain status, the three queues, the receipts. What was missing was
 * ONE document that says "what moved, what was left behind and why, what was
 * removed and on whose decision", assembled at a moment in time and
 * downloadable. For a consultancy, that is the deliverable; for an owner, it
 * is the closing checklist.
 *
 * Lives in shared because BOTH editions serve it from the same builder
 * (rule 5): the appliance and the managed API gather the same inputs from
 * their own stores and call the same two functions. The builder is PURE —
 * inputs in, report out — so the numbers on the document can be pinned by
 * unit tests without a database.
 */

import {
  standingGrantsFor,
  accessThatOutlivesErasure,
  type StandingGrant,
  type OutlivingAccess,
} from './standing-grants.ts';
import type { DomainStatusReport } from './operating-contract.ts';
import type { Bilingual } from './link-holder-refusals.ts';
import { WINDOWED_DOMAINS, type WindowedDomain } from './recent-window.ts';
import type { AddressChangeWaitsFor, ItemDeletion, ItemFailure, ItemMove, NotCopied, NotCopiedReason, NotCopiedStatus } from './ports.ts';

/** One domain's line in the report. */
export interface CompletionDomainLine {
  readonly domain: DomainStatusReport['domain'];
  readonly state: DomainStatusReport['state'];
  readonly itemsSynced: number;
  readonly itemsFailed: number;
  readonly bytesTransferred: number;
  readonly lastSyncedAt?: string;
  readonly lastError?: string;
  /** Its owner stopped it (0128 T4), rather than the mapping file switching it off. */
  readonly stoppedByOwner?: true;
  /**
   * What discovery found of it (0154 T2), absent where nothing was counted:
   * the *of ~* the progress row reads, so the report says what was found
   * beside what arrived (0154 T5), and never a found of 0 nobody counted.
   */
  readonly itemsFound?: number;
  /** What was left as it already was on the destination (0124 T2). */
  readonly itemsAdopted?: number;
  /**
   * What a decision left behind (`left_behind`, §11.2): no longer a failure,
   * and not on the new system either, so it is counted beside `itemsFailed`
   * (2026-12-23). Absent where nothing was.
   */
  readonly itemsLeftBehind?: number;
  /**
   * Files that were not copied because another file has their name in the new account (0058 T23). No failure, and not on
   * the new system either, so they are counted beside the others. Not among `itemsAdopted`. Absent where there is none.
   */
  readonly itemsNameTaken?: number;
}

/**
 * WHY AN ITEM IS NOT IN THE NEW ACCOUNT, in a few words and in both languages
 * (2026-12-30): what the report says over the items it names.
 *
 * The app has a sentence for each of these already, and every one of those
 * says what to do next: *try again*, *make room there*. In a report on what
 * was decided nothing is left to press, so this says what happened, in those
 * sentences' own words, and stops.
 * Exhaustive by type: a category added later cannot reach a report unsaid.
 */
export const WHY_NOT_COPIED: Readonly<Record<NotCopiedReason, Bilingual>> = {
  auth_expired: { en: 'The connection to an account had expired', nl: 'De verbinding met een account was verlopen' },
  rate_limited: { en: 'A provider asked us to slow down', nl: 'Een aanbieder vroeg ons om rustiger aan te doen' },
  quota_exceeded: { en: 'The daily limit of a provider was reached', nl: 'De daglimiet van een aanbieder was bereikt' },
  policy_refused: { en: 'Left out by a setting of this migration', nl: 'Overgeslagen door een instelling van deze migratie' },
  too_large: { en: 'Too large to copy in one go', nl: 'Te groot om in één keer te kopiëren' },
  internal_address: { en: 'The address of a server could not be used', nl: 'Het adres van een server kon niet worden gebruikt' },
  fault_on_our_side: { en: 'Something went wrong on our side', nl: 'Er ging bij ons iets mis' },
  source_refused: { en: 'The old provider would not hand this over', nl: 'De oude aanbieder liet dit niet lezen' },
  target_full: { en: 'The new account was full', nl: 'Het nieuwe account was vol' },
  target_refused: { en: 'The new provider refused to accept this', nl: 'De nieuwe aanbieder weigerde dit te accepteren' },
  format_refused: {
    en: 'The new provider does not accept this kind of file, or its name',
    nl: 'De nieuwe aanbieder accepteert dit soort bestand of deze naam niet',
  },
  name_taken: {
    en: 'The new account has another file with this name, or another version of it',
    nl: 'Het nieuwe account heeft een ander bestand met deze naam, of een andere versie ervan',
  },
  network: { en: 'A server could not be reached', nl: 'Een server was niet bereikbaar' },
  unknown: { en: 'We do not know what went wrong here', nl: 'Wij weten niet wat hier misging' },
};

/** How many items the report names for one reason. The confirmed list names every one. */
export const NAMED_PER_REASON = 200;

/**
 * Which items a report names as not copied: what a decision left behind, a file
 * whose name another file has in the new account (0058 T23), and
 * once the migration is finished what still failed then, which nothing tries
 * any more. While it runs, what fails is on a page of its own, with a press.
 */
export function notCopiedStatuses(lifecycle: string): ReadonlyArray<NotCopiedStatus> {
  return lifecycle === 'done' ? ['left_behind', 'name_taken', 'failed'] : ['left_behind', 'name_taken'];
}

/** One item the report names. */
export interface NotCopiedItem {
  readonly name?: string;
  /** The folder it is in at the old account. */
  readonly place?: string;
  /** What was recorded of it, only where the reason is not known. */
  readonly words?: string;
}

/** The items of one data type that did not come along for one reason. */
export interface CompletionNotCopied {
  readonly domain: DomainStatusReport['domain'];
  readonly category: NotCopiedReason;
  readonly why: Bilingual;
  /** All of them: more than `items` where the list is long, or the names are withheld. */
  readonly count: number;
  readonly items: ReadonlyArray<NotCopiedItem>;
  /** The person connected this account themselves, so their files are not named (ADR-0035 decision 5). */
  readonly namesWithheld?: true;
}

/** The queues, summarised — open items are the reasons a migration is not done. */
export interface CompletionQueueSummary {
  readonly movesOpen: number;
  readonly movesAcknowledged: number;
  /** Open moves that are RELOCATIONS (appliable) — the actionable subset. */
  readonly relocationsOpen: number;
  readonly deletionsOpen: number;
  readonly deletionsAcknowledged: number;
  readonly failuresNeedingDecision: number;
}

/**
 * What the destructive path actually did, where the edition can say.
 *
 * The managed edition counts its `apply_receipt` rows; the appliance answers
 * applies synchronously and records them in its run log, so it omits this and
 * the report SAYS so instead of showing zeros that would read as "nothing was
 * ever removed".
 */
export interface CompletionAppliedSummary {
  readonly deletionsApplied: number;
  readonly relocationsApplied: number;
  readonly refused: number;
}

/**
 * The sharing checklist's closing state (ADR-0032, workplan 0052 T6b): what
 * was carried over, by whom's tick, and what is still open. Open rows do NOT
 * hold the verdict — the checklist is worked AFTER finishing (the cutover
 * gate on apply says so) — but a closing document that hid them would be the
 * silence the checklist exists to prevent.
 */
export interface CompletionSharingSummary {
  readonly applied: number;
  readonly doneManual: number;
  readonly skipped: number;
  readonly open: number;
  readonly openManual: number;
}

/**
 * THE ADDRESSES THAT CHANGED (ADR-0055; workplan 0168 §6.3): the organisation's
 * confirmed rows, counted, and per data type how many copies carry a new
 * address as the table says (`changed`) and how many wait for a change a pass
 * found should reach them (`older`): for the next pass, or, past the data
 * type's cutover, for somebody to press *Apply the new addresses here too*
 * (`waitsFor`, D5), or, once it has ended or its grace period is over, for its
 * owner to keep it migrating, save those with no version to guard the write, which are
 * left as they are (`unguarded`, S1), and those whose source changed after the
 * switch, which no press rewrites (`left`; ADR-0055 decision 6, the owner's (b)
 * of 2026-11-23). Counts only: the report narrates counts, never the addresses
 * (§17).
 */
export interface CompletionAddressChanges {
  readonly rows: number;
  readonly digest: string | null;
  readonly byDomain: ReadonlyArray<{
    readonly domain: 'contact' | 'calendar' | 'task';
    readonly changed: number;
    readonly older: number;
    /** Of `older`, those with no version to guard the write. Absent reads as none. */
    readonly unguarded?: number;
    /** Of `older`, those left because their source changed after the switch. Absent reads as none. */
    readonly left?: number;
    /** What the rest of `older` waits for. Absent reads as the next pass. */
    readonly waitsFor?: AddressChangeWaitsFor;
  }>;
}

/** The section's sentences, in both languages (EN and NL key parity), for the document and the screen. */
export interface CompletionAddressChangesSaid {
  readonly heading: { readonly en: string; readonly nl: string };
  readonly lines: ReadonlyArray<{ readonly en: string; readonly nl: string }>;
}

const DATA_TYPE_SAID: Record<CompletionAddressChanges['byDomain'][number]['domain'], { en: string; nl: string }> = {
  contact: { en: 'Contacts', nl: 'Contacten' },
  calendar: { en: 'Calendars', nl: "Agenda's" },
  task: { en: 'Tasks', nl: 'Taken' },
};

/**
 * What the report says about the addresses (ADR-0055), in English and in
 * Dutch: how many changes were confirmed, how many copies carry them per data
 * type, and, always, that mail was copied unchanged.
 */
export function addressChangesSaid(changes: CompletionAddressChanges): CompletionAddressChangesSaid {
  const lines: Array<{ en: string; nl: string }> = [];
  lines.push({
    en: `${changes.rows} address ${changes.rows === 1 ? 'change was' : 'changes were'} confirmed for this organisation.`,
    nl: `${changes.rows} ${changes.rows === 1 ? 'adreswijziging is' : 'adreswijzigingen zijn'} bevestigd voor deze organisatie.`,
  });
  for (const d of changes.byDomain) {
    const name = DATA_TYPE_SAID[d.domain];
    const unguarded = Math.min(d.unguarded ?? 0, d.older);
    const left = Math.min(d.left ?? 0, d.older - unguarded);
    const waiting = d.older - unguarded - left;
    // Past the data type's cutover no pass makes the change: it waits for a
    // person's press (D5; the screens' review S4).
    const press = d.waitsFor === 'press';
    // Ended, it has no pass a press could reach: what comes first is said.
    const ended = d.waitsFor === 'ended';
    // Nor has one whose grace period is over with nobody choosing: it waits
    // for that choice, and for no pass before it.
    const choice = d.waitsFor === 'choice';
    const one = waiting === 1;
    lines.push({
      en:
        `${name.en}: ${d.changed} ${d.changed === 1 ? 'copy carries' : 'copies carry'} a new address.` +
        (waiting > 0 && ended
          ? ` ${waiting} ${one ? 'keeps' : 'keep'} the old address: this data type has ended here, so no pass ` +
            `changes ${one ? 'it' : 'them'}. To change ${one ? 'it' : 'them'}, choose Keep copying ` +
            `${name.en.toLowerCase()} on the Finish page first.`
          : '') +
        (waiting > 0 && choice
          ? ` ${waiting} ${one ? 'keeps' : 'keep'} the old address: this data type is copied again only once ` +
            `somebody chooses Keep copying ${name.en.toLowerCase()} on the Finish page, so until then no pass ` +
            `changes ${one ? 'it' : 'them'}.`
          : '') +
        (waiting > 0 && !ended && !choice
          ? ` ${waiting} ${one ? 'waits' : 'wait'} ` +
            (press ? 'for somebody to press Apply the new addresses here too.' : 'for the next pass.')
          : '') +
        (unguarded > 0
          ? ` ${unguarded} ${unguarded === 1 ? 'keeps' : 'keep'} the old address, because the new provider offers ` +
            `no safe way to update ${unguarded === 1 ? 'it' : 'them'}.`
          : '') +
        (left > 0
          ? ` ${left} ${left === 1 ? 'was' : 'were'} changed in your old account after the switch, and ` +
            `${left === 1 ? 'is' : 'are'} not updated.`
          : ''),
      nl:
        `${name.nl}: ${d.changed} ${d.changed === 1 ? 'kopie heeft' : "kopieën hebben"} een nieuw adres.` +
        (waiting > 0 && ended
          ? ` ${waiting} ${one ? 'houdt' : 'houden'} het oude adres: dit gegevenstype is hier beëindigd, dus geen ` +
            `ronde wijzigt ${one ? 'die' : 'ze'} nog. Kies eerst ${name.nl} blijven kopiëren op de pagina Afronden ` +
            `om ${one ? 'die' : 'ze'} te wijzigen.`
          : '') +
        (waiting > 0 && choice
          ? ` ${waiting} ${one ? 'houdt' : 'houden'} het oude adres: dit gegevenstype wordt pas weer gekopieerd ` +
            `als iemand ${name.nl} blijven kopiëren kiest op de pagina Afronden, dus tot dan wijzigt geen ronde ` +
            `${one ? 'die' : 'ze'}.`
          : '') +
        (waiting > 0 && !ended && !choice
          ? ` ${waiting} ${one ? 'wacht' : 'wachten'} ` +
            (press ? 'tot iemand drukt op De nieuwe adressen hier ook toepassen.' : 'op de volgende ronde.')
          : '') +
        (unguarded > 0
          ? ` ${unguarded} ${unguarded === 1 ? 'houdt' : 'houden'} het oude adres, omdat de nieuwe aanbieder geen ` +
            `veilige manier biedt om ${unguarded === 1 ? 'die' : 'ze'} bij te werken.`
          : '') +
        (left > 0
          ? ` ${left} ${left === 1 ? 'is' : 'zijn'} na de overstap in uw oude account gewijzigd en ` +
            `${left === 1 ? 'wordt' : 'worden'} niet bijgewerkt.`
          : ''),
    });
  }
  lines.push({
    en:
      'Mail was copied unchanged: every message is exactly as it was sent, so its signatures ' +
      'and its history stay intact.',
    nl:
      'Mail is ongewijzigd gekopieerd: elk bericht is precies zoals het is verstuurd, zodat de ' +
      'handtekening en de geschiedenis ervan intact blijven.',
  });
  return { heading: { en: 'Addresses changed', nl: 'Gewijzigde adressen' }, lines };
}

export interface CompletionReportInputs {
  readonly mappingId: string;
  readonly name?: string;
  readonly sourceType: string;
  readonly targetType: string;
  readonly lifecycle: string;
  readonly generatedAt: string;
  readonly domains: ReadonlyArray<DomainStatusReport>;
  readonly moves: ReadonlyArray<ItemMove>;
  readonly deletions: ReadonlyArray<ItemDeletion>;
  readonly failures: ReadonlyArray<ItemFailure>;
  /** How many items of each data type a decision left behind (`countLeftBehindByDomain`). */
  readonly leftBehind?: Readonly<Partial<Record<DomainStatusReport['domain'], number>>>;
  /** What is not in the new account, by name (`Ledger.listNotCopied`, for `notCopiedStatuses`). */
  readonly notCopied?: ReadonlyArray<NotCopied>;
  /** The person connected the account themselves: say why and how many, and name nothing. */
  readonly withholdNames?: boolean;
  /** It copies only the last 90 days, until its owner broadens it (workplan 0170). */
  readonly recentOnly?: boolean;
  readonly applied?: CompletionAppliedSummary;
  readonly sharing?: CompletionSharingSummary;
  /** The address table's part (ADR-0055), where the edition read it. */
  readonly addressChanges?: CompletionAddressChanges;
}

export interface CompletionReport {
  readonly mappingId: string;
  readonly name?: string;
  readonly sourceType: string;
  readonly targetType: string;
  readonly lifecycle: string;
  readonly generatedAt: string;
  readonly domains: ReadonlyArray<CompletionDomainLine>;
  /**
   * What is not in the new account, by name and with why (2026-12-30). Until
   * then the report counted what a decision left behind, and the mail of a
   * finished migration said that it names each one. Absent where nothing was.
   */
  readonly notCopied?: ReadonlyArray<CompletionNotCopied>;
  readonly queues: CompletionQueueSummary;
  readonly applied?: CompletionAppliedSummary;
  readonly sharing?: CompletionSharingSummary;
  /**
   * *Addresses changed* (ADR-0055; workplan 0168 §6.3), with its sentences in
   * both languages. Absent when the organisation confirmed no change and no
   * copy carries one: a migration the table never touched reads as before.
   */
  readonly addressChanges?: CompletionAddressChanges & { readonly said: CompletionAddressChangesSaid };
  /**
   * The one-sentence verdict, derived, never hand-set: "complete" only when
   * every enabled domain completed, nothing is waiting on a decision AND no
   * item failed or was left behind. A report that says done while a queue
   * holds open items would be the exact silence the queues exist to prevent,
   * and one that says complete over an item that is not on the new system
   * would be untrue (2026-12-23). A migration of only the last 90 days is
   * never complete: what is older is still at the old system (workplan 0170).
   * Its sentence names the data types that is true of, and says as well when
   * something waits on a decision. One that carries only contacts and tasks,
   * which every pass copies whole, reads as any other.
   */
  readonly verdict:
    | 'complete'
    | 'complete_with_items_not_copied'
    | 'complete_with_decisions_pending'
    | 'last_90_days_only'
    | 'in_progress';
  /**
   * The permissions the OWNER still has to withdraw themselves
   * (workplan 0085 T4b — owner's finding, 2026-08-18).
   *
   * A finished migration is exactly where this gets forgotten. The person has
   * cut over, it worked, they are done with us — and a standing consent to
   * read their old mailbox is still sitting in their Entra tenant or their
   * Google account, granted six weeks ago and now serving no purpose.
   *
   * Derived from the source and target types, never hand-set, for the same
   * reason `verdict` is: a report that could be told what to say about this
   * would eventually be told nothing.
   *
   * Empty when neither side leaves a grant behind — a password-based IMAP
   * connection has no consent object anywhere — so a renderer shows no section
   * rather than an empty heading.
   */
  readonly standingGrants: ReadonlyArray<StandingGrant>;
  /**
   * Consents AND credentials that keep working now the migration is over.
   *
   * Supersedes `standingGrants`, which covers only the consents. The app
   * password somebody created for an IMAP or Nextcloud account is the same
   * kind of problem — access that outlives us and only they can end — and
   * leaving it out was the gap the owner named (2026-08-18).
   */
  readonly outlivingAccess: ReadonlyArray<OutlivingAccess>;
}

/** Assemble the report. Pure — same inputs, same document, either edition. */
export function buildCompletionReport(inputs: CompletionReportInputs): CompletionReport {
  const openMoves = inputs.moves.filter((m) => m.acknowledgedAt === undefined);
  const queues: CompletionQueueSummary = {
    movesOpen: openMoves.length,
    movesAcknowledged: inputs.moves.length - openMoves.length,
    relocationsOpen: openMoves.filter((m) => m.toNaturalKeyHash !== undefined).length,
    deletionsOpen: inputs.deletions.filter((d) => d.confirmed && d.acknowledgedAt === undefined)
      .length,
    deletionsAcknowledged: inputs.deletions.filter((d) => d.acknowledgedAt !== undefined).length,
    failuresNeedingDecision: inputs.failures.filter((f) => f.needsDecision).length,
  };

  // Only ENABLED domains judge completion: a skipped domain is the owner's
  // scoping decision, not unfinished work (the same rule DomainSyncResult's
  // `disabled` comment records). A stopped one is switched off too, so it is
  // no more unfinished than a skipped one; the document names it below
  // instead (0125 T7).
  const enabled = inputs.domains.filter((d) => d.state !== 'skipped' && d.state !== 'stopped');
  const allComplete = enabled.length > 0 && enabled.every((d) => d.state === 'completed');
  const nameTaken = (domain: CompletionDomainLine['domain']): number =>
    (inputs.notCopied ?? []).reduce((n, group) => n + (group.domain === domain && group.category === 'name_taken' ? group.count : 0), 0);
  const domains = inputs.domains.map((d): CompletionDomainLine => ({
    domain: d.domain,
    state: d.state,
    itemsSynced: d.itemsSynced,
    itemsFailed: d.itemsFailed,
    bytesTransferred: d.bytesTransferred,
    ...(d.lastSyncedAt ? { lastSyncedAt: d.lastSyncedAt } : {}),
    ...(d.lastError ? { lastError: d.lastError } : {}),
    ...(d.stoppedByOwner === true ? { stoppedByOwner: true as const } : {}),
    ...(d.itemsFound !== undefined ? { itemsFound: d.itemsFound } : {}),
    // Of what was left as it is there, some can be another file than the one it was found for.
    ...((d.itemsAdopted ?? 0) > nameTaken(d.domain) ? { itemsAdopted: d.itemsAdopted! - nameTaken(d.domain) } : {}),
    ...(inputs.leftBehind?.[d.domain] ? { itemsLeftBehind: inputs.leftBehind[d.domain] } : {}),
    ...(nameTaken(d.domain) > 0 ? { itemsNameTaken: nameTaken(d.domain) } : {}),
  }));

  return {
    mappingId: inputs.mappingId,
    ...(inputs.name ? { name: inputs.name } : {}),
    standingGrants: standingGrantsFor([inputs.sourceType, inputs.targetType]),
    outlivingAccess: accessThatOutlivesErasure([inputs.sourceType, inputs.targetType], 'en'),
    sourceType: inputs.sourceType,
    targetType: inputs.targetType,
    lifecycle: inputs.lifecycle,
    generatedAt: inputs.generatedAt,
    domains,
    ...(inputs.notCopied && inputs.notCopied.length > 0
      ? { notCopied: inputs.notCopied.map((group) => namedNotCopied(group, inputs.withholdNames === true)) }
      : {}),
    queues,
    ...(inputs.applied ? { applied: inputs.applied } : {}),
    ...(inputs.sharing ? { sharing: inputs.sharing } : {}),
    ...(inputs.addressChanges && (inputs.addressChanges.rows > 0 || inputs.addressChanges.byDomain.length > 0)
      ? { addressChanges: { ...inputs.addressChanges, said: addressChangesSaid(inputs.addressChanges) } }
      : {}),
    verdict: !allComplete
      ? 'in_progress'
      : inputs.recentOnly === true && windowedOf({ domains }).length > 0
        ? 'last_90_days_only'
        : waitsOnADecision(queues)
          ? 'complete_with_decisions_pending'
          : arrivedAndNot({ domains }).notCopied > 0
            ? 'complete_with_items_not_copied'
            : 'complete',
  };
}

/** One reason's items as the report names them: what a person can look for, and nothing they cannot. */
function namedNotCopied(group: NotCopied, withhold: boolean): CompletionNotCopied {
  const { domain, category, count } = group;
  const why = WHY_NOT_COPIED[category];
  if (withhold) return { domain, category, why, count, items: [], namesWithheld: true };
  const items = group.items
    .map(({ displayName, collection, lastError }): NotCopiedItem => ({
      ...(displayName ? { name: displayName } : {}),
      ...(collection ? { place: collection } : {}),
      ...(category === 'unknown' && lastError ? { words: lastError } : {}),
    }))
    // An item with neither a name nor a folder names nothing. The count still holds it.
    .filter((item) => item.name !== undefined || item.place !== undefined);
  return { domain, category, why, count, items };
}

/**
 * What the verdict's sentence counts, across the report's lines: what arrived,
 * and what was not copied, with what a decision left behind among it, and the
 * files whose name was taken. One
 * sum for the document and the screen (2026-12-23), so neither says
 * *everything* of a migration the other counts.
 */
export function arrivedAndNot(report: {
  readonly domains: ReadonlyArray<Pick<CompletionDomainLine, 'itemsSynced' | 'itemsFailed' | 'itemsLeftBehind' | 'itemsNameTaken'>>;
}): { readonly arrived: number; readonly notCopied: number } {
  return {
    arrived: report.domains.reduce((n, d) => n + d.itemsSynced, 0),
    notCopied: report.domains.reduce((n, d) => n + d.itemsFailed + (d.itemsLeftBehind ?? 0) + (d.itemsNameTaken ?? 0), 0),
  };
}

/** Whether anything in the three queues waits on a decision. */
export function waitsOnADecision(
  queues: Pick<CompletionQueueSummary, 'movesOpen' | 'deletionsOpen' | 'failuresNeedingDecision'>,
): boolean {
  return queues.movesOpen > 0 || queues.deletionsOpen > 0 || queues.failuresNeedingDecision > 0;
}

/**
 * The data types a migration of only the last 90 days holds only those of:
 * the ones it carries that have a window (workplan 0170 §3.1). The document
 * and the screen name these, and until 2026-12-23 both said *mail, files and
 * calendars* of a migration that carries one of them.
 */
export function windowedOf(report: {
  readonly domains: ReadonlyArray<Pick<CompletionDomainLine, 'domain' | 'state'>>;
}): WindowedDomain[] {
  return WINDOWED_DOMAINS.filter((w) => report.domains.some((d) => d.domain === w && d.state !== 'skipped'));
}

const WINDOWED_SAID: Readonly<Record<WindowedDomain, string>> = { email: 'mail', file: 'files', calendar: 'calendars' };

/** *mail*, *mail and files*, *mail, files and calendars*. */
const listed = (words: readonly string[]): string =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;

interface VerdictFacts {
  readonly arrived: number;
  readonly notCopied: number;
  readonly windowed: readonly WindowedDomain[];
  readonly waits: boolean;
}

const VERDICT_SENTENCES: Record<CompletionReport['verdict'], (n: VerdictFacts) => string> = {
  complete: (n) =>
    `The copy is done. Arrived: ${n.arrived}. Nothing failed, and no queue is waiting on a decision.`,
  complete_with_items_not_copied: (n) =>
    `The copy is done, but not every item could be copied. Arrived: ${n.arrived}. ` +
    `Could not be copied: ${n.notCopied}, by data type below.`,
  complete_with_decisions_pending: (n) =>
    'The copy is done, but items are still waiting on an owner decision — see the queues ' +
    `below. Arrived: ${n.arrived}. Could not be copied: ${n.notCopied}. The migration is not ` +
    'closed until they are answered.',
  last_90_days_only: (n) =>
    `This migration copies only the last 90 days of ${listed(n.windowed.map((d) => WINDOWED_SAID[d]))}: ` +
    `what is older is still only in the old account. Arrived: ${n.arrived}. Could not be copied: ${n.notCopied}.` +
    (n.waits ? ' Items are still waiting on an owner decision: see the queues below.' : ''),
  in_progress: () =>
    'Not every enabled domain has completed. This is a progress snapshot, not a closing document.',
};

/** A name somebody gave a file, as text in Markdown: on one line, and none of it read as markup. */
const asText = (name: string): string => name.replace(/\s+/g, ' ').replace(/([\\`*_[\]<>|#])/g, '\\$1');

/** *What was not copied*, in the document: each reason with the items it names. */
function notCopiedInMarkdown(groups: ReadonlyArray<CompletionNotCopied>): string[] {
  const lines = [
    '',
    '## What was not copied',
    '',
    'These items are not in the new account. Take what is still needed from the old account by hand.',
  ];
  for (const group of groups) {
    lines.push('', `### ${group.domain}: ${group.why.en} (${group.count})`, '');
    for (const item of group.items) {
      const where = item.place !== undefined && item.name !== undefined ? `, in ${asText(item.place)}` : '';
      lines.push(`- ${asText(item.name ?? item.place ?? '')}${where}${item.words === undefined ? '' : `: ${asText(item.words)}`}`);
    }
    const more = group.count - group.items.length;
    if (group.namesWithheld) {
      lines.push('Which ones is not said here. The person connected this account themselves, and the names of their files stay with them.');
    } else if (more > 0) {
      lines.push(`- and ${more} more, which the list of what is confirmed names`);
    }
  }
  return lines;
}

/** Render the report as the Markdown document an owner downloads and hands over. */
export function renderCompletionReportMarkdown(report: CompletionReport): string {
  const lines: string[] = [];
  lines.push(`# Migration completion report${report.name ? ` — ${report.name}` : ''}`);
  lines.push('');
  lines.push(`- **Mapping:** \`${report.mappingId}\``);
  lines.push(`- **Source → target:** ${report.sourceType} → ${report.targetType}`);
  lines.push(`- **Lifecycle:** ${report.lifecycle}`);
  lines.push(`- **Generated:** ${report.generatedAt}`);
  lines.push('');
  lines.push(`## Verdict: ${report.verdict.replace(/_/g, ' ')}`);
  lines.push('');
  lines.push(
    VERDICT_SENTENCES[report.verdict]({
      ...arrivedAndNot(report),
      windowed: windowedOf(report),
      waits: waitsOnADecision(report.queues),
    }),
  );
  lines.push('');
  lines.push('## What moved');
  lines.push('');
  // Found, left as it was, left behind and name taken come last, so a reader of an older
  // report finds the columns they knew where they were (0154 T5).
  lines.push('| domain | state | items synced | failed | bytes | last synced | found | left as it was | left behind | name taken |');
  lines.push('|---|---|---:|---:|---:|---|---:|---:|---:|---:|');
  for (const d of report.domains) {
    lines.push(
      `| ${d.domain} | ${d.state} | ${d.itemsSynced} | ${d.itemsFailed} | ` +
        `${d.bytesTransferred} | ${d.lastSyncedAt ?? '—'} | ${d.itemsFound ?? '—'} | ${d.itemsAdopted ?? 0} | ` +
        `${d.itemsLeftBehind ?? 0} | ${d.itemsNameTaken ?? 0} |`,
    );
  }
  const skipped = report.domains.filter((d) => d.state === 'skipped');
  if (skipped.length > 0) {
    lines.push('');
    lines.push(
      `${skipped.map((d) => d.domain).join(', ')}: not selected for this migration — ` +
        'not synced, not checked (an owner scoping decision, not unfinished work).',
    );
  }
  // Stopped AFTER copying, and not the sentence above: those copies are on
  // the target, and the reader must not take them for current. Two ways in,
  // each said with its own way back: switched off in the mapping file (0125
  // T7), or stopped by the owner on the migration's page (0128 T4).
  const copies = (d: CompletionDomainLine) =>
    `${d.domain} (${d.itemsSynced} ${d.itemsSynced === 1 ? 'copy' : 'copies'})`;
  const switchedOff = report.domains.filter((d) => d.state === 'stopped' && d.stoppedByOwner !== true);
  if (switchedOff.length > 0) {
    lines.push('');
    lines.push(
      `${switchedOff.map(copies).join(', ')}: ` +
        'stopped — switched off after copying. The copies stay on the target as they were when ' +
        'it stopped and no longer follow the source; switching it back on continues where it stopped.',
    );
  }
  const stoppedByOwner = report.domains.filter((d) => d.state === 'stopped' && d.stoppedByOwner === true);
  if (stoppedByOwner.length > 0) {
    lines.push('');
    lines.push(
      `${stoppedByOwner.map(copies).join(', ')}: ` +
        'stopped by its owner. The copies stay on the target as they were when it stopped and ' +
        'no longer follow the source; resuming it continues where it stopped.',
    );
  }
  if (report.notCopied) lines.push(...notCopiedInMarkdown(report.notCopied));
  lines.push('');
  lines.push('## What is waiting on a decision');
  lines.push('');
  lines.push(`- Moves open: **${report.queues.movesOpen}** (of which relocations, appliable: ${report.queues.relocationsOpen}); acknowledged: ${report.queues.movesAcknowledged}`);
  lines.push(`- Deletions open: **${report.queues.deletionsOpen}**; decided: ${report.queues.deletionsAcknowledged}`);
  lines.push(`- Failures needing a decision: **${report.queues.failuresNeedingDecision}**`);
  lines.push('');
  lines.push('## What was removed, and on whose decision');
  lines.push('');
  if (report.applied) {
    lines.push(
      `- Deletions applied: ${report.applied.deletionsApplied}; relocations applied ` +
        `(old copies removed, bytes confirmed present under the new key): ${report.applied.relocationsApplied}; ` +
        `refused by a gate: ${report.applied.refused}`,
    );
    lines.push('');
    lines.push(
      'Every apply is an explicit decision — an owner\'s, or `system:auto-apply` where the ' +
        'mapping opted into ADR-0031 — and each is individually recorded.',
    );
  } else {
    lines.push(
      'This edition answers applies synchronously and records each one in its run log; ' +
        'receipts are a managed-edition construct. Nothing is ever removed without an ' +
        'explicit decision (hard rule 2).',
    );
  }
  if (report.sharing) {
    lines.push('');
    lines.push('## Access carried over (the sharing checklist)');
    lines.push('');
    lines.push(
      // A calendar's is told by the target or not, as it is set there (workplan 0171 T7).
      `- Shares re-created on the target: **${report.sharing.applied}** (for a file or folder it sent its own invitation)`,
    );
    lines.push(`- Done by hand and ticked off: **${report.sharing.doneManual}**`);
    lines.push(`- Deliberately not carried over: **${report.sharing.skipped}**`);
    lines.push(
      `- Still open: **${report.sharing.open}**` +
        (report.sharing.openManual > 0
          ? ` (of which manual steps for the owner: ${report.sharing.openManual})`
          : ''),
    );
    if (report.sharing.open > 0) {
      lines.push('');
      lines.push(
        'Open rows do not hold this migration back — the checklist is worked after ' +
          'finishing — but access nobody carried over stops working when the source is ' +
          'retired. Work the Sharing screen until this line reads zero.',
      );
    }
  }
  if (report.addressChanges) {
    lines.push('');
    lines.push(`## ${report.addressChanges.said.heading.en}`);
    lines.push('');
    for (const line of report.addressChanges.said.lines) lines.push(`- ${line.en}`);
  }
  // The last section on purpose. Everything above is what happened; this is the
  // one thing still outstanding, and it is outstanding on the READER's side —
  // so it is what they should be looking at when they stop reading.
  if (report.outlivingAccess.length > 0) {
    lines.push('');
    lines.push('## Access you granted, which only you can withdraw');
    lines.push('');
    lines.push(
      'What you granted for this migration lives in your own accounts. It still works after ' +
        'the migration, and it stays there until you remove it. Nobody can do that for you: ' +
        'this report can only tell you it is still there.',
    );
    const credentials = report.outlivingAccess.filter((a) => a.category === 'credential');
    const consents = report.outlivingAccess.filter((a) => a.category === 'consent');

    // Credentials first, and labelled as passwords rather than permissions. A
    // consent is a permission sitting unused; a live app password is a working
    // way in, and if somebody reads one heading and stops, it should be this.
    if (credentials.length > 0) {
      lines.push('');
      lines.push('### Passwords that still work');
      for (const item of credentials) {
        lines.push('');
        lines.push(`- **${item.heading}** — ${item.body}`);
        lines.push(`  Where: ${item.where}`);
      }
    }
    if (consents.length > 0) {
      lines.push('');
      lines.push('### Permissions you granted');
      for (const item of consents) {
        lines.push('');
        lines.push(`- **${item.heading}** — ${item.body}`);
        lines.push(`  Where: ${item.where}`);
      }
    }
  }
  lines.push('');
  return lines.join('\n');
}
