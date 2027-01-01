// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The IMAP source read path on `imapflow` (workplan 0032 T1).
 *
 * **It did not replace `imap-source.ts` in one step, and that was the whole
 * method.** 0032 moved 1430 lines off `imap-simple`, and the path being moved
 * was the one thing in this product with nightly end-to-end evidence behind
 * it. A rewrite that lands in one commit trades that evidence for a hope. So
 * this shipped BESIDE the proven client first, and
 * `imap-parity.integration.test.ts` ran the two against the same seeded
 * Stalwart mailbox and reported every disagreement as a named field on a named
 * message. The cutover was a separate, evidence-backed step (0032 T3,
 * 2026-08-06, `mail-source-factory.ts`); `imap-source.ts` and that harness
 * were removed after it, and this is now the only IMAP read path.
 *
 * ============================================================================
 * THE ONE FIELD THIS IS ALL ABOUT
 * ============================================================================
 *
 * `naturalKeyForItem()` hashes `MailItem.messageId`. If a new client normalises
 * that header differently — whitespace, angle brackets, casing — **every
 * message re-copies on the next pass, and every write succeeds while it
 * happens** (hard rule 1). No count is wrong, no error is raised, and the
 * mailbox is simply twice its size.
 *
 * So this file does not have its own opinion about the field. It calls
 * `messageIdFromEnvelopeValue` from `imap-conventions.ts` — the same function
 * the old `imap-source.ts` client called before it was removed. That removed
 * the risk of OUR logic drifting between two files, and it deliberately did
 * not hide a difference in what the two CLIENTS handed in: `imapflow` trims
 * the ENVELOPE value and `node-imap` did not, so a server that ever emitted a
 * padded msg-id produced a real difference for the harness to name. That was
 * the correct outcome — the harness existed to surface it, not to be spared
 * it.
 *
 * `mapImapFlagsToKeywords` and `uidFromSourceRef` are shared for the same
 * reason, at lower stakes.
 *
 * ============================================================================
 * ONE DELIBERATE REFUSAL, AND IT IS A SCOPE DECISION RATHER THAN A DETAIL
 * ============================================================================
 *
 * `imapflow` reports a richer `specialUse` than `node-imap` does. Where a
 * server does not advertise RFC 6154, it **infers the role from the folder's
 * NAME**, with localised tables covering "Gelöschte Elemente", "Отправленные"
 * and dozens more (`lib/special-use.js`).
 *
 * **This connector does not use it.** Special-use is derived from the server's
 * own LIST flags — precisely what `node-imap` exposes as `attribs` — so the two
 * clients agree.
 *
 * That is not conservatism for its own sake. `specialUse` decides two things
 * with real consequences: which folders `excludeSpecialUse` keeps OUT of the
 * migration (Trash and Junk by default), and which folder the mail deletion
 * signal scans as the owner's bin (§11.1, "the owner's bin, read as a deletion
 * signal"). Taking imapflow's inference would silently change BOTH for any
 * account whose server omits SPECIAL-USE — folders that migrate today would
 * stop migrating, and a folder nobody classified as a bin would start being
 * read as evidence that the owner deleted things. Whatever the merits, that is
 * an owner-visible scope change, and shipping it inside a client swap would be
 * exactly the kind of silent behaviour change T0's harness was built to
 * prevent. It is recorded in 0032's status block as its own decision.
 *
 * @see docs/workplans/0032-imapflow-migration.md — T1
 */

import { ImapFlow } from 'imapflow';
import { inTheLog, log, loggableWords } from '@openmig/shared';
import { reachableHost } from '@openmig/shared/reachable-host';
import { noteTlsVersion } from '@openmig/shared/tls-versions-seen';
import { allowanceUnderWay } from '@openmig/shared/what-an-answer-may-take';
import { tlsBelowTheFloor, tlsFloorFor } from '@openmig/shared';
import type { ListOptions, SourceConnector, SyncCursor, TokenProvider } from '@openmig/shared';
import type { MailFolder, MailItem, RawMessage, SpecialUse } from '@openmig/shared';
import { headerLinesOf, onlyTheLinesRead } from '@openmig/shared';
import type { HeaderLineReadOptions, HeaderLineReader, HeaderLineReading, MessageRead } from '@openmig/shared';
import {
  encodeImapCursor,
  encodeKeywordCursor,
  readKeywordCursor,
  decodeImapCursor,
  mapImapFlagsToKeywords,
  mapImapSpecialUse,
  messageIdFromEnvelopeValue,
  uidFromSourceRef,
  type ImapSourceConfigWithTokenProvider,
} from './imap-conventions.ts';
import { RemoteRefusal, imapRefusalWords, type RemoteRefusalParts } from '@openmig/shared';
import { endedForItsAllowance, heldToItsAllowance, imapLimitsWithin } from './imap-within-an-allowance.ts';

/**
 * How many times to re-ask for a message that is not there yet, and how long
 * to wait between tries.
 *
 * Carried over from `imap-source.ts` verbatim rather than reconsidered: it
 * exists because a message APPENDed moments earlier is occasionally not yet
 * visible to a fresh connection, and that race belongs to the server, not to
 * the client library. Changing it here would make a parity difference that had
 * nothing to do with the migration.
 */
const FETCH_ATTEMPTS = 3;
const FETCH_RETRY_MS = 50;

/**
 * The IMAP source read path, on `imapflow`.
 *
 * Deliberately the same constructor config as `ImapSource`, so the parity
 * harness can build both from one set of credentials and so a future cutover
 * is a changed `new`, not a changed call site.
 */
/** What `measureMailbox` answers: counts exact, bytes exact or extrapolated. */
export interface MailboxMeasure {
  readonly folders: number;
  readonly messages: number;
  readonly bytes: number;
  /** True when any folder's bytes were extrapolated from a sample. */
  readonly estimated: boolean;
}

/**
 * EVERY MAILBOX IS OPENED READ-ONLY (workplan 0149 T5).
 *
 * `{ readOnly: true }` makes imapflow send EXAMINE instead of SELECT. The
 * server then refuses STORE and EXPUNGE on the mailbox, a CLOSE removes
 * nothing, and `\Recent` stays untouched. EXAMINE answers with the same
 * UIDVALIDITY, UIDNEXT and message count that the cursor and the measurement
 * read (RFC 3501 §6.3.2), so nothing here reads differently.
 *
 * Nothing in this class writes today: the body fetch is a PEEK and no STORE,
 * EXPUNGE, MOVE or CLOSE is sent. EXAMINE makes the server hold that line
 * too, so a later mistake in this file cannot change somebody's old mailbox.
 * The guard is `scripts/a-source-that-only-reads.unit.test.ts`, which also
 * reads every other source for a method that writes.
 */
export class ImapFlowSource implements SourceConnector, HeaderLineReader {
  private readonly config: ImapSourceConfigWithTokenProvider;
  private readonly tokenProvider?: TokenProvider;

  constructor(config: ImapSourceConfigWithTokenProvider) {
    this.config = config;
    this.tokenProvider = config.tokenProvider;
  }

