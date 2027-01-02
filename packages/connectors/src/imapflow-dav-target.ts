// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The IMAP mail WRITE path on `imapflow` (workplan 0032 T2).
 *
 * **This is the half that can lose data**, and the workplan says so: the read
 * path can be wrong loudly (items missing, counts off) while the write path can
 * be wrong quietly — a duplicate, a lost flag, an append that silently
 * truncated, a removal that took the wrong message. T1 went first so the parity
 * apparatus would be trusted before it guarded this.
 *
 * Like `ImapFlowSource`, this shipped BESIDE `ImapDavMailTarget` first rather
 * than instead of it, and `imap-target-parity.integration.test.ts` ran the two
 * writers through the same script against the same server and reported every
 * disagreement as a named field. The cutover followed on that evidence (0032
 * T3, 2026-08-06, `mail-target-factory.ts`); `ImapDavMailTarget` and that
 * harness were removed after it, and this is now the only IMAP write path.
 *
 * ============================================================================
 * TWO THINGS IMAPFLOW MAKES EASIER THAT MUST NOT BE TAKEN AT FACE VALUE
 * ============================================================================
 *
 * **1. `messageDelete` silently widens a destructive operation.** Its own
 * source reads `let byUid = options.uid && hasCapability(connection, 'UIDPLUS')`
 * — so on a server WITHOUT UIDPLUS, `messageDelete(uid, {uid: true})` quietly
 * issues a **bare EXPUNGE**, which removes every message in the mailbox that
 * anyone has flagged `\Deleted`, including ones another client flagged and has
 * not committed. That destroys data nobody in this product ever looked at,
 * which hard rule 2 forbids outright. `ImapDavMailTarget` refused in that case
 * and so does this: the capability is checked HERE, before the call, and a
 * server without UIDPLUS gets a refusal rather than a broader deletion than was
 * asked for.
 *
 * `messageMove` DOES THE SAME (2027-01-02, workplan 0190): on a server without
 * MOVE it copies, and then calls `messageDelete`. So at a server with a bin and
 * with neither of the two a move to it took others along. Both are asked about
 * in one place, before either call (`removeItem`). No other call in this file
 * expunges: `mailboxDelete` can send a CLOSE, which does, and only for the
 * mailbox that it removes, where no message was a moment before.
 *
 * **2. `messageDelete` and `messageMove` report failure by RETURN VALUE.**
 * imapflow's expunge command catches its own error, logs a warning and returns
 * `false`. A caller that ignores the result records a removal the server
 * refused. Both are checked, and the `verifyGone` read-back stays regardless,
 * because a server can accept a MOVE, answer OK, and leave the message where it
 * was.
 *
 * ============================================================================
 * WHAT IMAPFLOW GENUINELY IMPROVES, AND WHERE THAT IS A BEHAVIOUR CHANGE
 * ============================================================================
 *
 * `ImapDavMailTarget.findByNaturalKey` searched ALL, then issued **one HEADER
 * FETCH PER MESSAGE**, string-scanned each for a line starting `message-id:`,
 * and compared. This does one `FETCH … ENVELOPE` for the whole mailbox instead,
 * once per mailbox and connection, and after that reads only the messages newer
 * than the newest one read (`findByNaturalKey`; workplan 0006 §AD). Faster by
 * the size of the mailbox, and **more correct in one case that is
 * worth stating rather than smuggling**: a Message-ID folded across two lines
 * is missed by a line-prefix scan and parsed correctly by ENVELOPE. The old
 * path would therefore fail to find such a message and APPEND A DUPLICATE.
 *
 * That difference is latent rather than fabricated — every message this product
 * writes carries an unfolded id, so no fixture provokes it — and it is recorded
 * here and in the workplan rather than planted in the parity fixture, because
 * manufacturing a red for a pre-existing defect nothing has hit would say
 * something untrue about the migration.
 *
 * @see docs/workplans/0032-imapflow-migration.md — T2
 */

import { ImapFlow } from 'imapflow';
import type {
  CopyThere,
  TargetWriter,
  TargetReindexer,
  TargetRemover,
  TargetEntry,
  MailFolder,
  SpecialUse,
  RawMessage,
  MailKeyword,
  KeywordChange,
  KeywordsPatched,
  RemovalResult,
  UpsertResult,
  LooksBeforeItRemoves,
  PlaceMade,
  PlaceRemoval,
  TargetPlaces,
} from '@openmig/shared';
import { arrivalTimeOf, capacityFromImapQuota, contentHash, imapAnnouncesQuota, isAboutOneFolder, log, RemoteRefusal, aboutThese, inTheLog, loggableWords, wouldNotMakeIt } from '@openmig/shared';
import type { DestinationCapacity } from '@openmig/shared';
import { aNameForAWriter, inSeconds, inTurn, LOOK_AGAIN_AFTER_MS, readSentAt, sentAtAnotherMoment } from '@openmig/shared';
import { reachableHost } from '@openmig/shared/reachable-host';
import { noteTlsVersion } from '@openmig/shared/tls-versions-seen';
import { tlsBelowTheFloor, tlsFloorFor } from '@openmig/shared';
import {
  mapImapSpecialUse,
  KEYWORD_TO_FLAG,
  isSystemFlag,
  extractMessageIdFromRfc822,
  type ImapDavTargetConfig,
} from './imap-conventions.ts';
import { imapRefusalParts, isCertificateError, isNoSuchMailbox, isSelectableFolder } from './imapflow-source.ts';

/**
 * The root collection that stands for the destination's own archive folder
 * (`ImapFlowDavMailTarget.mailboxFor`): where Gmail's All Mail is presented
 * (`GMAIL_ARCHIVE_PATH` in orchestration, the same word).
 */
export const ARCHIVE_COLLECTION = 'Archive';

/**
 * A role whose mailbox a server keeps as its owner left it. Not the bin and the junk:
 * those it empties by itself.
 */
const keptByTheServer = (role: SpecialUse | undefined): SpecialUse | undefined =>
  role === 'normal' || role === 'trash' || role === 'junk' ? undefined : role;

/** RFC 5530's codes for a refusal that another place in the account would get as well. */
const NOT_FOR_ITS_PLACE = /\b(OVERQUOTA|LIMIT|INUSE)\b/;

/**
 * One of the account's mailboxes, with what this server puts between a folder and the
 * one it is in, and whether it says that it takes no folder in it (RFC 3501 §7.2.2).
 */
type ListedMailbox = MailFolder & { readonly separator?: string; readonly takesNone?: true };

/**
 * The mail write path, on `imapflow`.
 *
 * Deliberately the same constructor config as `ImapDavMailTarget`, so the
 * parity harness builds both from one set of credentials and a future cutover
 * is a changed `new`, not a changed call site.
 */
export class ImapFlowDavMailTarget implements TargetWriter, TargetReindexer, TargetRemover, LooksBeforeItRemoves, TargetPlaces {
  readonly looksBeforeItRemoves = true as const;
  /** Who is told of each mailbox that this writer makes (`tellWhatYouMake`). */
  private told: ((made: PlaceMade) => Promise<void>) | undefined;
  /** A UID means nothing outside its mailbox, so the pass writes that down with it. */
  readonly idsWithinMailbox = true as const;
  private readonly config: ImapDavTargetConfig;
  private client: ImapFlow | null = null;
  private connectPromise: Promise<void> | null = null;
  /** The mailboxes by their UIDVALIDITY (`mailboxesByNumbering`). */
  private numbering: ReadonlyMap<string, ReadonlyArray<string>> | undefined;
  /**
   * Per mailbox, whether it keeps a keyword (`$Forwarded`, `$Junk`,
   * `$NotJunk`), from its PERMANENTFLAGS, asked once per connection. The
   * mailboxes that keep none are said once each.
   */
  private readonly keepsKeywords = new Map<string, (flag: string) => boolean>();
  /**
   * Per mailbox, its messages by Message-ID as `findByNaturalKey` last read
   * them, kept current by what this writer appends (`MailboxKeys`). Emptied by
   * `disconnect()`, and per mailbox by any lookup that fails.
   */
  private readonly mailboxKeys = new Map<string, MailboxKeys>();
  /** When this connection was last told what others put in the mailbox that is open (`hearWhatCameIn`). */
  private heardAt = 0;
  /** This writer, among those that take turns (`inTurn`). */
  private readonly itsName = aNameForAWriter();

  constructor(config: ImapDavTargetConfig) {
    this.config = config;
  }

  // ---------------------------------------------------------------------
  // Connection
  // ---------------------------------------------------------------------

  /**
   * Self-connect on first use, single-flight.
   *
   * `TargetWriter` has no `connect()` and the sync path never calls the
   * concrete one, so a writer that waits to be connected throws on every write.
   * A failed connect is not cached, so the next call retries.
   *
   * ONE PERSISTENT CONNECTION, unlike `ImapFlowSource`'s per-call model — the
   * same shape `ImapDavMailTarget` has. A write pass performs many operations
   * against the same account and re-authenticating per message would be both
   * slower and ruder to the server's connection limits.
   */
  private async ensureConnected(): Promise<void> {
    if (this.client) return;
    if (!this.connectPromise) {
      this.connectPromise = this.connect().catch((err: unknown) => {
        this.connectPromise = null;
        throw err;
      });
    }
    await this.connectPromise;
  }

