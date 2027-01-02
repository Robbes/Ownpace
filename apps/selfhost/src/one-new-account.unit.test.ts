// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE NEW ACCOUNT FOR TWO MIGRATIONS OF THE APPLIANCE (0092 T24, 2027-01-01).
 *
 * Two old mailboxes that hold one mail have one copy of it in the new one. The press that removes it asks whether the
 * other still has the mail. On the appliance it got no answer, unless the new account was one over JMAP: the database
 * had a placeholder for it, another one per migration. So the copy went.
 *
 * First the rule, over the accounts in the files. Then the real appliance on PGlite, started on two files, and the
 * press over its own HTTP, with the new mail server stood in for.
 *
 * UUID family 00920241-…, unused elsewhere in the repo.
 */
import { afterAll, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver } from '@openmig/ledger';
import { asMappingId, type DiscoveryDomain, type RemovalResult } from '@openmig/shared';
import { mappingSeed, uuidFromString, type LoadedMapping } from './config-dir.ts';
import { start } from './index.ts';
import { othersIntoOneNewAccount } from './one-new-account.ts';

const removed = vi.hoisted(() => [] as string[]);
vi.mock('@openmig/connectors', async (importOriginal) => {
  const real = await importOriginal<typeof import('@openmig/connectors')>();
  return {
    ...real,
    ImapFlowDavMailTarget: class {
      removeItem(uid: string): Promise<RemovalResult> {
        removed.push(uid);
        return Promise.resolve({ kind: 'binned' });
      }
      close(): Promise<void> {
        return Promise.resolve();
      }
    },
  };
});

