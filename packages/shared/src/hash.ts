// Copyright 2026 The Ownpace authors (Apache-2.0)
import { createHash } from 'node:crypto';
import { calendarFingerprint, contactFingerprint } from './dav-canonical.ts';
import { MAIL_FINGERPRINT_VERSION } from './fingerprint-scheme.ts';
import type { MailItem } from './mail.ts';
import type { CalendarEvent } from './calendar.ts';
import type { Contact } from './contact.ts';
import type { FileItem, RawFileItem } from './file.ts';
import type { FileBody } from './file-body.ts';
import { withoutEither } from './runs-at-the-ends.ts';

/**
 * Normalize an RFC 5322 Message-ID for use as a stable natural key:
 * trim surrounding whitespace and strip a single surrounding pair of angle brackets.
 * (Message-IDs are case-sensitive per spec, so casing is preserved.)
 */
export function normalizeMessageId(messageId: string): string {
  return messageId
    .trim()
    .replace(/^<(.*)>$/, '$1')
    .trim();
}

/**
 * Natural-key hash: the idempotency anchor recorded as
 * UNIQUE(tenant_id, mapping_id, natural_key_hash) in the ledger.
 */
export function naturalKeyHash(messageId: string): string {
  return sha256Hex(`mid:${normalizeMessageId(messageId)}`);
}

export function naturalKeyForItem(item: MailItem): string {
  return naturalKeyHash(item.messageId);
}

/**
 * The key of an email whose Message-ID another one has as well, sent at another moment (0092 T17, 2027-01-01). The first of
 * them keeps the key of the Message-ID alone, which every email had until then. Each of the others has its date in it.
 */
export function letterKeyHash(messageId: string, sentAt: number): string {
  return sha256Hex(`mid:${normalizeMessageId(messageId)}\nsent:${sentAt}`);
}

/**
 * The key of an item's copy in a FURTHER folder (0092 T13, 2026-12-31): made of the item's
 * own key and the folder's path, as the source writes it. A message in *Inbox* and in
 * *Sent* has one Message-ID, and the first folder's row has that key. The second folder's
 * row is found by this one.
 */
export function placeKeyHash(itemKeyHash: string, collection: string): string {
  return sha256Hex(`place:${itemKeyHash}:${collection}`);
}

/**
 * The key that the row of a removed file goes on under, once another file has its name (0058 T26, 2027-01-01): made of the key that it had
 * under that name and the number that its provider gave it. So the name is free, and the file is known when it comes back. So does the row
 * of a file that its owner chose to migrate without (0058 T28).
 */
export function removedFileKeyHash(itemKeyHash: string, number: string): string {
  return sha256Hex(`removed:${itemKeyHash}:${number}`);
}

/**
 * Calendar natural key hash from UID.
 * Calendar UIDs are case-insensitive per RFC 5545, so we normalize to lowercase.
 */
export function calendarNaturalKeyHash(uid: string): string {
  return sha256Hex(`cal:${uid.toLowerCase()}`);
}

/**
 * The natural key for a calendar event, series and exceptions alike.
 *
 * A recurring series and each of its modified occurrences share a UID (RFC
 * 5545), so the UID alone does not identify one of them. RECURRENCE-ID is
 * what tells them apart, and it is part of the key for exactly that reason.
 *
 * Unchanged for an ordinary event: no RECURRENCE-ID means the key is the UID,
 * exactly as before, so nothing already migrated is re-keyed.
 */
export function naturalKeyForCalendar(event: CalendarEvent): string {
  return calendarNaturalKeyHash(
    event.recurrenceId ? `${event.uid}|${event.recurrenceId}` : event.uid,
  );
}