  async connect(): Promise<void> {
    // A host we are asked to reach (0136 T1): see ImapFlowSource.connect().
    const reach = await reachableHost(this.config.host);
    const client = new ImapFlow({
      host: reach.host,
      ...(reach.servername === undefined ? {} : { servername: reach.servername }),
      port: this.config.port,
      secure: this.config.tls,
      auth: { user: this.config.username, pass: this.config.password },
      // TLS 1.3 to Google, as `ImapFlowSource` (workplan 0185 T2).
      tls: { ...tlsFloorFor(this.config.host), rejectUnauthorized: this.config.rejectUnauthorized ?? true },
      // imapflow logs every command at info level by default, which would put
      // mailbox names and message counts in the worker's log for every write.
      logger: false,
      disableAutoIdle: true,
    });
    // See ImapFlowSource.connect() for the story (2026-08-09, lid-close,
    // ECONNABORTED, appliance dead): an unlistened 'error' event is a process
    // crash. This writer HOLDS its connection between calls, so a socket
    // dying while idle is even more likely here than on the per-call source.
    client.on('error', (err: Error) => {
      log.warn(
        `[imap-dav] connection error on ${this.config.host}:${this.config.port} ` +
          `(handled; in-flight operations fail on their own): ${loggableWords(err)}`,
      );
      // Drop the cached client so the next call reconnects instead of writing
      // into a dead socket.
      if (this.client === client) {
        this.client = null;
        this.connectPromise = null;
      }
    });
    try {
      await client.connect();
    } catch (err) {
      // A provider below TLS 1.3, in our sentence (workplan 0185 T2).
      const belowTheFloor = tlsBelowTheFloor(this.config.host, err);
      if (belowTheFloor !== undefined) throw belowTheFloor;
      // Same treatment as ImapFlowSource, same reason (hard rule 9): a
      // refused certificate must name the knob that exists for it, or it
      // reads as a network fault. This writer has ALWAYS verified — the
      // hint is new, the default is not.
      if (isCertificateError(err)) {
        throw new Error(
          `The IMAP target at ${this.config.host}:${this.config.port} presented a ` +
            `certificate that failed verification: ${err instanceof Error ? err.message : String(err)}. ` +
            `If this is a dev server with a self-signed certificate, set "tlsVerify": false ` +
            `on this target in the mapping — a deliberate, per-mapping choice. Do NOT do ` +
            `that for a production mailbox: it hands the credentials to whoever answers.`,
          { cause: err },
        );
      }
      throw inTheServersWords(err);
    }
    // The version this connection used, for a Test's answer (workplan 0185 T2).
    noteTlsVersion(this.config.host, (client as unknown as { socket?: unknown }).socket);
    this.client = client;
  }

  async disconnect(): Promise<void> {
    const client = this.client;
    this.client = null;
    this.connectPromise = null;
    this.keepsKeywords.clear();
    this.mailboxKeys.clear();
    if (!client) return;
    try {
      await client.logout();
    } catch {
      try {
        client.close();
      } catch {
        // Already gone; the server closed it for us.
      }
    }
  }

  /**
   * The account's free space (workplan 0171 T9): `GETQUOTAROOT INBOX`
   * (RFC 9208), asked only when the server announces `QUOTA`. Nothing is
   * written. The pool is the account and its quota root, so two accounts on
   * one server, each with a root named `""`, are two pools.
   *
   * The library folds a failed command into `false`; the capability is asked
   * first, so `false` from a server that announces quotas reads as not
   * answered, never as no quota.
   */
  async capacity(): Promise<DestinationCapacity> {
    const client = await this.live();
    const announced = imapAnnouncesQuota(client.capabilities.keys());
    const answer = announced ? await client.getQuota('INBOX') : undefined;
    return capacityFromImapQuota(
      announced,
      answer,
      `imap://${this.config.username}@${this.config.host}:${this.config.port}`,
    );
  }

  /** The live client, or a refusal. Never returns null to a caller. */
  private async live(): Promise<ImapFlow> {
    await this.ensureConnected();
    if (!this.client) throw new Error('Not connected to IMAP server');
    return this.client;
  }

  // ---------------------------------------------------------------------
  // Mailboxes
  // ---------------------------------------------------------------------

  /**
   * The account's mailboxes as `MailFolder[]`.
   *
   * Special use comes from the server's own LIST flags, NOT imapflow's
   * name-based inference — the same deliberate refusal `ImapFlowSource` makes,
   * and it matters more here: `findBin` picks the removal destination from this
   * value, so a folder that imapflow decided was `\Trash` because of its NAME
   * would become the place this writer moves a customer's deleted mail to.
   */
  private async listMailboxes(): Promise<ListedMailbox[]> {
    const client = await this.live();
    const listed = await client.list();
    // A CONTAINER IS NOT A MAILBOX (2026-09-03), the same reading
    // `ImapFlowSource.listFolders` makes and for a sharper reason here:
    // `ensureMailbox` treats a name it finds in this list as one it may write
    // to, so a `\Noselect` container of the same name would answer "it already
    // exists" and hand the writer a name no SELECT can open.
    return listed.filter((box) => isSelectableFolder(box.flags)).map((box) => ({
      path: box.path,
      name: box.name,
      specialUse: mapImapSpecialUse([...(box.flags ?? [])]),
      ...(box.delimiter ? { separator: box.delimiter } : {}),
      ...([...(box.flags ?? [])].some((flag) => flag.toLowerCase() === '\\noinferiors') ? { takesNone: true as const } : {}),
    }));
  }

  /**
   * The mailbox a collection is written to and removed from, on THIS server.
   *
   * The same path, except for a folder with a role at the root: it goes to the one
   * that THIS server marks with the same RFC 6154 attribute, whatever its name. An
   * old account's *Verzonden items*, or Gmail's *Verzonden berichten*, is the new
   * one's own *Sent*, and not a second folder beside it (0092 T10, 2026-12-31). So
   * are drafts and the archive, and *Postvak IN*, as Microsoft calls a Dutch inbox,
   * is the inbox. A server that marks none gets the folder by its path. A JMAP target
   * does the same by role (`JmapTarget.ensureMailbox`). A collection called `Archive`
   * counts as the archive by its name alone (Gmail's All Mail lands there; the owner's
   * decision of 2026-11-24).
   *
   * NOT THE BIN AND THE JUNK. They come along only for who asks for that, and who does
   * wants those letters kept. A server empties its own by itself, after some weeks.
   *
   * AND WHAT LIES IN SUCH A FOLDER GOES WITH IT (`MailFolder.underRole`): *2019* in
   * *Archief* into this server's own archive, and *Project* in *Postvak IN* into the
   * inbox. By its own names it would stand in a second *Archief*, beside the one that
   * holds the mail of the first. So it does where one by those names is there, or
   * others beside it, or where the server takes no folder there (`ensureMailbox`).
   *
   * THE ROLE COMES FROM THE FOLDER, and a removal of a copy from before 2026-12-31
   * knows only the ledger's collection path (`apply-deletion.ts`), and asks here
   * without one: that copy went by its path. The mailbox a copy was written to must
   * be the one its removal opens, or a UID is looked up in the wrong mailbox. So a
   * copy made since then has its mailbox written down with it (`idsWithinMailbox`).
   * Under a folder prefix the path is not at the root, and it is left as it is, as
   * the JMAP role is.
   *
   * A FOLDER IN A FOLDER, AS THIS SERVER WRITES ONE (0092 T7, 2026-12-31).
   * Our paths have a `/` between the two, as Gmail's do and the wizard's prefix does.
   * Another server may put a dot there, and every folder under a prefix (`INBOX.`),
   * as Courier did and Dovecot can. imapflow puts the prefix before a path and sends
   * the rest as it is, so `Reizen/2024` was asked for as one folder with a slash in
   * its name. Such servers refuse that name, and the mail in it stayed behind on
   * every pass. And an old account at such a server gave `INBOX.Werk.2024`, which
   * became one folder by that name here. So the names are put together with the
   * separator this server lists its own folders with: those of the folder's `place`,
   * or else of its path. A name that holds the separator gets a `-` for it: `v1.2`
   * would be a folder `2` in a folder `v1`.
   *
   * ONE THAT IS THERE BY THE PATH AS IT IS stays the one in use, or the copies of an
   * earlier pass would be looked for in another folder, and the next ones put there.
   * But not one without a letter in it, where the server has its own for that role: a
   * mail program that somebody opened the new account with first made it, for itself.
   */
  private async mailboxFor(
    collection: string,
    listed?: ReadonlyArray<ListedMailbox>,
    folder?: Pick<MailFolder, 'place' | 'specialUse' | 'underRole'>,
  ): Promise<string> {
    const place = folder?.place;
    const around = keptByTheServer(folder?.underRole);
    const role = keptByTheServer(folder?.specialUse);
    // Not its `delimiter` where it can be asked otherwise: imapflow answers a dot
    // for a server that names no namespace of the account's own.
    const { prefix = '', delimiter } = (await this.live()).namespace ?? {};
    const under = (name: string): string =>
      name.toUpperCase() === 'INBOX' ? 'INBOX' : name.startsWith(prefix) ? name : `${prefix}${name}`;
    const asItIs = under(collection);
    const plain = place === undefined && role === undefined && around === undefined;
    if (plain && collection !== ARCHIVE_COLLECTION && (delimiter || '/') === '/') return asItIs;

    const mailboxes = listed ?? (await this.listMailboxes());
    const separator = mailboxes.find((f) => f.separator !== undefined)?.separator ?? (delimiter || '/');
    const written = (some: ReadonlyArray<string>): string => some.map((name) => name.split(separator).join('-')).join(separator);
    const names = (place ?? collection.split('/')).filter((name) => name !== '');
    const inUse = mailboxes.some((f) => f.path === asItIs);
    if (names.length === 1) {
      // *Archive* by its name goes before one that is there; a role, and a place, do not.
      const byItsName = place === undefined && names[0] === ARCHIVE_COLLECTION;
      const wanted = byItsName || names[0] === ARCHIVE_COLLECTION ? 'archive' : role;
      const itsOwn = wanted === 'inbox' ? 'INBOX' : wanted === undefined ? undefined : mailboxes.find((f) => f.specialUse === wanted)?.path;
      if (itsOwn !== undefined && (byItsName || !inUse || itsOwn === asItIs || !(await this.holdsMail(asItIs)))) return itsOwn;
    }
    if (inUse || names.length === 0) return asItIs;
    const byItsNames = under(written(names));
    // As an earlier version made it, from a path with a slash that was in one name (0092 T12):
    // *Auto/Motor* of Outlook became *Motor* in *Auto*, and goes on there.
    const asBefore = under(written(collection.split('/').filter((name) => name !== '')));
    if (place !== undefined && mailboxes.some((f) => f.path === asBefore)) return asBefore;
    if (names.length > 1 && around !== undefined) {
      const home = mailboxes.find((f) => (around === 'inbox' ? f.path.toUpperCase() === 'INBOX' : f.specialUse === around));
      const inIt = home === undefined ? undefined : `${home.path}${separator}${written(names.slice(1))}`;
      const top = under(written(names.slice(0, 1)));
      const besideIt = top !== home?.path && mailboxes.some((f) => f.path === top || f.path.startsWith(`${top}${separator}`));
      if (inIt !== undefined && !mailboxes.some((f) => f.path === byItsNames)) {
        if (mailboxes.some((f) => f.path === inIt) || (!besideIt && !home?.takesNone)) return inIt;
      }
    }
    return byItsNames;
  }