  /**
   * Open a connection, per call.
   *
   * Per-call, like `ImapSource`, and for the same reason: `SourceConnector` has
   * no lifecycle, so a connector holding a socket between calls has nobody to
   * tell it to let go. imapflow's IDLE loop is switched OFF (`disableAutoIdle`)
   * because nothing here waits for a push — leaving it on means every listing
   * ends by entering IDLE and then has to break out of it.
   */
  async connect(): Promise<ImapFlow> {
    // A HOST WE ARE ASKED TO REACH (0136 T1). On managed, the address the typed
    // host resolves to, checked, with the typed name kept for TLS, and a host
    // inside our own network refused here, before any socket or token. On the
    // appliance, the host as typed.
    const reach = await reachableHost(this.config.host);
    // What the server's answers may take here: a Test's, or nothing's in a pass.
    const allowance = allowanceUnderWay();

    let accessToken: string | undefined = this.config.auth.accessToken;
    if (this.tokenProvider && this.config.authType === 'XOAUTH2') {
      const token = await this.tokenProvider.getToken();
      accessToken = token.accessToken;
    }

    const client = new ImapFlow({
      host: reach.host,
      ...(reach.servername === undefined ? {} : { servername: reach.servername }),
      port: this.config.port,
      secure: this.config.tls,
      auth:
        this.config.authType === 'XOAUTH2'
          ? { user: this.config.auth.user, ...(accessToken ? { accessToken } : {}) }
          : { user: this.config.auth.user, pass: this.config.auth.password ?? '' },
      // VERIFIED BY DEFAULT. Until 2026-08-09 this was a hardcoded
      // `rejectUnauthorized: false` — every production IMAP connection,
      // including to a customer's O365 with their real credentials, accepted
      // ANY certificate, so a machine in the middle could answer as the mail
      // server and collect the password or the OAuth token. The comment beside
      // it justified the hole as "matching ImapSource's tlsOptions" for the
      // 0032 parity harness — a harness that was deleted when parity was
      // proven, while the trust model it excused stayed behind.
      //
      // `ImapFlowDavTarget` already defaulted to true; this makes the source
      // agree. Dev servers with self-signed certificates set `tlsVerify: false`
      // in the mapping, which arrives here as `rejectUnauthorized: false` —
      // a per-config decision an operator can read, never a default.
      //
      // TLS 1.3 TO GOOGLE (workplan 0185 T2): `imap.gmail.com` takes nothing
      // older, by the name that was typed; every other mail server keeps
      // Node's default floor, TLS 1.2, Exchange Online's among them
      // (`tls-floor-hosts.ts` says why).
      tls: { ...tlsFloorFor(this.config.host), rejectUnauthorized: this.config.rejectUnauthorized ?? true },
      // imapflow logs every command at info level by default, which would put
      // mailbox names and message counts into the worker's log for every pass.
      logger: false,
      disableAutoIdle: true,
      ...imapLimitsWithin(allowance),
    });
    if (allowance !== undefined) heldToItsAllowance(client, allowance);

    // WITHOUT THIS LISTENER, A DROPPED SOCKET KILLS THE WHOLE APPLIANCE.
    // Found on a real machine, 2026-08-09, 02:46: the laptop lid closed, the
    // network died mid-IMAP-write, imapflow emitted 'error' (ECONNABORTED) on
    // this client object, and Node's rule for an unlistened 'error' event is
    // an uncaught exception -- process exit 1, Task Scheduler's three retries
    // burned while the machine slept, appliance dead until a human noticed.
    //
    // Logging it IS the whole handler, and that is deliberate (hard rule 9:
    // surface, never mask): any operation in flight on this connection still
    // REJECTS through its own await -- imapflow fails pending commands when
    // the socket dies -- so the pass's error handling sees the failure
    // exactly as before. The only thing this listener removes is the
    // process-wide crash for a socket that died while nobody was awaiting it,
    // which on a laptop is not an edge case: it is what closing the lid does.
    client.on('error', (err: Error) => {
      log.warn(
        `[imap] connection error on ${this.config.host}:${this.config.port} ` +
          `(handled; in-flight operations fail on their own): ${loggableWords(err)}`,
      );
    });

    try {
      await client.connect();
    } catch (err) {
      // A provider below TLS 1.3 (workplan 0185 T2): our sentence, which says
      // nothing was sent, with OpenSSL's alert as its cause.
      const belowTheFloor = tlsBelowTheFloor(this.config.host, err);
      if (belowTheFloor !== undefined) throw belowTheFloor;
      const ended = endedForItsAllowance(client, err);
      if (ended !== undefined) throw ended;
      // A certificate refusal must say which knob exists, or it reads as a
      // network fault (hard rule 9) — the exact misread the port-based TLS
      // deduction produced before it. The original error stays as `cause`
      // and its text is kept: the code path that recognises the error must
      // never replace it.
      if (isCertificateError(err)) {
        throw new Error(
          `The IMAP server at ${this.config.host}:${this.config.port} presented a ` +
            `certificate that failed verification: ${err instanceof Error ? err.message : String(err)}. ` +
            `If this is a dev server with a self-signed certificate, set "tlsVerify": false ` +
            `on this source in the mapping — a deliberate, per-mapping choice. Do NOT do ` +
            `that for a production mailbox: it hands the credentials to whoever answers.`,
          { cause: err },
        );
      }
      throw err;
    }
    // The version this connection used, for a Test's answer (workplan 0185
    // T2). imapflow keeps its socket, a TLS one after STARTTLS too, on a
    // property its types do not declare.
    noteTlsVersion(this.config.host, (client as unknown as { socket?: unknown }).socket);
    return client;
  }

  // ---------------------------------------------------------------------
  // Folders
  // ---------------------------------------------------------------------

  async listFolders(): Promise<ReadonlyArray<MailFolder>> {
    return this.withConnection((client) => this.listFoldersInternal(client));
  }

  private async listFoldersInternal(client: ImapFlow): Promise<ReadonlyArray<MailFolder>> {
    const listed = await client.list();
    // A CONTAINER IS NOT A FOLDER (2026-09-03, the owner's Gmail). Gmail lists
    // `[Gmail]` as `\HasChildren \Noselect` — a name that holds its labels and
    // no mail. It reached every consumer that opens what this lists: the
    // measure SELECTed it and Gmail answered NO, and so did discovery, so a
    // 29-folder account measured nothing and scanned nothing. Filtered on the
    // SERVER's own statement rather than by name (`[Gmail]` is localised, and
    // every namespace-prefixed IMAP server has containers of its own).
    const selectable = listed.filter((box) => isSelectableFolder(box.flags));

    if (selectable.length === 0) {
      // The same fallback `ImapSource` has, kept so the two agree even in the
      // failure case. A server that answers LIST with nothing but can still
      // open INBOX is migratable; reporting "no folders" would report an
      // account with mail in it as empty, which hard rule 9 forbids. Counted
      // over the SELECTABLE ones: a LIST of nothing but containers is a LIST
      // of nothing this connector can read.
      try {
        await client.mailboxOpen('INBOX', { readOnly: true });
        return [{ path: 'INBOX', name: 'INBOX', specialUse: 'inbox' as SpecialUse }];
      } catch (openErr) {
        throw new Error(
          'IMAP LIST returned no selectable mailboxes and INBOX cannot be opened. ' +
            'This indicates a server-side issue or missing account configuration.',
          { cause: openErr },
        );
      }
    }

    // Every box's role, a container's too: what a folder lies in may hold no
    // mail of its own.
    const roles = new Map(listed.map((box) => [box.path, mapImapSpecialUse([...(box.flags ?? [])])]));
    const containers = new Set(listed.filter((box) => !isSelectableFolder(box.flags)).map((box) => box.path));
    return selectable.map((box) => {
      const insideOf = trashOrSpamAround(box, roles);
      const prefix = client.namespace?.prefix ?? '';
      const place = placeInTheAccount(box, prefix, roles.get(box.path) !== 'normal' ? containers : undefined);
      const underRole = roleAtTheTop(box, prefix, roles);
      return {
        path: box.path,
        name: box.name,
        // The SERVER's own LIST flags, never imapflow's name-based inference —
        // see the header. `flags` is a Set here and an array in node-imap; the
        // contents are the same attributes.
        specialUse: roles.get(box.path) ?? 'normal',
        ...(insideOf !== undefined ? { insideOf } : {}),
        ...(place !== undefined ? { place } : {}),
        ...(underRole !== undefined ? { underRole } : {}),
        // And the attributes themselves, for consumers whose question is not one
        // of the six roles — see MailFolder.listAttributes.
        listAttributes: [...(box.flags ?? [])],
      };
    });
  }

