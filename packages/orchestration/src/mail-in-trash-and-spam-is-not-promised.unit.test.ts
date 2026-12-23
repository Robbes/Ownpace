// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * MAIL IN TRASH AND SPAM IS NOT PROMISED BEFORE START (2026-12-23), on the
 * appliance's count, over a real ledger on PGlite.
 *
 * A pass leaves the folders the provider marks as Trash and Spam behind
 * (`excludeSpecialUse`). The count before *Start* did not know: the hook that
 * tells it (`isExcluded`) had no caller. So *Review and start* promised that
 * mail, a finished mailbox stood at "100 of about 150" for good, and somebody
 * who keeps mail in Deleted Items found out after the switch.
 *
 * Held here, over one mailbox:
 *
 *  1. the count promises exactly what the pass copies, by default and as the
 *     mapping file says otherwise;
 *  2. what stays behind is counted apart and by folder, and survives the
 *     store it is read back from;
 *  3. a message of the bin that the destination already holds is not counted
 *     as one we will keep there: it is not part of this migration;
 *  4. only the provider's own mark counts, never a folder's name.
 *
 * The managed count is `the-count-leaves-out-trash-and-spam.unit.test.ts`.
 */

import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { sql } from 'drizzle-orm';
import { createPgliteDb, PgDiscoveryStore, runMigrations, type LedgerDriver, type PgDatabase } from '@openmig/ledger';
import { asMappingId, asTenantId, parseMappingConfig, type MailFolder, type SpecialUse } from '@openmig/shared';
import { runShadowPass } from '@openmig/core';
import { MemoryLedger, MemorySource, MemoryTarget } from '../../core/src/__testing__/memory.ts';

const mailbox = vi.hoisted(() => ({ source: undefined as unknown, target: undefined as unknown }));

vi.mock('./build-deps.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./build-deps.ts')>()),
  buildDeps: async () => ({ source: mailbox.source, target: mailbox.target, close: async () => {} }),
}));

const { discoverAllDomains } = await import('./orchestration.ts');

const TENANT = '0d15ca4d-0000-4000-8000-000000000001';
const MAPPING = '0d15ca4d-0000-4000-8000-000000000002';

/** Each folder with its role and how many messages it holds. */
const FOLDERS: ReadonlyArray<readonly [string, SpecialUse, number]> = [
  ['INBOX', 'inbox', 3],
  ['Archive', 'archive', 2],
  ['Deleted Items', 'trash', 4],
  ['Junk', 'junk', 1],
  // Somebody's own folder, whatever they called it.
  ['Trash', 'normal', 1],
];

function theMailbox(): MemorySource {
  const source = new MemorySource();
  for (const [folder, , messages] of FOLDERS) {
    for (let n = 1; n <= messages; n += 1) {
      const messageId = `<${folder.replace(/\W/g, '')}-${n}@example.org>`;
      source.add({ folderPath: folder, messageId, rfc822: `Message-ID: ${messageId}\r\nSubject: ${folder}\r\n\r\nbody` });
    }
  }
  const listed = source.listFolders.bind(source);
  source.listFolders = async (): Promise<ReadonlyArray<MailFolder>> =>
    (await listed()).map((f) => ({ ...f, specialUse: FOLDERS.find(([name]) => name === f.path)![1] }));
  return source;
}

const mapping = (excludeSpecialUse?: SpecialUse[]) =>
  parseMappingConfig({
    tenantId: TENANT,
    mappingId: MAPPING,
    source: { type: 'imap-oauth2', host: 'imap.example.invalid', port: 993, user: 'a@example.org', auth: { kind: 'login', passwordFromEnv: 'NOPE' } },
    target: { type: 'jmap', baseUrl: 'https://jmap.example.invalid', user: 'a@example.org', auth: { kind: 'basic', passwordFromEnv: 'NOPE' } },
    ...(excludeSpecialUse ? { excludeSpecialUse } : {}),
  });

let driver: LedgerDriver;
let ledgerDb: PgDatabase;

beforeAll(async () => {
  const made = await createPgliteDb({});
  driver = made.driver;
  ledgerDb = made.db;
  await runMigrations({ driver, logger: () => {} });
  await ledgerDb.execute(sql`INSERT INTO tenant (id, name, status) VALUES (${TENANT}, 'counts', 'active')`);
  await ledgerDb.execute(
    sql`INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
        VALUES (${TENANT}, ${TENANT}, 'source', 'imap', 'fixture', 'connected', '{}'::jsonb)`,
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

/** The count as *Review and start* reads it back, and what a pass over the same mailbox copies. */
async function countAndCopy(excludeSpecialUse?: SpecialUse[], held: string[] = []) {
  const config = mapping(excludeSpecialUse);
  mailbox.source = theMailbox();
  mailbox.target = {
    listEntries: async function* () {
      for (const naturalKey of held) yield { naturalKey };
    },
  };
  const store = new PgDiscoveryStore(ledgerDb);
  await discoverAllDomains(config, store, asTenantId(TENANT), asMappingId(MAPPING), { ledgerDb });
  const [counted] = await store.getDiscovery(asTenantId(TENANT), asMappingId(MAPPING));
  const pass = await runShadowPass({
    sourceIsAuthorityOnExistence: true,
    stillTheAuthority: async () => true,
    tenantId: asTenantId(TENANT),
    mappingId: asMappingId(MAPPING),
    source: theMailbox(),
    target: new MemoryTarget(),
    ledger: new MemoryLedger(),
    ...(config.excludeSpecialUse ? { excludeSpecialUse: config.excludeSpecialUse } : {}),
  });
  return { counted: counted!, copied: pass.created };
}

describe('the count before Start, and the pass after it', () => {
  it('promises what the pass copies, and counts Trash and Spam apart, by folder', async () => {
    const { counted, copied } = await countAndCopy();
    expect(counted.lastError).toBeUndefined();
    expect(copied).toBe(6);
    expect(counted.items).toBe(copied);
    expect(counted.excludedItems).toBe(5);
    expect((counted.perCollection ?? []).filter((c) => c.excluded).map((c) => [c.name, c.excluded, c.items])).toEqual([
      ['Deleted Items', 'trash', 4],
      ['Junk', 'junk', 1],
    ]);
  });

  it.each([
    [[] as SpecialUse[], 11, undefined],
    [['junk'] as SpecialUse[], 10, 1],
  ])('says the same when the mapping file leaves out %j', async (excludeSpecialUse, items, leftOut) => {
    const { counted, copied } = await countAndCopy(excludeSpecialUse);
    expect(copied).toBe(items);
    expect(counted.items).toBe(items);
    expect(counted.excludedItems).toBe(leftOut);
  });

  it('does not say the destination’s copy of a deleted message will be kept as ours', async () => {
    const { counted } = await countAndCopy(undefined, ['<INBOX-1@example.org>', '<DeletedItems-1@example.org>']);
    expect(counted).toMatchObject({ targetExisting: 2, targetColliding: 1 });
  });
});
