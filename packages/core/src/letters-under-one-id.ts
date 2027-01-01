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
  ...['drafts', 'draft', 'concepten', 'entwürfe', 'entwurf', 'brouillons', 'borradores', 'bozze', 'rascunhos', 'utkast', 'kladder', 'luonnokset'],
  ...['templates', 'template', 'sjablonen', 'vorlagen', 'modèles', 'plantillas', 'modelli', 'modelos', 'mallar', 'maler', 'skabeloner', 'mallit'],
]);

/**
 * OF HOW MANY COPIES OF AN EARLIER RELEASE ONE PASS ASKS WHEN THEY WERE SENT, for each of the reasons to doubt one (`asked`).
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
  /**
   * Whether every email is read from the beginning once more. Found in the books of an earlier release, whose rows do not say
   * when theirs were sent: until it was known that there are several, each of them passed for the one of that row.
   */
  readonly readAllAgain?: true;
}

type Found = Omit<Shared, 'rowsAreRight'>;

/** Of an earlier release, whose rows do not say when theirs were sent. */
const ofWhichRelease = (row: LedgerRecord | undefined): Pick<Shared, 'readAllAgain'> => (row !== undefined && row.sentAt === undefined ? { readAllAgain: true } : {});

export class LettersUnderOneId {
  readonly #of: LettersOfAPass;
  readonly #shared = new Map<string, Shared>();
  readonly #asked = { cameInLater: 0, standsElsewhere: 0, inSeveralFolders: 0 };
  /** What is being written down, and the one write that waits for it. */
  #kept: Promise<void> = Promise.resolve();
  #next: Promise<void> | undefined;

  private constructor(of: LettersOfAPass) {
    this.#of = of;
  }

