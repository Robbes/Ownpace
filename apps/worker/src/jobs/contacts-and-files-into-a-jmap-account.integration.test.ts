// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * CONTACTS AND FILES INTO A JMAP ACCOUNT, THE WHOLE PASS (workplan 0031 T2 and
 * T3; 2026-12-24).
 *
 * The service offers a JMAP server as the destination for contacts and for
 * files. Each writer had its test against a real Stalwart, and so had the loop
 * over it. The pass a customer gets, which reads both accounts from their rows,
 * had none for these two, and the nightly gates write JMAP mail alone. Here the
 * managed job runs whole, once per kind, into a real Stalwart account.
 *
 *  1. The first pass copies what is there.
 *  2. The next one writes nothing: the server's own state is what it was.
 *  3. One that changed on the old side is changed in place. For a contact, what
 *     was taken off the card there is taken off here.
 *  4. One that somebody changed on the new side stays as they left it, and the
 *     copy is theirs from then on.
 *
 * The old account is a small CardDAV and WebDAV server of this file's own,
 * which an operator admits by name. The DAV sources meet a real Nextcloud in
 * their own files. What Stalwart refuses, and a card, a file or a folder that
 * it does not give at once, are in the writers' files: `jmap-contact-target` and
 * `jmap-file-target.integration.test.ts`.
 *
 * UUID families: `0031c000-e29b-41d4-a716-4466554400XX` for the contacts and
 * `0031f000-…` for the files, built from a prefix.
 */

process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SecretStore } from '@openmig/core/secret-store';
import { createPgDb, PgLedger } from '@openmig/ledger';
import { asMappingId, asTenantId, contactNaturalKeyHash, fileContentHash, fileNaturalKeyHash } from '@openmig/shared';
import { JmapFileTarget } from '../../../../packages/connectors/src/jmap-file-target.ts';
import { askJmap, destroyJmapFixtures } from '../../../../packages/connectors/src/__testing__/jmap-fixture-cleanup.ts';
import { asAppUser, asSystemRole, byName, NOTHING_ASKED } from '../../../../packages/testing/src/managed-job.ts';
import { seedMigration } from '../../../../packages/testing/src/seeded-migration.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

const JMAP_URL = process.env.STALWART_JMAP_URL;

