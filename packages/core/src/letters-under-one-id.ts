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
 * HOW MANY EMAILS ONE PASS READS TO BE SURE, where the new account says another date of the copy than the old account does of its email.
 * An id that several emails have takes one of them. So where a pass meets more, the two accounts do not read a date the
 * same way, and that says nothing.
 */
const READ_IN_A_PASS = 300;
/** Of how many emails the rows are asked for at once. */
const AT_ONCE = 500;

/** What the class needs of a pass. */
export interface LettersOfAPass {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly ledger: Ledger;
  readonly cursors?: CursorStore;
  /** Whether a folder holds what is still being written, by the role that its server gives it. */
  readonly isOfDrafts: (path: string) => boolean;
  /** When the emails were sent that these rows' copies are of, by the copies, in this order. Undefined where the new account does not say it. */
  readonly askTheCopies?: (rows: ReadonlyArray<LedgerRecord>) => Promise<ReadonlyArray<number | undefined>>;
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
/** The rows of one id that an earlier release wrote, its first folder's and the others', and the emails with that id that a folder shows. */
interface InTheBooks {
  readonly key: string;
  readonly items: MailItem[];
  readonly rows: LedgerRecord[];
}

type WhoseTheyAre = { readonly sentAt: number; readonly rows: ReadonlyArray<LedgerRecord> } | { readonly another: number | null };

export class LettersUnderOneId {
  readonly #of: LettersOfAPass;
  readonly #shared = new Map<string, Shared>();
  #wereRead = 0;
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

  /** The row of a draft. Once it is sent, the sent one has a copy and a row beside it, and the two have two dates (0092 T16). They are of one email. */
  #isDraft({ collection }: LedgerRecord): boolean {
    return collection !== undefined && this.#isOfDrafts(collection);
  }

