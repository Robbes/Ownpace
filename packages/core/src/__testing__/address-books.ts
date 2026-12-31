// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * An old account with three address books, *Contacts*, *Work* and *Club*, and a new one, for the tests
 * of a contact in two books and of one that was put in another (0092 T22). The reader, the writer and
 * the pass are the real ones, and both accounts are a server that speaks CardDAV.
 *
 * One kind of old account names what changed and what left since the last listing, as a Nextcloud
 * does. The other lists the whole address book on every pass, so what left is told by its absence.
 */

import { asMappingId, asTenantId, type ContactTargetWriter } from '@openmig/shared';
import { CarddavSource } from '../../../connectors/src/carddav-source.ts';
import type { HttpRequestOptions, HttpResponse } from '../../../connectors/src/dav-http.types.ts';
import { CardDAVTargetWriter } from '../../../engines/src/carddav-target-writer.ts';
import { applyDeletion } from '../apply-deletion.ts';
import { runContactSync } from '../dav-sync.ts';
import { DavAccount, DAV_ACCOUNT_URL } from './dav-account.ts';
import { MemoryCursorStore, MemoryLedger } from './memory.ts';

export const TENANT = asTenantId('0092e220-e29b-41d4-a716-446655440001');
export const MAPPING = asMappingId('0092e220-e29b-41d4-a716-446655440002');

export const BOOKS = ['Contacts', 'Work', 'Club'] as const;
export type Book = (typeof BOOKS)[number];
const HOME = '/addressbooks/users/noor/';
const at = (book: Book) => `${HOME}${book.toLowerCase()}/`;
const numberOf = (card: string) => /^TEL:(.*?)\r?$/m.exec(card)?.[1] ?? '';

/** The old account. `names` is whether its server knows `sync-collection`. */
export class OldBooks extends DavAccount {
  readonly names: boolean;
  /** Every card that changed, in order; a token is a position in this log. */
  private readonly log: Array<{ readonly book: string; readonly href: string }> = [];
  private n = 0;

  constructor(names: boolean) {
    super();
    this.names = names;
    for (const book of BOOKS) this.has(at(book), book);
  }

  /** What a row calls that address book. */
  pathOf(book: Book): string {
    return new URL(DAV_ACCOUNT_URL).pathname + at(book);
  }

  /** Puts a card there, or another number on the one that is. */
  put(book: Book, uid: string, tel: string): void {
    const href = `${at(book)}${uid}.vcf`;
    const data = ['BEGIN:VCARD', 'VERSION:3.0', `UID:${uid}`, 'FN:Noor Voorbeeld', 'N:Voorbeeld;Noor;;;', `TEL:${tel}`, 'END:VCARD', ''].join('\r\n');
    this.collections.get(at(book))!.objects.set(href, { data, etag: `"v${(this.n += 1)}"` });
    this.log.push({ book: at(book), href });
  }

  remove(book: Book, uid: string): void {
    const href = `${at(book)}${uid}.vcf`;
    if (!this.collections.get(at(book))!.objects.delete(href)) throw new Error(`no ${uid} in ${book}`);
    this.log.push({ book: at(book), href });
  }

  /** Into the other book, as one does in Nextcloud's own app: the same card, under the same name. */
  move(uid: string, from: Book, to: Book): void {
    const { data } = this.collections.get(at(from))!.objects.get(`${at(from)}${uid}.vcf`)!;
    this.remove(from, uid);
    this.put(to, uid, numberOf(data));
  }

  override request(options: HttpRequestOptions): Promise<HttpResponse> {
    const body = String(options.body ?? '');
    if (options.method !== 'REPORT' || !body.includes('sync-collection')) return super.request(options);
    if (!this.names) return Promise.resolve({ status: 415, headers: {}, body: '' });
    const root = new URL(DAV_ACCOUNT_URL).pathname;
    const path = decodeURIComponent(new URL(options.url).pathname).slice(root.length);
    const objects = this.collections.get(path)!.objects;
    const token = /<D:sync-token>([^<]*)</.exec(body)?.[1] ?? '';
    const since = token === '' ? [...objects.keys()] : this.log.slice(Number(token)).filter(({ book }) => book === path).map(({ href }) => href);
    const parts = [...new Set(since)].map((href) => {
      const held = objects.get(href);
      return held
        ? `<d:response><d:href>${root}${href}</d:href><d:propstat><d:prop><d:getetag>${held.etag}</d:getetag><card:address-data>${held.data}</card:address-data></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`
        : `<d:response><d:href>${root}${href}</d:href><d:status>HTTP/1.1 404 Not Found</d:status></d:response>`;
    });
    return Promise.resolve({
      status: 207,
      headers: {},
      body: `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav">${parts.join('')}<d:sync-token>${this.log.length}</d:sync-token></d:multistatus>`,
    });
  }
}