  // ---------------------------------------------------------------------
  // Measuring (2026-09-02): how much mail, before anything is copied
  // ---------------------------------------------------------------------

  /**
   * The mailbox's volume, cheaply and honestly: every folder's message count
   * (one SELECT each, no listing), and its bytes SUMMED where the folder is
   * small and ESTIMATED from a sample of the newest messages where it is not.
   *
   * The owner asked for "GB of mail" beside the folder count at Test. Gmail
   * has no folder size over IMAP, and the exact figure means one RFC822.SIZE
   * per message — minutes on a large mailbox, which is a preflight's job and
   * not a Test button's. So: up to `sampleSize` sizes per folder (default
   * 200), the newest ones, and `estimated: true` the moment any folder was
   * sampled rather than summed, so a screen can say ≈ rather than =.
   *
   * Read-only: EXAMINE and FETCH of sizes, no flags touched.
   */
  async measureMailbox(
    options: { readonly sampleSize?: number; readonly folders?: ReadonlyArray<MailFolder> } = {},
  ): Promise<MailboxMeasure> {
    const sampleSize = Math.max(1, options.sampleSize ?? 200);
    return this.withConnection(async (client) => {
      // The caller's folder list when it has one — a VIEW over this mailbox
      // (Gmail's, which hides "All Mail" and the other label views) measures
      // what it shows, not what the server lists, or every message would be
      // counted twice: once in its folder and once in All Mail.
      const folders = options.folders ?? (await this.listFoldersInternal(client));
      let messages = 0;
      let bytes = 0;
      let estimated = false;
      for (const folder of folders) {
        const lock = await client.getMailboxLock(folder.path, { readOnly: true });
        try {
          const box = client.mailbox;
          const exists = box && typeof box !== 'boolean' ? Number(box.exists ?? 0) : 0;
          messages += exists;
          if (exists === 0) continue;
          const sampled = Math.min(exists, sampleSize);
          // The NEWEST messages, by sequence: the tail of the mailbox is the
          // mail a person is most likely to still be receiving, and the size
          // of what arrives lately is the better guess for the whole.
          const range = sampled === exists ? '1:*' : `${exists - sampled + 1}:*`;
          const sizes = await client.fetchAll(range, { size: true });
          const sum = sizes.reduce((acc, m) => acc + (typeof m.size === 'number' ? m.size : 0), 0);
          if (sampled === exists) {
            bytes += sum;
          } else {
            estimated = true;
            bytes += Math.round((sum / Math.max(1, sizes.length)) * exists);
          }
        } finally {
          lock.release();
        }
      }
      return { folders: folders.length, messages, bytes, estimated };
    });
  }

  // ---------------------------------------------------------------------
  // Listing
  // ---------------------------------------------------------------------

  /**
   * The folder's messages, from `cursor` on, and only those received on or
   * after `options.since` when it is given (workplan 0170 §4.1).
   *
   * With `since` the server filters: `UID SEARCH SINCE`, then a fetch of the
   * UIDs it answered and nothing else. A server that refuses the search is
   * listed whole and filtered here, by the same date (`fetchWindow`). The search asks from a day EARLY
   * (`searchSinceFor`), so it may answer a few messages before `since`, which
   * the sync loop sets aside, and never answers fewer. The cursor such a
   * listing returns names its window (`windowCursor`), and is only honoured by
   * a listing whose window is the same or narrower.
   */
  async listSince(folder: MailFolder, cursor?: SyncCursor, options?: ListOptions): Promise<ImapListing> {
    return this.withConnection((client) =>
      this.listSinceInternal(client, folder, cursor, options?.since, options?.keywordCursor),
    );
  }

