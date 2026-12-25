// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE SCAN THAT MAKES THE LIST OF WHO WRITES TO A MAILBOX (workplan 0188
 * §8.4, T4; ADR-0056).
 *
 * One engine for both editions: the worker's job `run-correspondent-scan` on
 * managed and the appliance's scheduler run it over the same source and the
 * same store. A person starts it; it is never a side effect of a pass.
 *
 * It reads a mailbox's folders one by one, in parts of `SCAN_PART` messages,
 * and for each part hands the store the tallies and the folder's next cursor
 * to write in ONE transaction. So a scan that is started twice, or dies and is
 * started again, counts each message once (hard rule 1).
 *
 * ## It says how far it came (hard rule 9)
 *
 * Every way out ends the scan on the row: *finished*, or *stopped* with the
 * category why. Its time is up (`deadline`), the source refused, access to
 * the source ended, the source cannot read header lines alone, or a fault of
 * ours. An error is recorded and then thrown on, so the run that called it
 * fails as what it was; it is never turned into an empty list.
 *
 * ## The yes can be taken back while it reads
 *
 * The store answers `false` for a part once the list's row is gone. The scan
 * then stops at once and writes nothing more: there is no row left to end,
 * and nothing is read for a list nobody said yes to.
 *
 * ## A folder under a new numbering
 *
 * A source that refuses a folder's cursor read nothing (`cursorRefused`).
 * Nothing says which of that folder's messages were counted, so the whole
 * list is counted again from zero, once per scan, and every folder is read
 * again from its beginning.
 *
 * NO NAME IN A LOG. What this module logs is counts and a category. A folder's
 * name, a sender's name and a provider's words are never logged
 * (`scripts/a-log-line-that-names-a-folder`).
 */

import type { Pool } from 'pg';
import {
  beginScan,
  endScan,
  recountFromZero,
  withTenant,
  writeScanPart,
  type LedgerDriver,
} from '@openmig/ledger';
import {
  HEADER_LINES_READ,
  RemoteRefusal,
  SCAN_PART,
  foldersToRead,
  log,
  periodStart,
  readsHeaderLines,
  tallyMessages,
  type MailFolder,
  type ScanStoppedBecause,
  type SenderTally,
  type SourceConnector,
  type StoredCorrespondentList,
} from '@openmig/shared';

/** What the scan writes, each call one transaction of the caller's. */
export interface CorrespondentScanStore {
  /** The scan begins reading. Null when there is no yes (any more). */
  begin(scan: { now: Date; periodFrom: Date; foldersTotal: number }): Promise<StoredCorrespondentList | null>;
  /** Count the whole list again from zero. */
  recount(now: Date): Promise<void>;
  /** One part's tallies and its folder's cursor, together. False when the yes was taken back. */
  writePart(part: {
    folder: string;
    cursor: string;
    tallies: ReadonlyArray<SenderTally>;
    messagesRead: number;
    folderDone: boolean;
    now: Date;
  }): Promise<boolean>;
  end(end: { state: 'finished'; now: Date } | { state: 'stopped'; because: ScanStoppedBecause; now: Date }): Promise<void>;
}

export interface CorrespondentScanDeps {
  /** The mailbox's mail source, as a pass would build it. */
  readonly source: SourceConnector;
  readonly store: CorrespondentScanStore;
  /** The mailbox's own address, or each of them: a message it sent itself is skipped. */
  readonly ownAddress?: string | ReadonlyArray<string>;
  /** The scan takes no new part at or after this time. */
  readonly deadline: Date;
  /** Has access to the source ended (a grant taken back, an organisation closed)? Asked before every part. */
  readonly accessEnded?: () => Promise<boolean>;
  readonly now?: () => Date;
}

/** How a scan ended. */
export type CorrespondentScanOutcome =
  | { readonly ended: 'finished'; readonly folders: number; readonly messagesRead: number }
  | { readonly ended: 'stopped'; readonly because: ScanStoppedBecause; readonly foldersRead: number; readonly messagesRead: number }
  /** The yes was not there, or was taken back while reading: nothing more was written. */
  | { readonly ended: 'no_yes' };

/** A source that cannot read header lines alone: said by name, never read as an empty mailbox. */
export class SourceCannotReadHeaderLines extends Error {
  constructor() {
    super('This kind of mail source cannot be read for the list of who writes: it does not read header lines alone.');
    this.name = 'SourceCannotReadHeaderLines';
  }
}

/** Why a scan that threw stopped: the source's refusal, or a fault of ours. */
export function stoppedBecauseOf(error: unknown): ScanStoppedBecause {
  if (error instanceof SourceCannotReadHeaderLines) return 'source_cannot';
  if (error instanceof RemoteRefusal) return 'source_refused';
  return 'failed';
}