/** A new account with one address book, that makes no second one, as at Cirrux. */
export class OneBook extends DavAccount {
  constructor() {
    super();
    this.has(at('Contacts'), 'Contacts');
  }

  override request(options: HttpRequestOptions): Promise<HttpResponse> {
    return options.method === 'MKCOL' ? Promise.resolve({ status: 501, headers: {}, body: '' }) : super.request(options);
  }
}

/** The migration of one to a new account, at a Nextcloud unless another account or writer is given. */
export function migration(
  old: OldBooks,
  { ledger = new MemoryLedger(), account = new DavAccount(), writer }: { ledger?: MemoryLedger; account?: DavAccount; writer?: ContactTargetWriter } = {},
) {
  const cursors = new MemoryCursorStore();
  // As the real ledger has it: a row that names no status is of a copy we made.
  const recordIfAbsent = ledger.recordIfAbsent.bind(ledger);
  ledger.recordIfAbsent = (record) => recordIfAbsent({ status: 'copied', ...record });
  const names = new Map(BOOKS.map((book) => [old.pathOf(book), book]));
  const source = new CarddavSource({ url: DAV_ACCOUNT_URL, username: 'noor', password: 'app-password' }, { httpClient: old });
  (source as unknown as { addressBookHomeSet: string }).addressBookHomeSet = new URL(DAV_ACCOUNT_URL).pathname + HOME;
  const target =
    writer ??
    new CardDAVTargetWriter({ url: DAV_ACCOUNT_URL, username: 'noor', password: 'app-password' }, { ledger, tenantId: TENANT, mappingId: MAPPING, httpClient: account });
  return {
    ledger,
    cursors,
    account,
    source,
    target,
    /** One pass. `switched` is one after the switch, when the old account decides nothing any more. */
    pass: (switched = false) =>
      runContactSync({
        tenantId: TENANT,
        mappingId: MAPPING,
        source,
        target,
        ledger,
        cursors,
        sourceIsAuthorityOnExistence: !switched,
        stillTheAuthority: async () => !switched,
      }),
    /** Each copy of a contact in the new account: the book it is in, and the number on it. */
    holds: (uid: string) =>
      [...account.collections.values()]
        .flatMap(({ name, objects }) => [...objects.values()].filter(({ data }) => data.includes(`UID:${uid}\r\n`)).map(({ data }) => `${name}: ${numberOf(data)}`))
        .sort(),
    /** What *Moved in the old account* asks about. */
    moves: async () =>
      (await ledger.listMoves(TENANT, MAPPING, 'contact'))
        .filter((move) => move.acknowledgedAt === undefined)
        .map((move) => `${names.get(move.from ?? '')} to ${names.get(move.to)}`),
    /** What *Deleted in the old account* asks about, by the book it was in. */
    offered: async () => {
      const rows = await ledger.listDeletions(TENANT, MAPPING, 'contact');
      const found = await Promise.all(rows.map((row) => ledger.find(TENANT, MAPPING, 'contact', row.naturalKeyHash)));
      return found.map((row) => names.get(row?.collection ?? '')).sort();
    },
    /** Its owner has a copy removed from the new account. */
    press: (key: string) =>
      applyDeletion(
        {
          tenantId: TENANT,
          mappingId: MAPPING,
          domain: 'contact',
          ledger,
          target,
          policy: 'apply_deletions',
          sourceIsAuthorityOnExistence: true,
          stillTheAuthority: async () => true,
        } as Parameters<typeof applyDeletion>[0],
        key,
      ),
  };
}

/** The two kinds, for `describe.each`. */
export const BOOK_KINDS: ReadonlyArray<readonly [string, () => OldBooks]> = [
  ['a Nextcloud, which names what changed and what left', () => new OldBooks(true)],
  ['a server that lists the whole address book every time', () => new OldBooks(false)],
];