const TENANT = '00920241-e29b-41d4-a716-446655440001';
const PRIVATE = '00920241-e29b-41d4-a716-446655440002';
const WORK = '00920241-e29b-41d4-a716-446655440003';
const auth = { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_ONE_NEW_ACCOUNT' };
const mailbox = (user: string, host = '127.0.0.1') => ({ type: 'imap-oauth2', host, port: 1, user, auth });
const newMailbox = (user: string, host = '127.0.0.1') => ({ type: 'imap-dav', host, port: 1, user, auth });
const dav = (type: string, user: string, url = 'https://cloud.example.org/remote.php/dav') => ({ type, url, user, auth });

describe('two migrations of the appliance', () => {
  type Config = Record<string, unknown>;
  /** What the first is told of the second. */
  const told = (one: Config, other: Config, domain: DiscoveryDomain = 'email') => {
    const mapping = (mailboxMappingId: string, config: Config) => ({ path: 'x', mailboxMappingId, config: { tenantId: TENANT, ...config } }) as unknown as LoadedMapping;
    const { mine, others } = othersIntoOneNewAccount([mapping('one', one), mapping('other', other)])(asMappingId('one'), domain);
    expect(mine.id).toBe('one');
    return others;
  };
  const [anna, work] = [mailbox('anna@old.example'), mailbox('a.bakker@work.example')];
  const jmap = (user: string, baseUrl: string) => ({ type: 'jmap', baseUrl, user, auth: { kind: 'basic', passwordFromEnv: 'X' } });

  it.each<[string, Config, Config]>([
    ['over IMAP', { source: anna, target: newMailbox('anna@new.example') }, { source: work, target: newMailbox('Anna@new.example') }],
    ['over JMAP', { source: anna, target: jmap('anna', 'https://mail.example.org') }, { source: work, target: jmap('anna', 'https://mail.example.org:8443') }],
    // A provider has a host for each. Two migrations to one account were two accounts, and neither looked at what the other had found there (2027-01-02).
    ['one over JMAP and one over IMAP, each at a host of its own', { source: anna, target: jmap('anna@new.example', 'https://api.new.example') }, { source: work, target: newMailbox('Anna@new.example', 'imap.new.example') }],
    ['where no file says whose the old ones are', { source: { type: 'google-drive' }, target: dav('webdav', 'anna') }, { source: { type: 'google-drive' }, target: dav('webdav', 'anna') }],
  ])('bring two old accounts to one new one: %s', (_what, one, other) => {
    expect(told(one, other)).toEqual([{ id: 'other', intoFolder: undefined }]);
  });

  it.each<[string, Config, Config]>([
    ['another name', { source: anna, target: newMailbox('anna') }, { source: work, target: newMailbox('bram') }],
    ['another host', { source: anna, target: newMailbox('anna', 'one.example') }, { source: work, target: newMailbox('anna', 'two.example') }],
    ['another host over the same protocol, whatever the name', { source: anna, target: newMailbox('anna@new.example', 'one.example') }, { source: work, target: newMailbox('anna@new.example', 'two.example') }],
    ['another host over another protocol, where the name is no address', { source: anna, target: jmap('anna', 'https://one.example') }, { source: work, target: newMailbox('anna', 'two.example') }],
    ['another organisation', { source: anna, target: newMailbox('anna') }, { tenantId: 'another', source: work, target: newMailbox('anna') }],
    ['the same old account, brought in two parts', { source: anna, target: newMailbox('anna') }, { source: mailbox('Anna@old.example'), target: newMailbox('anna') }],
  ])('do not, at %s', (_what, one, other) => {
    expect(told(one, other)).toEqual([]);
  });

  it('by the accounts of the data type that is asked about, and with the folder of each', () => {
    const files = (user: string) => ({ files: { enabled: true, source: dav('webdav', user, 'https://old.example/dav'), target: dav('webdav', 'anna') } });
    const one = { source: anna, target: newMailbox('anna'), domains: files('anna'), targetFolderPrefix: 'Home' };
    const other = { source: work, target: newMailbox('bram'), domains: files('bakker'), targetFolderPrefix: 'Work' };
    expect(told(one, other)).toEqual([]);
    expect(told(one, other, 'file')).toEqual([{ id: 'other', intoFolder: 'Work' }]);
  });

  it('of one old account are told of each other where starting over asks, and nobody of another new one is (workplan 0190)', () => {
    const mapping = (mailboxMappingId: string, config: Config) => ({ path: 'x', mailboxMappingId, config: { tenantId: TENANT, ...config } }) as unknown as LoadedMapping;
    const files = [
      mapping('one', { source: anna, target: newMailbox('anna@new.example') }),
      mapping('same', { source: anna, target: newMailbox('anna@new.example'), targetFolderPrefix: 'Once more' }),
      mapping('elsewhere', { source: anna, target: newMailbox('bram@new.example') }),
    ];
    const ask = (sameOldAccountToo?: boolean) => othersIntoOneNewAccount(files)(asMappingId('one'), 'email', sameOldAccountToo).others;
    expect(ask(true)).toEqual([{ id: 'same', intoFolder: 'Once more' }]);
    expect(ask()).toEqual([]);
  });

  it('and one that is not in the files is told of nobody', () => {
    expect(othersIntoOneNewAccount([])(asMappingId('gone'), 'email')).toEqual({ mine: { id: 'gone' }, others: [] });
  });
});

describe('the press, on the appliance itself', () => {
  const dirs: string[] = [];
  const tempDir = (prefix: string) => {
    dirs.push(mkdtempSync(join(tmpdir(), prefix)));
    return dirs.at(-1)!;
  };
  afterAll(() => {
    delete process.env.OPENMIG_TEST_ONE_NEW_ACCOUNT;
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });

  it('leaves the one copy until both old mailboxes have thrown the mail away', async () => {
    process.env.OPENMIG_TEST_ONE_NEW_ACCOUNT = 'x';
    const [configDir, dataDir] = [tempDir('ownpace-one-account-cfg-'), tempDir('ownpace-one-account-db-')];
    for (const [mappingId, user] of [[PRIVATE, 'anna@old.example'], [WORK, 'a.bakker@work.example']] as const) {
      const config = { tenantId: TENANT, mappingId, schedule: { cron: '0 5 31 2 *' }, source: mailbox(user), target: newMailbox('anna@new.example'), domains: {} };
      writeFileSync(join(configDir, `${mappingId}.json`), JSON.stringify(config));
    }
    const whileItRuns = async <T>(run: (base: string) => Promise<T>): Promise<T> => {
      const handle = await start({ persistence: 'pglite', pgliteDataDir: dataDir, configDir, port: 0, host: '127.0.0.1' });
      try {
        return await run(`http://127.0.0.1:${handle.port}`);
      } finally {
        await handle.stop();
      }
    };
    const asTheDatabase = async (text: string, params: unknown[] = []) => {
      const driver = pgliteDriver({ dataDir });
      const conn = await driver.acquire();
      try {
        return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
      } finally {
        conn.release();
        await driver.end();
      }
    };
    const MAIL = 'a'.repeat(64);
    const press = (base: string) => fetch(`${base}/mappings/${PRIVATE}/deletions/${MAIL}/apply`, { method: 'POST' });

    // The first start writes its migrations down. Then one mail of both, which the first old mailbox has no more.
    await whileItRuns(async () => undefined);
    for (const [mappingId, status, gone] of [[PRIVATE, 'copied', true], [WORK, 'adopted', false]] as const)
      await asTheDatabase(
        `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, content_hash, target_ref, target_version, deletion_reported_at)
         VALUES ($1, $2, 'email', 'INBOX', $3, $3, $4, 'h', '{"id":"7","in":"INBOX"}', '42', CASE WHEN $5::boolean THEN now() END)`,
        [TENANT, uuidFromString(mappingSeed(TENANT, mappingId)), MAIL, status, gone],
      );
    const refused = await whileItRuns(async (base) => {
      const answer = await press(base);
      return { status: answer.status, body: (await answer.json()) as Record<string, unknown> };
    });
    expect(refused).toMatchObject({ status: 403, body: { error: 'another_migrations_too' } });
    expect(removed).toEqual([]);

    await asTheDatabase(`UPDATE item SET deletion_reported_at = now() WHERE status = 'adopted'`);
    expect(await whileItRuns(async (base) => (await press(base)).status)).toBe(200);
    expect(removed).toEqual(['7']);
  }, 180_000);
});