if (!JMAP_URL) {
  console.warn('[contacts-and-files-into-a-jmap-account] Skipping: Stalwart not available. Set STALWART_JMAP_URL to enable.');
  describe.skip('contacts and files into a JMAP account, the whole pass (Stalwart)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const RUN = randomUUID().slice(0, 8);
  const FOLDER = `Verslagen ${RUN}`;

  /** The new account. Its host by name: an operator admits a host by name, never by address. */
  const JMAP = new URL(JMAP_URL);
  JMAP.hostname = byName(JMAP.hostname);
  const NEW = {
    baseUrl: JMAP.origin,
    username: process.env.STALWART_JMAP_USERNAME || 'target@dev.local',
    password: process.env.STALWART_JMAP_PASSWORD || 'target_password',
  };

  /** The old account: one address book with cards in it, and one folder with files in it. */
  const OLD = { username: 'noor@old.example.test', password: 'the old account of this test' };
  const book = new Map<string, { text: string; etag: string }>();
  const folder = new Map<string, { text: string; etag: string }>();
  let changes = 0;
  const holds = (text: string) => ({ text, etag: `"${(changes += 1)}"` });

  const one = (href: string, props: string): string =>
    `<d:response><d:href>${encodeURI(href)}</d:href><d:propstat><d:prop>${props}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
  const COLLECTION = '<d:resourcetype><d:collection/></d:resourcetype>';
  /** What it lists at each address, by the method and the path without its last slash. */
  const listings: Record<string, () => string[]> = {
    'PROPFIND ': () => [one('/', '<c:addressbook-home-set><d:href>/books/</d:href></c:addressbook-home-set>')],
    'PROPFIND /books': () => [
      one('/books/', COLLECTION),
      one('/books/contacts/', '<d:displayname>Contacts</d:displayname><d:resourcetype><d:collection/><c:addressbook/></d:resourcetype>'),
    ],
    'REPORT /books/contacts': () =>
      [...book].map(([uid, { text, etag }]) =>
        one(`/books/contacts/${uid}.vcf`, `<d:getetag>${etag}</d:getetag><c:address-data>${text}</c:address-data>`),
      ),
    'PROPFIND /files': () => [one('/files/', COLLECTION), one(`/files/${FOLDER}/`, COLLECTION)],
    [`PROPFIND /files/${FOLDER}`]: () => [
      one(`/files/${FOLDER}/`, COLLECTION),
      ...[...folder].map(([name, { text, etag }]) =>
        one(
          `/files/${FOLDER}/${name}`,
          `<d:resourcetype/><d:getetag>${etag}</d:getetag><d:getcontentlength>${Buffer.byteLength(text)}</d:getcontentlength><d:getcontenttype>text/plain</d:getcontenttype>`,
        ),
      ),
    ],
  };
  const oldAccount = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://old').pathname).replace(/\/$/, '');
    if (req.headers.authorization !== `Basic ${Buffer.from(`${OLD.username}:${OLD.password}`).toString('base64')}`) {
      res.writeHead(401).end();
      return;
    }
    const file = req.method === 'GET' ? folder.get(path.slice(`/files/${FOLDER}/`.length)) : undefined;
    const listed = listings[`${req.method} ${path}`]?.();
    if (file) {
      res.writeHead(200, { 'content-type': 'text/plain' }).end(file.text);
    } else if (listed) {
      res
        .writeHead(207, { 'content-type': 'application/xml' })
        .end(`<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav">${listed.join('')}</d:multistatus>`);
    } else {
      res.writeHead(404).end();
    }
  });

  /** A sign-in as the create door stores it. */
  const stored = (who: { username: string; password: string }): string =>
    JSON.stringify(SecretStore.encryptCredentials({ username: who.username, password: who.password }).encrypted);

  const text = (words: string): Uint8Array => new TextEncoder().encode(words);
  const cards = { ...NEW, type: 'ContactCard' } as const;
  const drive = () => new JmapFileTarget(NEW);

  /** One kind: its rows, the two items a test puts on the old side, and what stands on the new one. */
  interface Kind {
    readonly name: string;
    readonly domain: 'contact' | 'file';
    readonly prefix: string;
    readonly type: 'ContactCard' | 'FileNode';
    /** The old account's row: its kind, and what stands behind the server's name. */
    readonly source: { readonly kind: string; readonly path: string };
    /** The two items, by the key the ledger has them under. */
    readonly keys: readonly [string, string];
    /** What the item says on the old side from now on. */
    readonly put: (item: 0 | 1, words: string) => void;
    /** What the new side holds of an item: how many copies there are, and which of these words are in them. */
    readonly held: (item: 0 | 1, words: readonly string[]) => Promise<{ copies: number; says: string[] }>;
    /** Somebody changes their copy on the new side. */
    readonly edit: (item: 0 | 1, id: string, words: string) => Promise<void>;
  }

  const uid = (item: 0 | 1): string => `openmig-pass-${RUN}-${item}`;
  const path = (item: 0 | 1): string => `${FOLDER}/verslag ${item}.txt`;

  const KINDS: readonly Kind[] = [
    {
      name: 'contacts, from a CardDAV account',
      domain: 'contact',
      prefix: '0031c000-e29b-41d4-a716-4466554400',
      type: 'ContactCard',
      source: { kind: 'carddav', path: '/' },
      keys: [contactNaturalKeyHash(uid(0)), contactNaturalKeyHash(uid(1))],
      put: (item, words) =>
        void book.set(
          uid(item),
          holds(['BEGIN:VCARD', 'VERSION:4.0', `UID:${uid(item)}`, `FN:Contact ${item}`, ...words.split('; '), 'END:VCARD', ''].join('\r\n')),
        ),
      held: async (item, words) => {
        const { ids } = await askJmap<{ ids: string[] }>(cards, 'ContactCard/query', { filter: { uid: uid(item) } });
        const { list } = await askJmap<{ list: unknown[] }>(cards, 'ContactCard/get', { ids });
        return { copies: list.length, says: words.filter((word) => JSON.stringify(list).includes(word)) };
      },
      edit: async (_item, id, words) => {
        const { notUpdated } = await askJmap<{ notUpdated?: object | null }>(cards, 'ContactCard/set', {
          update: { [id]: { notes: { k1: { note: words } } } },
        });
        expect(notUpdated ?? {}, 'the server did not take the edit this case is about').toEqual({});
      },
    },
    {
      name: 'files, from a WebDAV account',
      domain: 'file',
      prefix: '0031f000-e29b-41d4-a716-4466554400',
      type: 'FileNode',
      source: { kind: 'webdav', path: '/files/' },
      keys: [fileNaturalKeyHash(path(0)), fileNaturalKeyHash(path(1))],
      put: (item, words) => void folder.set(`verslag ${item}.txt`, holds(words)),
      held: async (item, words) => {
        const target = drive();
        const { list } = await askJmap<{ list: Array<{ name: string; parentId: string | null; id: string }> }>(
          { ...NEW, type: 'FileNode' },
          'FileNode/get',
          { ids: null, properties: ['id', 'name', 'parentId'] },
        );
        const parentId = list.find((node) => node.name === FOLDER)?.id;
        const copies = list.filter((node) => node.parentId === parentId && node.name === `verslag ${item}.txt`).length;
        for await (const entry of target.listEntries()) {
          if (entry.naturalKey !== path(item)) continue;
          const hash = await target.contentHashFor(entry);
          return { copies, says: words.filter((word) => fileContentHash(text(word)) === hash) };
        }
        return { copies, says: [] };
      },
      edit: async (item, _id, words) => {
        // Another program on the same account: it holds no version, so it writes over whatever is there.
        const theirs = { path: path(item), isDirectory: false, size: words.length, modifiedAt: '2026-12-24T10:00:00Z', sourceRef: '' };
        await drive().upsertFile('', { item: theirs, content: text(words) }, { overwrite: true });
      },
    },
  ];

  /** What each item says over time. A contact's is its lines, a file's its whole text. */
  const WORDS = {
    contact: {
      first: 'TEL;TYPE=CELL:+31600000001; NOTE:belt liever na zessen',
      later: 'EMAIL:noor@example.org',
      theirs: 'spreek ik liever in de ochtend',
      /** What to look for on the new side, for each of those. */
      seen: { first: ['+31600000001', 'belt liever na zessen'], later: ['noor@example.org'], theirs: ['spreek ik liever in de ochtend'] },
    },
    file: {
      first: 'het verslag van maandag\n',
      later: 'het verslag van dinsdag, en het is langer\n',
      theirs: 'wat iemand er op de nieuwe schijf van maakte\n',
      seen: {
        first: ['het verslag van maandag\n'],
        later: ['het verslag van dinsdag, en het is langer\n'],
        theirs: ['wat iemand er op de nieuwe schijf van maakte\n'],
      },
    },
  } as const;

  describe('contacts and files into a JMAP account, the whole pass (Stalwart)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    let run: (tenantId: string, mappingId: string) => Promise<unknown>;

    beforeAll(async () => {
      oldAccount.listen(0, 'localhost');
      await once(oldAccount, 'listening');
      const old = `http://localhost:${(oldAccount.address() as AddressInfo).port}`;

      for (const kind of KINDS) {
        await seedMigration(db.$pool, kind.prefix, {
          source: { kind: kind.source.kind, config: { host: '', url: `${old}${kind.source.path}` }, secretRef: stored(OLD) },
          target: {
            kind: 'jmap',
            // As the create door stores it: the whole address beside its parts.
            config: {
              host: JMAP.hostname,
              port: Number(JMAP.port),
              useSsl: false,
              type: 'jmap',
              baseUrl: JMAP.origin,
              user: NEW.username,
            },
            secretRef: stored(NEW),
          },
        });
        await db.$pool.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [
          `${kind.prefix}01`,
          `${kind.prefix}02`,
          kind.domain,
        ]);
      }

      // The worker's environment, before the job is imported. The Alpha holds nobody at a ceiling.
      vi.stubEnv('APP_DATABASE_URL', asAppUser(PG_CONNECTION_STRING));
      vi.stubEnv('SYSTEM_DATABASE_URL', asSystemRole(PG_CONNECTION_STRING));
      vi.stubEnv('OWNPACE_REACHABLE_HOSTS', [...new Set(['localhost', JMAP.hostname])].join(','));
      vi.stubEnv('OWNPACE_STAGE', 'alpha');
      const { runDeltaSyncRun } = await import('./run-delta-sync.ts');
      run = (tenantId, mappingId) => runDeltaSyncRun({ tenantId, mappingId }, NOTHING_ASKED);
    }, 180_000);

    afterAll(async () => {
      // What the passes put on the new side, by the ledger's own rows, and then the folders the files were in.
      for (const kind of KINDS) {
        const tenant = `${kind.prefix}01`;
        const { rows } = await db.$pool.query<{ id: string }>(
          `SELECT target_ref->>'id' AS id FROM item WHERE tenant_id = $1 AND target_ref->>'id' <> ''`,
          [tenant],
        );
        await destroyJmapFixtures({ ...NEW, type: kind.type, ids: rows.map((row) => row.id) });
        await db.$pool.query('DELETE FROM app_event WHERE tenant_id = $1', [tenant]);
        await db.$pool.query('DELETE FROM tenant WHERE id = $1', [tenant]);
      }
      const { list } = await askJmap<{ list: Array<{ id: string; name: string }> }>({ ...NEW, type: 'FileNode' }, 'FileNode/get', {
        ids: null,
        properties: ['id', 'name'],
      });
      await destroyJmapFixtures({ ...NEW, type: 'FileNode', ids: list.filter((node) => node.name.endsWith(RUN)).map((node) => node.id) });
      await db.close();
      oldAccount.closeAllConnections();
      oldAccount.close();
      vi.unstubAllEnvs();
    }, 180_000);

    describe.each(KINDS)('$name', (kind) => {
      const tenant = asTenantId(`${kind.prefix}01`);
      const mapping = asMappingId(`${kind.prefix}02`);
      const words = WORDS[kind.domain];

      /** A pass, and what it counted for this data type. */
      const pass = async () =>
        ((await run(tenant, mapping)) as { domains: Record<string, { created: number; updated: number }> }).domains[kind.domain];
      const row = (item: 0 | 1) => ledger.find(tenant, mapping, kind.domain, kind.keys[item]);
      /** The server's own word for whether anything of this kind changed in the account (RFC 8620 §5.1). */
      const stateOfTheNewSide = async (): Promise<string> =>
        (await askJmap<{ state: string }>({ ...NEW, type: kind.type }, `${kind.type}/get`, { ids: [] })).state;
      const status = async () =>
        (
          await db.$pool.query<{ state: string; last_error: string | null }>(
            'SELECT state, last_error FROM migration_status WHERE mapping_id = $1 AND domain = $2',
            [mapping, kind.domain],
          )
        ).rows[0];

      it('copies what is there, and the first copy is complete', async () => {
        kind.put(0, words.first);
        kind.put(1, words.first);

        await pass();

        expect(await status()).toEqual({ state: 'completed', last_error: null });
        for (const item of [0, 1] as const) {
          expect(await row(item)).toMatchObject({ status: 'copied', targetVersion: expect.stringMatching(/^[0-9a-f]{64}$/) });
          expect(await kind.held(item, words.seen.first)).toEqual({ copies: 1, says: words.seen.first });
        }
      }, 120_000);

      it('writes nothing on the next pass', async () => {
        const before = await stateOfTheNewSide();

        expect(await pass()).toMatchObject({ created: 0, updated: 0 });

        expect(await stateOfTheNewSide()).toBe(before);
      }, 120_000);

      it('changes in place the one that changed on the old side, and no other', async () => {
        const other = await row(1);
        kind.put(0, words.later);

        expect(await pass()).toMatchObject({ created: 0, updated: 1 });

        expect(await kind.held(0, [...words.seen.first, ...words.seen.later])).toEqual({ copies: 1, says: words.seen.later });
        expect(await row(0)).toMatchObject({ status: 'updated' });
        expect(await row(1)).toEqual(other);
      }, 120_000);

      it('leaves the one somebody changed on the new side, and counts it as theirs from then on', async () => {
        await kind.edit(1, (await row(1))!.targetId, words.theirs);
        kind.put(1, words.later);

        expect(await pass()).toMatchObject({ created: 0, updated: 0 });

        expect(await kind.held(1, [...words.seen.later, ...words.seen.theirs])).toEqual({ copies: 1, says: words.seen.theirs });
        expect(await row(1)).toMatchObject({ status: 'adopted' });
      }, 120_000);
    });
  });
}
