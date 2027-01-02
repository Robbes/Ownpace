// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The runtime IMAP→Graph mail fallback (workplan 0023 T3 — the "runtime
 * detection" half of ADR-0006's promise).
 *
 * Wraps the IMAP source and, when its FIRST folder listing fails with an
 * authentication-class error, probes the Graph mail source; if Graph answers,
 * the run continues on Graph — loudly. The detection is deliberately
 * self-verifying rather than string-parsing Microsoft's error prose: O365
 * answers a disabled-IMAP mailbox and a wrong credential with near-identical
 * "AUTHENTICATE failed" responses, so instead of guessing which one happened,
 * we prove whether the alternative transport works. A false positive on the
 * classifier costs exactly one Graph probe.
 *
 * Deliberate boundaries:
 * - The fallback triggers ONLY at `listFolders()` — the first source call of
 *   every pass and of discovery. `listSince`/`fetch` never switch mid-flight:
 *   folders listed by one transport are meaningless to the other, and a
 *   mixed-transport pass would be incoherent.
 * - The switch is per-CONNECTOR-INSTANCE (in practice: per run). Nothing
 *   rewrites the mapping config — the config is the owner's (§11.2); the log
 *   line tells them how to make the switch permanent.
 * - Idempotency across the switch is carried by the natural key (the same
 *   RFC 5322 Message-ID on both transports), so no duplicates. Two honest
 *   caveats, logged when the fallback engages: folder PATHS differ between
 *   transports ("INBOX" vs "Inbox"), so a mid-migration switch re-baselines
 *   per-folder cursors (a full, still-idempotent re-listing) and may surface
 *   move reports; and the ledger records Graph-listed items under Graph's
 *   folder paths.
 * - A non-auth failure (network, TLS, throttling) propagates untouched — the
 *   fallback is for "this mailbox will never answer IMAP", not for retries.
 * - If the Graph probe ALSO fails, the thrown error carries BOTH failures
 *   (rule 9): the operator sees the whole picture, not just the second half.
 */

import type { ListOptions, SaysHowLargeAFolderIs, SourceConnector, MailFolder, MailItem, RawMessage, SyncCursor } from '@openmig/shared';
import { log, saysHowLargeAFolderIs, statedFailureCategoryOf } from '@openmig/shared';
import { readsHeaderLines } from '@openmig/shared';
import type { HeaderLineReadOptions, HeaderLineReader, HeaderLineReading, MessageRead } from '@openmig/shared';

/**
 * Authentication-class IMAP failures, incl. the shapes O365 answers for a
 * mailbox whose IMAP protocol is disabled. Broader than ImapSource's private
 * token-refresh classifier ON PURPOSE — that one gates a credential refresh
 * (a false positive burns a token round-trip on every retry), this one gates
 * a single Graph probe.
 */
export function isImapAuthFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  // A failure that states its own category is not read from its words. Our
  // refusal of an address inside this service's network names the typed host,
  // and a host such as `mail401.example.org` would match `401` below: the
  // fallback would then replace our refusal with a sentence that only quotes
  // it, and its category with Graph's (2026-11-24).
  if (statedFailureCategoryOf(error) !== undefined) return false;
  const message = error.message.toLowerCase();
  return (
    message.includes('authentication failed') ||
    message.includes('authenticate failed') ||
    message.includes('login failed') ||
    message.includes('no supported authentication method') ||
    message.includes('unauthorized') ||
    message.includes('xoauth2') ||
    message.includes('invalid token') ||
    message.includes('token expired') ||
    message.includes('401')
  );
}

export class MailSourceWithGraphFallback implements SourceConnector, HeaderLineReader, SaysHowLargeAFolderIs {
  private active: SourceConnector;
  private fellBack = false;

  /**
   * @param imap the primary transport
   * @param buildGraph LAZY constructor for the fallback — not called unless
   *   the IMAP listing fails with an auth-class error, so a mapping whose
   *   IMAP works never pays for (or validates) the Graph credentials.
   */
  private readonly imap: SourceConnector;
  private readonly buildGraph: () => SourceConnector;
  constructor(
    imap: SourceConnector,
    buildGraph: () => SourceConnector,
  ) {
    this.imap = imap;
    this.buildGraph = buildGraph;
    this.active = imap;
  }