  /**
   * The listing, and beside it the keywords of the messages an earlier pass
   * already listed (workplan 0171 §5.3, `keywordChanges`): the messages below
   * the cursor, which this listing fetched with their FLAGS anyway and used to
   * drop. They are compared with what was last written and never copied.
   *
   * Where the server has CONDSTORE (imapflow ENABLEs it, and every fetch then
   * carries each message's MODSEQ), only those changed since the keyword
   * cursor are returned: the messages `CHANGEDSINCE` would answer. The full
   * listing has every message's MODSEQ in hand already, so it compares them
   * rather than ask again; a window's listing, which fetches only its new
   * messages, asks for its known ones with `CHANGEDSINCE` (`fetchWindow`).
   * The keyword cursor (`nextKeywordCursor`) is the mailbox's HIGHESTMODSEQ
   * as the listing opened it, under its UIDVALIDITY, so a renumbered mailbox
   * drops it; the content cursor is untouched. No QRESYNC.
   *
   * And every message below the cursor is still here, changed or not
   * (`alsoHere`, by Message-ID): the full listing sees them all, and the sync
   * loop asks it before it reads a message in the bin as deleted. Not one
   * flagged `\Deleted`, which its owner deleted and some clients leave where it
   * is. Not from a window's listing, which does not see the whole folder.
   */
  private async listSinceInternal(
    client: ImapFlow,
    folder: MailFolder,
    cursor: SyncCursor | undefined,
    since: Date | undefined,
    keywordCursor: SyncCursor | undefined,
  ): Promise<ImapListing> {
    const lock = await client.getMailboxLock(folder.path, { readOnly: true });
    try {
      const box = client.mailbox;
      if (!box || typeof box === 'boolean') {
        throw new Error('No mailbox opened');
      }

      // imapflow reports UIDVALIDITY as a bigint (it is a 32-bit unsigned value
      // the spec allows to be large); the cursor format is decimal text either
      // way, so this is a representation change and not a value one.
      const uidValidity = Number(box.uidValidity);
      let uidNext = box.uidNext || 1;
      let cursorUidNext: number | undefined;

      if (cursor) {
        try {
          const decoded = readCursor(cursor, since);
          if (decoded !== undefined && decoded.uidValidity === uidValidity) {
            // UIDVALIDITY changed means the server re-numbered the mailbox and
            // the cursor is meaningless — a full scan, exactly as `ImapSource`
            // does, rather than resuming from a UID that now names a different
            // message.
            cursorUidNext = decoded.uidNext;
            uidNext = decoded.uidNext;
          }
        } catch {
          // Invalid cursor, do a full scan.
        }
      }

      const items: MailItem[] = [];
      const keywordChanges: MailItem[] = [];
      const alsoHere: string[] = [];
      /** And the handle of each of those, in the same order (0092 T17). */
      const alsoHereAs: string[] = [];
      const idsHere = new Set<string>();
      /** The Message-IDs that more than one message of this folder has (0092 T17). */
      const idsOfSeveral = new Set<string>();
      let maxUidNext = uidNext;
      let unkeyable = 0;
      // CONDSTORE (workplan 0171 §5.3): the MODSEQ the last pass compared up
      // to, and this mailbox's highest as it was opened, the next cursor.
      // Neither where the server or the mailbox keeps no MODSEQ.
      const highestModseq = typeof box.highestModseq === 'bigint' ? box.highestModseq : undefined;
      const changedSince = highestModseq === undefined ? undefined : readKeywordCursor(keywordCursor, uidValidity);

      // An empty mailbox is not fetched at all. `1:*` against zero messages is
      // an error on some servers and an empty result on others, and a thrown
      // error here would read as "this folder could not be listed" — which the
      // sync loop treats very differently from "this folder is empty".
      const messages =
        box.exists === 0
          ? []
          : since === undefined
            ? await this.fetchListing(client)
            : await this.fetchWindow(client, folder, since, cursorUidNext, changedSince);

      for (const msg of messages) {
        const uid = msg.uid;
        const itsId = messageIdFromEnvelopeValue(msg.envelope?.messageId);
        if (itsId) (idsHere.has(itsId) ? idsOfSeveral : idsHere).add(itsId);
        // Filtered by UID rather than by a range search, matching
        // `ImapSource`: `>=` the cursor's uidNext, so a message that arrived
        // AT the boundary is included rather than skipped.
        if (cursorUidNext !== undefined && uid < cursorUidNext) {
          // KNOWN: listed by an earlier pass, so only its keywords are
          // wanted now (0171 §5.3). Unchanged since the keyword cursor, it is
          // not even compared. One with no Message-ID has no key to compare
          // under without reading its bytes, and is passed over.
          const knownId = itsId;
          if (knownId && !flaggedDeleted(msg)) {
            alsoHere.push(knownId);
            alsoHereAs.push(`${folder.path}:${uid}`);
          }
          if (changedSince !== undefined && typeof msg.modseq === 'bigint' && msg.modseq <= changedSince) continue;
          if (knownId) keywordChanges.push(this.itemOf(msg, folder, knownId));
          continue;
        }

        const messageId = itsId;
        if (!messageId) {
          // No Message-ID, so no natural key from the listing. Emitted with an
          // empty one: the sync path derives a stable id from the body bytes,
          // writes it in as a real header and keys the ledger by it. Counted,
          // because the customer is told how many of their messages we had to
          // give an id to.
          unkeyable++;
        }

        items.push(this.itemOf(msg, folder, messageId ?? ''));

        if (uid > maxUidNext) {
          maxUidNext = uid + 1;
        }
      }

      const sameIdHere =
        since === undefined && idsOfSeveral.size > 0
          ? messages.flatMap((msg) => {
              const id = messageIdFromEnvelopeValue(msg.envelope?.messageId);
              return id && idsOfSeveral.has(id) && !flaggedDeleted(msg) ? [this.itemOf(msg, folder, id)] : [];
            })
          : [];

      return {
        items,
        nextCursor: {
          value:
            since === undefined
              ? encodeImapCursor(uidValidity, maxUidNext)
              : windowCursor(since, encodeImapCursor(uidValidity, maxUidNext)),
        },
        ...(unkeyable > 0 ? { unkeyable } : {}),
        ...(keywordChanges.length > 0 ? { keywordChanges } : {}),
        ...(since === undefined ? { alsoHere, alsoHereAs } : {}),
        ...(sameIdHere.length > 0 ? { sameIdHere } : {}),
        // Every message has another number now (UIDVALIDITY), so none of them says which it was.
        ...(cursor !== undefined && cursorUidNext === undefined && since === undefined ? { startedOver: true as const } : {}),
        ...(highestModseq !== undefined
          ? { nextKeywordCursor: { value: encodeKeywordCursor(uidValidity, highestModseq) } }
          : {}),
      };
    } finally {
      lock.release();
    }
  }

  /** One listed message as a `MailItem`, from the attributes the listing fetched. */
  private itemOf(msg: ListedMessage, folder: MailFolder, messageId: string): MailItem {
    return {
      messageId,
      folder,
      // FLAGS come with every message this source lists, so the read state is
      // always known: no `\Seen` is a message the person has not read.
      keywords: mapImapFlagsToKeywords([...(msg.flags ?? [])]),
      receivedAt: toIsoDate(msg.internalDate),
      size: msg.size as number,
      sourceRef: `${folder.path}:${msg.uid}`,
      // The Subject from the envelope this listing already fetches, as
      // imapflow decodes it (RFC 2047), for a test migration's marker
      // (workplan 0162): a message is kept or set aside before its body
      // is read. No extra request, and nothing stores it.
      ...(typeof msg.envelope?.subject === 'string' ? { subject: msg.envelope.subject } : {}),
    };
  }

  /**
   * Every message in the open mailbox, with the attributes a `MailItem` needs.
   *
   * `1:*` by SEQUENCE, not by UID, because that is what `ImapSource`'s
   * `search(['ALL'])` returns — every message in the mailbox — and a UID range
   * of `1:*` would mean something subtly different on a mailbox whose first UID
   * is not 1. The cursor filter is applied afterwards by both clients.
   */
  private async fetchListing(client: ImapFlow) {
    return client.fetchAll('1:*', {
      uid: true,
      flags: true,
      envelope: true,
      internalDate: true,
      size: true,
    });
  }

  /**
   * The messages a window holds, by UID: `UID SEARCH SINCE`, then a fetch of
   * exactly the UIDs the search answered at or after the cursor's `uidNext`.
   *
   * A search the server refused resolves `false` in imapflow, which an
   * unguarded caller would read as "no messages": a window that answered
   * nothing because the server said NO would end the folder's first copy with
   * nothing copied and nothing said (hard rule 9). So a refusal is never read
   * as empty. The folder is listed whole instead (`fetchListing`), and only
   * the messages whose internal date is on or after the day the search would
   * have asked from (`searchSinceFor`) are kept: the same answer a server
   * that honours `SINCE` gives, read by the date in UTC, and never fewer
   * than the window holds. Only slower, by one listing of the folder.
   */
  private async fetchWindow(
    client: ImapFlow,
    folder: MailFolder,
    since: Date,
    fromUid: number | undefined,
    changedSince: bigint | undefined,
  ) {
    const from = searchSinceFor(since);
    const found = await client.search({ since: from }, { uid: true });
    if (!Array.isArray(found)) {
      log.warn(
        `[imap] the server refused SEARCH SINCE in folder ${inTheLog(folder.path)}; ` +
          'listing the folder whole and keeping the window by each message\'s date',
      );
      const all = await this.fetchListing(client);
      return all.filter((msg) => withinWindow(msg.internalDate, from));
    }
    const uids = fromUid === undefined ? found : found.filter((uid) => uid >= fromUid);
    const query = { uid: true, flags: true, envelope: true, internalDate: true, size: true } as const;
    const fresh = uids.length === 0 ? [] : await client.fetchAll(packUids(uids), query, { uid: true });
    // The window's KNOWN messages, for their keywords only (workplan 0171
    // §5.4): those the search answered below the cursor, which the fetch
    // above leaves out. Only in the window, so nothing the window set aside is
    // compared; and with CONDSTORE only those changed since the keyword
    // cursor (`CHANGEDSINCE`).
    const known = fromUid === undefined ? [] : found.filter((uid) => uid < fromUid);
    if (known.length === 0) return fresh;
    const seen = await client.fetchAll(packUids(known), query, {
      uid: true,
      ...(changedSince !== undefined ? { changedSince } : {}),
    });
    return [...fresh, ...seen];
  }

