// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A COLLECTION A PASS LEFT OUT, AND THE LINE THAT SAYS SO
 * (2026-09-29; workplan 0055 T3 (e), the owner's "2a").
 *
 * One folder the source would not list used to end the whole data type's pass:
 * *"Dropbox answered 500 on files/list_folder"*, and every folder after it
 * waited for the next pass, which met the same folder first. The owner chose
 * to skip such a folder for that pass, carry on with the others, say which one
 * could not be read, ask for it again on the next pass, and conclude nothing
 * about its files meanwhile. The shared loop (`runDomainSync`) does the
 * skipping; this module is the part both editions' status rows share, so the
 * appliance and the managed worker cannot word it differently (hard rule 5).
 *
 * The note stands where a pass's error stands (`last_error`), with a category
 * and a reference beside it, because that is where the owner's screen already
 * shows what went wrong, and the category's sentence is the way out. It never
 * crosses to a link holder or an operator: the migration view and the support
 * screens do not carry `last_error`, and the folder's name is the owner's.
 *
 * THE DESTINATION'S REFUSAL, SINCE 2026-12-24. The rule was the source's alone:
 * a new folder the DESTINATION would not make still ended the pass, and as it
 * had no cursor every later pass met it again, so no folder after it was ever
 * copied. An account can hold as many folders as it may (Stalwart), and a name
 * can be one the destination will not take. Such a folder is left out in the
 * same way now, in the same list, with `side: 'target'`.
 */

import type { DiscoveryDomain } from './discovery.ts';
import { classifyFailure, type FailureCategory, type FailureSide } from './failure-category.ts';
import { aboutThese } from './names-in-the-log.ts';
import { statedFailureCategoryOf, withFailureCategory } from './stated-failure-category.ts';

/** One collection a pass left out, and why, in the words of whoever refused. */
export interface UnreadCollection {
  /** The collection's path, as the ledger and the cursors name it. */
  readonly collection: string;
  /** What the owner calls it: a calendar's or address book's own name, else the path. */
  readonly name: string;
  /** Who refused: the source, which would not list it (and which an absent side means), or the destination, which would not make it. */
  readonly side?: FailureSide;
  /** What it said, after its own retries: the owner's, and it can name the collection. */
  readonly error: string;
  /** The same for the operator, without the collection's name (`loggableWords`). */
  readonly errorWithoutNames: string;
  /**
   * What kind of failure that was, classified where it happened, as that
   * side's (0110 T3), and with any category the throw site stated.
   */
  readonly category: FailureCategory;
  /** The operator log's reference for it (0129 T1). */
  readonly reference: string;
}

/**
 * How every such note begins. It is how a later pass finds the note to clear
 * it, and so how clearing it can never touch a real failure's line: a pass
 * error is the provider's prose, and no provider starts one like this. "The
 * last pass" rather than "this pass", because the note is still on the screen
 * while the next pass runs. One the destination refused was not read either:
 * its items are asked for once they have somewhere to go.
 */
export const UNREAD_NOTE_PREFIX = 'Not read on the last pass: ';

/** Whether a data type's line is such a note: its passes leave a collection out. */
export function saysOneWasLeftOut(line: string | undefined): boolean {
  return line?.startsWith(UNREAD_NOTE_PREFIX) === true;
}

/** How many collections a note names before it counts the rest. */
export const UNREAD_NOTE_NAMES = 5;

/** What a pass's status row says about the collections it left out. */
export interface UnreadCollectionsNote {
  /** The line itself, starting with `UNREAD_NOTE_PREFIX`. */
  readonly note: string;
  /** The first collection's category, whose sentence is the way out. */
  readonly category: FailureCategory;
  /** The first collection's side: which of the two accounts to look at. */
  readonly side: FailureSide;
  /** The first collection's reference, which a person quotes. */
  readonly reference: string;
}

/** `Symbol.for`, so two copies of this module still read each other's marks. */
const ABOUT_ONE_FOLDER = Symbol.for('ownpace.aboutOneFolder');

/**
 * An answer about ONE folder and no other, marked by whoever asked for it. A
 * pass leaves such a folder out and goes on however many it meets, where any
 * other three failures in a row may be the server's own and end it.
 *
 * Its own use is the old side's (2026-12-30): a folder in a folder that this
 * login may not open, or that is gone since the one above it was read. Several
 * of those stand side by side in one tree, and the rest of it is to be copied.
 */
export function aboutOneFolder<E extends Error>(refusal: E): E {
  Object.defineProperty(refusal, ABOUT_ONE_FOLDER, { value: true, enumerable: false, configurable: true });
  return refusal;
}

/**
 * A destination's answer about ONE folder, marked by the writer that asked for
 * it: the server was reached, and said no to this one. It has no room for one
 * more, will not take that name, or will not have one there. A pass cannot
 * tell that from the words alone, and has to: three failures in a row that may
 * be the destination's own end it, and a mailbox past its limit of folders is
 * refused every new one while the ones it holds must still be kept in step.
 *
 * Its category is stated only where its words name none (an IMAP `NO`, a
 * `400`), so a full account still reads as full.
 *
 * `names` are what its words hold beside the name the pass knows the folder by,
 * for the operator's log (`aboutThese`): what the folder is called over there,
 * a folder around it, the account, or that account's other folders.
 */
export function wouldNotMakeIt<E extends Error>(refusal: E, names: ReadonlyArray<string | undefined>): E {
  aboutThese(refusal, names);
  aboutOneFolder(refusal);
  return classifyFailure(refusal.message, 'target', statedFailureCategoryOf(refusal)) === 'unknown'
    ? withFailureCategory('target_refused', refusal)
    : refusal;
}

/** Whether `aboutOneFolder` or `wouldNotMakeIt` marked this. */
export function isAboutOneFolder(thrown: unknown): boolean {
  return thrown instanceof Error && ABOUT_ONE_FOLDER in thrown;
}

/**
 * What a run's own log says of the collections it left out: how many, on which
 * side, and each different answer once with its reference. Never a name.
 */
export function leftOutInTheLog(unread: ReadonlyArray<UnreadCollection>): {
  readonly sentence: string;
  readonly answers: ReadonlyArray<{ readonly error: string; readonly reference: string }>;
} {
  const refused = unread.filter((u) => u.side === 'target').length;
  const unlisted = unread.length - refused;
  const said = [
    ...(unlisted > 0
      ? [`${unlisted} collection(s) could not be listed, even after the source's own retries, and were skipped this pass.`]
      : []),
    ...(refused > 0 ? [`${refused} collection(s) could not be made at the destination, and were skipped this pass.`] : []),
  ].join(' ');
  return {
    sentence:
      `${said} The rest was copied; the next pass asks for them again, ` +
      'and nothing in them is counted as deleted meanwhile.',
    answers: [...new Map(unread.map((u) => [u.reference, { error: u.errorWithoutNames, reference: u.reference }])).values()],
  };
}

const WORDS: Record<DiscoveryDomain, readonly [one: string, many: string]> = {
  email: ['folder', 'folders'],
  file: ['folder', 'folders'],
  calendar: ['calendar', 'calendars'],
  contact: ['address book', 'address books'],
  task: ['task list', 'task lists'],
};

/** "A", "A" and "B", "A", "B" and "C" … and N more. */
function listed(names: ReadonlyArray<string>): string {
  const shown = names.slice(0, UNREAD_NOTE_NAMES).map((n) => `"${n}"`);
  const more = names.length - shown.length;
  if (more > 0) return `${shown.join(', ')} and ${more} more`;
  if (shown.length === 1) return shown[0]!;
  return `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
}

/**
 * The note for a pass that left `unread` out, or `undefined` when it left
 * nothing out, which is what clears an earlier note.
 */
export function unreadCollectionsNote(
  domain: DiscoveryDomain,
  unread: ReadonlyArray<UnreadCollection>,
): UnreadCollectionsNote | undefined {
  const [first] = unread;
  if (!first) return undefined;
  const [one, many] = WORDS[domain];
  const which =
    unread.length === 1
      ? `the ${one} ${listed([first.name])}`
      : `${unread.length} ${many}, ${listed(unread.map((u) => u.name))}`;
  const refused = unread.filter((u) => u.side === 'target');
  const [unlisted] = unread.filter((u) => u.side !== 'target');
  const whichRefused =
    refused.length < unread.length ? listed(refused.map((u) => u.name)) : refused.length === 1 ? 'it' : 'them';
  const why = [
    ...(unlisted ? [`The source answered: ${sentence(unlisted.error)}`] : []),
    ...(refused[0] ? [`The destination would not make ${whichRefused}, and answered: ${sentence(refused[0].error)}`] : []),
  ].join(' ');
  const after =
    unread.length === 1
      ? 'The next pass asks for it again, and nothing in it is counted as deleted until it is read.'
      : 'The next pass asks for them again, and nothing in them is counted as deleted until they are read.';
  return {
    note: `${UNREAD_NOTE_PREFIX}${which}. ${why} ${after}`,
    category: first.category,
    side: first.side ?? 'source',
    reference: first.reference,
  };
}

/** The source's words as they came, closed with a full stop when they were not. */
function sentence(text: string): string {
  const trimmed = text.trim();
  if (trimmed === '') return 'nothing.';
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}