  /** By whichever transport is active: Graph's listing names what left a folder, IMAP's does not. */
  get namesWhatLeft(): true | undefined {
    return this.active.namesWhatLeft;
  }

  /** True once a run has switched to the Graph transport. Exposed for tests/telemetry. */
  get usingGraphFallback(): boolean {
    return this.fellBack;
  }

  async listFolders(): Promise<ReadonlyArray<MailFolder>> {
    if (this.fellBack) return this.active.listFolders();

    try {
      return await this.imap.listFolders();
    } catch (imapError) {
      if (!isImapAuthFailure(imapError)) throw imapError;

      let graph: SourceConnector;
      let folders: ReadonlyArray<MailFolder>;
      try {
        graph = this.buildGraph();
        folders = await graph.listFolders();
      } catch (graphError) {
        // Both transports failed — report both, lead with the primary. The
        // probe's error rides along as `cause`; the IMAP failure is the
        // headline because it is the transport the mapping asked for.
        throw new Error(
          `mail: IMAP authentication failed AND the Graph fallback probe failed. ` +
            `IMAP: ${messageOf(imapError)} | Graph: ${messageOf(graphError)}`,
          { cause: graphError },
        );
      }

      log.warn(
        'mail: IMAP authentication failed but Microsoft Graph answered — continuing this run over Graph ' +
          '(ADR-0006 fallback). If IMAP is disabled for this mailbox, make the switch permanent by setting ' +
          "the mail source type to 'graph-mail'. Note: folder paths differ between transports, so a " +
          'mid-migration switch re-baselines per-folder cursors (a full, still-idempotent re-listing) ' +
          'and may surface move reports.',
      );
      this.active = graph;
      this.fellBack = true;
      return folders;
    }
  }

  /** Forwards the window too (workplan 0170 §4.1), to whichever transport is active. */
  listSince(
    folder: MailFolder,
    cursor?: SyncCursor,
    options?: ListOptions,
  ): ReturnType<SourceConnector['listSince']> {
    return this.active.listSince(folder, cursor, options);
  }

  /**
   * How large a folder is as a whole (0171 T14), from whichever transport is
   * active. Undefined on IMAP, whose listing gives each message's size. This
   * source always has the method: a count asks whether it does before the
   * first listing, and only that listing finds out which transport it is on.
   */
  async bytesIn(folder: MailFolder): Promise<number | undefined> {
    return saysHowLargeAFolderIs(this.active) ? this.active.bytesIn(folder) : undefined;
  }

  /**
   * Header lines alone (workplan 0188 T2), from whichever transport is
   * active. Each transport's cursors and references are its own form, and
   * each refuses the other's: a cursor IMAP wrote is `cursorRefused` at Graph,
   * so a switch between two scans counts the list again and never twice.
   */
  readHeaderLines(folder: MailFolder, options: HeaderLineReadOptions): Promise<HeaderLineReading> {
    return this.headerLines().readHeaderLines(folder, options);
  }

  /**
   * One message again, by its reference. A reference says which transport
   * wrote it, and the door that opens one sender never lists the folders, so
   * this source has not found out there that IMAP is refused: a reference of
   * Graph's is asked of Graph, whichever transport is active. Asked of IMAP it
   * would be answered as a message that is gone, for every sender of a
   * mailbox whose IMAP is switched off.
   */
  readHeaderLinesOf(ref: string, names: ReadonlyArray<string>): Promise<MessageRead | null> {
    if (ref.startsWith('graph:') && !this.fellBack) {
      const graph = this.buildGraph();
      if (!readsHeaderLines(graph)) throw new Error('mail: this source cannot read header lines alone');
      return graph.readHeaderLinesOf(ref, names);
    }
    return this.headerLines().readHeaderLinesOf(ref, names);
  }

  private headerLines(): HeaderLineReader {
    if (!readsHeaderLines(this.active)) {
      throw new Error('mail: this source cannot read header lines alone');
    }
    return this.active;
  }

  fetch(item: MailItem): Promise<RawMessage> {
    return this.active.fetch(item);
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
