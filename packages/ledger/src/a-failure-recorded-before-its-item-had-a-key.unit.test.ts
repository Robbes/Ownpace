// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FAILURE RECORDED BEFORE ITS ITEM HAD A KEY (2026-12-23), on PGlite.
 *
 * The SQL half of `packages/core/src/a-message-nothing-could-name.unit.test.ts`
 * and `an-item-a-listing-could-not-read.unit.test.ts`: the real mail pass, and
 * the real contact pass over the real CardDAV source, on the real tables.
 *
 * What only the tables can say: that such a row stands on Failures under its
 * folder, and its name where one may be kept; that the Check counts it, because the item is missing, and
 * counts it no more once it was read or left behind; and that its reference
 * never answers for a copy when the old system reports a removal.
 *
 * And the address book that read as empty: with a server that names its cards
 * without their data, one removed card beside them was enough for the pass to
 * keep the token and copy nothing, neither what was there nor what came later.
 *
 * UUID family b1500000-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { MAX_ITEM_ATTEMPTS } from '@openmig/shared';
import type {
  ContactTargetWriter,
  CursorStore,
  Ledger,
  MailItem,
  MappingId,
  RawMessage,
  TenantId,
} from '@openmig/shared';
import { CarddavSource } from '../../connectors/src/carddav-source.ts';
import type { HttpClient } from '../../connectors/src/dav-http.types.ts';
import { runContactSync } from '../../core/src/dav-sync.ts';
import { runShadowPass } from '../../core/src/reconcile.ts';
import { MemorySource, MemoryTarget } from '../../core/src/__testing__/memory.ts';
import { createLedgerVerificationReader } from './verification-queries.ts';
import { pgliteDriver, runMigrations, withTenant, PgCursorStore, PgLedger } from './index.ts';
import type { LedgerDriver } from './index.ts';

const TENANT = 'b1500000-e29b-41d4-a716-446655440001' as TenantId;
const CONN = 'b1500000-e29b-41d4-a716-446655440011';
const BOX = 'b1500000-e29b-41d4-a716-446655440021';
const MAPPING = 'b1500000-e29b-41d4-a716-446655440031' as MappingId;

let driver: LedgerDriver;

type Db = Parameters<Parameters<typeof withTenant>[2]>[0];
/** A store whose every call is its own transaction, as `app_user`, on the real SQL. */
const perCall = <T extends object>(on: (db: Db) => object): T =>
  new Proxy({} as T, {
    get:
      (_target, method: string) =>
      (...args: unknown[]) =>
        withTenant(driver, TENANT, async (db) =>
          (on(db) as Record<string, (...a: unknown[]) => Promise<unknown>>)[method]!(...args),
        ),
  });