  /** Whether a mailbox has a letter in it. A server that does not say is taken to have one. */
  private async holdsMail(path: string): Promise<boolean> {
    try {
      const said = await (await this.live()).status(path, { messages: true });
      return said === false || said.messages !== 0;
    } catch {
      return true;
    }
  }

  /**
   * The mailbox a folder's mail goes to, made where it is not there.
   *
   * WHERE ITS EARLIER COPIES ARE, when this migration has any (`home`), before anything
   * else. A mail program that somebody opens the new account with may make a *Verzonden
   * items* of its own there. The mail of last week is in *Sent*, and that of today goes
   * with it.
   */
  async ensureMailbox(folder: MailFolder, home?: string): Promise<string> {
    const client = await this.live();
    const asked = folder.path || folder.name;
    if (!asked) {
      throw new Error('Mailbox name or path is required');
    }

    const existing = await this.listMailboxes();
    if (home !== undefined && existing.some((f) => f.path === home)) return home;

    // The server's own folder with the same role, and a folder in a folder as this
    // server writes one (`mailboxFor`). It may take none in its inbox, or in its own sent
    // mail, or in any folder that holds mail, and say so only when it is asked. Then this
    // one stands by its own names, and else in one folder by the path it had.
    let refusal: unknown;
    for (const mailboxName of await this.waysTo(asked, existing, folder)) {
      try {
        return await this.makeUnlessThere(client, mailboxName, existing);
      } catch (err) {
        if (!isAboutOneFolder(err) || NOT_FOR_ITS_PLACE.test((err as RemoteRefusal).providerWords ?? '')) throw err;
        refusal ??= err;
      }
    }
    throw refusal;
  }

  private async waysTo(asked: string, existing: ReadonlyArray<ListedMailbox>, folder: MailFolder): Promise<ReadonlySet<string>> {
    const itself = { specialUse: folder.specialUse, ...(folder.place ? { place: folder.place } : {}) };
    return new Set([await this.mailboxFor(asked, existing, folder), await this.mailboxFor(asked, existing, itself), await this.mailboxFor(asked, existing)]);
  }

  private async makeUnlessThere(client: ImapFlow, mailboxName: string, existing: ReadonlyArray<ListedMailbox>): Promise<string> {
    if (existing.some((f) => f.path === mailboxName)) {
      return mailboxName;
    }

    // `mailboxCreate` answers `{ created: false }` for one that already exists
    // rather than throwing, which is the outcome we want either way — the LIST
    // above is a pass old by the time this runs.
    //
    // NO special-use flag is set, exactly as in `ImapDavMailTarget`. RFC 6154
    // assigns special use at CREATE time or by server policy and there is no
    // command to attach one afterwards. Nothing downstream depends on it: the
    // bin is found by reading the flags the SERVER assigned (see `findBin`).
    let made: Awaited<ReturnType<ImapFlow['mailboxCreate']>> | undefined;
    try {
      made = await client.mailboxCreate(mailboxName);
    } catch (err) {
      const said = inTheServersWords(err);
      // But RFC 5530's two codes for a server that cannot, whatever the name.
      const itsOwn = !(said instanceof RemoteRefusal) || /\b(UNAVAILABLE|SERVERBUG)\b/.test(said.providerWords ?? '');
      throw itsOwn ? said : wouldNotMakeIt(said, [mailboxName]);
    }
    // ONLY THE ONE THAT WAS ASKED FOR IS TOLD. A server that is asked for `Trips/2024` makes `Trips` as well (RFC 3501 §6.3.3), and does not say so. That
    // it is there now and was not a moment ago is no proof that it was made for us: a mail program can have made it in between. So whoever starts
    // over is asked about that one (`placesOf`).
    if (made?.created === true && this.told) {
      // A mailbox that is made later under this name has another numbering (RFC 3501 §6.3.3). Where the server does not say it now, the name has to do.
      const madeAs = await client.status(mailboxName, { uidValidity: true }).then(numberingOf, () => undefined);
      await this.told({ ...asAPlace(mailboxName, separatorOf(existing, client)), ...(madeAs !== undefined ? { madeAs } : {}) });
    }
    return mailboxName;
  }

  tellWhatYouMake(tell: (made: PlaceMade) => Promise<void>): void {
    this.told = tell;
  }

  /**
   * Remove a mailbox while it is empty (`TargetPlaces`, workplan 0190). Never the inbox, nor one that the server marks as its bin, its sent mail or
   * the like.
   *
   * IMAP HAS NO WORD FOR "ONLY WHILE IT IS EMPTY": its DELETE takes along the letters that are in the mailbox (RFC 3501 §6.3.4). So it is asked right before,
   * on the same connection, and what comes in between those two commands goes with it. With `onlyLook` that is all that is done.
   *
   * ONLY THE ONE THAT WE MADE (2027-01-02). Its owner can throw it away and make another one of that name, and a whole account can be set up anew. Then the mailbox
   * has another numbering than was written down (`madeAs`), and it stays.
   */
  async removePlace(targetId: string, options?: Parameters<TargetPlaces['removePlace']>[1]): Promise<PlaceRemoval> {
    if (targetId.trim() === '') throw new Error('Refusing to remove this mailbox: the books hold no name for it. Nothing was changed.');
    const client = await this.live();
    const madeAs = options?.was?.madeAs;
    const found = await this.lookIntoMailbox(client, targetId, madeAs);
    if (found !== 'empty') return found;
    if (options?.onlyLook) return { removed: 'deleted' };
    try {
      if (!(await client.mailboxDelete(targetId))) throw new Error('The mail server did not answer the removal of a mailbox.');
    } catch (err) {
      if (!saysNoToThisOne(err)) throw inTheServersWords(err);
      // It said no. That can be for what came into it just now.
      const now = await this.lookIntoMailbox(client, targetId, madeAs);
      return now === 'empty' ? { stays: 'refused' } : now;
    } finally {
      this.mailboxKeys.delete(targetId);
      this.keepsKeywords.delete(targetId);
      this.numbering = undefined;
    }
    // A server keeps the subscription, and then a mail program goes on to show the folder. Making one subscribes to it, so this takes that back.
    await client.mailboxUnsubscribe(targetId);
    return { removed: 'deleted' };
  }

  /** What is in a mailbox now. Each that the server lists counts, also one that only holds others. */
  private async lookIntoMailbox(client: ImapFlow, path: string, madeAs: string | undefined): Promise<'empty' | Extract<PlaceRemoval, { readonly stays: string }>> {
    const listed = await client.list();
    if (!Array.isArray(listed)) throw new Error('The mail server did not list its mailboxes, so nothing was removed.');
    const its = listed.find((one) => one.path === path);
    if (its === undefined) return { stays: 'gone' };
    const flags = [...(its.flags ?? [])];
    const marked = flags.some((flag) => /^\\(?:all|archive|drafts|flagged|important|inbox|junk|sent|spam|trash|deleted)$/i.test(flag));
    if (path.toUpperCase() === 'INBOX' || marked) return { stays: 'the_accounts_own' };

    if (isSelectableFolder(its.flags)) {
      const said = await client.status(path, { messages: true, ...(madeAs !== undefined ? { uidValidity: true } : {}) });
      if (said === false || typeof said?.messages !== 'number') throw new Error('The mail server did not say how many messages a mailbox has, so it was not removed.');
      if (madeAs !== undefined && numberingOf(said) !== madeAs) return { stays: 'another_one' };
      if (said.messages > 0) return { stays: 'not_empty' };
    } else if (madeAs !== undefined) return { stays: 'another_one' };
    const separator = its.delimiter || '/';
    const below = listed.filter((one) => one.path.startsWith(`${path}${separator}`)).map((one) => one.path);
    if (below.length > 0) {
      // Those right in it, and where the server left one of those out of its list, the one that it does name.
      const inIt = below.filter((one) => !below.some((other) => one !== other && one.startsWith(`${other}${separator}`)));
      return { stays: 'not_empty', onlyPlaces: inIt };
    }
    return flags.some((flag) => flag.toLowerCase() === '\\haschildren') ? { stays: 'not_empty' } : 'empty';
  }