/**
 * Task natural key hash from UID — its OWN prefix, not the calendar one
 * (workplan 0113).
 *
 * A VTODO and a VEVENT can carry the same UID. RFC 5545 says a UID identifies
 * one calendar component, so a single collection holding both under one UID is
 * malformed — but two collections on one account may each hold one, and that
 * is ordinary. Under `cal:` they would hash to the same key, and the ledger's
 * uniqueness is `(tenant, mapping, item_type, natural_key_hash)` where
 * `item_type` is a legacy column nothing writes: the two rows would collide,
 * and whichever arrived second would be adopted as "already migrated" and
 * never copied.
 *
 * That is #597's shape again — a key that does not identify what it names —
 * and the fifth domain is the moment to give tasks their own space rather than
 * inherit a collision. Nothing is re-keyed by this: no task has ever been
 * written under the task DOMAIN, because the domain did not exist. A task
 * carried under `calendar` from a mixed collection keeps its `cal:` row and
 * its history, which is what it should do.
 */
export function taskNaturalKeyHash(uid: string): string {
  return sha256Hex(`todo:${uid.toLowerCase()}`);
}

/**
 * The natural key for a task, with RECURRENCE-ID for the same reason a
 * calendar event has one: RFC 5545 lets a VTODO recur, and an exception shares
 * the series' UID.
 */
export function naturalKeyForTask(task: CalendarEvent): string {
  return taskNaturalKeyHash(
    task.recurrenceId ? `${task.uid}|${task.recurrenceId}` : task.uid,
  );
}

/**
 * Contact natural key hash from UID.
 * vCard UIDs are case-sensitive, so we preserve the original casing.
 */
export function contactNaturalKeyHash(uid: string): string {
  return sha256Hex(`card:${uid}`);
}

export function naturalKeyForContact(contact: Contact): string {
  return contactNaturalKeyHash(contact.uid);
}

/**
 * File natural key hash from path.
 *
 * CORRECTED 2026-08-05: this said "we normalize to handle case-insensitive
 * filesystems". **It does not, and never did** — it hashes the string it is
 * given, verbatim. The claim mattered because it describes the natural key: a
 * reader building a second producer of these paths (0031 T3's JMAP
 * parent-chain reconstruction is the first) would fold case to match a
 * normalisation that is not there, and every capitalised or accented path
 * would then key differently per transport — silently, because a mismatched
 * key is a re-copy and a re-copy is a successful write.
 *
 * The path handed in must already be in the ONE agreed shape: root-relative,
 * percent-decoded, no leading or trailing slash, no case folding, no Unicode
 * normalisation — whatever `webdav-source.ts`'s `toRelativePath` produces. See
 * `jmap-file-path.ts` for the second producer and the test that pins them
 * together.
 */
export function fileNaturalKeyHash(path: string): string {
  return sha256Hex(`file:${path}`);
}

export function naturalKeyForFile(file: FileItem): string {
  return fileNaturalKeyHash(file.path);
}

/**
 * What a failure is recorded under while its item has no key (2026-12-23): the
 * source's own reference for it, `INBOX:42` or an href.
 *
 * Not a natural key, and nothing is ever copied under it: a reference can
 * change while the item does not (a mailbox renumbered), which is why no item
 * is keyed by one (hard rule 1). It names a FAILURE, so that one can be tried
 * again, counted, and put to its owner like any other. Closed once the item is
 * read and has its own key (`Ledger.supersedeFormerNames`).
 *
 * The domain is in it because the ledger's keys are unique per migration, not
 * per data type, and two of them can use the same reference.
 */
export function keylessItemHash(domain: string, sourceRef: string): string {
  return sha256Hex(`keyless:${domain}:${sourceRef}`);
}

