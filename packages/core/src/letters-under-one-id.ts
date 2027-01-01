// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * SEVERAL EMAILS UNDER ONE MESSAGE-ID (0092 T17, 2027-01-01).
 *
 * A Message-ID is meant to be one email's own, and mostly it is. But a scanner or a printer can give every scan the same one, and
 * the ledger had one row for a Message-ID. So of three scans in *Inbox* the first arrived. The others were counted as copied
 * already, and nobody was told.
 *
 * WHICH EMAIL IT IS, its Message-ID and its date say together (`sent-at.ts`). The first one that was copied keeps the key of the
 * Message-ID alone, as every email has it. One that was sent at another moment has a key with that moment in it
 * (`letterKeyHash`). From there on each of them is an email like any other. It is copied, filed, marked, thrown away and asked
 * about by itself, and nothing else in a pass knows that it shares its id.
 *
 * So there is one thing to remember: of which ids there are several, and when the one was sent that has the key of the id alone.
 * It is kept with the cursors. A pass finds it out where a folder shows two of them, or where an email meets the row of one
 * that was sent at another moment.
 *
 * NOTHING ELSE TELLS THEM APART. Two builds before this one went by the number that a letter has in its folder, by when it came in, and
 * by what it says, and each of those changes for one and the same email: a server numbers a folder again, a mail program gives
 * what it files a new date of arrival, Exchange writes the same email in other bytes. What is in the email itself does not.
 *
 * AS IT ALWAYS WAS: an email that says no date, a draft, whose date is that of its last save, and two versions of one email with one
 * date, as a mail to oneself is, or one that came by itself and through a mailing list.
 */
import {
  contentHash,
  isUsableMessageId,
  letterKeyHash,
  MESSAGE_IDS_OF_SEVERAL_KEY,
  naturalKeyHash,
  placeKeyHash,
  sameFingerprintVersion,
  readSentAt,
  type CursorStore,
  type Ledger,
  type LedgerRecord,
  type MailItem,
  type MappingId,
  type TenantId,
} from '@openmig/shared';
import { hasACopy } from './further-places.ts';

/**
 * A folder of what is still being written, where its server gives it no role: each save there is another message under the one id,
 * with another date. By its name too, which is the safe side: then it is as it always was. Templates are saved the same way.
 */
export function isCalledDrafts(path: string): boolean {
  const name = path.split(/[/.\\]/).pop()!.trim().toLowerCase();
  return NAMES_OF_DRAFTS.has(name);
}
const NAMES_OF_DRAFTS: ReadonlySet<string> = new Set([
  ...['drafts', 'draft', 'concepten', 'entwürfe', 'brouillons', 'borradores', 'bozze', 'rascunhos', 'utkast', 'kladder', 'luonnokset'],
  ...['templates', 'template', 'sjablonen', 'vorlagen', 'modèles', 'plantillas', 'modelli', 'modelos', 'mallar', 'maler', 'skabeloner', 'mallit'],
]);

/**
 * OF HOW MANY COPIES OF AN EARLIER RELEASE ONE PASS ASKS WHEN THEY WERE SENT, for each of the two reasons to doubt one (`#isInDoubt`).
 * Their rows do not say it. To ask takes one look at the header of the copy, and then the row says it. Where a pass meets
 * more of them, their server numbered its folders again, or gave all its mail a new date of arrival. Then that says nothing.
 */
const COPIES_ASKED_IN_A_PASS = 300;

/** What the class needs of a pass. */
export interface LettersOfAPass {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly ledger: Ledger;
  readonly cursors?: CursorStore;
  /** Whether a folder holds what is still being written, by the role that its server gives it. */
  readonly isOfDrafts: (path: string) => boolean;
  /** When the email was sent that a row's copy is of, by the copy. Undefined where the new account does not say it. */
  readonly askTheCopy?: (row: LedgerRecord) => Promise<number | undefined>;
  /** The email as the old account has it. */
  readonly read: (item: MailItem) => Promise<Uint8Array>;
}

/** An id that several emails have. */
interface Shared {
  readonly messageId: string;
  /** When the one was sent that has the key of the id alone. Null where nobody knows, and then every other email has a key of its own. */
  readonly first: number | null;
  /** Whether the rows were put right since (`#putRight`). */
  readonly rowsAreRight: boolean;
}

export class LettersUnderOneId {
  readonly #of: LettersOfAPass;
  readonly #shared = new Map<string, Shared>();
  readonly #asked = { cameInLater: 0, standsElsewhere: 0 };
  /** What is written down, one after the other: the last one has them all. */
  #kept: Promise<void> = Promise.resolve();

  private constructor(of: LettersOfAPass) {
    this.#of = of;
  }