  /**
   * The mailbox that a folder's mail went to, and those that it lies in: where its copies are, or else each that `ensureMailbox` would take, and
   * the one by its name as it is. Once that is empty, mail for it goes to the server's own of its role, and it stands there still.
   */
  async placesOf(folder: { readonly path: string; readonly name?: string }, homes: ReadonlyArray<string> = []): Promise<ReadonlyArray<PlaceMade>> {
    const client = await this.live();
    const existing = await this.listMailboxes();
    const all = new Set((await client.list()).map(({ path }) => path));
    const asked = folder.path || (folder.name ?? '');
    const its = homes.filter((home) => all.has(home));
    if (its.length === 0 && asked !== '') its.push(...(await this.waysTo(asked, existing, { specialUse: 'normal', ...folder, name: folder.name ?? '' })), asked);
    const separator = separatorOf(existing, client);
    const places = new Map<string, PlaceMade>();
    for (const path of its) {
      const names = path.split(separator);
      for (let depth = 1; depth <= names.length; depth += 1) {
        const at = names.slice(0, depth).join(separator);
        if (all.has(at)) places.set(at, asAPlace(at, separator));
      }
    }
    return [...places.values()].sort((a, b) => a.depth - b.depth);
  }

  // ---------------------------------------------------------------------
  // Lookup
  // ---------------------------------------------------------------------

  /**
   * The UID of the message with this Message-ID, or undefined.
   *
   * **A failed lookup is NOT "not present".** `upsertEmail` reads `undefined`
   * as "append it", so swallowing a transient failure here writes a duplicate —
   * which breaks the one property the whole product rests on (hard rule 1), and
   * hard rule 9 forbids turning a failure into an empty result. Failing loudly
   * is safe and resumable: the pass aborts, the folder keeps its cursor, and
   * the next pass re-scans from the same point.
   *
   * **The mailbox is read once, not once per message** (workplan 0006 §AD).
   * This fetched the envelope of every message in the mailbox on every call,
   * and `upsertEmail` calls it for every message it writes, so a first copy of
   * n messages read n(n-1)/2 envelopes. It now reads the mailbox once per
   * connection into `mailboxKeys` and keeps that current (`lookUp`). The
   * answer is the one a complete scan would give: what was read is confirmed
   * by its UID before it is trusted, and whatever arrived since is read before
   * a key counts as absent.
   *
   * Never by `SEARCH HEADER Message-ID`, which would leave the looking to the
   * server: workplan 0032 saw Stalwart's search miss a message that was there,
   * and a miss here is a duplicate.
   */
  async findByNaturalKey(
    mailboxId: string,
    naturalKey: string,
    options?: { readonly othersWrite?: boolean; readonly sentAt?: number | undefined },
  ): Promise<string | undefined> {
    const client = await this.live();
    // Both sides stripped identically. `extractMessageIdFromRfc822` already
    // strips, but the caller is not always that function — a ledger row carries
    // whatever was recorded — so normalising here too costs nothing and removes
    // the way this silently answers "absent" for a message that IS there.
    const wanted = normaliseKey(naturalKey);

    let lock;
    try {
      lock = await client.getMailboxLock(mailboxId);
    } catch (err) {
      this.mailboxKeys.delete(mailboxId);
      throw lookupFailed(naturalKey, mailboxId, err);
    }

    try {
      await this.hearWhatCameIn(client, options?.othersWrite === true);
      return await this.lookUp(client, mailboxId, wanted, options?.sentAt);
    } catch (err) {
      // Nothing read before a failure is kept: the next lookup reads the
      // mailbox again from the start.
      this.mailboxKeys.delete(mailboxId);
      throw lookupFailed(naturalKey, mailboxId, err);
    } finally {
      lock.release();
    }
  }

  /**
   * WHAT OTHERS PUT IN THE MAILBOX SINCE IT WAS OPENED (0092 T38, 2027-01-01).
   *
   * A server tells a connection of new mail when it sees fit (RFC 3501 §7.3.1), and until it has, a FETCH of
   * everything newer leaves that mail out. Most tell at the end of a command, so the next one has it and this one has
   * not: what a second old account's pass put there a moment ago was not seen, and went in once more. NOOP is how a
   * client asks to be told (§6.1.2). Before every letter while somebody else of ours writes to this account, and now
   * and then while nobody does.
   */
  private async hearWhatCameIn(client: ImapFlow, othersWrite: boolean): Promise<void> {
    if (!othersWrite && Date.now() - this.heardAt < LOOK_AGAIN_AFTER_MS) return;
    this.heardAt = Date.now();
    await client.noop();
  }

  /**
   * The lowest UID in `mailbox` whose Message-ID is `wanted`, or undefined,
   * asked under the mailbox's lock. Of several with that id, one that was sent
   * when this one was (`sentAt`, 0092 T17). imapflow's lock is a queue, so no two of
   * these run at once on one connection.
   *
   * - **Not read yet on this connection, or its UIDVALIDITY changed**: the
   *   whole mailbox is read. Under another UIDVALIDITY every UID held names
   *   another message, so nothing held is kept.
   * - **A key the mailbox held**: confirmed by fetching those UIDs' own
   *   envelopes. A UID that is gone, or that carries another Message-ID, no
   *   longer counts for it; another client may have deleted the message since.
   * - **Otherwise**: the messages newer than the newest one read are read,
   *   and the key is looked up again. A message that arrived since has a
   *   higher UID than any read, because UIDs are given in strictly ascending
   *   order (RFC 9051 §2.3.1.1), and below that every message was read; so a
   *   key still absent is absent from the whole mailbox.
   */
  private async lookUp(client: ImapFlow, mailbox: string, wanted: string, sentAt: number | undefined): Promise<string | undefined> {
    const box = client.mailbox;
    if (!box || typeof box === 'boolean') throw new Error('No mailbox opened');
    const uidValidity = String(box.uidValidity);

    const known = this.mailboxKeys.get(mailbox);
    if (known === undefined || known.uidValidity !== uidValidity) {
      const keys: MailboxKeys = { uidValidity, uids: new Map(), readThrough: 0 };
      await readNewer(client, keys);
      this.mailboxKeys.set(mailbox, keys);
      // Read from the whole mailbox just now: nothing to confirm.
      return lowestUid(keys, wanted, sentAt);
    }

    if (lowestUid(known, wanted, sentAt) !== undefined) {
      await confirmHeld(client, known, wanted);
      const still = lowestUid(known, wanted, sentAt);
      if (still !== undefined) return still;
    }
    await readNewer(client, known);
    return lowestUid(known, wanted, sentAt);
  }

  /**
   * Keep `mailbox`'s keys current with a message this writer just appended,
   * by the UID the server reported for it (APPENDUID, RFC 4315), and only
   * that. Without APPENDUID, imapflow looks up the UID of the message at the
   * mailbox's last sequence number and leaves `uidValidity` unset; such a
   * UID is not filed, and the next read finds the message itself.
   */
  private noteAppended(mailbox: string, messageId: string, held: Held, uidValidity: bigint | undefined): void {
    const keys = this.mailboxKeys.get(mailbox);
    if (keys === undefined || uidValidity === undefined) return;
    if (String(uidValidity) !== keys.uidValidity) {
      // Appended under another UIDVALIDITY: the mailbox was made again.
      this.mailboxKeys.delete(mailbox);
      return;
    }
    file(keys, normaliseKey(messageId), held);
  }

  // ---------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------

  /**
   * In this message's own turn (0092 T38): two passes that write to this account
   * must not both look for it, hear that it is not there, and put it there.
   */
  async upsertEmail(
    mailboxId: string,
    raw: RawMessage,
    keywords: ReadonlyArray<MailKeyword>,
  ): Promise<UpsertResult> {
    const messageId = extractMessageIdFromRfc822(raw.rfc822);
    if (!messageId) {
      throw new Error('No Message-ID found in raw message');
    }
    return inTurn({ account: this.config.username.toLowerCase(), letter: messageId, writer: this.itsName }, ({ othersWrite }) =>
      this.upsertInItsTurn(mailboxId, raw, keywords, messageId, othersWrite),
    );
  }