  static async of(pass: LettersOfAPass): Promise<LettersUnderOneId> {
    const letters = new LettersUnderOneId(pass);
    const kept = (await pass.cursors?.get(pass.tenantId, pass.mappingId, MESSAGE_IDS_OF_SEVERAL_KEY))?.value;
    for (const shared of kept === undefined ? [] : (JSON.parse(kept) as Shared[])) letters.#shared.set(naturalKeyHash(shared.messageId), shared);
    // A pass that was cut off between the two.
    await letters.#putRight([...letters.#shared.values()]);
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
    const unknown = [...several].filter((messageId) => !this.#shared.has(naturalKeyHash(messageId)));
    if (unknown.length === 0) return;
    const { tenantId, mappingId, ledger } = this.#of;
    const found: Found[] = [];
    for (const messageId of unknown) {
      const key = naturalKeyHash(messageId);
      const row = await ledger.find(tenantId, mappingId, 'email', key);
      const ofTheRow = row && (row.sentAt ?? (await this.#ask(row)) ?? (await this.#byItsNumber(row, items)));
      if (row && row.sentAt === undefined && typeof ofTheRow === 'number') await this.#putDown(key, ofTheRow);
      found.push({ messageId, first: ofTheRow === undefined ? first.get(messageId)! : ofTheRow, ...ofWhichRelease(row) });
    }
    await this.#areSeveral(found);
  }

  /**
   * When the email was sent that a row of an earlier release is of, where its copy cannot be asked: its owner had it removed, say.
   * The one in this folder with the number of the row, if it says the same. That release gave its one row the number of the last one
   * that it saw, so often it is another one's. Null then: taken for that of the row, it would stay away with the removed one.
   */
  async #byItsNumber(row: LedgerRecord, items: ReadonlyArray<MailItem>): Promise<number | null | undefined> {
    const item = items.find((one) => one.sourceRef === row.sourceRef && naturalKeyHash(one.messageId) === row.naturalKeyHash);
    // One that failed has no words on its row. It is tried again under its number.
    if (row.contentHash === '') return item && this.sentAt(item);
    return item ? this.#byItsWords(row, item) : null;
  }

  /** The moment at which this email was sent, where it says what the row's copy does, and null where it says something else. */
  async #byItsWords(row: LedgerRecord, item: MailItem): Promise<number | null | undefined> {
    const says = contentHash(await this.#of.read(item));
    if (!sameFingerprintVersion(says, row.contentHash)) return undefined;
    return says === row.contentHash ? this.sentAt(item) : null;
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
      if (first === sentAt) await this.#lookAtPlacesOf([row.naturalKeyHash]);
      if (first === undefined || first === sentAt) return false;
    }
    await this.#areSeveral([{ messageId: item.messageId, first, ...ofWhichRelease(row) }]);
    return true;
  }

  /**
   * What an earlier release has in the books as one email in several folders, and can be two emails: of a scan that somebody puts
   * elsewhere it could not say which of the two it was. So their copies are asked, and where they do not say the same, there
   * are several after all. They are held against each other, and not against what the old account says of the date.
   */
  async #lookAtPlacesOf(keys: ReadonlyArray<string>): Promise<void> {
    const { tenantId, mappingId, ledger } = this.#of;
    const unknown = [...new Set(keys)].filter((key) => !this.#shared.has(key));
    const places = unknown.length === 0 ? [] : ((await ledger.placesOf?.(tenantId, mappingId, 'email', unknown)) ?? []);
    const found: Found[] = [];
    for (const key of new Set(places.flatMap(({ placeOf }) => placeOf ?? []))) {
      const row = await ledger.find(tenantId, mappingId, 'email', key);
      const all = places.filter((place) => place.placeOf === key && hasACopy(place));
      if (row?.naturalKey === undefined || all.every(({ sentAt }) => sentAt !== undefined)) continue;
      if (this.#asked.inSeveralFolders >= COPIES_ASKED_IN_A_PASS) break;
      this.#asked.inSeveralFolders += 1;
      const itsOwn = await this.#ask(row);
      for (const place of all) {
        const says = await this.#ask(place);
        if (says === undefined || itsOwn === undefined || says === itsOwn) continue;
        found.push({ messageId: row.naturalKey, first: row.sentAt ?? itsOwn, readAllAgain: true });
        break;
      }
    }
    await this.#areSeveral(found);
  }

  /**
   * WHAT AN EARLIER RELEASE ASKS ABOUT, of an email that it has in several folders, looked at once. Where it took two emails for one, it
   * can have mixed them up since. Then somebody is asked to remove the only copy of an email that they still have.
   */
  async lookAtOldClaims(): Promise<void> {
    const { tenantId, mappingId, ledger } = this.#of;
    const claims = (await ledger.listDeletions(tenantId, mappingId, 'email')).filter(({ acknowledgedAt }) => acknowledgedAt === undefined).map(({ naturalKeyHash: key }) => key);
    const rows = claims.length === 0 ? [] : [...((await ledger.findMany?.(tenantId, mappingId, 'email', claims)) ?? new Map<string, LedgerRecord>()).values()];
    await this.#lookAtPlacesOf(rows.map((row) => row.placeOf ?? row.naturalKeyHash));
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
    if (says === undefined) return doubt === 'cameInLater' ? this.#byItsWords(row, item) : undefined;
    return says === readSentAt(await this.#of.read(item)) ? sentAt : says;
  }

  /** What there is to doubt whether a row of an earlier release is of this email: it came in after the copy was made, or is not where the row has it. */
  #isInDoubt(row: LedgerRecord, item: MailItem, startedOver: boolean): 'cameInLater' | 'standsElsewhere' | undefined {
    if ((!hasACopy(row) && row.status !== 'tombstoned') || row.contentHash === '') return undefined;
    // The clocks of two servers can differ by some minutes.
    if (Date.parse(item.receivedAt) > Date.parse(row.createdAt) + 10 * 60_000) return 'cameInLater';
    return row.collection === item.folder.path && (startedOver || row.sourceRef === item.sourceRef) ? undefined : 'standsElsewhere';
  }

  /** How many copies were asked when they were sent, for each reason. */
  get asked(): { readonly cameInLater: number; readonly standsElsewhere: number; readonly inSeveralFolders: number } {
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

  /** Whether all mail is to be read from its beginning by the next pass, for what was found in this one (`Shared.readAllAgain`). */
  get readAllAgain(): boolean {
    return [...this.#shared.values()].some((one) => one.readAllAgain);
  }

  /** And now it is going to be. */
  async willBeReadAgain(): Promise<void> {
    for (const [key, { readAllAgain: _done, ...shared }] of this.#shared) this.#shared.set(key, shared);
    await this.#keep();
  }

  async #ask(row: LedgerRecord): Promise<number | undefined> {
    return row.targetId === '' ? undefined : this.#of.askTheCopy?.(row);
  }

  async #putDown(key: string, sentAt: number): Promise<void> {
    await this.#of.ledger.recordSentAt?.(this.#of.tenantId, this.#of.mappingId, 'email', key, sentAt);
  }

  /** Of these ids there are several. Mostly all rows are right, and then it is written down once. */
  async #areSeveral(found: ReadonlyArray<Found>): Promise<void> {
    if (found.length === 0) return;
    const places = await this.#furtherPlacesOf(found);
    const now = found.map((one): Shared => {
      const undated = places.some(({ placeOf, sentAt }) => sentAt === undefined && placeOf === naturalKeyHash(one.messageId));
      return { ...one, rowsAreRight: one.readAllAgain === undefined && !undated };
    });
    for (const shared of now) this.#shared.set(naturalKeyHash(shared.messageId), shared);
    // Before any row goes by it, and again once they all do: a pass can be cut off in between.
    await this.#keep();
    await this.#putRight(now);
  }

  async #furtherPlacesOf(of: ReadonlyArray<Found>): Promise<ReadonlyArray<LedgerRecord>> {
    const { tenantId, mappingId, ledger } = this.#of;
    return (await ledger.placesOf?.(tenantId, mappingId, 'email', of.map(({ messageId }) => naturalKeyHash(messageId)))) ?? [];
  }

  /** An earlier release gave its one row the number of the last one that it saw. So none of these numbers is believed, and each is put down as its own is met. */
  async #forgetItsNumber(key: string): Promise<void> {
    await this.#of.ledger.recordSourceRef?.(this.#of.tenantId, this.#of.mappingId, 'email', key, null);
  }