// ===================== The same key, in plain text =====================
//
// Every hash above is `sha256Hex('<prefix>:<something>')`, and that
// `<something>` is the item's own identifier: a Message-ID, a UID, a file
// path. The hash is the ledger's key and is all any ACTION needs (§17). The
// plain text is what a PERSON needs, and it has two kinds of consumer: the
// confirmed list and its CSV export — the document somebody reconciles
// against the account they are about to empty, whose `confirmed-list.ts`
// argues that exception at length — and the owner's three decision queues,
// which read a FILE's name, its last segment, from it (`nameOnRow`, below),
// beside the folder each of their rows already carries.
//
// Two things about these that look like mistakes and are not:
//
// **A calendar event and a task produce the same text.** Their hashes differ
// (`cal:` against `todo:`, so a VTODO and a VEVENT sharing a UID cannot
// collide), but their identifier is the same UID, and the row's `domain`
// column is what tells a reader which one they are looking at. Inventing a
// `todo:` prefix for the screen would show somebody a string their calendar
// server has never heard of.
//
// **The text is NOT always the exact string that was hashed.** A calendar UID
// is case-insensitive (RFC 5545) so the hash lowercases it; the text keeps the
// case the server gave, because that is what the person will search their old
// account for. `hash.unit.test.ts` pins the relationship rather than the
// equality: normalising the text the way its own hash function does reproduces
// the hash, for every domain.

/** The Message-ID, angle brackets and surrounding space removed. */
export function naturalKeyTextForItem(item: MailItem): string {
  return normalizeMessageId(item.messageId);
}

/**
 * The UID — with RECURRENCE-ID appended for a modified occurrence, exactly as
 * `naturalKeyForCalendar` keys it, because otherwise every exception in a
 * series would show the same identifier and the list could not tell them apart.
 */
export function naturalKeyTextForCalendar(event: CalendarEvent): string {
  return event.recurrenceId ? `${event.uid}|${event.recurrenceId}` : event.uid;
}

/** The UID, by the same rule a calendar event follows. See the note above. */
export function naturalKeyTextForTask(task: CalendarEvent): string {
  return task.recurrenceId ? `${task.uid}|${task.recurrenceId}` : task.uid;
}

/** The vCard UID, case preserved — `contactNaturalKeyHash` preserves it too. */
export function naturalKeyTextForContact(contact: Contact): string {
  return contact.uid;
}

/** The root-relative path, in the one agreed shape `fileNaturalKeyHash` demands. */
export function naturalKeyTextForFile(file: FileItem): string {
  return file.path;
}

/**
 * THE NAME A PERSON CALLS IT (the owner, 2026-09-17: *"Why not show calander
 * item names and contact names?"*).
 *
 * ## The identifier is not a name
 *
 * `naturalKeyTextFor*` above solved half the problem: the confirmed list can
 * say WHICH item a row is, in the source's own vocabulary. For a file that is a
 * path and for mail a Message-ID, both of which a person can search their old
 * account for. For a calendar event and a contact it is a UID, and a UID is not
 * something anybody has ever seen.
 *
 * The cost was not theoretical. Two of the owner's contacts failed against a
 * live Nextcloud, and every surface that could have told him which two printed
 * `926caf98adce563`. His answer was *"I can not find these contacts, or atleast
 * i do no know how"* — which is the correct answer, because there was nothing
 * to find them by.
 *
 * ## Beside the key, never instead of it
 *
 * The key stays exactly as it is. A name is not unique, is not stable, and is
 * not what anything looks a row up by; two people called Jan Jansen are two
 * rows and must stay two rows. This is a LABEL, and the row it labels is still
 * identified by its hash.
 *
 * ## Which domains, and why not the other two
 *
 * Calendar, tasks and contacts: each has a name the person wrote, sitting on
 * the parsed item already (`CalendarEvent.summary`, `Contact.name`), so this is
 * field selection and not a second parse of the body.
 *
 * FILES have nothing to add: their key IS the path, which is the name. A second
 * copy of it on the same row would be noise.
 *
 * MAIL is not here, and that is a gap rather than a decision: the human label
 * is the Subject, `MailItem` does not carry one, and it lives in the RFC 822
 * bytes behind RFC 2047 encoded-words and header folding. Decoding that
 * correctly is its own piece of work with its own way to be wrong, and half of
 * it — a mojibake subject on the one document somebody empties their account on
 * — is worse than the Message-ID it would replace.
 *
 * ## Whatever the source says, including its placeholder
 *
 * `CalendarEvent.summary` and `Contact.name` are required, and a source with no
 * SUMMARY or no FN fills them with its own placeholder. That placeholder is
 * stored too. It is what every other screen in the product already calls that
 * item, and a row that disagreed with the rest of the product about what an
 * item is called would be a worse problem than the one this solves.
 */