  private async upsertInItsTurn(
    mailboxId: string,
    raw: RawMessage,
    keywords: ReadonlyArray<MailKeyword>,
    messageId: string,
    othersWrite: boolean,
  ): Promise<UpsertResult> {
    const client = await this.live();

    const sentAt = readSentAt(raw.rfc822);
    const existingUid = await this.findByNaturalKey(mailboxId, messageId, { othersWrite, sentAt });
    if (existingUid) {
      // Already on the target under our natural key: not written, ADOPTED.
      // Distinct from a ledger fast-path skip — see `UpsertResult.adopted`.
      return {
        targetId: existingUid,
        created: false,
        adopted: true,
        targetVersion: await this.uidValidityOf(mailboxId),
      };
    }

    const targetVersion = await this.uidValidityOf(mailboxId);

    // THE SOURCE'S OWN FLAGS, EMPTY OR NOT (workplan 0171 §5.3). This sent
    // `\Seen` whenever the list was empty, so a message unread at the source
    // with no other flag landed READ, while an unread flagged one landed
    // unread. The worry that default answered, a migration handing the owner
    // thousands of "new" messages on cutover day, is answered by the sources
    // now: every one reports read state (`MailItem.keywords`), so an empty
    // list is a message the person has not read at the source, and the
    // destination shows exactly as many unread as the source does. A source
    // that cannot tell lists `$seen` itself (`MailItem.readStateUnknown`), so
    // its messages land read, as every message did before.
    const flags = await this.flagsKeptIn(mailboxId, keywords);

    // And the message's own arrival time, as its INTERNALDATE: without it the
    // server records the moment of copying, which is what a mail app sorts
    // "received" by and what a webmail shows when the `Date:` line is missing
    // (`arrivalTimeOf`, which says where the time comes from). Undefined when
    // there is none to give, and then the server's clock, as before.
    let appended: Awaited<ReturnType<ImapFlow['append']>>;
    try {
      appended = await client.append(mailboxId, Buffer.from(raw.rfc822), flags, arrivalTimeOf(raw));
    } catch (err) {
      throw inTheServersWords(err);
    }

    if (!appended) {
      throw new Error(`APPEND of ${messageId} to ${mailboxId} was refused by the server.`);
    }

    // UIDPLUS gives the UID in the APPENDUID response, so no search is needed —
    // and this is the ONLY way to know for certain which message we just wrote.
    // `ImapDavMailTarget` had to search afterwards and fall back to a rescan.
    if (typeof appended.uid === 'number') {
      this.noteAppended(mailboxId, messageId, { uid: appended.uid, sentAt }, appended.uidValidity);
      return { targetId: String(appended.uid), created: true, targetVersion };
    }

    // No UIDPLUS: find it by its Message-ID, with a COMPLETE scan that throws
    // rather than guesses.
    //
    // The old writer once took "the highest UID in the mailbox" as the one just
    // appended. That is a guess — a concurrent delivery, or any message the
    // account already held with a higher UID, makes it the wrong message — and
    // the ledger row it produced pointed our natural key at somebody else's
    // mail. `removeItem` acts on that id, so the guess was one `apply` away
    // from deleting the wrong message.
    const rescanned = await this.findByNaturalKey(mailboxId, messageId, { sentAt });
    if (rescanned) {
      return { targetId: rescanned, created: true, targetVersion };
    }

    throw new Error(
      `Appended the message to ${mailboxId} but could not find it again by Message-ID ` +
        `${messageId}, so there is no id to record for it. Refusing to guess a UID: the ` +
        `recorded id is what a later removal would act on.`,
    );
  }

  /**
   * A mailbox's UIDVALIDITY, as a string, for the ledger's `targetVersion`.
   *
   * WHAT "the version of our copy" MEANS ON IMAP. Every other writer records an
   * ETag over the object's own bytes, but an IMAP message cannot be edited in
   * place at all — a client that "edits" one appends a new message and deletes
   * the old, producing a new UID. So the thing that can invalidate our handle is
   * not the message changing; it is the MAILBOX being recreated, which resets
   * UIDVALIDITY and re-issues every UID to a different message.
   *
   * imapflow types it as a bigint. The ledger stores decimal text, so this is a
   * representation change and not a value one — but a `42n` reaching the column
   * would compare unequal to the `42` written by the other writer, and every
   * removal would then refuse with a stale-handle error.
   */
  /**
   * The IMAP flags for `keywords` that `mailbox` keeps. The four system flags
   * always; a keyword (`$Forwarded`, `$Junk`, `$NotJunk`) only where the
   * mailbox's PERMANENTFLAGS name it or allow any (`\\*`), since a server may
   * refuse a whole APPEND or STORE over one keyword it does not keep. Where
   * the server sends no PERMANENTFLAGS, every flag is kept (RFC 3501 §7.1).
   */
  private async flagsKeptIn(mailbox: string, keywords: ReadonlyArray<MailKeyword>): Promise<string[]> {
    const flags = keywords.map((k) => KEYWORD_TO_FLAG[k]).filter((f): f is string => f !== undefined);
    if (flags.every(isSystemFlag)) return flags;
    const keeps = await this.keywordsKeptIn(mailbox);
    return flags.filter((flag) => isSystemFlag(flag) || keeps(flag));
  }

  /** Whether `mailbox` keeps a keyword, read from a read-write SELECT and remembered. */
  private async keywordsKeptIn(mailbox: string): Promise<(flag: string) => boolean> {
    const known = this.keepsKeywords.get(mailbox);
    if (known) return known;
    const client = await this.live();
    const lock = await client.getMailboxLock(mailbox);
    let keeps: (flag: string) => boolean;
    try {
      const box = client.mailbox;
      if (!box || typeof box === 'boolean') throw new Error('No mailbox opened');
      keeps = keptByPermanentFlags(box.permanentFlags);
    } finally {
      lock.release();
    }
    if (!keeps('$Forwarded')) {
      log.warn(
        `[imapflow-dav-target] folder ${inTheLog(mailbox)} keeps no keywords of its own (PERMANENTFLAGS), so ` +
          '$Forwarded, $Junk and $NotJunk are left off the messages written there; their read, ' +
          'flagged, draft and answered state is written as ever.',
      );
    }
    this.keepsKeywords.set(mailbox, keeps);
    return keeps;
  }

  private async uidValidityOf(mailbox: string): Promise<string> {
    const client = await this.live();
    const lock = await client.getMailboxLock(mailbox);
    try {
      const box = client.mailbox;
      if (!box || typeof box === 'boolean') throw new Error('No mailbox opened');
      return String(box.uidValidity);
    } finally {
      lock.release();
    }
  }

  // ---------------------------------------------------------------------
  // Reindex
  // ---------------------------------------------------------------------

  /**
   * Every message on the target, keyed by Message-ID (ADR-0020).
   *
   * Refuses at every point the old writer refuses, and for the same reason: a
   * partial reindex produces a ledger that LOOKS complete, so the next sync
   * re-appends everything it never enumerated — mass duplication produced by
   * the recovery meant to prevent it.
   */
  async *listEntries(mailboxId?: string): AsyncIterable<TargetEntry> {
    const client = await this.live();

    let mailboxNames: string[];
    if (mailboxId) {
      mailboxNames = [mailboxId];
    } else {
      try {
        mailboxNames = (await this.listMailboxes()).map((f) => f.path);
      } catch (err) {
        throw new Error(
          `Could not enumerate mailboxes for reindex; refusing to continue with a partial view ` +
            `because the rebuilt ledger would look complete while missing messages. ` +
            `Cause: ${message(err)}`,
          { cause: err },
        );
      }
      // An account with genuinely no mailboxes reported still has an INBOX.
      if (mailboxNames.length === 0) mailboxNames = ['INBOX'];
    }

    for (const boxName of mailboxNames) {
      let entries: TargetEntry[];
      try {
        entries = await this.entriesIn(client, boxName);
      } catch (err) {
        throw new Error(
          `Failed to list entries in mailbox ${boxName} during reindex; refusing to skip it ` +
            `because omitted messages would be re-created as duplicates on the next sync. ` +
            `Cause: ${message(err)}`,
          { cause: err },
        );
      }
      for (const entry of entries) yield entry;
    }
  }

  /** One mailbox's entries, collected under a lock so the iterator cannot hold it. */
  private async entriesIn(client: ImapFlow, boxName: string): Promise<TargetEntry[]> {
    const lock = await client.getMailboxLock(boxName);
    try {
      const entries: TargetEntry[] = [];
      // UID range, no `exists` short-circuit — see `readNewer` for why
      // both matter. Here the stale-`exists` bug reindexes an account as EMPTY,
      // which is worse than the lookup case: the rebuilt ledger looks complete
      // and the next sync re-appends every message in it.
      const listed = await client.fetchAll('1:*', { uid: true, envelope: true, size: true }, { uid: true });
      for (const msg of listed) {
        const found = msg.envelope?.messageId;
        if (typeof found !== 'string' || found === '') {
          // Keying by UID instead would produce a ledger row that can never
          // match the message's real Message-ID, so the next sync sees an
          // unknown item and re-appends it — a duplicate created by the
          // reindex. The natural key must be the real one or nothing.
          throw new Error(
            `No Message-ID header for UID ${msg.uid} in mailbox ${boxName} during reindex; ` +
              `refusing to key the entry by UID because the resulting ledger row would never ` +
              `match and the message would be duplicated.`,
          );
        }
        const sentAt = inSeconds(msg.envelope?.date);
        entries.push({
          // Stripped, matching what `upsertEmail` records — the two must agree
          // or a reindexed row never matches the message it describes.
          naturalKey: normaliseKey(found),
          targetId: String(msg.uid),
          mailboxId: boxName,
          // Free from the same fetch, and what lets verification report
          // `totalBytesTarget` as a measurement rather than null.
          ...(typeof msg.size === 'number' ? { sizeBytes: msg.size } : {}),
          ...(sentAt !== undefined ? { sentAt } : {}),
        });
      }
      return entries;
    } finally {
      lock.release();
    }
  }

  // ---------------------------------------------------------------------
  // Removal
  // ---------------------------------------------------------------------

  /**
   * The account's bin, by RFC 6154 FLAG rather than by name.
   *
   * Never by name. Stalwart and Exchange call it "Deleted Items", Gmail
   * "[Gmail]/Bin" or "[Gmail]/Trash" by locale, a Dutch account "Prullenbak". A
   * `/trash/i` match finds none of those, and the failure is silent: no bin
   * found means the message is expunged outright instead of binned, turning a
   * recoverable removal into an unrecoverable one.
   */
  private async findBin(): Promise<string | undefined> {
    const folders = await this.listMailboxes();
    return folders.find((f) => f.specialUse === 'trash')?.path;
  }