  // ---------------------------------------------------------------------
  // Fetching
  // ---------------------------------------------------------------------

  async fetch(item: MailItem): Promise<RawMessage> {
    return this.withConnection((client) => this.fetchInternal(client, item));
  }

  private async fetchInternal(client: ImapFlow, item: MailItem): Promise<RawMessage> {
    const lock = await client.getMailboxLock(item.folder.path, { readOnly: true });
    try {
      const uid = uidFromSourceRef(item.sourceRef);

      let message: Awaited<ReturnType<ImapFlow['fetchOne']>> = false;
      for (let attempt = 1; attempt <= FETCH_ATTEMPTS; attempt++) {
        message = await client.fetchOne(String(uid), { source: true }, { uid: true });
        if (message) break;
        await new Promise((resolve) => setTimeout(resolve, FETCH_RETRY_MS));
      }

      if (!message) {
        throw new Error(`Message not found: ${item.sourceRef}`);
      }
      if (!message.source) {
        // The message exists and its bytes did not arrive. Returning an empty
        // buffer would copy a zero-byte message and count it a success, which
        // is the worst thing this method could do.
        throw new Error(`No body found for message: ${item.sourceRef}`);
      }

      // The daily download meter (workplan 0090 T3): counted on FETCH, after
      // the bytes are known — a re-fetch spends it again, deliberately,
      // because the provider's cap is on what it SENT. Bodies only: listings
      // and envelopes also cross the wire but are small against a body, and
      // the meter's own doc says the ceiling should carry headroom rather
      // than pretend to be exact. Awaited, not fire-and-forget — a meter
      // that cannot record must not be sailed past, since every uncounted
      // byte moves the customer toward a lockout nothing here saw coming.
      const meter = this.config.byteMeter;
      if (meter) {
        await meter.budget.spend(meter.tenantId, meter.provider, message.source.length);
      }

      return { item, rfc822: message.source };
    } finally {
      lock.release();
    }
  }

  // ---------------------------------------------------------------------
  // Header lines alone (workplan 0188 T2, ADR-0056)
  // ---------------------------------------------------------------------

  /**
   * The header lines of a folder's messages, by name, and nothing else of
   * them: the one read the list of who writes to a mailbox makes
   * (`HeaderLineReader`, `@openmig/shared`).
   *
   * The fetch asks `BODY.PEEK[HEADER.FIELDS (…)]`, which is what imapflow
   * sends for `headers: [names]`, on a mailbox opened with EXAMINE like every
   * other here. No message's text crosses the wire, and no `\Seen` is set.
   *
   * In parts: a UID search bounds what is left (`since`, and above the last
   * UID read), and at most `limit` of the lowest are fetched. The cursor is
   * `headers:{uidValidity}:{last UID read}`, a form of its own and never a
   * pass's. A cursor under another UIDVALIDITY reads nothing and answers
   * `cursorRefused`: the server renumbered the folder, and nothing says which
   * messages an earlier reading counted.
   *
   * A search the server refuses is never read as an empty folder (hard rule
   * 9): the folder's UIDs and dates are listed instead, and the window kept
   * by each message's date, as `fetchWindow` does.
   *
   * The download meter is not spent, as for a listing: these are header
   * lines, small against a body, and the meter's ceiling carries headroom for
   * them (`fetchInternal`).
   */
  async readHeaderLines(folder: MailFolder, options: HeaderLineReadOptions): Promise<HeaderLineReading> {
    return this.withConnection(async (client) => {
      const lock = await client.getMailboxLock(folder.path, { readOnly: true });
      try {
        const box = client.mailbox;
        if (!box || typeof box === 'boolean') {
          throw new Error('No mailbox opened');
        }
        const uidValidity = Number(box.uidValidity);
        const after = readHeaderCursor(options.cursor);
        // A cursor that is not this source's own (another transport wrote it)
        // is refused like one under another numbering: read as none, it would
        // count the folder a second time.
        if (options.cursor !== undefined && (after === undefined || after.uidValidity !== uidValidity)) {
          return { messages: [], nextCursor: '', more: false, cursorRefused: true };
        }
        const lastUid = after?.lastUid ?? 0;
        const nothingMore = { messages: [], nextCursor: headerCursor(uidValidity, lastUid), more: false };
        if (box.exists === 0) return nothingMore;

        const from = options.since === undefined ? undefined : searchSinceFor(options.since);
        const found = await client.search(
          { uid: `${lastUid + 1}:*`, ...(from !== undefined ? { since: from } : {}) },
          { uid: true },
        );
        let left: number[];
        if (Array.isArray(found)) {
          left = found;
        } else {
          log.warn(
            `[imap] the server refused a UID search in folder ${inTheLog(folder.path)}; ` +
              "listing the folder's UIDs and keeping the window by each message's date",
          );
          const all = await client.fetchAll(`${lastUid + 1}:*`, { uid: true, internalDate: true }, { uid: true });
          left = all.filter((msg) => from === undefined || withinWindow(msg.internalDate, from)).map((msg) => msg.uid);
        }
        // `n:*` answers the last message even when its UID is below n (RFC 3501 §6.4.8).
        const uids = left.filter((uid) => uid > lastUid).sort((a, b) => a - b);
        const part = uids.slice(0, Math.max(1, options.limit));
        if (part.length === 0) return nothingMore;

        const fetched = await client.fetchAll(
          packUids(part),
          { uid: true, internalDate: true, headers: [...options.names] },
          { uid: true },
        );
        const messages: MessageRead[] = fetched
          .filter((msg) => msg.uid > lastUid)
          .sort((a, b) => a.uid - b.uid)
          .map((msg) => headerLinesRead(msg, options.names, headerRef(uidValidity, msg.uid, folder.path)));
        return {
          messages,
          nextCursor: headerCursor(uidValidity, part[part.length - 1]!),
          more: uids.length > part.length,
        };
      } finally {
        lock.release();
      }
    });
  }