/**
 * How much of a name is kept. Long enough for a real event title, short enough
 * that a pathological one cannot make a ledger row expensive to read: this
 * column is selected by the confirmed list for every row on the page.
 */
export const DISPLAY_NAME_LIMIT = 200;

/**
 * One name, bounded and on one line, or `undefined` when there is nothing to
 * say.
 *
 * Whitespace is collapsed rather than preserved: a summary can arrive carrying
 * the newline of a folded line the source un-folded badly, and a name that
 * breaks a table row is a name that makes the table harder to read than the UID
 * it replaced. `undefined` rather than `''` so a caller with nothing to say
 * leaves the column alone, the same rule `naturalKey` follows.
 */
export function boundDisplayName(name: string | undefined): string | undefined {
  if (name === undefined) return undefined;
  const flat = name.replace(/\s+/gu, ' ').trim();
  if (flat === '') return undefined;
  // `Array.from` rather than `slice`: cutting a string at a code UNIT can split
  // a surrogate pair and leave half a character, and an emoji in a calendar
  // title is ordinary.
  const points = Array.from(flat);
  if (points.length <= DISPLAY_NAME_LIMIT) return flat;
  return `${points.slice(0, DISPLAY_NAME_LIMIT).join('')}\u2026`;
}

/**
 * READING A LABEL MUST NEVER THROW, which is why all three of these take an
 * item that may be absent.
 *
 * `RawCalendarEvent.item` and `RawContact.item` are declared non-optional, and
 * the DAV target writers do not need them: a writer takes its UID from the
 * BODY, so a caller handing it bytes and nothing else has always been served.
 * Twenty-four tests in `packages/engines` do exactly that.
 *
 * The first version of these read `event.summary` directly, and those callers
 * stopped being served — a write path crashing on the way to fetching a LABEL.
 * A name is the least important thing on the row and it must not be able to
 * fail somebody's migration; if there is no item to name, there is no name, and
 * the screen falls back to the identifier exactly as it does for a file.
 */

/** The event's SUMMARY — what the person typed in their calendar. */
export function displayNameForCalendar(event: CalendarEvent | undefined): string | undefined {
  return boundDisplayName(event?.summary);
}

/** The task's SUMMARY, by the same rule a calendar event follows. */
export function displayNameForTask(task: CalendarEvent | undefined): string | undefined {
  return boundDisplayName(task?.summary);
}

/** The card's FN — the person's full name as their address book holds it. */
export function displayNameForContact(contact: Contact | undefined): string | undefined {
  return boundDisplayName(contact?.name);
}

/**
 * WHAT A QUEUE ROW CALLS ITS ITEM, read from what the ledger row already holds.
 *
 * Found 2026-11-19 on a Moves row that read *Files / renamed* beside a hash,
 * with nothing on it to say which file. Failures had learned this on 2026-09-17 and
 * 2026-09-23; Moves and Deletions had not, so the two queues that ask about
 * removing a copy named nothing a person could recognise.
 *
 * - The stored name first (`display_name`, migration 0050): an event's or a
 *   task's SUMMARY, a contact's FN, a message's Subject as the pass decoded it
 *   from the bytes it copied (`displayNameForMessage`).
 * - A FILE stores none, because its key is its name: the root-relative path
 *   the pass records beside the hash (`natural_key`). Its last segment is the
 *   name a person gave it, and the row's folder is already its `collection`.
 * - Nothing else. A Message-ID or a UID is an identifier, not a name.
 *
 * READ, NEVER STORED: no column is written for this, so a name reaches a screen
 * only from a row that already held it, and goes when the row goes. Absent on a
 * file row written before 2026-09-12 (its key is `''`), on an event or a contact
 * written before 2026-09-17, and on a message copied before its Subject was
 * read; a screen then shows what it showed before. Shared by `PgLedger` and the
 * in-memory ledger, so the two cannot name an item differently.
 */