  /** Is `uid` still in `mailbox`? Asked under a lock, answered by UID search. */
  private async uidExists(mailbox: string, uid: number): Promise<boolean> {
    const client = await this.live();
    const lock = await client.getMailboxLock(mailbox);
    try {
      const found = await client.search({ uid: String(uid) }, { uid: true });
      // `search` answers `undefined` when no mailbox is selected and `false`
      // when the SEARCH came back empty-handed. NEITHER is "the message is
      // gone": reading either that way would let a removal report success
      // having checked nothing. Only an array of UIDs is an answer.
      //
      // imapflow 1.x declared this `number[] | false` while already returning
      // `undefined` for the unselected case, so the older `=== false` guard
      // let that one through to `undefined.includes` — a TypeError instead of
      // the sentence below. 2.x types it honestly; `Array.isArray` covers both.
      if (!Array.isArray(found)) {
        throw new Error(`UID search in ${mailbox} was refused, so presence could not be checked.`);
      }
      return found.includes(uid);
    } finally {
      lock.release();
    }
  }

  /**
   * Patch one copy's flags (workplan 0171 §5.3): `STORE +FLAGS` for what the
   * source set and `STORE -FLAGS` for what it took off, by UID, and nothing
   * else. Every other flag on the message stays as the person left it.
   *
   * The same handle rules as `removeItem`, for the same reason: a UID names a
   * message only within its mailbox and only under the UIDVALIDITY it was
   * written under. A row that recorded none is refused, and nothing is changed.
   *
   * OUT OF REACH (0092 T29): a message that is filed in another folder gets
   * another UID there, and a folder that is made again another UIDVALIDITY. Then
   * ours names nothing any more, and never will again. Nothing is changed, and
   * that is the answer, rather than a refusal that each pass would meet anew. So
   * it is for a folder that is not there, by this name.
   */
  async updateKeywords(
    mailboxId: string,
    targetId: string,
    change: KeywordChange,
    options?: { readonly expectedTargetVersion?: string },
  ): Promise<KeywordsPatched> {
    const uid = Number(targetId);
    if (!Number.isInteger(uid) || uid <= 0) {
      throw new Error(`Cannot change the flags of IMAP message "${targetId}": it is not a UID. Nothing was changed.`);
    }
    const expected = options?.expectedTargetVersion;
    if (expected === undefined) {
      throw new Error(
        `Cannot change the flags of UID ${uid} in ${mailboxId}: no UIDVALIDITY was recorded when it ` +
          'was written, so the UID cannot be trusted to name that message. Nothing was changed.',
      );
    }
    try {
      return await this.patchFlags(mailboxId, uid, change, expected);
    } catch (err) {
      if (isNoSuchMailbox(err)) return { outOfReach: true };
      throw err;
    }
  }

  private async patchFlags(mailboxId: string, uid: number, change: KeywordChange, uidValidity: string): Promise<KeywordsPatched> {
    const add = await this.flagsKeptIn(mailboxId, change.add);
    const remove = await this.flagsKeptIn(mailboxId, change.remove);
    if (add.length === 0 && remove.length === 0) return;

    const client = await this.live();
    const lock = await client.getMailboxLock(mailboxId);
    try {
      const box = client.mailbox;
      if (!box || typeof box === 'boolean') throw new Error('No mailbox opened');
      // Made again since: this UID would name another message there, and is not asked for.
      if (String(box.uidValidity) !== uidValidity) return { outOfReach: true };
      const found = await client.search({ uid: String(uid) }, { uid: true });
      if (!Array.isArray(found)) {
        throw new Error(`UID search in ${mailboxId} was refused, so the message's flags were not changed.`);
      }
      if (!found.includes(uid)) return { outOfReach: true };
      if (add.length > 0 && !(await client.messageFlagsAdd(String(uid), add, { uid: true }))) {
        throw new Error(`The server refused to set ${add.join(' ')} on UID ${uid} in ${mailboxId}.`);
      }
      if (remove.length > 0 && !(await client.messageFlagsRemove(String(uid), remove, { uid: true }))) {
        throw new Error(`The server refused to take ${remove.join(' ')} off UID ${uid} in ${mailboxId}.`);
      }
    } finally {
      lock.release();
    }
  }

  /**
   * When these copies were sent, each by its own `Date:` line (`TargetWriter.sentAtOfCopies`, 0092 T17). Undefined where its number
   * names nothing there any more, or another message: its owner filed it elsewhere, or the mailbox was made anew.
   *
   * A row from before alpha.57 does not say in which mailbox its copy is. That one is looked for in each mailbox with the numbering that
   * the row does say, and is the message there with its number and its Message-ID.
   */
  async sentAtOfCopies(copies: ReadonlyArray<CopyThere>): Promise<ReadonlyArray<number | undefined>> {
    const byMailbox = new Map<string, CopyThere[]>();
    const isIn = (mailboxId: string, copy: CopyThere): void => void byMailbox.set(mailboxId, [...(byMailbox.get(mailboxId) ?? []), copy]);
    for (const copy of copies) {
      if (copy.mailboxId !== undefined) isIn(copy.mailboxId, copy);
      else if (copy.naturalKey !== undefined && copy.expectedTargetVersion !== undefined) {
        for (const mailboxId of (await this.mailboxesByNumbering()).get(copy.expectedTargetVersion) ?? []) isIn(mailboxId, copy);
      }
    }
    const sent = new Map<CopyThere, number | undefined>();
    for (const [mailboxId, its] of byMailbox) {
      const client = await this.live();
      let lock;
      try {
        lock = await client.getMailboxLock(mailboxId);
      } catch (err) {
        // Gone, not for this account to look into, or it does not open any more: then nobody can say it, and no other mailbox waits for that.
        if (isNoSuchMailbox(err) || saysNoToThisOne(err)) continue;
        throw inTheServersWords(err);
      }
      try {
        const box = client.mailbox;
        if (!box || typeof box === 'boolean') throw new Error('No mailbox opened');
        const numbered = its.filter(({ expectedTargetVersion }) => expectedTargetVersion === String(box.uidValidity));
        for (let from = 0; from < numbered.length; from += ASKED_AT_ONCE) {
          const some = numbered.slice(from, from + ASKED_AT_ONCE);
          const found = await client.fetchAll(some.map(({ targetId }) => targetId).join(','), { uid: true, envelope: true }, { uid: true });
          const says = new Map(found.map((msg) => [String(msg.uid), msg.envelope]));
          for (const copy of some) {
            const envelope = says.get(copy.targetId);
            if (envelope === undefined) continue;
            if (copy.mailboxId === undefined && normaliseKey(envelope.messageId ?? '') !== normaliseKey(copy.naturalKey!)) continue;
            const sentAt = inSeconds(envelope.date);
            // Two scans with one number, in two mailboxes that are numbered alike: nobody can say which of them it is.
            sent.set(copy, sent.has(copy) && sent.get(copy) !== sentAt ? undefined : sentAt);
          }
        }
      } catch (err) {
        if (!saysNoToThisOne(err)) throw inTheServersWords(err);
      } finally {
        lock.release();
      }
    }
    return copies.map((copy) => sent.get(copy));
  }

  /** The mailboxes by their UIDVALIDITY, asked once: several made in one second can have the same. */
  private async mailboxesByNumbering(): Promise<ReadonlyMap<string, ReadonlyArray<string>>> {
    if (this.numbering === undefined) {
      const numbering = new Map<string, string[]>();
      for (const { path, status } of await (await this.live()).list({ statusQuery: { uidValidity: true } })) {
        if (status?.uidValidity === undefined) continue;
        const its = String(status.uidValidity);
        numbering.set(its, [...(numbering.get(its) ?? []), path]);
      }
      this.numbering = numbering;
    }
    return this.numbering;
  }