/**
 * Read the mailbox for the list, to the end or to the deadline. See the
 * header for what each way out leaves on the row.
 */
export async function scanCorrespondents(deps: CorrespondentScanDeps): Promise<CorrespondentScanOutcome> {
  const { source, store } = deps;
  const now = deps.now ?? (() => new Date());
  let begun = false;
  let messagesRead = 0;
  let foldersRead = 0;
  try {
    if (!readsHeaderLines(source)) throw new SourceCannotReadHeaderLines();
    const folders: MailFolder[] = foldersToRead(await source.listFolders());
    const list = await store.begin({ now: now(), periodFrom: periodStart(now()), foldersTotal: folders.length });
    if (list === null) return { ended: 'no_yes' };
    begun = true;
    const since = list.periodFrom ?? periodStart(now());
    const cursors: Record<string, string> = { ...list.folderCursors };
    let recounted = false;

    for (let index = 0; index < folders.length; index += 1) {
      const folder = folders[index]!;
      let more = true;
      while (more) {
        if (now().getTime() >= deps.deadline.getTime()) {
          return await stop(store, 'time', now(), foldersRead, messagesRead);
        }
        if (deps.accessEnded !== undefined && (await deps.accessEnded())) {
          return await stop(store, 'access_ended', now(), foldersRead, messagesRead);
        }
        const cursor = cursors[folder.path];
        const read = await source.readHeaderLines(folder, {
          names: HEADER_LINES_READ,
          since,
          limit: SCAN_PART,
          ...(cursor !== undefined ? { cursor } : {}),
        });
        if (read.cursorRefused === true) {
          if (recounted || cursor === undefined) {
            throw new Error('correspondent scan: a source refused a cursor it was not given, or refused twice in one scan');
          }
          // A new numbering: count the whole list again, every folder from its beginning.
          await store.recount(now());
          for (const key of Object.keys(cursors)) delete cursors[key];
          recounted = true;
          messagesRead = 0;
          foldersRead = 0;
          index = -1;
          break;
        }
        const tallies = [...tallyMessages(read.messages, deps.ownAddress).values()];
        const written = await store.writePart({
          folder: folder.path,
          cursor: read.nextCursor,
          tallies,
          messagesRead: read.messages.length,
          folderDone: !read.more,
          now: now(),
        });
        if (!written) return { ended: 'no_yes' };
        cursors[folder.path] = read.nextCursor;
        messagesRead += read.messages.length;
        more = read.more;
        if (!more) foldersRead += 1;
      }
    }
    await store.end({ state: 'finished', now: now() });
    log.info('[who-writes] a scan finished', { folders: folders.length, messagesRead });
    return { ended: 'finished', folders: folders.length, messagesRead };
  } catch (error) {
    // Recorded on the row, then thrown on as what it was (hard rule 9). Before
    // `begin` there is no reading to end: the row keeps the state the door
    // left it in, and reads as stopped once it is stale (`shownScanState`),
    // unless ending it here says why at once.
    const because = stoppedBecauseOf(error);
    try {
      await store.end({ state: 'stopped', because, now: now() });
    } catch (recording) {
      log.error('[who-writes] a scan stopped and could not say so on its row', {
        because,
        begun,
        recording: recording instanceof Error ? recording.name : 'unknown',
      });
    }
    throw error;
  }
}

async function stop(
  store: CorrespondentScanStore,
  because: ScanStoppedBecause,
  now: Date,
  foldersRead: number,
  messagesRead: number,
): Promise<CorrespondentScanOutcome> {
  await store.end({ state: 'stopped', because, now });
  log.info('[who-writes] a scan stopped before its end', { because, foldersRead, messagesRead });
  return { ended: 'stopped', because, foldersRead, messagesRead };
}

// ---------------------------------------------------------------------------
// The store, on the ledger
// ---------------------------------------------------------------------------

/**
 * The scan's store on the ledger, for one mailbox: every call is one
 * `withTenant`, so one transaction under row security, as the application
 * role where the handle is one (the worker's tenant pool, the appliance's
 * driver).
 */
export function ledgerScanStore(source: LedgerDriver | Pool, tenantId: string, mappingId: string): CorrespondentScanStore {
  return {
    begin: (scan) => withTenant(source, tenantId, (db) => beginScan(db, tenantId, mappingId, scan)),
    recount: (now) => withTenant(source, tenantId, (db) => recountFromZero(db, tenantId, mappingId, now)),
    writePart: (part) => withTenant(source, tenantId, (db) => writeScanPart(db, tenantId, mappingId, part)),
    end: (end) => withTenant(source, tenantId, (db) => endScan(db, tenantId, mappingId, end)),
  };
}