  /**
   * WHAT AN EARLIER RELEASE TOOK FOR ONE EMAIL IN TWO FOLDERS, and was two of them: the row in the second folder gets the key that the
   * email has from here on. It has its copy, and without this it would be copied once more, and the first copy would be
   * nobody's.
   */
  async #putRight(all: ReadonlyArray<Shared>): Promise<void> {
    const { tenantId, mappingId, ledger } = this.#of;
    const wrong = all.filter(({ rowsAreRight }) => !rowsAreRight);
    if (wrong.length === 0) return;
    const places = await this.#furtherPlacesOf(wrong);
    for (const shared of wrong) {
      const key = naturalKeyHash(shared.messageId);
      if (shared.readAllAgain) await this.#forgetItsNumber(key);
      for (const row of places.filter(({ placeOf }) => placeOf === key)) {
        const sentAt = row.sentAt ?? (await this.#ask(row));
        if (sentAt === undefined || sentAt === shared.first) continue;
        const own = letterKeyHash(shared.messageId, sentAt);
        // In three folders, it can be there twice.
        const taken = await ledger.find(tenantId, mappingId, 'email', own);
        const now = taken && hasACopy(taken) ? { naturalKeyHash: placeKeyHash(own, row.collection ?? ''), placeOf: own } : { naturalKeyHash: own, placeOf: null };
        if (!(await ledger.renameItem?.(tenantId, mappingId, 'email', row.naturalKeyHash, now))) continue;
        await this.#putDown(now.naturalKeyHash, sentAt);
        await this.#forgetItsNumber(now.naturalKeyHash);
      }
      this.#shared.set(key, { ...shared, rowsAreRight: true });
    }
    await this.#keep();
  }

  /** One write at a time. What is found while one is on its way goes along with the next, all of it in one. */
  #keep(): Promise<void> {
    const { tenantId, mappingId, cursors } = this.#of;
    this.#next ??= this.#kept.then(() => {
      this.#next = undefined;
      return cursors?.set(tenantId, mappingId, MESSAGE_IDS_OF_SEVERAL_KEY, { value: JSON.stringify([...this.#shared.values()]) });
    });
    this.#kept = this.#next;
    return this.#next;
  }
}