  static async of(pass: LettersOfAPass): Promise<LettersUnderOneId> {
    const letters = new LettersUnderOneId(pass);
    const kept = (await pass.cursors?.get(pass.tenantId, pass.mappingId, MESSAGE_IDS_OF_SEVERAL_KEY))?.value;
    for (const shared of kept === undefined ? [] : (JSON.parse(kept) as Shared[])) letters.#shared.set(naturalKeyHash(shared.messageId), shared);
    // A pass that was cut off between the two.
    for (const shared of [...letters.#shared.values()]) if (!shared.rowsAreRight) await letters.#putRight(shared);
    return letters;
  }

  /** The key of an email: that of its Message-ID, or one of its own where that is another one's. */
  keyOf(messageId: string, sentAt: number | undefined): string {
    const key = naturalKeyHash(messageId);
    const shared = this.#shared.get(key);
    return shared !== undefined && sentAt !== undefined && sentAt !== shared.first ? letterKeyHash(messageId, sentAt) : key;
  }

  /** When an email was sent, or undefined where that says nothing of which one it is: among drafts, where each save has another. */
  sentAt(item: MailItem): number | undefined {
    return this.#isOfDrafts(item.folder.path) ? undefined : item.sentAt;
  }

  /** What a listing saw of a folder and did not hand over, by its keys (`alsoHere`). */
  keysIn(folder: string, messageIds: ReadonlyArray<string>, sentAt: ReadonlyArray<number | undefined> = []): string[] {
    const isOfDrafts = this.#isOfDrafts(folder);
    return messageIds.flatMap((id, n) => (isUsableMessageId(id) ? [this.keyOf(id, isOfDrafts ? undefined : sentAt[n])] : []));
  }

  #isOfDrafts(path: string): boolean {
    return this.#of.isOfDrafts(path) || isCalledDrafts(path);
  }

  /** Looks at what a folder's listing handed over for two that have one Message-ID and were sent at different moments. Before any of them is asked for its key. */
  async lookAt(items: ReadonlyArray<MailItem>): Promise<void> {
    const first = new Map<string, number>();
    const several = new Set<string>();
    for (const item of items) {
      const sentAt = this.sentAt(item);
      if (sentAt === undefined || !isUsableMessageId(item.messageId)) continue;
      const before = first.get(item.messageId);
      if (before === undefined) first.set(item.messageId, sentAt);
      else if (before !== sentAt) several.add(item.messageId);
    }
    for (const messageId of several) {
      const key = naturalKeyHash(messageId);
      if (this.#shared.has(key)) continue;
      const { tenantId, mappingId, ledger } = this.#of;
      const row = await ledger.find(tenantId, mappingId, 'email', key);
      const ofTheRow = row && (row.sentAt ?? (await this.#ask(row)));
      // Nobody can say which of them that row is of. Then it is the one with its number, or else the first.
      const itsNumber = row && items.find((item) => item.messageId === messageId && item.sourceRef === row.sourceRef);
      await this.#areSeveral(messageId, ofTheRow ?? (itsNumber && this.sentAt(itsNumber)) ?? first.get(messageId)!);
    }
  }

  /**
   * Whether the row of this email's key is of another one. Then `keyOf` gives this one a key of its own from here on.
   *
   * A row that says when its email was sent, tells it at once. One of an earlier release does not. Mostly its email is where
   * it was, with the number that it had, and nobody asks. Where something else is so, its copy is asked. And an email is not
   * called another one on the word of the new account alone: then it is read, and its own line is held against that of the copy.
   */
  async isOfAnother(row: LedgerRecord, item: MailItem, startedOver: boolean): Promise<boolean> {
    const sentAt = this.sentAt(item);
    if (sentAt === undefined || sentAt === row.sentAt || this.#isOfDrafts(row.collection ?? '')) return false;
    let first: number | null | undefined = row.sentAt;
    if (first === undefined) {
      first = await this.#whoseIsIt(row, item, sentAt, startedOver);
      if (first !== undefined && first !== null) await this.#putDown(row.naturalKeyHash, first);
      if (first === undefined || first === sentAt) return false;
    }
    await this.#areSeveral(item.messageId, first);
    const { tenantId, mappingId, ledger } = this.#of;
    // An earlier release gave its one row the number of the last one that it saw.
    if (row.sourceRef === item.sourceRef) await ledger.recordSourceRef?.(tenantId, mappingId, 'email', row.naturalKeyHash, null);
    return true;
  }

  /**
   * When the email was sent that a row of an earlier release is of: this one's moment where it is this one's. Undefined where there is
   * nothing to doubt, or nobody can tell, and null where it is another one's and nobody knows when that was sent: its
   * owner had the copy removed, say, and from then on every other scan stayed away with it.
   */
  async #whoseIsIt(row: LedgerRecord, item: MailItem, sentAt: number, startedOver: boolean): Promise<number | null | undefined> {
    const doubt = this.#isInDoubt(row, item, startedOver);
    if (doubt === undefined || this.#asked[doubt] >= COPIES_ASKED_IN_A_PASS) return undefined;
    this.#asked[doubt] += 1;
    const says = await this.#ask(row);
    if (says === sentAt) return sentAt;
    if (says === undefined && doubt !== 'cameInLater') return undefined;
    const bytes = await this.#of.read(item);
    if (says !== undefined) return says === readSentAt(bytes) ? sentAt : says;
    const fingerprint = contentHash(bytes);
    if (!sameFingerprintVersion(fingerprint, row.contentHash)) return undefined;
    return fingerprint === row.contentHash ? sentAt : null;
  }

  /** What there is to doubt whether a row of an earlier release is of this email: it came in after the copy was made, or is not where the row has it. */
  #isInDoubt(row: LedgerRecord, item: MailItem, startedOver: boolean): keyof LettersUnderOneId['asked'] | undefined {
    if ((!hasACopy(row) && row.status !== 'tombstoned') || row.contentHash === '') return undefined;
    // The clocks of two servers can differ by some minutes.
    if (Date.parse(item.receivedAt) > Date.parse(row.createdAt) + 10 * 60_000) return 'cameInLater';
    return row.collection === item.folder.path && (startedOver || row.sourceRef === item.sourceRef) ? undefined : 'standsElsewhere';
  }

  /** How many copies were asked when they were sent, for each reason. */
  get asked(): { readonly cameInLater: number; readonly standsElsewhere: number } {
    return this.#asked;
  }

  /** Of what lies in the bin, the keys: each is that of the very email that was thrown away. */
  async keysOfTheBin(items: ReadonlyArray<MailItem>): Promise<string[]> {
    const { tenantId, mappingId, ledger } = this.#of;
    const keyed = items.filter((item) => isUsableMessageId(item.messageId)).map((item) => ({ item, key: this.keyOf(item.messageId, this.sentAt(item)) }));
    const rows = (await ledger.findMany?.(tenantId, mappingId, 'email', keyed.map(({ key }) => key))) ?? new Map<string, LedgerRecord>();
    const keys: string[] = [];
    for (const { item, key } of keyed) {
      const row = rows.get(key);
      keys.push(row && (await this.isOfAnother(row, item, false)) ? this.keyOf(item.messageId, this.sentAt(item)) : key);
    }
    return keys;
  }

  async #ask(row: LedgerRecord): Promise<number | undefined> {
    return row.targetId === '' ? undefined : this.#of.askTheCopy?.(row);
  }

  async #putDown(key: string, sentAt: number): Promise<void> {
    await this.#of.ledger.recordSentAt?.(this.#of.tenantId, this.#of.mappingId, 'email', key, sentAt);
  }

  async #areSeveral(messageId: string, first: number | null): Promise<void> {
    const shared: Shared = { messageId, first, rowsAreRight: false };
    this.#shared.set(naturalKeyHash(messageId), shared);
    // Before any row goes by it, and again once they all do: a pass can be cut off in between.
    await this.#keep();
    await this.#putRight(shared);
  }

  /**
   * WHAT AN EARLIER RELEASE TOOK FOR ONE EMAIL IN TWO FOLDERS, and was two of them: the row in the second folder gets the key that the
   * email has from here on. It has its copy, and without this it would be copied once more, and the first copy would be
   * nobody's.
   */
  async #putRight(shared: Shared): Promise<void> {
    const { tenantId, mappingId, ledger } = this.#of;
    const key = naturalKeyHash(shared.messageId);
    for (const row of (await ledger.placesOf?.(tenantId, mappingId, 'email', [key])) ?? []) {
      const sentAt = row.sentAt ?? (await this.#ask(row));
      if (sentAt === undefined || sentAt === shared.first) continue;
      const own = letterKeyHash(shared.messageId, sentAt);
      // In three folders, it can be there twice.
      const taken = await ledger.find(tenantId, mappingId, 'email', own);
      const now = taken && hasACopy(taken) ? { naturalKeyHash: placeKeyHash(own, row.collection ?? ''), placeOf: own } : { naturalKeyHash: own, placeOf: null };
      if (await ledger.renameItem?.(tenantId, mappingId, 'email', row.naturalKeyHash, now)) await this.#putDown(now.naturalKeyHash, sentAt);
    }
    this.#shared.set(key, { ...shared, rowsAreRight: true });
    await this.#keep();
  }

  #keep(): Promise<void> {
    const { tenantId, mappingId, cursors } = this.#of;
    this.#kept = this.#kept.then(() => cursors?.set(tenantId, mappingId, MESSAGE_IDS_OF_SEVERAL_KEY, { value: JSON.stringify([...this.#shared.values()]) }));
    return this.#kept;
  }
}