  /**
   * One message's header lines again, by the reference `readHeaderLines` gave
   * it. Null when the message is no longer there: its folder was renumbered,
   * or the message was moved or deleted. A folder that is gone is null too,
   * and any other refusal is the server's and travels as one.
   */
  async readHeaderLinesOf(ref: string, names: ReadonlyArray<string>): Promise<MessageRead | null> {
    const where = readHeaderRef(ref);
    if (where === undefined) return null;
    return this.withConnection(async (client) => {
      let lock: Awaited<ReturnType<ImapFlow['getMailboxLock']>>;
      try {
        lock = await client.getMailboxLock(where.path, { readOnly: true });
      } catch (error) {
        if (isNoSuchMailbox(error)) return null;
        throw error;
      }
      try {
        const box = client.mailbox;
        if (!box || typeof box === 'boolean') {
          throw new Error('No mailbox opened');
        }
        if (Number(box.uidValidity) !== where.uidValidity || box.exists === 0) return null;
        const msg = await client.fetchOne(
          String(where.uid),
          { uid: true, internalDate: true, headers: [...names] },
          { uid: true },
        );
        if (!msg || msg.uid !== where.uid) return null;
        return headerLinesRead(msg, names, ref);
      } finally {
        lock.release();
      }
    });
  }

  // ---------------------------------------------------------------------
  // Connection lifecycle + token refresh
  // ---------------------------------------------------------------------

  /**
   * Run one operation on a fresh connection, retrying once through a refreshed
   * token if the failure was an auth failure.
   *
   * One place rather than the three near-identical copies `imap-source.ts`
   * carries, because the third of them is where a `finally` was once missed.
   * The retry is deliberately ONCE: a token that is still rejected after a
   * refresh is a configuration problem, and retrying it in a loop turns a clear
   * failure into a slow one.
   */
  private async withConnection<T>(operation: (client: ImapFlow) => Promise<T>): Promise<T> {
    try {
      return await this.withConnectionRaw(operation);
    } catch (error) {
      // THE SERVER'S OWN WORDS REACH THE CALLER (hard rule 9). Everything above
      // this line — the auth retry included — needs the error imapflow threw,
      // so the refusal is only unpacked on the way out, and only when it IS
      // one: anything else travels untouched, with `cause` kept either way.
      //
      // As a `RemoteRefusal` since 0136 T3: the same message, and beside it the
      // server's NO or BAD line as a part, which is all the managed Test button
      // may repeat of what a host a tester typed said.
      const detail = imapRefusalDetail(error);
      if (!detail) throw error;
      throw new RemoteRefusal(detail, imapRefusalParts(error), { cause: error });
    }
  }

  private async withConnectionRaw<T>(operation: (client: ImapFlow) => Promise<T>): Promise<T> {
    let client = await this.connect();
    try {
      return await operation(client);
    } catch (error) {
      const ended = endedForItsAllowance(client, error);
      if (ended !== undefined) throw ended;
      if (isAuthError(error) && this.tokenProvider) {
        await closeQuietly(client);
        await this.tokenProvider.refresh();
        client = await this.connect();
        try {
          return await operation(client);
        } finally {
          await closeQuietly(client);
        }
      }
      throw error;
    } finally {
      await closeQuietly(client);
    }
  }
}

// ---------------------------------------------------------------------------
// The window (workplan 0170 §4.1)
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;

/**
 * The date to ask `SEARCH SINCE` for: the UTC day BEFORE `since`'s.
 *
 * `SINCE` compares the date of each message's INTERNALDATE, "disregarding
 * time and timezone" (RFC 3501 §6.4.4, RFC 9051 §6.4.4): the date as written
 * in the message's own zone, or in the server's when it stores none. A message
 * received at 00:30 UTC on `since`'s day carries the day before as its date in
 * any zone west of UTC, as far as UTC-12, and asking for `since`'s own day
 * would leave it out. A day earlier covers every zone; the extra messages it
 * answers are set aside by the loop's `mailInWindow`. imapflow writes the
 * date from the UTC day (`formatDate`), or sends `YOUNGER` with the seconds
 * since it when the server has WITHIN (RFC 5032), which is exact and wider.
 */
export function searchSinceFor(since: Date): Date {
  const day = Date.UTC(since.getUTCFullYear(), since.getUTCMonth(), since.getUTCDate());
  return new Date(day - DAY_MS);
}

/**
 * Whether a message the whole-folder listing answered is kept by a window
 * that starts at `from`, when the server refused `SEARCH SINCE`. A message
 * with no internal date it can read is kept: the sync loop dates it and
 * decides, as it does for every margin message, so a window never answers
 * fewer than it holds.
 */
function withinWindow(internalDate: Date | string | undefined, from: Date): boolean {
  const at = internalDate instanceof Date ? internalDate : typeof internalDate === 'string' ? new Date(internalDate) : undefined;
  if (at === undefined || isNaN(at.getTime())) return true;
  return at.getTime() >= from.getTime();
}

/**
 * A cursor returned by a window listing: `since:{ms}:{uidValidity}:{uidNext}`.
 *
 * A listing with `since` sees nothing older than it, so its `uidNext` claims
 * only that every message ON OR AFTER `since` below it was seen. Kept as a
 * plain `uidValidity:uidNext`, a later full listing handed it (phase B, or a
 * migration broadened with *Copy everything*) would skip every older message
 * below it for good, with no ledger row to show they were never copied
 * (workplan 0170 §3.2 3). So the cursor names its window, and `readCursor`
 * honours it only for a listing at least as narrow. The engine also stores a
 * window pass's cursor under its own key (`windowCursorKey`); this holds even
 * if a cursor reached the wrong key.
 */
function windowCursor(since: Date, cursor: string): string {
  return `since:${since.getTime()}:${cursor}`;
}

/**
 * The UIDVALIDITY and UIDNEXT a cursor may resume from, for a listing with
 * `since` (or none), or `undefined` when it may not: a window's cursor read by
 * a listing with no window, or with a wider one, is a full scan, as a
 * malformed cursor is. A plain cursor serves every listing: it claims every
 * message below its `uidNext`, which covers any window.
 */
function readCursor(cursor: SyncCursor, since: Date | undefined): { uidValidity: number; uidNext: number } | undefined {
  const window = /^since:(\d+):(.*)$/.exec(cursor.value);
  if (!window) return decodeImapCursor(cursor);
  if (since === undefined || since.getTime() < Number(window[1])) return undefined;
  return decodeImapCursor({ value: window[2]! });
}

/** Where a reading of header lines ended: `headers:{uidValidity}:{last UID read}`. Never a pass's cursor. */
function headerCursor(uidValidity: number, lastUid: number): string {
  return `headers:${uidValidity}:${lastUid}`;
}

/** The cursor of an earlier reading of header lines, or undefined for none or one that is not ours. */
function readHeaderCursor(cursor: string | undefined): { uidValidity: number; lastUid: number } | undefined {
  const m = cursor === undefined ? null : /^headers:(\d+):(\d+)$/.exec(cursor);
  return m === null ? undefined : { uidValidity: Number(m[1]), lastUid: Number(m[2]) };
}

/** A message a reading of header lines can find again: `imap:{uidValidity}:{uid}:{folder path}`. */
function headerRef(uidValidity: number, uid: number, path: string): string {
  return `imap:${uidValidity}:${uid}:${path}`;
}

function readHeaderRef(ref: string): { uidValidity: number; uid: number; path: string } | undefined {
  const m = /^imap:(\d+):(\d+):([\s\S]+)$/.exec(ref);
  return m === null ? undefined : { uidValidity: Number(m[1]), uid: Number(m[2]), path: m[3]! };
}

/**
 * A fetched message's header lines, cut to the names asked for. The server
 * answers the block of those fields; the cut holds a server that answered
 * more. Decoded as UTF-8 where it is that, else byte for byte, so a name a
 * sender wrote without encoding it is still read.
 */
