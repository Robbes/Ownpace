// Copyright 2026 The Ownpace authors (Apache-2.0)
/** RFC 6154 special-use mailbox roles we care about (plus 'normal' for everything else). */
export type SpecialUse = 'inbox' | 'sent' | 'drafts' | 'archive' | 'junk' | 'trash' | 'normal';

/**
 * The keywords a message carries across (workplan 0171 §5.3): the four IMAP
 * system flags (`\Seen`, `\Flagged`, `\Draft`, `\Answered`) and three
 * keywords passed through as they are (`$Forwarded`, `$Junk`, `$NotJunk`).
 * Nothing else: no other keyword, no category, no importance.
 *
 * The names are JMAP's (RFC 8621 §4.1.1), lower case.
 */
export type MailKeyword = '$seen' | '$flagged' | '$draft' | '$answered' | '$forwarded' | '$junk' | '$notjunk';

export interface MailFolder {
  /** Stable source path/name, e.g. "INBOX" or "INBOX/Projects". */
  readonly path: string;
  /** Human label (usually the last path segment) if known. */
  readonly name?: string;
  /**
   * Where the folder stands in the old account: the names of the folders it lies
   * in, from the top down, and its own (0092 T7, 2026-12-31). Set by a source whose
   * server separates them with something else than the `/` of our paths, or puts
   * every folder under a prefix: `INBOX.Werk.2024` stands at `Werk`, `2024`.
   *
   * BESIDE `path`, which stays as the server wrote it. The ledger and the cursors
   * know the folder by that, and another spelling would read as every message in it
   * moved. A destination makes the folder at its place, unless an earlier pass made
   * it by its path.
   */
  readonly place?: ReadonlyArray<string>;
  /**
   * The role of the folder at the top of the account that this one lies in, at any
   * depth: *2019* in the account's own *Archief* (0092 T10, 2026-12-31). A destination
   * makes it in ITS folder with that role, where the mail of the one around it goes, or
   * the tree would stand in two places. Left out for a folder at the top.
   */
  readonly underRole?: Exclude<SpecialUse, 'normal'>;
  /** Detected special-use role (RFC 6154); 'normal' if none. */
  readonly specialUse: SpecialUse;
  /**
   * The Trash or Spam folder this one lies in, at any depth: a folder deleted
   * in Outlook goes into Deleted Items as a folder, with its mail and no role
   * of its own (2026-12-23). Left out with the one it lies in
   * (`mailFolderLeftOut`). Set by the source, which knows the tree; a path
   * says it only to who knows the delimiter.
   */
  readonly insideOf?: 'trash' | 'junk';
  /**
   * The server's RAW LIST attributes, verbatim, when the connector has them.
   *
   * `specialUse` maps the six roles the product acts on and folds everything
   * else to 'normal' — which erases attributes that are not roles but VIEWS.
   * Gmail advertises `\All` (All Mail), `\Flagged` (Starred) and `\Important`
   * on folders that re-present other folders' messages; a consumer that needs
   * to recognise those (gmail-source-factory, workplan 0044) must see the
   * attribute itself, because by name the folders are localised ("Alle
   * berichten") and by role they are indistinguishable from a real folder.
   * Optional: fakes and non-IMAP sources simply omit it.
   */
  readonly listAttributes?: ReadonlyArray<string>;
  /**
   * This folder holds every message the mailbox has, again: Gmail's All Mail
   * (`\\All`). Listed LAST, so the sync copies from it only what no other
   * folder carried (label-less archived mail), and never reads a message it
   * lists as moved. Set by `GmailFolderView` and by nothing else.
   */
  readonly catchAll?: true;
}

export interface MailAddress {
  readonly email: string;
  readonly name?: string;
}

/**
 * Normalized mail item flowing through the engine.
 * `messageId` is the idempotency anchor (the natural key); the RFC822 bytes are
 * fetched lazily via `sourceRef` by the source connector.
 */
export interface MailItem {
  /** RFC 5322 Message-ID, including angle brackets as received. The natural key. */
  readonly messageId: string;
  /** Folder this item belongs to (source-side). */
  readonly folder: MailFolder;
  /**
   * Keywords/flags set on the message, as the source reports them NOW.
   *
   * Every mail source reports read state, so an empty list means unread, not
   * unknown (workplan 0171 §5.3): the IMAP sources fetch `FLAGS` with every
   * message they list, Gmail's over IMAP included, and Graph selects `isRead`
   * in every listing. A source that cannot tell for a message says so with
   * `readStateUnknown`, and lists `$seen` for it.
   */
  readonly keywords: ReadonlyArray<MailKeyword>;
  /**
   * The source could not say whether this message was read: its keywords are
   * a guess, `$seen` among them, so it lands read as every message did before
   * 0171, and nothing is compared for it afterwards (its keywords are no
   * version of anything). No source sets it today unless a server leaves the
   * field out: Graph's `isRead`, absent from a listed message.
   */
  readonly readStateUnknown?: true;
  /**
   * Its owner deleted it, and the server has not taken it away yet (IMAP `\\Deleted`, RFC 3501 §2.3.2). It goes at the next EXPUNGE, which any
   * mail program can send. It is copied as it always was. But it is no proof that the old account still has this message (workplan 0190, 2027-01-02).
   */
  readonly deleted?: true;
  /** Original delivery/receipt time (IMAP INTERNALDATE), ISO 8601. */
  readonly receivedAt: string;
  /**
   * When it was sent, by its own `Date:` line, in seconds since 1970 (`sent-at.ts`). With the Message-ID it says which email this
   * is, where several have the same one (0092 T17). Absent where the listing does not say it, or the line says no date.
   */
  readonly sentAt?: number;
  /**
   * When it was last written to, ISO 8601, from a server that keeps a draft one message through
   * every save (Microsoft, whose `receivedAt` is then the moment it was begun). Elsewhere each save
   * is a new message, and `receivedAt` says it. Read of a draft only (`wasJustWrittenTo`).
   */
  readonly changedAt?: string;
  /** Size in bytes, if known. */
  readonly size?: number;
  /** Opaque source handle the connector uses to fetch raw bytes (e.g. "INBOX:42"). */
  readonly sourceRef: string;
  /**
   * The Subject as the LISTING read it, decoded (RFC 2047), when the source
   * lists it: the IMAP source takes it from the envelope it already fetches
   * for every message. Absent where a listing carries none: Graph's delta
   * asks for the subject only for a caller that picks by titles
   * (`ListOptions.titles`), and then carries one on every item.
   *
   * Read by a test migration's marker and by nothing else (`MarkedOnly`,
   * workplan 0162 §2 (a)): whether a message is in scope is decided before
   * any body is fetched. The name a screen shows is still read from the bytes
   * the pass copied (`displayNameForMessage`), so nothing here reaches the
   * ledger.
   */
  readonly subject?: string;
}

/** RFC822 bytes plus the item they belong to. */
export interface RawMessage {
  readonly item: MailItem;
  readonly rfc822: Uint8Array;
}
