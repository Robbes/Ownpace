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
 * It is kept with the cursors, and *Try again* leaves it there (`CursorStore.startOver`). A pass finds it out when it lists a folder,
 * before any email there is asked for its key (`lookAt`).
 *
 * A ROW OF AN EARLIER RELEASE DOES NOT SAY WHEN ITS EMAIL WAS SENT, and that release took every email with the id for the one that it had
 * copied. So each folder is read from its beginning once more, and until then a pass goes as those before it: half of a folder says too
 * little. Three things say which one it is, in this order. Its copy does. Where nobody can ask that one (its owner filed it elsewhere, or
 * threw it away), it is the email that lies where the row has it from. And where several lie there, it is the one with the bytes that were
 * copied. TWO EMAILS ARE TWO ONLY WHERE THAT IS SURE: both dates are known and differ. Otherwise it is as it was, for an ordinary email
 * that was taken for two comes back after its owner threw it away.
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
  const name = path.split(/[/.\\]/).pop()!.replace(/\(\d+\)/, '').trim().toLowerCase();
  return NAMES_OF_DRAFTS.has(name);
}
const NAMES_OF_DRAFTS: ReadonlySet<string> = new Set([
  ...['drafts', 'draft', 'concepten', 'entwürfe', 'entwurf', 'brouillons', 'borradores', 'esborranys', 'bozze', 'rascunhos', 'utkast', 'kladder', 'luonnokset'],
  ...['szkice', 'kopie robocze', 'koncepty', 'piszkozatok', 'ciorne', 'skice', 'osnutki', 'mustandid', 'melnraksti', 'juodraščiai', 'taslaklar', 'πρόχειρα'],
  ...['черновики', 'чернетки', 'чернови', '下書き', '草稿', '草稿箱', '草稿匣', '임시 보관함', '임시보관함', 'المسودات', 'טיוטות'],
  // What waits to be sent is saved over and over as well.
  ...['ontwerpen', 'te verzenden', 'gepland', 'scheduled', 'outbox', 'postvak uit', 'geplant', 'postausgang', 'programmés', "boîte d'envoi", 'programados', 'bandeja de salida', 'programmate', 'in uscita'],
  ...['templates', 'template', 'sjablonen', 'vorlagen', 'modèles', 'plantillas', 'modelli', 'modelos', 'mallar', 'maler', 'skabeloner', 'mallit', 'szablony', 'šablony', 'шаблоны'],
]);

/**
 * HOW MANY EMAILS ONE PASS READS TO BE SURE, where a copy says another date than every email with its id that is listed.
 * An id that several emails have takes one of them. So where a pass meets more, the two accounts do not read a date the
 * same way, and that says nothing.
 */
const READ_IN_A_PASS = 300;
/** And how many for one row, to find the one with the bytes that were copied. Scans can be large. */
const READ_FOR_ONE = 25;
/** Of how many emails the rows are asked for at once. */
const AT_ONCE = 500;
/** The clocks of two servers can differ by some minutes. */
const CLOCKS_DIFFER_BY = 10 * 60_000;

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
  /** Whether the next pass reads a folder from its beginning that was not read so yet. Nobody does after the switch. */
  readonly isReadNext: boolean;
}

/** An id that several emails have. */
interface Shared {
  readonly messageId: string;
  /** When the one was sent that has the key of the id alone. Null where nobody knows it. */
  readonly first: number | null;
  /** Then those that are surely not that one, while it can be found yet. Without them it never will be, and each has a key of its own. */
  readonly others?: ReadonlyArray<number>;
}

/** What is kept with the cursors. */
interface Kept {
  readonly several: ReadonlyArray<Shared>;
  /** The folders that were read from their beginning since rows say when an email was sent. */
  readonly read: ReadonlyArray<string>;
  /** Those that were, and had nothing in them. They are read so again once something came into them. */
  readonly empty?: ReadonlyArray<string>;
  /** Those that were, and where an email waited for the folder of the one that was copied. They are read so one more time, and no more. */
  readonly waited?: ReadonlyArray<string>;
  /** Of several emails what is in the bin was heard as if they were one. So it is heard once more. */
  readonly hearsTheBin?: true;
}