function headerLinesRead(
  msg: { internalDate?: Date | string; headers?: Buffer },
  names: ReadonlyArray<string>,
  ref: string,
): MessageRead {
  const bytes = msg.headers ?? Buffer.alloc(0);
  let block: string;
  try {
    block = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    block = bytes.toString('latin1');
  }
  const at =
    msg.internalDate instanceof Date
      ? msg.internalDate
      : typeof msg.internalDate === 'string'
        ? new Date(msg.internalDate)
        : undefined;
  return {
    lines: onlyTheLinesRead(headerLinesOf(block), names),
    ...(at !== undefined && !isNaN(at.getTime()) ? { receivedAt: at.toISOString() } : {}),
    ref,
  };
}

/** Did the server say the mailbox is not there (`NO [NONEXISTENT]`, or its plain NO to an EXAMINE)? */
export function isNoSuchMailbox(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { serverResponseCode?: unknown }).serverResponseCode;
  return code === 'NONEXISTENT' || (error as { mailboxMissing?: unknown }).mailboxMissing === true;
}

/**
 * UIDs as an IMAP sequence set, consecutive runs written as ranges (`3:7,9`),
 * so ninety days of mail is one short command line rather than thousands of
 * numbers. imapflow joins an array with commas as it is.
 */
export function packUids(uids: ReadonlyArray<number>): string {
  const sorted = [...new Set(uids)].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0];
  let prev = start;
  for (let i = 1; i <= sorted.length; i++) {
    const uid = sorted[i];
    if (uid !== undefined && prev !== undefined && uid === prev + 1) {
      prev = uid;
      continue;
    }
    if (start !== undefined) parts.push(start === prev ? `${start}` : `${start}:${prev}`);
    start = uid;
    prev = uid;
  }
  return parts.join(',');
}

/**
 * INTERNALDATE as an ISO string.
 *
 * imapflow types this as `Date | string`, so both are handled. The `new Date()`
 * fallback matches `ImapSource` exactly — it is not a good answer, but it is
 * the SAME answer, and a parity harness comparing two different fallbacks would
 * report a difference that says nothing about the migration.
 */
function toIsoDate(value: Date | string | undefined): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return new Date().toISOString();
}

/**
 * Close a connection without letting the close itself become the failure.
 *
 * A `logout()` that throws while the operation SUCCEEDED would turn a good
 * pass into a failed one; a `logout()` that throws while the operation already
 * failed would replace the real error with a meaningless one (hard rule 9).
 * Neither is acceptable, and `close()` is the unconditional fallback because a
 * socket left open outlives the pass.
 */
async function closeQuietly(client: ImapFlow): Promise<void> {
  try {
    await client.logout();
  } catch {
    try {
      client.close();
    } catch {
      // Already gone. Nothing further to do and nothing worth reporting: the
      // connection is per-call, so a socket we cannot close is a socket the
      // server has closed for us.
    }
  }
}

/**
 * Attributes that say "this name cannot hold mail", in the server's own words.
 *
 * `\Noselect` (RFC 3501) and `\NonExistent` (RFC 5258) both mean the name
 * cannot be SELECTed. Reading them is not a guess about a provider: it is the
 * one statement LIST makes about whether a name can be opened at all.
 * Lower-cased because IMAP attributes are case-insensitive, the way
 * `mapImapSpecialUse` and `gmailVisibleFolders` already compare them.
 */
const UNSELECTABLE_ATTRIBUTES = new Set(['\\noselect', '\\nonexistent']);

/** Can this listed mailbox be opened at all? Read off its LIST flags. */
export function isSelectableFolder(flags: Iterable<string> | undefined): boolean {
  for (const flag of flags ?? []) {
    if (UNSELECTABLE_ATTRIBUTES.has(flag.toLowerCase())) return false;
  }
  return true;
}

/**
 * Where a folder stands in the account (`MailFolder.place`, 0092 T7): its path cut
 * at the separator the server gave with it, without the prefix that the server puts
 * before every folder (`INBOX.`). Such a folder stands beside the inbox, as the
 * server's own webmail shows it. Undefined where the path says the same already.
 *
 * GMAIL'S OWN SENT AND DRAFTS STAND AT THE TOP (0092 T10). They lie in `[Gmail]`, a
 * name that only leads to them and holds no mail. To their owner they are the sent
 * mail and the drafts of the account, and were made in the new one as two folders in
 * a folder called *[Gmail]*. So a folder with a role leaves such a `containers` name
 * behind. One in a real folder is where its owner put it.
 */
function placeInTheAccount(
  box: { readonly path: string; readonly delimiter?: string },
  prefix: string,
  /** The names that are no folder, for a box with a role; undefined for one without. */
  containers?: ReadonlySet<string>,
): ReadonlyArray<string> | undefined {
  const { path, delimiter } = box;
  if (!delimiter) return undefined;
  const inside = prefix !== '' && path.startsWith(prefix) && path !== prefix ? path.slice(prefix.length) : path;
  const names = inside.split(delimiter).filter((name) => name !== '');
  if (names.length > 1 && containers?.has(path.slice(0, path.lastIndexOf(delimiter)))) return [names[names.length - 1]!];
  if (delimiter === '/' && inside === path) return undefined;
  return names.length === 0 || (names.length === 1 && names[0] === path) ? undefined : names;
}

/**
 * The role of the folder at the top that a mailbox lies in, or undefined
 * (`MailFolder.underRole`): of `Archief/2019/mei` that of `Archief`. The inbox is
 * one by its name, which RFC 3501 keeps for it. After the server's prefix, so of
 * `INBOX.Werk.2024` it is *Werk* that stands at the top.
 */
function roleAtTheTop(
  box: { readonly path: string; readonly delimiter?: string },
  prefix: string,
  roles: ReadonlyMap<string, SpecialUse>,
): MailFolder['underRole'] {
  const { path, delimiter } = box;
  if (!delimiter) return undefined;
  const at = path.indexOf(delimiter, prefix !== '' && path.startsWith(prefix) ? prefix.length : 0);
  if (at < 0) return undefined;
  const top = path.slice(0, at);
  if (top.toUpperCase() === 'INBOX') return 'inbox';
  const role = roles.get(top);
  return role === 'normal' ? undefined : role;
}

/**
 * The Trash or Spam folder a mailbox lies in, the nearest one, or undefined
 * (`MailFolder.insideOf`): its path up to each delimiter, asked of the roles
 * the server itself gave. A server that names no delimiter has no folders
 * inside folders.
 */
function trashOrSpamAround(
  box: { readonly path: string; readonly delimiter?: string },
  roles: ReadonlyMap<string, SpecialUse>,
): 'trash' | 'junk' | undefined {
  const { path, delimiter } = box;
  if (!delimiter) return undefined;
  for (let at = path.lastIndexOf(delimiter); at > 0; at = path.lastIndexOf(delimiter, at - 1)) {
    const role = roles.get(path.slice(0, at));
    if (role === 'trash' || role === 'junk') return role;
  }
  return undefined;
}