// No `findMany`, which a proxy would claim to have: the loop asks item by item.
const ledger = new Proxy(perCall<Ledger>((db) => new PgLedger(db)), {
  get: (inner, method: string) => (method === 'findMany' ? undefined : inner[method as keyof Ledger]),
});
const cursors = perCall<CursorStore>((db) => new PgCursorStore(db));
const onRecord = (domain: 'email' | 'contact') =>
  withTenant(driver, TENANT, (db) => createLedgerVerificationReader({ db }).countItems(TENANT, MAPPING, domain));

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  const conn = await driver.acquire();
  try {
    const q = (sql: string, p: unknown[] = []) => conn.query(sql, p);
    await q('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'keyless']);
    await q(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1,$2,'source','imap','i','{}'::jsonb,'connected')`,
      [CONN, TENANT],
    );
    await q(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
       VALUES ($1,$2,$3,'user','m@example.invalid')`,
      [BOX, TENANT, CONN],
    );
    await q(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`,
      [MAPPING, TENANT, BOX],
    );
  } finally {
    await conn.release();
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  const conn = await driver.acquire();
  try {
    await conn.query('DELETE FROM item WHERE mapping_id = $1', [MAPPING]);
  } finally {
    await conn.release();
  }
  await cursors.clear(TENANT, MAPPING);
});

const common = {
  tenantId: TENANT,
  mappingId: MAPPING,
  ledger,
  cursors,
  concurrency: 1,
  sourceIsAuthorityOnExistence: true,
  stillTheAuthority: async () => true,
};

describe('a message without a Message-ID whose fetch fails', () => {
  class FlakyMailbox extends MemorySource {
    failing = false;
    override async listSince(...args: Parameters<MemorySource['listSince']>) {
      const listed = await super.listSince(...args);
      return { ...listed, items: listed.items.map((i) => (i.messageId ? i : { ...i, subject: 'Factuur 12' })) };
    }
    override fetch(item: MailItem): Promise<RawMessage> {
      return this.failing && !item.messageId ? Promise.reject(new Error('socket hang up')) : super.fetch(item);
    }
  }

  it('stands on Failures by its folder, counts as missing, and is over once it was read', async () => {
    const source = new FlakyMailbox();
    source.add({ folderPath: 'INBOX', messageId: '<a@example.org>', rfc822: 'Message-ID: <a@example.org>\r\n\r\nhi' });
    source.add({ folderPath: 'INBOX', messageId: '', rfc822: 'Subject: Factuur 12\r\n\r\nthe invoice' });
    source.failing = true;
    const target = new MemoryTarget();
    const pass = () => runShadowPass({ ...common, source, target });

    await pass();
    await pass();
    const standing = await ledger.listFailures(TENANT, MAPPING, 'email');
    expect(standing).toEqual([
      expect.objectContaining({
        collection: 'INBOX',
        attempts: 2,
        category: 'network',
        lastError: 'socket hang up',
        needsDecision: false,
      }),
    ]);
    // The listing had its Subject; one is kept once the message has been fetched.
    expect(standing[0]!.displayName).toBeUndefined();
    expect(await onRecord('email'), 'the Check: two messages, one of them on the target').toBe(2);
    expect(target.size()).toBe(1);

    source.failing = false;
    await pass();
    expect(target.size()).toBe(2);
    expect(await ledger.listFailures(TENANT, MAPPING, 'email')).toEqual([]);
    expect(await onRecord('email'), 'and still two').toBe(2);
    // The reference is the copy's own row's, not the closed failure's.
    expect(await ledger.findBySourceRef(TENANT, MAPPING, 'email', 'INBOX:2')).toMatchObject({ status: 'copied' });

    // Failing on a later full listing, it is counted from one again.
    source.failing = true;
    await cursors.clear(TENANT, MAPPING);
    await pass();
    expect(await ledger.listFailures(TENANT, MAPPING, 'email')).toEqual([expect.objectContaining({ attempts: 1 })]);
  });
});

describe('an address book whose server names its cards without their data', () => {
  const BOOK = '/dav/addressbooks/bas/friends/';
  const having = (href: string, props: string) =>
    `<d:response><d:href>${href}</d:href><d:propstat><d:prop><d:getetag>"1"</d:getetag>${props}</d:prop>` +
    '<d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>';
  const card = (name: string, ...lines: string[]) =>
    having(
      `${BOOK}${name}.vcf`,
      `<c:address-data>${['BEGIN:VCARD', 'VERSION:3.0', `FN:${name}`, ...lines, 'END:VCARD'].join('\r\n')}</c:address-data>`,
    );

  /** Answers `sync-collection` with hrefs and one removal, and the whole listing with `book`. */
  function account(book: { cards: string[] }) {
    const answer = (inside: string) => ({
      status: 207,
      headers: {},
      body: `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav">${inside}</d:multistatus>`,
    });
    const httpClient: HttpClient = {
      request: async ({ method, body }) => {
        if (method === 'PROPFIND' && String(body).includes('resourcetype')) {
          return answer(having(BOOK, '<d:resourcetype><d:collection/><c:addressbook/></d:resourcetype><d:displayname>Friends</d:displayname>'));
        }
        if (method !== 'REPORT') return { status: 404, headers: {}, body: '' };
        if (String(body).includes('addressbook-query')) return answer(book.cards.join(''));
        const hrefs = book.cards.map((c) => having(/<d:href>([^<]+)/.exec(c)![1]!, '')).join('');
        const removed = `<d:response><d:href>${BOOK}old.vcf</d:href><d:status>HTTP/1.1 404 Not Found</d:status></d:response>`;
        return answer(`${hrefs}${removed}<d:sync-token>t1</d:sync-token>`);
      },
    };
    const written: string[] = [];
    const target = {
      ensureContactFolder: async () => 'friends',
      upsertContact: async (_folder: string, raw: { item: { uid: string } }) => {
        written.push(raw.item.uid);
        return { targetId: `t-${raw.item.uid}`, created: true };
      },
      findContactByNaturalKey: async () => undefined,
    } as unknown as ContactTargetWriter;
    const source = new CarddavSource({ url: 'https://dav.example.org/', username: 'bas', password: 'pw' }, { httpClient });
    return { written, pass: () => runContactSync({ ...common, source, target }) };
  }

  it('has every card copied, and the one that cannot be read on Failures until its owner decides', async () => {
    const book = { cards: [card('Anna', 'UID:a'), card('Piet', 'UID:p'), card('Joke')] };
    const { written, pass } = account(book);
    await pass();
    expect(written).toEqual(['a', 'p']);
    expect(await ledger.listFailures(TENANT, MAPPING, 'contact')).toEqual([
      expect.objectContaining({
        displayName: 'Joke',
        collection: BOOK,
        attempts: 1,
        lastError: expect.stringContaining('no UID'),
        category: 'unknown',
      }),
    ]);
    expect(await onRecord('contact')).toBe(3);

    for (let n = 1; n < MAX_ITEM_ATTEMPTS; n += 1) await pass();
    const waiting = await ledger.listFailures(TENANT, MAPPING, 'contact');
    expect(waiting).toEqual([expect.objectContaining({ attempts: MAX_ITEM_ATTEMPTS, needsDecision: true })]);
    await pass();
    expect(await ledger.listFailures(TENANT, MAPPING, 'contact'), 'not one attempt more').toEqual(waiting);

    // Left behind: the Check no longer holds it against the migration.
    await ledger.resolveFailure(TENANT, MAPPING, waiting[0]!.naturalKeyHash, 'accept');
    await pass();
    expect(await ledger.listFailures(TENANT, MAPPING, 'contact')).toEqual([]);
    expect(await onRecord('contact')).toBe(2);
    expect(written, 'and nothing was written twice').toEqual(['a', 'p']);

    // A card added after all that, with the token of the passes before it.
    book.cards.push(card('Kees', 'UID:k'));
    await pass();
    expect(written).toEqual(['a', 'p', 'k']);
  });

  it('has a card copied once it can be read, and its failure closed', async () => {
    const book = { cards: [card('Joke')] };
    const { written, pass } = account(book);
    await pass();
    expect(await ledger.listFailures(TENANT, MAPPING, 'contact')).toHaveLength(1);
    book.cards = [card('Joke', 'UID:j')];
    await pass();
    expect(written).toEqual(['j']);
    expect(await ledger.listFailures(TENANT, MAPPING, 'contact')).toEqual([]);
    expect(await onRecord('contact')).toBe(1);
  });
});