export function nameOnRow(row: {
  readonly domain: string;
  readonly displayName?: string | null | undefined;
  readonly naturalKey?: string | null | undefined;
}): string | undefined {
  if (row.displayName) return row.displayName;
  if (row.domain !== 'file' || !row.naturalKey) return undefined;
  return boundDisplayName(row.naturalKey.split('/').filter(Boolean).pop());
}

/** A folder's name as a server reads it to which capitals, and how an accent is written, are no difference. */
const withoutCapitals = (folder: string): string => folder.normalize('NFC').toLowerCase();

/**
 * IN WHICH FOLDER A FILE'S COPY STANDS, read from what its row holds (0058 T31, 2027-01-02).
 *
 * A copy stands where the file's path says, and a row's `collection` is that folder by the name that the folder itself has.
 * For nearly every file the two are one. But Dropbox can show a folder in a file's path with other capitals than its own,
 * and until 2026-12-31 we copied by what it shows (0055 T4). A new account that keeps the two apart then has both folders,
 * and a list that names the collection says one place twice. So where nothing but capitals differs, or how an accent is
 * written, the path says it. Anything else stays the collection, as before.
 */
export function folderOnRow(row: { readonly domain: string; readonly collection: string; readonly naturalKey?: string | null | undefined }): string {
  if (row.domain !== 'file' || !row.naturalKey) return row.collection;
  const folder = row.naturalKey.slice(0, Math.max(0, row.naturalKey.lastIndexOf('/')));
  const bare = withoutEither(row.collection, '/');
  return folder !== bare && withoutCapitals(folder) === withoutCapitals(bare) ? folder : row.collection;
}

/**
 * Content hash over the raw RFC822 bytes, carried in the ledger to detect that an
 * already-migrated message changed. Bytes are hashed verbatim (no header
 * normalization) so byte-level fidelity is detectable. See ADR-0019 (to be written)
 * if/when normalization rules are formalized.
 *
 * BUT FOR A LETTER THAT A SERVER MAY REWRITE BY ITSELF (workplan 0092 T11,
 * 2026-12-31): one with a line feed or a carriage return on its own, or with a zero
 * byte. IMAP has no sign for the last in a text, and every line there ends in both.
 * A real Dovecot makes them CRLF and 0x80, whoever puts the letter there, and the
 * check called the copy different; one such letter in a sample of ten held up a
 * finish. Its hash is taken over the letter as a server may keep it, and carries a
 * tag of its own. So a server that keeps the bytes agrees, and one that rewrote them
 * all is not measured, which is not the same as different (`sameFingerprintVersion`).
 */
export function contentHash(rfc822: Uint8Array): string {
  const bytes = Buffer.from(rfc822.buffer, rfc822.byteOffset, rfc822.byteLength);
  const sha256 = (of: Uint8Array): string => createHash('sha256').update(of).digest('hex');
  if (!aServerMayRewrite(bytes)) return sha256(bytes);
  const kept = bytes.toString('latin1').replace(/\r\n|\r|\n/g, '\r\n').split('\0').join('\x80');
  return `${MAIL_FINGERPRINT_VERSION}:${sha256(Buffer.from(kept, 'latin1'))}`;
}

const [LF, CR] = [10, 13];

function aServerMayRewrite(letter: Buffer): boolean {
  if (letter.includes(0)) return true;
  for (let at = letter.indexOf(LF); at >= 0; at = letter.indexOf(LF, at + 1)) if (letter[at - 1] !== CR) return true;
  for (let at = letter.indexOf(CR); at >= 0; at = letter.indexOf(CR, at + 1)) if (letter[at + 1] !== LF) return true;
  return false;
}