/** An id of which a folder shows emails, and the rows that there are of it: its first folder's, and the others'. */
interface UnderOneId {
  readonly key: string;
  readonly messageId: string;
  /** An email of each date, in the order in which they are listed. */
  readonly listed: ReadonlyMap<number, MailItem>;
  /** Never those of drafts: once it is sent, the sent one has a copy and a row beside the draft's, with another date (0092 T16). */
  readonly rows: ReadonlyArray<LedgerRecord>;
  /** Whether the row of the id alone is a draft's. */
  readonly beganAsADraft: boolean;
  /** Those listed that have a row of their own. None of them is the first, whatever else is known of the id. */
  readonly apart: ReadonlySet<number>;
}

/** How a folder is seen by a listing. */
interface HowItIsSeen {
  /** The listing shows all there is in it. */
  readonly whole: boolean;
  /** It does, or one before it did. */
  readonly isSeen: boolean;
  /** It is the first one that does since rows say when an email was sent. */
  readonly isTheFirstTime: boolean;
}

export class LettersUnderOneId {
  readonly #of: LettersOfAPass;
  readonly #shared = new Map<string, Shared>();
  readonly #wasRead: Set<string>;
  readonly #wasEmpty: Set<string>;
  readonly #waited: Set<string>;
  #hearsTheBin: boolean;
  #emailsRead = 0;

  private constructor(of: LettersOfAPass, kept: Kept | undefined) {
    this.#of = of;
    for (const shared of kept?.several ?? []) this.#shared.set(naturalKeyHash(shared.messageId), shared);
    this.#wasRead = new Set(kept?.read);
    this.#wasEmpty = new Set(kept?.empty);
    this.#waited = new Set(kept?.waited);
    this.#hearsTheBin = kept?.hearsTheBin === true;
  }

  static async of(pass: LettersOfAPass): Promise<LettersUnderOneId> {
    const kept = (await pass.cursors?.get(pass.tenantId, pass.mappingId, MESSAGE_IDS_OF_SEVERAL_KEY))?.value;
    return new LettersUnderOneId(pass, kept === undefined ? undefined : (JSON.parse(kept) as Kept));
  }

