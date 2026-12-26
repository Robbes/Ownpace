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
  MailReadRefused,
  RemoteRefusal,
  SCAN_PART,
  classifyFailure,
  foldersToRead,
  isCredentialRefusal,
  isOurDatabaseFailing,
  log,
  loginWasRefused,
  periodStart,
  readsHeaderLines,
  tallyMessages,
  type MailFolder,
  type ScanStoppedBecause,
  type SenderTally,
  type SourceConnector,
  type StoredCorrespondentList,
  askingAbout,
  stampsOf,
  statedFailureCategoryOf,
} from '@openmig/shared';

/** What the scan writes, each call one transaction of the caller's. */
export interface CorrespondentScanStore {
  /** The scan begins reading. Null when there is no yes (any more). */
  begin(scan: { now: Date; periodFrom: Date; foldersTotal: number }): Promise<StoredCorrespondentList | null>;
  /** Count the whole list again from zero. False when the yes was taken back. */
  recount(now: Date): Promise<boolean>;
  /** One part's tallies and its folder's cursor, together. False when the yes was taken back. */
  writePart(part: {
    folder: string;
    cursor: string;
    tallies: ReadonlyArray<SenderTally>;
    messagesRead: number;
    /** Which mail server stamped how many of the part's messages (`stampsOf`). */
    stamps?: Readonly<Record<string, number>>;
    folderDone: boolean;
    now: Date;
  }): Promise<boolean>;
  /** The scan ends. False when the yes it began under is not there any more: then nothing was ended. */
  end(end: { state: 'finished'; now: Date } | { state: 'stopped'; because: ScanStoppedBecause; now: Date }): Promise<boolean>;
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
  /**
   * Is an operator's hold open, on the organisation or on everything? Asked
   * before every part, where an edition has holds (the managed one). The scan
   * then stops as `held`, with its cursors kept, and whoever runs it puts the
   * next part back for later.
   */
  readonly held?: () => Promise<boolean>;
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

/**
 * Why a scan that threw stopped. Read in this order:
 *
 * 1. **A source of a kind that cannot be read this way** (`source_cannot`).
 * 2. **A fault of our own database** is ours (`failed`), told by what threw it
 *    and never by its words: a database refusing our own role speaks a
 *    login's words (`isOurDatabaseFailing`, workplan 0182 T10).
 * 3. **Access that is not there** (`access_ended`), told by what was thrown
 *    where that says it: a credential the connection does not hold (the
 *    factories' refusal), a sign-in the server refused (`loginWasRefused`,
 *    on the error or under it), or a read answered with 401 or 403.
 * 4. **Everything else as a pass's failure at its source is filed**: by the
 *    product's one classifier (`classifyFailure`), which a token endpoint's
 *    `invalid_grant` and a sign-in refused on both of a mailbox's transports
 *    reach only through their words. What it calls an expired credential is
 *    access that is not there; a refusal, a limit or a ceiling is the
 *    provider's refusal (`source_refused`), which a later try may not get.
 * 5. What is left is a fault of ours (`failed`).
 *
 * Trying again gets the same answer for 1 and 3 until a person does
 * something (`stopIsAnAnswer`).
 */
export function stoppedBecauseOf(error: unknown): ScanStoppedBecause {
  if (error instanceof SourceCannotReadHeaderLines) return 'source_cannot';
  const stated = statedFailureCategoryOf(error);
  if (stated === undefined && !isCredentialRefusal(error) && isOurDatabaseFailing(error)) return 'failed';
  if (isCredentialRefusal(error) || loginWasRefused(error)) return 'access_ended';
  const refused = error instanceof RemoteRefusal || error instanceof MailReadRefused ? error : undefined;
  if (refused?.status === 401 || refused?.status === 403) return 'access_ended';
  const category = classifyFailure(error instanceof Error ? error.message : String(error), 'source', stated);
  if (category === 'auth_expired') return 'access_ended';
  if (refused !== undefined || category === 'source_refused' || category === 'rate_limited' || category === 'quota_exceeded') {
    return 'source_refused';
  }
  return 'failed';
}

/**
 * The stops another try does not change: the same press gets the same answer
 * until a person does something (connects the account again, or uses another
 * kind of source). Whoever runs a scan does not try these again.
 */
export function stopIsAnAnswer(because: ScanStoppedBecause): boolean {
  return because === 'source_cannot' || because === 'access_ended' || because === 'switched_off';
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
    // A folder whose reading was kept is not there any more: it was renamed
    // or deleted, and its mail may now stand in a folder that has no cursor,
    // where it would be counted a second time. So the whole list is counted
    // again, as for a folder under a new numbering.
    if (Object.keys(cursors).some((path) => !folders.some((folder) => folder.path === path))) {
      if (!(await store.recount(now()))) return { ended: 'no_yes' };
      for (const key of Object.keys(cursors)) delete cursors[key];
      recounted = true;
    }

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
        if (deps.held !== undefined && (await deps.held())) {
          return await stop(store, 'held', now(), foldersRead, messagesRead);
        }
        const cursor = cursors[folder.path];
        // What a server says when it refuses may name the folder: the error
        // is marked as being about it, so that no log says its name.
        const read = await askingAbout([folder.path], () =>
          source.readHeaderLines(folder, {
            names: HEADER_LINES_READ,
            since,
            limit: SCAN_PART,
            ...(cursor !== undefined ? { cursor } : {}),
          }),
        );
        if (read.cursorRefused === true) {
          if (recounted || cursor === undefined) {
            throw new Error('correspondent scan: a source refused a cursor it was not given, or refused twice in one scan');
          }
          // A new numbering: count the whole list again, every folder from its beginning.
          if (!(await store.recount(now()))) return { ended: 'no_yes' };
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
          stamps: stampsOf(read.messages),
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
    if (!(await store.end({ state: 'finished', now: now() }))) return { ended: 'no_yes' };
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
        recording: stoppedBecauseOf(recording),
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
  // The yes this scan began under (`underTheSameYes` in the store): every
  // later write names it, so a yes taken back and given again meanwhile is
  // another list, and this scan writes nothing into it. A store that never
  // began (a mailbox that could not be opened) ends whatever list is there.
  let yes: Date | undefined;
  return {
    begin: async (scan) => {
      const list = await withTenant(source, tenantId, (db) => beginScan(db, tenantId, mappingId, scan));
      yes = list?.consentedAt;
      return list;
    },
    recount: (now) => withTenant(source, tenantId, (db) => recountFromZero(db, tenantId, mappingId, now, yes)),
    writePart: (part) => withTenant(source, tenantId, (db) => writeScanPart(db, tenantId, mappingId, part, yes)),
    end: (end) => withTenant(source, tenantId, (db) => endScan(db, tenantId, mappingId, end, yes)),
  };
}
