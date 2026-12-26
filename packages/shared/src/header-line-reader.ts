// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAIL SOURCE THAT CAN READ HEADER LINES ALONE (workplan 0188 §8.2, T2;
 * ADR-0056).
 *
 * The list of who writes to a mailbox is read from header lines and nothing
 * else of a message. This is the one read it makes of a source: for the
 * messages of a folder, the lines whose names it asks for, when each arrived,
 * and a reference by which one message's lines can be read again. Never a
 * message's text.
 *
 * It is not on the `SourceConnector` port. A pass never needs it, and a
 * source that cannot do it must be told apart from one whose mailbox is
 * empty: the scan asks `readsHeaderLines` first, and refuses by name when the
 * answer is no. Every wrapper of a mail source hands the two methods on by
 * its own rule (the Graph fallback, Gmail's folder view, the test marker), and
 * `packages/orchestration/src/a-wrapper-that-forgot-the-header-lines.unit.test.ts`
 * holds each to it, because a wrapper that forgot would make the list
 * silently absent for that kind of source.
 *
 * ## In parts
 *
 * A reading answers at most `limit` messages and a cursor to go on from, so
 * a scan can write each part's counts with its cursor in one transaction and
 * stop when its time is up. The cursor is the source's own and opaque here.
 * It is never a pass's cursor: a pass and a scan read one folder for two
 * purposes, and a shared cursor would let either skip what the other had not
 * done (the lesson of the bin's scan, arch doc §11.1).
 *
 * ## A cursor the source no longer takes
 *
 * Where a server has given a folder a new numbering (IMAP's UIDVALIDITY),
 * nothing says which of its messages an earlier reading counted. The source
 * then reads NOTHING and answers `cursorRefused`, so that the scan can count
 * the whole list again from zero rather than count some messages twice.
 */

import type { MessageRead } from './correspondents.ts';
import type { MailFolder } from './mail.ts';

/** What one reading of a folder's header lines is asked. */
export interface HeaderLineReadOptions {
  /** The names of the lines to read; nothing else of a message is answered. */
  readonly names: ReadonlyArray<string>;
  /** Only messages that arrived on or after this day. */
  readonly since?: Date;
  /** Where the last reading of this folder ended (`nextCursor`). */
  readonly cursor?: string;
  /** At most this many messages in one answer. */
  readonly limit: number;
}

/** What one reading answers. */
export interface HeaderLineReading {
  readonly messages: ReadonlyArray<MessageRead>;
  /** Where to go on from. Meaningless when `cursorRefused`. */
  readonly nextCursor: string;
  /** There is more of this folder behind `nextCursor`. */
  readonly more: boolean;
  /** The cursor given names a numbering the folder no longer has: nothing was read. */
  readonly cursorRefused?: true;
}

/** A mail source that reads header lines alone. */
export interface HeaderLineReader {
  readHeaderLines(folder: MailFolder, options: HeaderLineReadOptions): Promise<HeaderLineReading>;
  /**
   * One message's lines again, by the reference an earlier reading gave.
   * Null when the message is no longer where it was.
   */
  readHeaderLinesOf(ref: string, names: ReadonlyArray<string>): Promise<MessageRead | null>;
}

/**
 * A MAIL SOURCE'S REFUSAL OF A READ, WITH ITS STATUS BESIDE ITS LINE. A scan
 * says on its row why it stopped, and decides that by the class of what was
 * thrown, never by its words (`stoppedBecauseOf`). Most sources throw a
 * `RemoteRefusal`. Graph's mail source throws plain errors, so the reads a
 * scan makes of it (its folders, and header lines) throw this: the same line
 * as before, and the HTTP status the provider answered with.
 */
export class MailReadRefused extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'MailReadRefused';
    this.status = status;
  }
}

/** The two methods, by name: what a wrapper must hand on. */
export const HEADER_LINE_READS = ['readHeaderLines', 'readHeaderLinesOf'] as const;

/** Can this source read header lines alone? */
export function readsHeaderLines(source: unknown): source is HeaderLineReader {
  if (typeof source !== 'object' || source === null) return false;
  return HEADER_LINE_READS.every((name) => typeof (source as Record<string, unknown>)[name] === 'function');
}