  /**
   * Remove the copy of one message the owner deleted on the source (ADR-0024).
   *
   * THE ONE DESTRUCTIVE PATH here, reached only through `applyDeletion`'s seven
   * gates and one explicit owner decision at a time. Every guard from
   * `ImapDavMailTarget` is reproduced, because an IMAP UID is a far weaker
   * handle than the JMAP id or DAV href the other writers remove by:
   *
   * - It is **mailbox-scoped**, so `collection` is required. Absent is refused,
   *   not guessed — guessing INBOX would remove message number N from the inbox
   *   because number N in some other folder was deleted on the source.
   * - It is **only valid under one UIDVALIDITY**. If the mailbox was recreated
   *   since we wrote, every UID we hold names a different message. A row that
   *   recorded none is refused, `unversioned` (workplan 0149 T3).
   *
   * NOR IS THAT NUMBERING A NAME (workplan 0190, 2027-01-02). Many servers begin it at one in every mailbox of every account, and others take the second
   * in which the mailbox was made. So after an account was set up anew, or another one signs in under the same connection, the same UID under
   * the same UIDVALIDITY can be somebody else's letter. Where the caller knows the Message-ID, the message has to have it, and its date.
   *
   * And a UID that is no longer in its mailbox was removed or moved, and
   * nothing here says which. So it counts as removed only when the caller says
   * so (`goneCounts`, 2026-12-24): when an earlier try sent this very removal.
   *
   * ONE MESSAGE, AND NEVER ANOTHER WITH IT. A server that has neither MOVE nor UIDPLUS cannot take out one alone, and then the answer is that
   * (`othersWouldGo`), to a look as well as to a removal.
   *
   * A DRAFT ONLY WHILE IT STILL IS ONE (workplan 0190, 2027-01-02): one that we marked as a draft and that has lost the mark is a letter that its owner
   * finished. That it lies in its folder of drafts its number says: in any other it would have another one.
   */
  async removeItem(
    targetId: string,
    options?: {
      readonly expectedTargetVersion?: string;
      readonly collection?: string;
      readonly writtenIn?: string;
      readonly goneCounts?: boolean;
      readonly naturalKey?: string;
      readonly sentAt?: number;
      readonly ofADraft?: 'marked' | 'unmarked';
      readonly onlyLook?: boolean;
    },
  ): Promise<RemovalResult> {
    const client = await this.live();
    const onlyLook = options?.onlyLook === true;

    // The mailbox the copy was written to, as written down with it. For a row that
    // says none, the same resolution `ensureMailbox` made, so `Archive` opens the
    // server's own archive folder.
    const mailbox = options?.writtenIn ?? (options?.collection ? await this.mailboxFor(options.collection) : undefined);
    if (!mailbox) {
      throw new Error(
        `Cannot remove IMAP message ${targetId}: no mailbox was supplied. An IMAP UID only ` +
          `identifies a message within one mailbox, so without it there is nothing safe to act ` +
          `on — removing the same UID from a guessed mailbox would delete a different message. ` +
          `Remove this item in the target system yourself, then choose \`keep\`.`,
      );
    }

    const uid = Number(targetId);
    if (!Number.isInteger(uid) || uid <= 0) {
      throw new Error(
        `Cannot remove IMAP message: "${targetId}" is not a UID. Nothing was changed.`,
      );
    }

    // NO UIDVALIDITY RECORDED, NO REMOVAL (workplan 0149 T3, the owner's D1).
    // This compared only when one was recorded, and removed without one. But
    // a UID alone cannot be trusted to name the message we wrote: every write
    // records the mailbox's UIDVALIDITY, so a row without it cannot say
    // whether the mailbox was recreated since.
    const expected = options?.expectedTargetVersion;
    if (expected === undefined) return { unversioned: true };

    let uidValidity: string;
    try {
      uidValidity = await this.uidValidityOf(mailbox);
    } catch (err) {
      // No mailbox by that name: its owner renamed it or threw it away. That is an answer, and it is the one of a message that was moved.
      if (onlyLook && isNoSuchMailbox(err)) return {};
      throw err;
    }
    if (expected !== uidValidity) {
      // A whole mailbox of them can be like this, and whoever counts them is told what it is, and not that the server gives no answer.
      if (onlyLook) return { unversioned: true };
      // Thrown rather than reported as `conflicted`: `conflicted` tells the
      // operator "somebody edited your copy", a specific and here FALSE
      // explanation. This is a stale handle, and saying so is the only honest
      // answer (hard rule 9).
      throw new Error(
        `Refusing to remove UID ${uid} from ${mailbox}: the mailbox reports UIDVALIDITY ` +
          `${uidValidity} but this item was written under ${expected}. The mailbox has been ` +
          `recreated since, so every UID now names a different message and this one cannot be ` +
          `identified. Nothing was changed. Remove the item in the target system yourself, then ` +
          `choose \`keep\`.`,
      );
    }

    const bin = await this.findBin();

    if (!(await this.uidExists(mailbox, uid))) {
      // Gone, and by our own hand: as the removal below would have left it.
      if (options?.goneCounts === true) return { kind: bin && bin !== mailbox ? 'binned' : 'deleted', ...(onlyLook ? { gone: true as const } : {}) };
      // Already gone — somebody removed it by hand in the new system. Reported
      // as "no removal" rather than claimed as a success: the ledger row then
      // still says the item is on the target, which §20 surfaces as
      // `missingOnTarget`. Loud and correctable beats a tombstone recorded for
      // something this never touched.
      if (onlyLook) return {};
      log.warn(
        `[imapflow-dav-target] UID ${uid} is no longer in folder ${inTheLog(mailbox)}; nothing to remove. ` +
          `Verification will report the item as missing on the target until reconciled.`,
      );
      return {};
    }

    if (options?.naturalKey !== undefined || options?.ofADraft === 'marked') {
      const now = await this.messageAt(mailbox, uid, options.ofADraft === 'marked');
      if (options.naturalKey !== undefined && (normaliseKey(now.messageId) !== normaliseKey(options.naturalKey) || sentAtAnotherMoment(now.sentAt, options.sentAt))) {
        log.warn(`[imapflow-dav-target] UID ${uid} in folder ${inTheLog(mailbox)} is another message than the books have under that number, so nothing was removed.`);
        return {};
      }
      if (options.ofADraft === 'marked' && !now.isADraft) return { noDraftAnyMore: true };
    }

    // **THE CAPABILITY CHECK IS HERE, NOT DELEGATED**, and this is the single
    // most important line in the file. imapflow's `messageDelete` computes
    // `byUid = options.uid && hasCapability(connection, 'UIDPLUS')` and falls
    // back to a BARE EXPUNGE when the capability is missing — which removes
    // every message in the mailbox that anyone has flagged `\Deleted`,
    // including ones another client flagged and has not committed. That is data
    // nobody in this product ever looked at, and hard rule 2 forbids touching
    // it. Passing `{uid: true}` and trusting it would be a silent widening of
    // the one destructive operation this product has. And its `messageMove`
    // ends in that same call where the server has no MOVE (2027-01-02).
    const toTheBin = bin !== undefined && bin !== mailbox;
    if (!knows(client, 'UIDPLUS') && !(toTheBin && knows(client, 'MOVE'))) {
      if (!onlyLook) {
        log.warn(
          `[imapflow-dav-target] UID ${uid} in folder ${inTheLog(mailbox)} stays: this server has no ${toTheBin ? 'MOVE and no ' : ''}UIDPLUS, ` +
            'so to take it out would take out every message there that anyone has flagged \\Deleted. Nothing was changed.',
        );
      }
      return { othersWouldGo: true };
    }

    if (toTheBin) {
      if (onlyLook) return { kind: 'binned' };
      const lock = await client.getMailboxLock(mailbox);
      try {
        const moved = await client.messageMove(String(uid), bin, { uid: true });
        // imapflow reports a refused MOVE by RETURN VALUE, not by throwing.
        if (!moved) {
          throw new Error(`The server refused to move UID ${uid} from ${mailbox} to ${bin}.`);
        }
      } finally {
        lock.release();
      }
      await this.verifyGone(mailbox, uid, `move to ${bin}`);
      return { kind: 'binned' };
    }

    // No bin, or the copy is already in it — expunge, by its number alone (above).
    if (onlyLook) return { kind: 'deleted' };
    const lock = await client.getMailboxLock(mailbox);
    try {
      const deleted = await client.messageDelete(String(uid), { uid: true });
      // Same reason as the move: imapflow's expunge catches its own error, logs
      // a warning and returns false. Ignoring that records a removal the server
      // refused.
      if (!deleted) {
        throw new Error(`The server refused to expunge UID ${uid} from ${mailbox}.`);
      }
    } finally {
      lock.release();
    }
    await this.verifyGone(mailbox, uid, 'expunge');
    return { kind: 'deleted' };
  }

  /** Which message has this number: its Message-ID, when it was sent, and whether it is marked as a draft where that matters. */
  private async messageAt(mailbox: string, uid: number, isOfADraft: boolean): Promise<{ readonly messageId: string; readonly sentAt: number | undefined; readonly isADraft: boolean }> {
    const client = await this.live();
    const lock = await client.getMailboxLock(mailbox);
    try {
      const [now] = await client.fetchAll(String(uid), { uid: true, envelope: true, ...(isOfADraft ? { flags: true } : {}) }, { uid: true });
      if (now?.envelope === undefined || (isOfADraft && now.flags === undefined)) {
        throw new Error(`The mail server did not say which message UID ${uid} in ${mailbox} is, so it was not removed.`);
      }
      const isADraft = [...(now.flags ?? [])].some((flag) => flag.toLowerCase() === '\\draft');
      return { messageId: now.envelope.messageId ?? '', sentAt: inSeconds(now.envelope.date), isADraft };
    } finally {
      lock.release();
    }
  }

  /**
   * Confirm the message really left the mailbox.
   *
   * A read-back, because a server can accept a MOVE or an EXPUNGE, answer OK,
   * and leave the message where it was. Without this the ledger records a
   * tombstone for a copy still sitting on the target, and nothing ever looks
   * again — the row says the item was removed, so verification does not expect
   * it either. Silent, permanent, and exactly the class of bug this codebase
   * pays for read-backs to avoid.
   */
  private async verifyGone(mailbox: string, uid: number, what: string): Promise<void> {
    if (await this.uidExists(mailbox, uid)) {
      throw new Error(
        `The ${what} of UID ${uid} in ${mailbox} was accepted but the message is still there. ` +
          `Refusing to record it as removed.`,
      );
    }
  }

  // ---------------------------------------------------------------------
  // Verification
  // ---------------------------------------------------------------------

