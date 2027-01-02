// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SIZE FOR MICROSOFT'S MAIL BEFORE START (workplan 0171 T14), on the
 * appliance, over a real ledger on PGlite.
 *
 * Microsoft's listing of mail gives no size with a message. So the last screen
 * before a start had none to show for a full mailbox, and told of 0 B to copy.
 * Exchange keeps how large a folder is as a whole, and the count asks it.
 *
 * Here the real builder, the real Graph source, the real count and store run
 * against a server that answers as Graph's pages describe it. That a real
 * account gives this property on a folder they do not say, so an account that
 * does not is held here too:
 *
 *  1. the sizes of the folders that are copied, added up and kept;
 *  2. an account that refuses the question: the count as it was, with no size;
 *  3. a migration of the last 90 days: no folder is asked, for it copies less
 *     than a folder holds.
 *
 * The managed count is `the-count-asks-how-large-a-mail-folder-is.unit.test.ts`.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { createPgliteDb, PgDiscoveryStore, runMigrations, type LedgerDriver, type PgDatabase } from '@openmig/ledger';
import { asMappingId, asTenantId, parseMappingConfig, resetLogLevel, setLogLevel, type RecentOnlySetting } from '@openmig/shared';
import { discoverAllDomains } from './orchestration.ts';

const TENANT = asTenantId('01710014-e29b-41d4-a716-446655440011');
const MAPPING = asMappingId('01710014-e29b-41d4-a716-446655440012');
const GRAPH = 'https://graph.microsoft.com/v1.0/me';

const FOLDERS = [
  { id: 'id-inbox', wellKnown: 'inbox', displayName: 'Inbox', messages: 3, bytes: 3_000_000_000 },
  { id: 'id-projects', displayName: 'Projects', messages: 2, bytes: 400_000_000 },
  { id: 'id-empty', displayName: 'Empty', messages: 0, bytes: 0 },
  { id: 'id-deleted', wellKnown: 'deleteditems', displayName: 'Deleted Items', messages: 4, bytes: 900_000_000 },
];

/** Whether the account says how large a folder is, and the folders it was asked that of. */
let saysSizes = true;
const sizesAsked: string[] = [];

/** Microsoft's sign-in and Graph, as far as the count asks them. Nothing else is there, the new account neither. */
async function answers(input: string | URL | Request): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input);
  const json = (status: number, body: unknown) => Response.json(body, { status });
  if (url.host === 'login.microsoftonline.com') return json(200, { access_token: 'placeholder', expires_in: 3600 });
  const path = `${url.origin}${url.pathname}`;
  if (!path.startsWith(`${GRAPH}/mailFolders`)) return json(404, {});
  const [, asked, listing] = /\/mailFolders(?:\/([^/]+))?(\/messages\/delta)?$/.exec(path) ?? [];
  if (asked === undefined) return json(200, { value: FOLDERS.map(({ id, displayName }) => ({ id, displayName })) });
  const folder = FOLDERS.find((f) => f.id === asked || f.wellKnown === asked);
  if (!folder) return json(404, {});
  if (listing !== undefined) {
    return json(200, {
      value: Array.from({ length: folder.messages }, (_, n) => ({
        id: `${folder.id}-${n}`,
        internetMessageId: `<${n}@${folder.id}.example.test>`,
        receivedDateTime: '2026-12-30T10:00:00Z',
        isRead: true,
      })),
      '@odata.deltaLink': `${GRAPH}/mailFolders/${folder.id}/messages/delta?$deltatoken=1`,
    });
  }
  // By the tag of `PidTagMessageSizeExtended`, and by nothing else.
  if (url.searchParams.get('$expand') === "singleValueExtendedProperties($filter=id eq 'Long 0x0E08')") {
    sizesAsked.push(folder.displayName);
    if (!saysSizes) return json(400, { error: { code: 'ErrorInvalidRequest', message: 'Not on a folder.' } });
    return json(200, { id: folder.id, singleValueExtendedProperties: [{ id: 'Long 0xe08', value: String(folder.bytes) }] });
  }
  return json(200, { id: folder.id, displayName: folder.displayName });
}