/**
 * Content hash for calendar events (iCalendar data).
 *
 * A CANONICAL fingerprint, not a hash of the bytes. CalDAV servers re-serialize
 * what they store — refolding lines, reordering properties, adding their own
 * PRODID/VERSION/X- properties — so a byte hash computed on the source can
 * never equal one computed back off the target. That is why `contentHashFor`
 * was withdrawn for this domain (#143) and why §20's content leg stopped
 * running for it entirely. See dav-canonical.ts for what is compared, what a
 * match does and does not claim, and why timing properties are excluded.
 *
 * Nothing reads `item.content_hash` to make a decision — deduplication is by
 * `natural_key_hash` — so changing what it contains does not affect the sync.
 * Fingerprints are version-tagged so a row written by an older build is
 * reported as unmeasured rather than as corruption.
 */
export function calendarContentHash(icalendar: string): string {
  return calendarFingerprint(icalendar);
}

/**
 * Content hash for contacts (vCard data). Canonical fingerprint — see
 * `calendarContentHash`.
 */
export function contactContentHash(vcard: string): string {
  return contactFingerprint(vcard);
}

/**
 * Content hash for file content.
 */
export function fileContentHash(content: Uint8Array): string {
  return createHash('sha256').update(content).digest('hex');
}

/**
 * The same hash, over bytes nobody is holding.
 *
 * `fileContentHash` takes the whole file, which is fine when the whole file is
 * already in memory and is the reason it could not be otherwise: hashing was
 * one of the three places a large file had to be buffered (see `FileBody`).
 * This one folds chunk by chunk, so a 40 GB file costs one chunk of memory
 * and the same 64 hex characters at the end.
 *
 * It hashes AS THE BYTES PASS rather than in a read of its own: a second read
 * would double the transfer, and on a metered source (0090's daily ceiling)
 * would double what the customer is charged against their own limit. So it is
 * a TRANSFORM — hand it the stream going to the target, write what comes out,
 * then ask for the digest.
 *
 *   const hasher = streamingFileContentHash();
 *   await upload(source.pipeThrough(hasher.through));
 *   const hash = hasher.digest();
 *
 * `digest()` before the stream has finished is a lie about a file nobody has
 * read to the end, so it refuses rather than answering a hash of a prefix —
 * which would compare equal to nothing and unequal to everything, silently.
 */
export interface StreamingContentHash {
  /** Pipe the bytes through this; it changes nothing and counts everything. */
  readonly through: TransformStream<Uint8Array, Uint8Array>;
  /** The hex digest. Throws until the stream has been read to its end. */
  digest(): string;
  /** Bytes seen so far — the truth about what actually crossed. */
  bytesSeen(): number;
}

export function streamingFileContentHash(): StreamingContentHash {
  const hash = createHash('sha256');
  let seen = 0;
  let done = false;
  let digested: string | undefined;
  const through = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      hash.update(chunk);
      seen += chunk.byteLength;
      controller.enqueue(chunk);
    },
    flush() {
      done = true;
    },
  });
  return {
    through,
    digest(): string {
      if (!done) {
        throw new Error(
          'refusing to hash a file that has not been read to the end — a digest over a prefix ' +
            'compares equal to nothing and unequal to everything, and would be recorded as if ' +
            'it were the file',
        );
      }
      digested ??= hash.digest('hex');
      return digested;
    },
    bytesSeen: () => seen,
  };
}

function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/** The same body, hashed on its way through: with a fresh hasher each time that it is opened, which is once for each try. */
export function hashedOnTheWay(body: FileBody, fresh: () => StreamingContentHash): FileBody {
  return {
    sizeBytes: body.sizeBytes,
    open: async () => (await body.open()).pipeThrough(fresh().through),
  };
}

/** The fingerprint of a file that is not written, and so passes by nobody: read through, and never held. */
export async function hashOfFile(raw: Pick<RawFileItem, 'content' | 'body'>): Promise<string> {
  if (!raw.body) return fileContentHash(raw.content ?? new Uint8Array(0));
  const hasher = streamingFileContentHash();
  await (await raw.body.open()).pipeThrough(hasher.through).pipeTo(new WritableStream<Uint8Array>({ write() {} }));
  return hasher.digest();
}