/**
 * WHAT THE SERVER ACTUALLY SAID, out of an imapflow refusal.
 *
 * imapflow throws `new Error('Command failed')` — one constant string — for
 * every tagged NO and BAD there is, and puts the facts on the error object
 * instead: `responseStatus` (NO or BAD), `responseText` (the server's own
 * sentence, e.g. `[NONEXISTENT] Unknown Mailbox: [Gmail] (Failure)`) and
 * `executedCommand` (the command it sent, already redacted for logging — it is
 * what imapflow puts in its own logs, so sensitive arguments read as
 * `(* value hidden *)`).
 *
 * A caller that reads only `message` therefore shows the same four words for a
 * mailbox that does not exist, a quota refusal and an expired token — hard
 * rule 9's exact shape. The owner's Gmail discovery reported `Command failed`
 * and nothing else on 2026-09-03, four screens deep, and the folder it could
 * not open was never named.
 *
 * `undefined` when the error is not one of imapflow's refusals, so a caller
 * can fall back to the message it already had.
 */
export function imapRefusalDetail(error: unknown): string | undefined {
  if (!(error instanceof Error)) return undefined;
  const line = refusalLine(error);
  if (line === undefined) return undefined;
  const carrier = error as { executedCommand?: unknown };
  const command =
    typeof carrier.executedCommand === 'string' && carrier.executedCommand.trim() !== ''
      ? carrier.executedCommand.trim()
      : undefined;
  return `The IMAP server refused: ${line}` + (command ? ` (in answer to: ${command})` : '');
}

/**
 * The server's own NO or BAD line out of an imapflow refusal, without the command we sent.
 *
 * With its response code (RFC 5530), which imapflow keeps apart from the text
 * and which is the word that says what the refusal is: `AUTHENTICATIONFAILED`,
 * `OVERQUOTA`. It was left out until 2026-12-23, so an account whose password
 * was changed was filed `unknown`.
 */
function refusalLine(error: Error): string | undefined {
  const carrier = error as { responseStatus?: unknown; responseText?: unknown; serverResponseCode?: unknown };
  const status = typeof carrier.responseStatus === 'string' ? carrier.responseStatus : undefined;
  const text = typeof carrier.responseText === 'string' ? carrier.responseText : undefined;
  if (!status && !text) return undefined;
  const code = typeof carrier.serverResponseCode === 'string' ? `[${carrier.serverResponseCode}]` : undefined;
  return [status, code, text].filter(Boolean).join(' ');
}

/**
 * The parts of an imapflow refusal an answer may be built from (workplan 0136
 * T3): the server's `NO` or `BAD` line, in its own words and capped, and never
 * the command we sent. IMAP has no status beyond that line.
 */
export function imapRefusalParts(error: unknown): RemoteRefusalParts {
  const carrier = (typeof error === 'object' && error !== null ? error : {}) as {
    responseStatus?: unknown;
    responseText?: unknown;
    serverResponseCode?: unknown;
  };
  // imapflow keeps the text apart from the response code, which its LOGIN sets
  // as `serverResponseCode`; the code is the most useful word on the line.
  const words = imapRefusalWords(
    typeof carrier.responseStatus === 'string' ? carrier.responseStatus : undefined,
    typeof carrier.responseText === 'string' ? carrier.responseText : undefined,
    typeof carrier.serverResponseCode === 'string' ? carrier.serverResponseCode : undefined,
  );
  return { protocol: 'imap', ...(words === undefined ? {} : { providerWords: words }) };
}

/**
 * Is this an authentication failure worth refreshing a token for?
 *
 * The same patterns `imap-source.ts` matches, plus imapflow's own
 * `AUTHENTICATIONFAILED` response code, which node-imap never surfaced in that
 * form. Kept as a superset rather than a rewrite: narrowing it would mean a
 * token that used to be refreshed silently stops being.
 *
 * READ OVER THE REFUSAL'S OWN TEXT as well as the message (2026-09-03): every
 * imapflow refusal carries the constant `Command failed` as its message, and
 * the response code that says `AUTHENTICATIONFAILED` sits on `responseText`.
 * Matching the message alone meant the ONE case this retry exists for — an
 * XOAUTH2 token the server has stopped accepting — never reached the refresh.
 *
 * AND ONLY WHAT THE SERVER SAID (workplan 0006 §AD). This read the refusal as
 * `imapRefusalDetail` writes it, which ends with the command we sent, and
 * took `401` anywhere: a NO to `UID FETCH 14012`, or to a SELECT of a mailbox
 * named `2401`, cost a token refresh and a second connection. The command is
 * left out, and 401 counts only as a status (`STATUS_401`). Nothing that
 * matters was matched by the command alone: a refused login throws from
 * `connect()`, before the operation this retry guards.
 */
export function isAuthError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const said = `${error.message} ${refusalLine(error) ?? ''}`.toLowerCase();
  return (
    said.includes('authentication failed') ||
    said.includes('authenticationfailed') ||
    said.includes('unauthorized') ||
    said.includes('xoauth2') ||
    said.includes('invalid token') ||
    said.includes('token expired') ||
    STATUS_401.test(said)
  );
}

/**
 * 401 as an HTTP status, `status 401`, `HTTP/1.1 401` or the JSON a refused
 * XOAUTH2 token is answered with (`"status":"401"`), and never three digits
 * inside a number or a name. `401 Unauthorized` is matched by its word.
 */
const STATUS_401 = /\b(?:status(?:\s+code)?|http(?:\/\d(?:\.\d)?)?)\W{0,3}401\b/;

/**
 * Is this Node's TLS layer refusing the server's certificate?
 *
 * Matched by `code` first — Node sets OpenSSL's verify-error names on the
 * error object and those are stable API — with a message fallback because
 * imapflow sometimes re-wraps the socket error. Deliberately NOT matching
 * broad strings like 'certificate' alone: an IMAP server can say
 * "certificate" in an auth banner, and misclassifying an auth failure as a
 * TLS one would point the operator at exactly the wrong knob.
 */
export function isCertificateError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  if (
    typeof code === 'string' &&
    [
      'DEPTH_ZERO_SELF_SIGNED_CERT',
      'SELF_SIGNED_CERT_IN_CHAIN',
      'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
      'UNABLE_TO_GET_ISSUER_CERT',
      'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
      'CERT_HAS_EXPIRED',
      'ERR_TLS_CERT_ALTNAME_INVALID',
    ].includes(code)
  ) {
    return true;
  }
  const message = error.message.toLowerCase();
  return (
    message.includes('self-signed certificate') ||
    message.includes('self signed certificate') ||
    message.includes('unable to verify the first certificate') ||
    message.includes('certificate has expired')
  );
}

/** Flagged `\Deleted` (RFC 3501 §2.3.2; flags are compared without case): deleted, and not yet expunged. */
function flaggedDeleted(msg: ListedMessage): boolean {
  return [...(msg.flags ?? [])].some((flag) => flag.toLowerCase() === '\\deleted');
}

/** What the IMAP source's listing answers (`SourceConnector.listSince`). */
type ImapListing = Awaited<ReturnType<SourceConnector['listSince']>>;

/** The attributes a listing fetches of one message, as imapflow returns them. */
interface ListedMessage {
  readonly uid: number;
  readonly flags?: Set<string>;
  readonly envelope?: { readonly messageId?: string; readonly subject?: string };
  readonly internalDate?: Date | string;
  readonly size?: number;
  readonly modseq?: bigint;
}