/** The mapping file, which names Microsoft's mail under `domains.mail`. */
const mapping = (recentOnly?: RecentOnlySetting) => {
  const source = { type: 'graph-mail', tenantId: 'consumers' };
  const target = { type: 'jmap', baseUrl: 'https://jmap.example.invalid', user: 'a@example.org', auth: { kind: 'basic', passwordFromEnv: 'NOPE' } };
  return parseMappingConfig({
    tenantId: TENANT,
    mappingId: MAPPING,
    source,
    target,
    domains: { mail: { enabled: true, source, target } },
    ...(recentOnly ? { recentOnly } : {}),
  });
};

let driver: LedgerDriver;
let ledgerDb: PgDatabase;

beforeAll(async () => {
  const opened = await createPgliteDb({});
  driver = opened.driver;
  ledgerDb = opened.db;
  await runMigrations({ driver, logger: () => {} });
  await ledgerDb.execute(sql`INSERT INTO tenant (id, name, status) VALUES (${TENANT}, 'sizes', 'active')`);
  await ledgerDb.execute(
    sql`INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
        VALUES (${TENANT}, ${TENANT}, 'source', 'o365', 'fixture', 'connected', '{}'::jsonb)`,
  );
  await ledgerDb.execute(
    sql`INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address)
        VALUES (${TENANT}, ${TENANT}, ${TENANT}, 'src', 'a@example.org')`,
  );
  await ledgerDb.execute(
    sql`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES (${MAPPING}, ${TENANT}, ${TENANT}, 'paused')`,
  );
}, 120_000);
afterAll(async () => {
  await driver?.end();
});
beforeEach(() => {
  saysSizes = true;
  sizesAsked.length = 0;
  vi.stubGlobal('fetch', answers);
  vi.stubEnv('OAUTH2_CLIENT_ID', 'entra-app-id');
  vi.stubEnv('OAUTH2_CLIENT_SECRET', '');
  vi.stubEnv('OAUTH2_REFRESH_TOKEN', 'placeholder');
  vi.stubEnv('NOPE', 'not-a-real-password');
  // The new account is not there to be read, which the count says in the log.
  setLogLevel('error');
});
afterEach(() => {
  resetLogLevel();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** The count as the last screen reads it back. */
async function count(recentOnly?: RecentOnlySetting) {
  const store = new PgDiscoveryStore(ledgerDb);
  await discoverAllDomains(mapping(recentOnly), store, TENANT, MAPPING, { ledgerDb });
  const [counted] = await store.getDiscovery(TENANT, MAPPING);
  expect(counted?.lastError).toBeUndefined();
  return counted!;
}

describe("the appliance's count of a Microsoft mailbox", () => {
  it('has the size that the folders say they have, without what stays behind', async () => {
    expect(await count()).toMatchObject({ items: 5, excludedItems: 4, bytes: 3_400_000_000 });
    // Not the empty one, nor Deleted Items, which is not copied.
    expect(sizesAsked).toEqual(['Inbox', 'Projects']);
  });

  it('is as it was where the account does not say it, and asks once', async () => {
    saysSizes = false;
    const counted = await count();
    expect(counted).toMatchObject({ items: 5, excludedItems: 4 });
    expect(counted).not.toHaveProperty('bytes');
    expect(sizesAsked).toEqual(['Inbox']);
  });

  it('has no size for a migration of the last 90 days, and asks no folder', async () => {
    const counted = await count({ days: 90, anchor: '2027-01-02T00:00:00.000Z' });
    expect(counted.items).toBe(5);
    expect(counted).not.toHaveProperty('bytes');
    expect(sizesAsked).toEqual([]);
  });
});