  /**
   * Looks at what a folder's listing handed over, before any of it is asked for its key: each email is held against the row of an
   * earlier release that it has, and the folder is looked through for two with one Message-ID and different dates. `alsoSeen`:
   * what the listing saw and did not hand over, as far as it says more of it than the id.
   */
  async lookAt(handedOver: ReadonlyArray<MailItem>, alsoSeen: ReadonlyArray<MailItem> = []): Promise<void> {
    await this.#holdAgainstTheBooks(handedOver);
    const first = new Map<string, number>();
    const several = new Set<string>();
    const seen = [...handedOver, ...alsoSeen];
    for (const item of seen) {
      const sentAt = this.sentAt(item);
      if (sentAt === undefined || !isUsableMessageId(item.messageId)) continue;
      const before = first.get(item.messageId);
      if (before === undefined) first.set(item.messageId, sentAt);
      else if (before !== sentAt) several.add(item.messageId);
    }
    if (several.size === 0) return;
    await this.#holdAgainstTheBooks(seen.filter(({ messageId }) => several.has(messageId)));
    const { tenantId, mappingId, ledger } = this.#of;
    const found: Found[] = [];
    for (const messageId of several) {
      const key = naturalKeyHash(messageId);
      if (this.#shared.has(key)) continue;
      const row = await ledger.find(tenantId, mappingId, 'email', key);
      const ofTheRow = row && (row.sentAt ?? (await this.#byItsNumber(row, seen)));
      found.push({ messageId, first: ofTheRow === undefined ? first.get(messageId)! : ofTheRow, ...ofWhichRelease(row) });
    }
    await this.#areSeveral(found);
  }

  /**
   * WHAT AN EARLIER RELEASE HAS IN THE BOOKS says an id, and not when the email was sent. And it took every email with that id for the one
   * that it had copied. So the copy is asked when it was sent, once for each row: of a whole mailbox after an update, and a hundred or
   * more at a time. Where the copy says what its email does, that is put down, and from then on the row says it by itself.
   *
   * An email is not called another one on the word of the new account alone. Then it is read, and its own line is held against that of the copy.
   */
  async #holdAgainstTheBooks(items: ReadonlyArray<MailItem>): Promise<void> {
    const byKey = new Map<string, MailItem[]>();
    for (const item of items) {
      if (this.sentAt(item) === undefined || !isUsableMessageId(item.messageId)) continue;
      const key = naturalKeyHash(item.messageId);
      if (!this.#shared.has(key)) byKey.set(key, [...(byKey.get(key) ?? []), item]);
    }
    const keys = [...byKey.keys()];
    for (let from = 0; from < keys.length; from += AT_ONCE) {
      const undated = await this.#undatedRowsOf(keys.slice(from, from + AT_ONCE));
      const ofOneId = [...undated].map(([key, rows]): InTheBooks => ({ key, rows, items: byKey.get(key)! }));
      const rows = ofOneId.flatMap((one) => one.rows).filter(hasACopy);
      const said = rows.length === 0 ? [] : ((await this.#of.askTheCopies?.(rows)) ?? []);
      const says = new Map(rows.map(({ naturalKeyHash: key }, n) => [key, said[n]]));
      const found: Found[] = [];
      const sent: Array<{ readonly naturalKeyHash: string; readonly sentAt: number }> = [];
      for (const one of ofOneId) {
        const answer = await this.#whoseAre(one, says);
        if (answer === undefined) continue;
        if ('another' in answer) found.push({ messageId: one.items[0]!.messageId, first: answer.another, readAllAgain: true });
        else for (const { naturalKeyHash, sentAt } of answer.rows) if (sentAt === undefined) sent.push({ naturalKeyHash, sentAt: answer.sentAt });
      }
      await this.#of.ledger.recordSentAts?.(this.#of.tenantId, this.#of.mappingId, 'email', sent);
      await this.#areSeveral(found);
    }
  }

  /** The rows of these ids, where one of them does not say when its email was sent: then all of that id. Never those of drafts. */
  async #undatedRowsOf(keys: ReadonlyArray<string>): Promise<Map<string, LedgerRecord[]>> {
    const { tenantId, mappingId, ledger } = this.#of;
    const rows = new Map<string, LedgerRecord[]>();
    for (const row of ((await ledger.findMany?.(tenantId, mappingId, 'email', keys)) ?? new Map<string, LedgerRecord>()).values()) rows.set(row.naturalKeyHash, [row]);
    if (rows.size === 0) return rows;
    for (const place of (await ledger.placesOf?.(tenantId, mappingId, 'email', [...rows.keys()])) ?? []) rows.get(place.placeOf!)?.push(place);
    const written = [...rows].map(([key, its]) => [key, its.filter((row) => (hasACopy(row) || row.status === 'tombstoned') && !this.#isDraft(row))] as const);
    return new Map(written.filter(([, its]) => its.some(({ sentAt }) => sentAt === undefined)));
  }

  /**
   * Whose rows these are: when the one email was sent that they are of, as the old account says it. Or that there are several, and when
   * the one was sent that has the key of the id alone. Undefined where nobody can tell: then it is as it was.
   */
  async #whoseAre({ key, items, rows }: InTheBooks, says: ReadonlyMap<string, number | undefined>): Promise<WhoseTheyAre | undefined> {
    const first = rows.find((row) => row.naturalKeyHash === key);
    const itsMoment = first?.sentAt ?? says.get(key);
    const moments = new Set(rows.flatMap((row) => says.get(row.naturalKeyHash) ?? []));
    // It was taken for one email in two folders, and the copies there are of two.
    if (moments.size > 1) return { another: itsMoment ?? null };
    const [moment] = moments;
    if (moment === undefined) return first && this.#byWords(first, items);
    const ofThisMoment = rows.filter((row) => says.get(row.naturalKeyHash) === moment);
    if (items.some((item) => this.sentAt(item) === moment)) return { sentAt: moment, rows: ofThisMoment };
    if (this.#wereRead >= READ_IN_A_PASS) return undefined;
    this.#wereRead += 1;
    const [item] = items;
    return readSentAt(await this.#of.read(item!)) === moment ? { sentAt: this.sentAt(item!)!, rows: ofThisMoment } : { another: itsMoment ?? null };
  }

  /**
   * Where the copy cannot be asked: its owner had it removed, say, and then another email with that id would stay away with it. What an
   * email says is held against the fingerprint on the row. Only of one that was removed, or that came in after the copy was made.
   */
  async #byWords(row: LedgerRecord, items: ReadonlyArray<MailItem>): Promise<WhoseTheyAre | undefined> {
    // The clocks of two servers can differ by some minutes.
    const cameInLater = (item: MailItem): boolean => Date.parse(item.receivedAt) > Date.parse(row.createdAt) + 10 * 60_000;
    let isAnother = false;
    for (const item of row.contentHash === '' ? [] : items.filter((one) => row.status === 'tombstoned' || cameInLater(one))) {
      if (this.#wereRead >= READ_IN_A_PASS) return undefined;
      this.#wereRead += 1;
      const sentAt = await this.#byItsWords(row, item);
      if (sentAt === undefined) return undefined;
      if (sentAt !== null) return { sentAt, rows: [row] };
      isAnother = true;
    }
    return isAnother ? { another: null } : undefined;
  }

  /**
   * When the email was sent that a row of an earlier release is of, where its copy cannot be asked and a folder shows two with its id.
   * The one in this folder with the number of the row, if it says the same. That release gave its one row the number of the last one
   * that it saw, so often it is another one's. Null then: taken for that of the row, it would stay away with a removed one.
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

  /** Whether the row of this email's key is of another one, by what the row says. Then `keyOf` gives this one a key of its own from here on. */
  async isOfAnother(row: LedgerRecord, item: MailItem): Promise<boolean> {
    const sentAt = this.sentAt(item);
    if (sentAt === undefined || row.sentAt === undefined || sentAt === row.sentAt || this.#isDraft(row)) return false;
    await this.#areSeveral([{ messageId: item.messageId, first: row.sentAt }]);
    return true;
  }

  /** Of what lies in the bin, the keys: each is that of the very email that was thrown away. */
  async keysOfTheBin(items: ReadonlyArray<MailItem>): Promise<string[]> {
    await this.#holdAgainstTheBooks(items);
    const { tenantId, mappingId, ledger } = this.#of;
    const keyed = items.filter((item) => isUsableMessageId(item.messageId)).map((item) => ({ item, key: this.keyOf(item.messageId, this.sentAt(item)) }));
    const rows = (await ledger.findMany?.(tenantId, mappingId, 'email', keyed.map(({ key }) => key))) ?? new Map<string, LedgerRecord>();
    const keys: string[] = [];
    for (const { item, key } of keyed) {
      const row = rows.get(key);
      keys.push(row && (await this.isOfAnother(row, item)) ? this.keyOf(item.messageId, this.sentAt(item)) : key);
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

  /** The rows of these in other folders than their first. One of a draft stays what it is. */
  async #furtherPlacesOf(of: ReadonlyArray<Found>): Promise<ReadonlyArray<LedgerRecord>> {
    const { tenantId, mappingId, ledger } = this.#of;
    const places = (await ledger.placesOf?.(tenantId, mappingId, 'email', of.map(({ messageId }) => naturalKeyHash(messageId)))) ?? [];
    return places.filter((row) => !this.#isDraft(row));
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
      const its = places.filter(({ placeOf }) => placeOf === key);
      const undated = its.filter((row) => row.sentAt === undefined && hasACopy(row));
      const said = undated.length === 0 ? [] : ((await this.#of.askTheCopies?.(undated)) ?? []);
      for (const row of its) {
        const sentAt = row.sentAt ?? said[undated.indexOf(row)];
        if (sentAt === undefined || sentAt === shared.first) continue;
        const own = letterKeyHash(shared.messageId, sentAt);
        // In three folders, it can be there twice.
        const taken = await ledger.find(tenantId, mappingId, 'email', own);
        const now = taken && hasACopy(taken) ? { naturalKeyHash: placeKeyHash(own, row.collection ?? ''), placeOf: own } : { naturalKeyHash: own, placeOf: null };
        if (!(await ledger.renameItem?.(tenantId, mappingId, 'email', row.naturalKeyHash, now))) continue;
        await ledger.recordSentAts?.(tenantId, mappingId, 'email', [{ naturalKeyHash: now.naturalKeyHash, sentAt }]);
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

/** Of an earlier release, whose rows do not say when theirs were sent. */
const ofWhichRelease = (row: LedgerRecord | undefined): Pick<Shared, 'readAllAgain'> => (row !== undefined && row.sentAt === undefined ? { readAllAgain: true } : {});