  /** The key of an email: that of its Message-ID, or one of its own where that is another one's. */
  keyOf(messageId: string, sentAt: number | undefined): string {
    const key = naturalKeyHash(messageId);
    const shared = this.#shared.get(key);
    if (shared === undefined || sentAt === undefined) return key;
    const isAnother = shared.first === null ? (shared.others?.includes(sentAt) ?? true) : sentAt !== shared.first;
    return isAnother ? letterKeyHash(messageId, sentAt) : key;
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

  /** Whether a folder was read from its beginning since rows say when an email was sent. Where not, the next pass is to do so. */
  wasRead(folder: string): boolean {
    return this.#wasRead.has(folder) || this.#wasEmpty.has(folder);
  }

  /** Whether several emails have this id. */
  isOfSeveral(messageId: string): boolean {
    return this.#shared.has(naturalKeyHash(messageId));
  }

  /** Whether what is in the bin is to be heard from its beginning once more, for the ids that several emails have. */
  get hearsTheBin(): boolean {
    return this.#hearsTheBin;
  }

  /** And that it was, and is on the rows. */
  async heardTheBin(): Promise<void> {
    if (!this.#hearsTheBin) return;
    this.#hearsTheBin = false;
    await this.#keep();
  }

  #isOfDrafts(path: string): boolean {
    return this.#of.isOfDrafts(path) || isCalledDrafts(path);
  }

  /**
   * Looks at the emails that a folder's listing shows, before any of them is asked for its key. `whole`: these are all there are in
   * the folder. What a listing saw and did not hand over goes along as far as it says more of it than the id.
   */
  async lookAt(folder: string, listed: ReadonlyArray<MailItem>, whole = false): Promise<void> {
    const wasRead = this.#wasRead.has(folder);
    if (!whole && !wasRead && this.#of.isReadNext) {
      // ONE THAT WAS EMPTY has the place back that an earlier release had reached in it (`what-left-meanwhile.ts`), and from there Microsoft
      // does not say when an email was sent. So once something came into it, it is read from its beginning after all.
      if (listed.length > 0 && this.#wasEmpty.delete(folder)) await this.#keep();
      return;
    }
    const isTheFirstTime = whole && !wasRead;
    const waits = await this.#look(folder, listed, { whole, isSeen: whole || wasRead, isTheFirstTime });
    if (!isTheFirstTime || (listed.length === 0 && this.#wasEmpty.has(folder))) return;
    if (listed.length === 0) this.#wasEmpty.add(folder);
    else if (waits && !this.#waited.has(folder)) this.#waited.add(folder);
    else this.#wasRead.add(folder);
    await this.#keep();
  }

  /** Those in the bin say nothing of what lies in a folder. But one of them is not taken for another one that is still there. */
  async lookInTheBin(bin: string, listed: ReadonlyArray<MailItem>): Promise<void> {
    await this.#look(bin, listed, { whole: false, isSeen: false, isTheFirstTime: false });
  }

  /** And says whether one of these waits for the folder of the one that was copied. */
  async #look(folder: string, listed: ReadonlyArray<MailItem>, how: HowItIsSeen): Promise<boolean> {
    const byKey = new Map<string, MailItem[]>();
    for (const item of listed) {
      if (this.sentAt(item) === undefined || !isUsableMessageId(item.messageId)) continue;
      const key = naturalKeyHash(item.messageId);
      const its = byKey.get(key);
      if (its === undefined) byKey.set(key, [item]);
      else its.push(item);
    }
    const keys = [...byKey.keys()];
    let waits = false;
    for (let from = 0; from < keys.length; from += AT_ONCE) {
      if (await this.#judge(folder, how, await this.#withTheirRows(keys.slice(from, from + AT_ONCE), byKey))) waits = true;
    }
    return waits;
  }

  /** The rows with these keys, by their key. Asked in pieces: one folder can hold thousands of scans with one id. */
  async #rowsOf(keys: ReadonlyArray<string>): Promise<ReadonlyMap<string, LedgerRecord>> {
    const { tenantId, mappingId, ledger } = this.#of;
    const rows = new Map<string, LedgerRecord>();
    for (let from = 0; from < keys.length; from += 2 * AT_ONCE) {
      for (const [key, row] of (await ledger.findMany?.(tenantId, mappingId, 'email', keys.slice(from, from + 2 * AT_ONCE))) ?? []) rows.set(key, row);
    }
    return rows;
  }

  /** These ids with the rows that there are of them. Of an id that nobody has in the books only where a folder shows two dates. */
  async #withTheirRows(keys: ReadonlyArray<string>, byKey: ReadonlyMap<string, ReadonlyArray<MailItem>>): Promise<UnderOneId[]> {
    const { tenantId, mappingId, ledger } = this.#of;
    const ownKey = (item: MailItem): string => letterKeyHash(item.messageId, this.sentAt(item)!);
    const inTheBooks = await this.#rowsOf([...keys, ...keys.flatMap((key) => byKey.get(key)!.map(ownKey))]);
    const firsts = keys.filter((key) => inTheBooks.has(key));
    const places = firsts.length === 0 ? [] : ((await ledger.placesOf?.(tenantId, mappingId, 'email', firsts)) ?? []);
    const placesOf = new Map<string, LedgerRecord[]>();
    for (const place of places) placesOf.set(place.placeOf!, [...(placesOf.get(place.placeOf!) ?? []), place]);
    const isADraft = ({ collection }: LedgerRecord): boolean => collection !== undefined && this.#isOfDrafts(collection);
    return keys.flatMap((key) => {
      const items = byKey.get(key)!;
      const first = inTheBooks.get(key);
      const shows = new Map<number, MailItem>();
      for (const item of items) if (!shows.has(this.sentAt(item)!)) shows.set(this.sentAt(item)!, item);
      if (first === undefined && shows.size < 2) return [];
      const rows = [...(first === undefined ? [] : [first]), ...(placesOf.get(key) ?? [])].filter((row) => !isADraft(row));
      const apart = new Set([...shows].filter(([, item]) => inTheBooks.has(ownKey(item))).map(([sentAt]) => sentAt));
      return [{ key, messageId: items[0]!.messageId, listed: shows, rows, apart, beganAsADraft: first !== undefined && isADraft(first) }];
    });
  }

  async #judge(folder: string, how: HowItIsSeen, ids: ReadonlyArray<UnderOneId>): Promise<boolean> {
    const undated = ids.flatMap(({ rows }) => rows.filter((row) => row.sentAt === undefined && hasACopy(row)));
    const said = undated.length === 0 ? [] : ((await this.#of.askTheCopies?.(undated)) ?? []);
    const says = new Map(undated.map(({ naturalKeyHash: key }, n) => [key, said[n]]));
    const several: Shared[] = [];
    const dated: Array<{ readonly naturalKeyHash: string; readonly sentAt: number }> = [];
    const afterwards: Array<() => Promise<void>> = [];
    const waiting: UnderOneId[] = [];
    for (const one of ids) {
      const moments = await this.#momentsOf(folder, how, one, says);
      for (const row of one.rows) {
        const sentAt = moments.get(row.naturalKeyHash);
        if (sentAt !== undefined && row.sentAt === undefined) dated.push({ naturalKeyHash: row.naturalKeyHash, sentAt });
      }
      const first = one.rows.find((row) => row.naturalKeyHash === one.key);
      if (first !== undefined && !moments.has(one.key) && !this.#isLookedFor(folder, first)) waiting.push(one);
      const shared = this.#several(folder, how, one, first, moments);
      if (shared === undefined) continue;
      several.push(shared);
      if (one.rows.length > 0 && how.isTheFirstTime) this.#hearsTheBin = true;
      afterwards.push(() => this.#toldApart(folder, how, one, moments));
    }
    // Before any row goes by it. Cut off after this, the folder is looked at again as a whole.
    const isNew = several.filter((shared) => JSON.stringify(this.#shared.get(naturalKeyHash(shared.messageId))) !== JSON.stringify(shared));
    for (const shared of isNew) this.#shared.set(naturalKeyHash(shared.messageId), shared);
    if (isNew.length > 0) await this.#keep();
    for (const tellApart of afterwards) await tellApart();
    if (dated.length > 0) await this.#of.ledger.recordSentAts?.(this.#of.tenantId, this.#of.mappingId, 'email', dated);
    return waiting.some(({ key, messageId, listed }) => [...listed.keys()].some((sentAt) => this.keyOf(messageId, sentAt) === key));
  }

  /** Whether the folder was seen in which a row has its email, and it is not there. */
  #isLookedFor(folder: string, row: LedgerRecord): boolean {
    return liesIn(folder, row) || this.wasRead(row.movedToCollection ?? row.collection ?? '');
  }

  /** When the email of each of these rows was sent, as the old account says it. None for a row of which nobody can tell. */
  async #momentsOf(folder: string, { whole, isSeen }: HowItIsSeen, one: UnderOneId, says: ReadonlyMap<string, number | undefined>): Promise<Map<string, number>> {
    const { key, messageId, listed, rows } = one;
    const moments = new Map<string, number>();
    for (const row of rows) {
      // What is kept goes before the copy: a pass that was cut off right after it had not put it on the row yet.
      const kept = row.naturalKeyHash === key ? this.#shared.get(key)?.first : undefined;
      const sentAt = row.sentAt ?? kept ?? says.get(row.naturalKeyHash);
      if (sentAt !== undefined) moments.set(row.naturalKeyHash, sentAt);
    }
    const undated = rows.filter((row) => row.sentAt === undefined);
    await this.#asTheOldAccountSaysIt(listed, undated, moments);
    for (const row of undated) {
      // Once all of the folder was seen, one that is new there is another one. But what was removed on its owner's word stays away (ADR-0024).
      const canLieHere = whole || (isSeen && row.status === 'tombstoned');
      if (!canLieHere || moments.has(row.naturalKeyHash) || !liesIn(folder, row)) continue;
      const sentAt = await this.#theOneHere(row, one, moments);
      if (sentAt !== undefined) moments.set(row.naturalKeyHash, sentAt);
    }
    // One that was surely another one has a row and a copy of its own since. So it is not the first after all.
    const first = moments.get(key);
    if (first !== undefined && undated.some((row) => row.naturalKeyHash === key) && this.keyOf(messageId, first) !== key) moments.delete(key);
    return moments;
  }

  /**
   * A COPY SAYS A DATE THAT NO EMAIL HERE HAS. Then the one that is here is another one, or the two accounts do not read its date the same
   * way. Its own line decides, read as the one of the copy is. Where that says no date, nobody can tell, and it is as it was.
   */
  async #asTheOldAccountSaysIt(listed: ReadonlyMap<number, MailItem>, undated: ReadonlyArray<LedgerRecord>, moments: Map<string, number>): Promise<void> {
    for (const [sentAt, item] of listed) {
      const known = new Set(moments.values());
      const odd = undated.filter(({ naturalKeyHash: key }) => moments.has(key) && !listed.has(moments.get(key)!));
      if (odd.length === 0) return;
      if (known.has(sentAt)) continue;
      const itself = this.#emailsRead < READ_IN_A_PASS ? await this.#itsOwnDate(item) : undefined;
      // The listing says what the email does, and the copy says something else: another one.
      if (itself === sentAt) return;
      for (const row of odd) if (itself === undefined || moments.get(row.naturalKeyHash) === itself) moments.set(row.naturalKeyHash, sentAt);
    }
  }

  async #itsOwnDate(item: MailItem): Promise<number | undefined> {
    this.#emailsRead += 1;
    // One that cannot be read now is not taken for the one that was copied: it is tried, and then it is on the list of what could not be.
    return this.#of.read(item).then(readSentAt, () => this.sentAt(item));
  }

  /** Of a row whose copy nobody can ask: the email that lies where the row has it from, and of several the one with the bytes that were copied. */
  async #theOneHere(row: LedgerRecord, { listed, apart }: UnderOneId, moments: ReadonlyMap<string, number>): Promise<number | undefined> {
    // The first is none of those that are surely another one.
    const canBeIt = (sentAt: number, item: MailItem): boolean => !cameLater(item, sentAt, row) && (row.placeOf !== undefined || this.keyOf(item.messageId, sentAt) === row.naturalKeyHash);
    const inQuestion = [...listed].filter(([sentAt, item]) => !apart.has(sentAt) && canBeIt(sentAt, item));
    if (listed.size < 2) return inQuestion[0]?.[0];
    // One that was never copied has no bytes on its row. It is the one that was asked for last, and no other loses by it.
    if (row.contentHash === '') return (inQuestion.find(([, { sourceRef }]) => sourceRef === row.sourceRef) ?? (row.status === 'failed' ? inQuestion[0] : undefined))?.[0];
    const offBy = ({ size }: MailItem): number => (size === undefined || row.sizeBytes === undefined ? 0 : Math.abs(size - row.sizeBytes));
    for (const [sentAt, item] of [...inQuestion].sort(([, a], [, b]) => offBy(a) - offBy(b)).slice(0, READ_FOR_ONE)) {
      if (this.#emailsRead >= READ_IN_A_PASS) break;
      this.#emailsRead += 1;
      const says = await this.#of.read(item).then(contentHash, () => undefined);
      if (says !== undefined && sameFingerprintVersion(says, row.contentHash) && says === row.contentHash) return sentAt;
    }
    // None has them. Exchange writes an email anew each time that it is asked for it. A copy in a further folder is then of the one there that is
    // not the first. Nobody takes one for the first itself: it would stay away for good.
    const nobodys = inQuestion.filter(([sentAt]) => ![...moments.values()].includes(sentAt));
    return row.placeOf !== undefined && nobodys.length === 1 ? nobodys[0]![0] : undefined;
  }

  /** Whether there are several emails with this id, and what is kept of them then. */
  #several(folder: string, { isSeen }: HowItIsSeen, one: UnderOneId, row: LedgerRecord | undefined, moments: ReadonlyMap<string, number>): Shared | undefined {
    const { key, messageId, listed, rows, beganAsADraft, apart } = one;
    // The first one that was copied is what its owner began to write, and that has no date of its own.
    if (beganAsADraft) return undefined;
    const dates = [...listed.keys()];
    const before = this.#shared.get(key);
    if (row === undefined) return before ?? { messageId, first: dates[0]! };
    const first = moments.get(key);
    if (first !== undefined) return [...dates, ...moments.values()].some((sentAt) => sentAt !== first) ? { messageId, first } : undefined;
    // NOBODY CAN SAY WHICH ONE WAS COPIED. Of several that lie in one folder none is taken for it, or the next one stays away for good.
    if (before?.first === null && before.others === undefined) return before;
    const lieHere = new Set([...dates, ...rows.flatMap((its) => (liesIn(folder, its) ? (moments.get(its.naturalKeyHash) ?? []) : []))]);
    const areSeveral = isSeen && lieHere.size > 1;
    if (areSeveral && this.#isLookedFor(folder, row)) return { messageId, first: null };
    const surely = areSeveral ? lieHere : [...listed].filter(([sentAt, item]) => apart.has(sentAt) || cameLater(item, sentAt, row)).map(([sentAt]) => sentAt);
    const others = [...new Set([...(before?.others ?? []), ...surely])];
    return others.length === 0 ? undefined : { messageId, first: null, others };
  }

  /**
   * WHAT AN EARLIER RELEASE TOOK FOR ONE EMAIL IN TWO FOLDERS, and was two of them: the row in the second folder gets the key that the
   * email has from here on. It has its copy, and without this it would be copied once more, and the first copy would be nobody's.
   *
   * And that release gave its one row the number of the last one that it saw in its folder. So once that folder is read from its beginning,
   * the row gets the number of its own email, or none where that is there no more. One with a key of its own has none until then.
   */
  async #toldApart(folder: string, { isTheFirstTime }: HowItIsSeen, { key, messageId, listed, rows }: UnderOneId, moments: ReadonlyMap<string, number>): Promise<void> {
    const { tenantId, mappingId, ledger } = this.#of;
    const shared = this.#shared.get(key);
    const nobodyKnowsTheFirst = shared?.first === null && shared.others === undefined;
    for (const row of rows) {
      const sentAt = moments.get(row.naturalKeyHash);
      // Each email has a row of its own by now, and this is of none of them.
      if (nobodyKnowsTheFirst && sentAt === undefined && this.#isLookedFor(folder, row)) {
        await ledger.endRowOfNobody?.(tenantId, mappingId, row.naturalKeyHash);
        continue;
      }
      const own = this.keyOf(messageId, sentAt);
      let now = row.naturalKeyHash;
      if (own !== key) {
        // In three folders, it can be there twice.
        const taken = await ledger.find(tenantId, mappingId, 'email', own);
        const apart = taken && hasACopy(taken) ? { naturalKeyHash: placeKeyHash(own, row.collection ?? ''), placeOf: own } : { naturalKeyHash: own, placeOf: null };
        if (!(await ledger.renameItem?.(tenantId, mappingId, 'email', row.naturalKeyHash, apart))) continue;
        now = apart.naturalKeyHash;
        await ledger.recordSentAts?.(tenantId, mappingId, 'email', [{ naturalKeyHash: now, sentAt: sentAt! }]);
      }
      const isHere = row.collection === folder;
      if (isHere ? !isTheFirstTime : own === key) continue;
      const itself = isHere && sentAt !== undefined ? listed.get(sentAt) : undefined;
      await ledger.recordSourceRef?.(tenantId, mappingId, 'email', now, itself?.sourceRef ?? null);
    }
  }

  async #keep(): Promise<void> {
    const { tenantId, mappingId, cursors } = this.#of;
    const kept: Kept = {
      several: [...this.#shared.values()],
      read: [...this.#wasRead],
      ...(this.#wasEmpty.size > 0 ? { empty: [...this.#wasEmpty].filter((folder) => !this.#wasRead.has(folder)) } : {}),
      ...(this.#waited.size > 0 ? { waited: [...this.#waited].filter((folder) => !this.#wasRead.has(folder)) } : {}),
      ...(this.#hearsTheBin ? { hearsTheBin: true } : {}),
    };
    await cursors?.set(tenantId, mappingId, MESSAGE_IDS_OF_SEVERAL_KEY, { value: JSON.stringify(kept) });
  }
}

/** Whether a row has its email from this folder, or has followed it there. */
const liesIn = (folder: string, { collection, movedToCollection }: LedgerRecord): boolean => collection === folder || movedToCollection === folder;

/** Whether an email was sent, and came in, after this row's copy was made. Then it is another one, whatever its copy can say. */
function cameLater(item: MailItem, sentAt: number, { createdAt }: LedgerRecord): boolean {
  const made = Date.parse(createdAt) + CLOCKS_DIFFER_BY;
  return sentAt * 1000 > made && Date.parse(item.receivedAt) > made;
}
