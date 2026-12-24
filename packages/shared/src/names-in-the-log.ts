// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT THE OPERATOR'S LOG CALLS A FOLDER, AND WHICH NAMES AN ERROR'S WORDS HOLD
 * (2026-12-24; workplans 0055 T3 (e) and 0129).
 *
 * A pass names an item in its log by the first characters of its key's hash,
 * and never by what it is called: a container's log is read and kept by other
 * people than the owner's screen is (SAD §17). A folder's name is the owner's
 * as much as a file's is. Some lines wrote one out, and the two that left it
 * out on purpose, and say so beside them, repeated an error whose text held it:
 * an IMAP refusal ends with the command we sent, `EXAMINE "<folder>"`, and a
 * server may say the name back, `Unknown Mailbox: <folder>`.
 *
 * So a line says {@link inTheLog} for the folder it is about. And the code that
 * knows what an error is about tags the error with those names
 * ({@link aboutThese}, {@link askingAbout}), so that whoever logs it, however
 * far up, needs to know nothing more: the logger prints an error without them,
 * and so does a line that writes an error's words into its own text
 * (`loggableError` and `loggableWords`, `loggable-error.ts`). The error itself
 * keeps its words: they are what the owner's own screen shows.
 *
 * Held over the packages, the worker and the API by
 * `scripts/a-log-line-that-names-a-folder.unit.test.ts`.
 */

import { createHash } from 'node:crypto';
import type { LedgerRecord } from './ports.ts';
import { withoutTrailing } from './runs-at-the-ends.ts';

/**
 * A folder, a calendar or a file, as a log line names it: the first twelve
 * characters of its name's sha256, as an item is by its key's. Two lines about
 * one folder say the same, and somebody with the database finds which it is
 * from there: `encode(sha256(convert_to(collection, 'UTF8')), 'hex')`.
 */
export function inTheLog(name: string): string {
  return createHash('sha256').update(name, 'utf8').digest('hex').slice(0, 12);
}

/** What stands where a name stood. */
export const NAME_LEFT_OUT = '[name left out]';

/** Shorter than this, a name says nothing about anybody, and half the text would go with it. */
const SHORTEST_NAME = 3;

/** Names that every mailbox has, and that say what a refusal is about. */
const EVERYBODYS = new Set(['inbox']);

/** A name as IMAP writes it (RFC 3501 §5.1.3): UTF-7, with `&` for `+` and `,` for `/`. */
function asImapWritesIt(name: string): string {
  return name
    .replace(/&/g, '&-')
    .replace(
      /[^\x20-\x7e]+/g,
      (run) => `&${withoutTrailing(Buffer.from(run, 'utf16le').swap16().toString('base64'), '=').replace(/\//g, ',')}-`,
    );
}

/** The name behind percent-encoding, or the name itself when it is not that. */
function decoded(name: string): string {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/** Every way a server or a client of ours writes one name. */
function waysToWrite(name: string): string[] {
  const plain = [name, decoded(name)];
  // A path's last part alone: a server that keeps folders inside folders may name only that.
  const last = plain.flatMap((path) => {
    const parts = path.split(/[/\\.]/).filter((part) => part !== '');
    return parts.length > 1 ? [parts[parts.length - 1]!] : [];
  });
  return [...plain, ...last].flatMap((way) => [
    way,
    // Inside a quoted string.
    way.replace(/["\\]/g, (mark) => `\\${mark}`),
    asImapWritesIt(way),
    encodeURI(way),
    encodeURIComponent(way),
  ]);
}

/**
 * `text`, with none of `names` in it, however a server wrote one: as it is,
 * inside quotes, percent-encoded or in IMAP's own encoding, whole or its last
 * part. The longest goes first, so what is left of a path is not half a name.
 */
export function withoutNames(text: string, names: ReadonlyArray<string | undefined>): string {
  const ways = new Set(names.flatMap((name) => (name === undefined ? [] : waysToWrite(name))));
  return [...ways]
    .filter((way) => way.trim().length >= SHORTEST_NAME && !EVERYBODYS.has(way.toLowerCase()))
    .sort((a, b) => b.length - a.length)
    .reduce((said, way) => said.split(way).join(NAME_LEFT_OUT), text);
}

/** Which names an error's words may hold, beside the error and never in it. */
const ABOUT = new WeakMap<object, ReadonlyArray<string>>();

/** How far along a `cause` chain the names are looked for. */
const CAUSE_DEPTH = 8;

/**
 * How many names one error keeps, the newest first. One error can be thrown for
 * every item of a folder (its folder could not be made, and all of them wait
 * for that), and each line is about the last of them.
 */
const NAMES_KEPT = 16;

/**
 * Say which folder and item an error is about, and hand the error back. What a
 * caller further up says is added to it.
 */
export function aboutThese<T>(thrown: T, names: ReadonlyArray<string | undefined>): T {
  if (typeof thrown === 'object' && thrown !== null) {
    const known = names.filter((name): name is string => name !== undefined);
    ABOUT.set(thrown, [...new Set([...known, ...(ABOUT.get(thrown) ?? [])])].slice(0, NAMES_KEPT));
  }
  return thrown;
}

/**
 * What an item's row says it is called: its folder, itself, and where its copy
 * stands, when that is a path and not a number.
 */
export function namesOf(row: Pick<LedgerRecord, 'collection' | 'naturalKey' | 'displayName' | 'targetId'>): Array<string | undefined> {
  return [row.collection, row.naturalKey, row.displayName, row.targetId.includes('/') ? row.targetId : undefined];
}

/** Ask a server about these: an error it ends in is about them ({@link aboutThese}). */
export async function askingAbout<T>(names: ReadonlyArray<string | undefined>, ask: () => Promise<T>): Promise<T> {
  try {
    return await ask();
  } catch (err) {
    throw aboutThese(err, names);
  }
}

/** The names an error's words may hold: its own, and those of whatever caused it. */
export function namesItIsAbout(thrown: unknown): string[] {
  const names: string[] = [];
  let current: unknown = thrown;
  for (let depth = 0; depth < CAUSE_DEPTH && typeof current === 'object' && current !== null; depth += 1) {
    names.push(...(ABOUT.get(current) ?? []));
    current = (current as { cause?: unknown }).cause;
  }
  return names;
}