  /**
   * Hash a sampled message as it is stored on the target (§20 checksum leg).
   *
   * `source` is the message as appended, so hashing it with the same
   * `contentHash` the sync path used on the source is like-for-like. Called for
   * sampled items only.
   *
   * Returns undefined when the body cannot be read — the sample is then counted
   * as unavailable, never as a mismatch. Absence of evidence is not evidence of
   * corruption.
   */
  async contentHashFor(entry: TargetEntry): Promise<string | undefined> {
    const uid = Number(entry.targetId);
    if (!Number.isInteger(uid)) {
      log.warn(
        `[imapflow] ${entry.targetId} is not a UID, so its content could not be sampled; ` +
          'counted as unavailable, not as a mismatch',
      );
      return undefined;
    }

    let client: ImapFlow;
    try {
      client = await this.live();
    } catch {
      return undefined;
    }

    let lock;
    try {
      lock = await client.getMailboxLock(entry.mailboxId);
    } catch (err) {
      log.warn(
        `[imapflow] could not open folder ${inTheLog(entry.mailboxId)} to sample UID ${uid}: ` +
          loggableWords(aboutThese(err, [entry.mailboxId])),
      );
      return undefined;
    }

    try {
      const msg = await client.fetchOne(String(uid), { source: true }, { uid: true });
      if (!msg || !msg.source || msg.source.length === 0) {
        // Unavailable, not empty content: hashing zero bytes would produce a
        // real-looking hash of nothing.
        log.warn(`[imapflow] UID ${uid} returned no body; its content could not be sampled`);
        return undefined;
      }
      return contentHash(new Uint8Array(msg.source));
    } catch (err) {
      // The RESULT is honest either way — counted as unavailable rather than as
      // a mismatch — but an operator asking "why does the check say not
      // measured?" needs something to read.
      log.warn(
        `[imapflow] could not sample UID ${uid} in folder ${inTheLog(entry.mailboxId)}: ` +
          loggableWords(aboutThese(err, [entry.mailboxId])),
      );
      return undefined;
    } finally {
      lock.release();
    }
  }
}

/**
 * A Message-ID reduced to the form both sides of a comparison use.
 *
 * Brackets stripped and trimmed, matching `extractMessageIdFromRfc822`. Both
 * sides of every comparison in this file go through it, because a message that
 * IS on the target reading as absent gets APPENDED — a duplicate, and a
 * successful write nobody notices.
 */
function normaliseKey(value: string): string {
  return value.replace(/[<>]/g, '').trim();
}

/**
 * A server that answered, and not with what was asked for, of this mailbox. Not one that is busy, by its own word (RFC 5530): that one is
 * asked again by the next pass. Any other can go on saying it until somebody mends the mailbox, and no mail is to wait for that.
 */
function saysNoToThisOne(err: unknown): boolean {
  const { responseStatus, serverResponseCode } = err as { responseStatus?: unknown; serverResponseCode?: unknown };
  return (responseStatus === 'NO' || responseStatus === 'BAD') && serverResponseCode !== 'UNAVAILABLE' && serverResponseCode !== 'INUSE';
}

/** Of how many copies one request asks when they were sent (`sentAtOfCopies`): their numbers stand in the line of the command. */
const ASKED_AT_ONCE = 200;

/** One message of a mailbox under a Message-ID. */
interface Held {
  readonly uid: number;
  /** When it was sent, by the date in its envelope: which one it is, where several have one Message-ID (0092 T17). */
  readonly sentAt: number | undefined;
}

/**
 * One mailbox's messages by Message-ID, as `findByNaturalKey` has read them
 * (workplan 0006 §AD): the whole mailbox once, then only what is newer.
 *
 * What it costs to keep: a Message-ID and a UID for each message in the
 * mailboxes this writer looked up in, where each lookup before held the
 * envelopes of a whole mailbox at once, subject and addresses included.
 */
interface MailboxKeys {
  /** The UIDVALIDITY the UIDs were read under. Under another, they name other messages. */
  readonly uidValidity: string;
  /** Message-ID, normalised, to every UID that carries it, lowest first, and when each was sent. */
  readonly uids: Map<string, Held[]>;
  /**
   * Every message up to this UID has been read. One that arrives later gets a
   * higher UID (RFC 9051 §2.3.1.1), so `readThrough + 1:*` is all not yet read.
   */
  readThrough: number;
}

/**
 * Read every message newer than the newest one read into `keys`: the whole
 * mailbox when nothing has been read yet.
 *
 * A **UID** range (`{ uid: true }`), not a sequence range, and there is no
 * `mailbox.exists === 0` short-circuit in front of it. Both details are the
 * same bug, caught by the parity harness on its first real run:
 * `client.mailbox.exists` is a SNAPSHOT taken when the mailbox was SELECTed,
 * and imapflow's `getMailboxLock` does not re-SELECT one that is already open
 * — so after `upsertEmail` appended into a mailbox first locked while empty,
 * `exists` was still 0 and the lookup returned `undefined` for messages that
 * were right there. That is the exact shape hard rule 9 forbids: a stale
 * optimisation answering "not present", which `upsertEmail` turns into a
 * duplicate APPEND.
 *
 * A UID range is also the reason the guard is not needed at all: RFC 3501 says
 * a UID FETCH matching nothing returns no data rather than an error, unlike a
 * sequence FETCH with an out-of-range number — which is what the guard was
 * there to avoid in the first place. And `*` is the highest UID in the
 * mailbox (RFC 9051 §9), so `n:*` with `n` past it still answers the newest
 * message: it is filed again, which changes nothing.
 */
async function readNewer(client: ImapFlow, keys: MailboxKeys): Promise<void> {
  const messages = await client.fetchAll(`${keys.readThrough + 1}:*`, { uid: true, envelope: true }, { uid: true });
  for (const msg of messages) {
    const found = msg.envelope?.messageId;
    if (typeof found === 'string') file(keys, normaliseKey(found), { uid: msg.uid, sentAt: inSeconds(msg.envelope?.date) });
    if (msg.uid > keys.readThrough) keys.readThrough = msg.uid;
  }
}

/**
 * Read the UIDs that `keys` holds for `wanted` once more, by their own envelopes. One that is gone, or carries
 * another Message-ID, is taken off `wanted`.
 */
async function confirmHeld(client: ImapFlow, keys: MailboxKeys, wanted: string): Promise<void> {
  const held = keys.uids.get(wanted) ?? [];
  if (held.length === 0) return;
  const messages = await client.fetchAll(held.map(({ uid }) => uid).join(','), { uid: true, envelope: true }, { uid: true });
  const carry = new Set(
    messages.filter((msg) => typeof msg.envelope?.messageId === 'string' && normaliseKey(msg.envelope.messageId) === wanted).map((msg) => msg.uid),
  );
  const still = held.filter(({ uid }) => carry.has(uid));
  if (still.length > 0) keys.uids.set(wanted, still);
  else keys.uids.delete(wanted);
}

/** The lowest UID `keys` holds for `wanted`, of one that was sent at that moment, as the ledger records it, or undefined. */
function lowestUid(keys: MailboxKeys, wanted: string, sentAt: number | undefined): string | undefined {
  const one = keys.uids.get(wanted)?.find((held) => !sentAtAnotherMoment(held.sentAt, sentAt));
  return one === undefined ? undefined : String(one.uid);
}

/** File a UID among those that carry `key`, once, lowest first. */
function file(keys: MailboxKeys, key: string, one: Held): void {
  const held = keys.uids.get(key);
  if (held === undefined) {
    keys.uids.set(key, [one]);
  } else if (!held.some(({ uid }) => uid === one.uid)) {
    held.push(one);
    held.sort((a, b) => a.uid - b.uid);
  }
}

/** A lookup that could not finish, said as one, never as "not present". */
function lookupFailed(naturalKey: string, mailboxId: string, err: unknown): Error {
  return new Error(
    `Lookup failed for Message-ID ${naturalKey} in mailbox ${mailboxId}; refusing to treat ` +
      `this as "not present" because that would append a duplicate. Cause: ${message(err)}`,
    { cause: err },
  );
}

/**
 * A sign-in or a write the server answered NO or BAD, in the server's words.
 *
 * imapflow throws `Command failed` for every one of them and keeps the words
 * beside it (`imapRefusalDetail`, which the reading side has always asked).
 * This writer passed the two words on until 2026-12-23, so a mailbox with no
 * room left was filed `unknown`. Anything else comes back as it was thrown.
 */
function inTheServersWords(err: unknown): unknown {
  const parts = imapRefusalParts(err);
  if (parts.providerWords === undefined) return err;
  return new RemoteRefusal(`The IMAP server refused: ${parts.providerWords}`, parts, { cause: err });
}

/**
 * Whether this server can do it, by the rule that imapflow itself goes by (its `hasCapability`): it says so, or it speaks IMAP4rev2, which has both of
 * these in it (RFC 9051, Appendix E). By another rule than the library's, this would say of a server what the library then does not do.
 */
const knows = ({ capabilities, enabled }: ImapFlow, what: 'MOVE' | 'UIDPLUS'): boolean =>
  capabilities.has(what) || enabled?.has('IMAP4REV2') || (capabilities.has('IMAP4rev2') && !capabilities.has('IMAP4rev1'));

/** What this server puts between a mailbox and the one it is in. */
const separatorOf = (listed: ReadonlyArray<ListedMailbox>, client: ImapFlow): string =>
  listed.find(({ separator }) => separator !== undefined)?.separator ?? (client.namespace?.delimiter || '/');

/** The numbering that a mailbox has by now, as a server says it when it is asked. */
const numberingOf = (said: false | { readonly uidValidity?: bigint | number }): string | undefined =>
  said === false || said?.uidValidity === undefined ? undefined : String(said.uidValidity);

const asAPlace = (path: string, separator: string): PlaceMade => {
  const names = path.split(separator);
  return { targetId: path, name: names.at(-1) ?? path, depth: names.length - 1 };
};

/** An unknown thrown value as text, without losing a non-Error. */
function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Whether a mailbox keeps a keyword, by its PERMANENTFLAGS (RFC 3501 §7.1):
 * named, or any (`\\*`). Sent none at all, every flag is kept.
 */
function keptByPermanentFlags(permanentFlags: ReadonlySet<string> | undefined): (flag: string) => boolean {
  if (permanentFlags === undefined) return () => true;
  const named = new Set([...permanentFlags].map((f) => f.toLowerCase()));
  if (named.has('\\*')) return () => true;
  return (flag) => named.has(flag.toLowerCase());
}
