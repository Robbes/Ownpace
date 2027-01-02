// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION THAT IS STARTED OVER, THE WHOLE STORY, AT REAL SERVERS (workplan 0190).
 *
 * Files from one Nextcloud account to another, and mail from a Stalwart mailbox over IMAP into another over JMAP. Each by the managed job
 * itself, with the builders, the ledger and the writers of a deployment, and nothing stood in for:
 *
 *  1. It copies. Then somebody puts something of their own beside the copies, changes one, and throws one away in the old account.
 *  2. They order it, and it is counted: how many go, and how many stay and why. Nothing has gone.
 *  3. They confirm the number. The copies go, and the folder that is empty then. What is theirs, what they changed, and what is the only one
 *     left stand where they stood, byte for byte.
 *  4. The migration is a draft. Started again, all is back, and nothing is there twice. And nothing was counted twice on the meter.
 *
 * UUID families: `0190a505-…` for the files and `0190a506-…` for the mail, built from a prefix.
 */

process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SecretStore } from '@openmig/core/secret-store';
import { PgCursorStore, createPgDb } from '@openmig/ledger';
import { asMappingId, asTenantId, confirmStartOver, orderStartOver, readStartOver, type DiscoveryDomain, type StartOver } from '@openmig/shared';
import { ensureMailbox, listMailboxPaths, purgeAllMailboxes, seedMailbox, withImapTestClient, type ImapTestClientConfig } from '../../../../packages/testing/src/imap-test-client.ts';
import { asAppUser, asSystemRole, byName, NOTHING_ASKED } from '../../../../packages/testing/src/managed-job.ts';
import { seedMigration } from '../../../../packages/testing/src/seeded-migration.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const NEXTCLOUD = process.env.NEXTCLOUD_WEBDAV_URL;
const IMAP_HOST = process.env.STALWART_IMAP_HOST;
const JMAP_URL = process.env.STALWART_JMAP_URL;
const RUN = randomUUID().slice(0, 8);

/** A sign-in as the create door stores it. */
const stored = (username: string, password: string): string => JSON.stringify(SecretStore.encryptCredentials({ username, password }).encrypted);

/** One migration of one kind, its passes, and the presses that its owner's page sends. */
function migration(prefix: string, domain: DiscoveryDomain) {
  const db = createPgDb(PG_CONNECTION_STRING!);
  const [tenantId, mappingId] = [asTenantId(`${prefix}01`), asMappingId(`${prefix}02`)];
  const of = { cursors: new PgCursorStore(db), tenantId, mappingId };
  const value = async <T>(sql: string): Promise<T | undefined> => (await db.$pool.query<{ v: T }>(sql, [mappingId])).rows[0]?.v;
  const status = (word: string) => db.$pool.query('UPDATE mailbox_mapping SET status = $2 WHERE id = $1', [mappingId, word]);
  const run = async () => (await import('./run-delta-sync.ts')).runDeltaSyncRun({ tenantId, mappingId }, NOTHING_ASKED);
  /** As the tick has it: a run after a run, until the order waits for somebody or is over. */
  const until = async (state: StartOver['state']): Promise<StartOver> => {
    for (let n = 0; n < 5; n += 1) {
      const order = (await readStartOver(of))!;
      if (order.state === state || order.state === 'ended') return order;
      await run();
    }
    return (await readStartOver(of))!;
  };
  return {
    db,
    tenantId,
    seeded: () => db.$pool.query('INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)', [tenantId, mappingId, domain]),
    /** A pass that copied what there was, with nothing that failed. */
    pass: async () => {
      await run();
      expect((await db.$pool.query(`SELECT e.message FROM run_event e JOIN run r ON r.id = e.run_id WHERE r.mapping_id = $1 AND e.level = 'error'`, [mappingId])).rows).toEqual([]);
      expect(await value('SELECT count(*)::int AS v FROM item WHERE mapping_id = $1 AND status = \'failed\'')).toBe(0);
    },
    order: async () => {
      await status('paused');
      await orderStartOver(of, { kinds: [domain] }, new Date());
      return until('counted');
    },
    confirm: async ({ counted }: StartOver) => {
      expect(await confirmStartOver(of, { countedAt: counted!.at, goes: counted!.goes }, new Date())).toMatchObject({ state: 'removing' });
      return until('ended');
    },
    start: () => status('active'),
    /** What is left of it in the books: a draft has none. */
    rows: () => value<number>('SELECT count(*)::int AS v FROM item WHERE mapping_id = $1'),
    metered: async () => Number((await db.$pool.query<{ bytes: string }>('SELECT bytes FROM bytes_moved WHERE tenant_id = $1', [tenantId])).rows[0]?.bytes ?? 0),
    forget: async () => {
      await db.$pool.query('DELETE FROM app_event WHERE tenant_id = $1', [tenantId]);
      await db.$pool.query('DELETE FROM tenant WHERE id = $1', [tenantId]);
      await db.close();
    },
  };
}
/** Of one kind: how many go, and why how many stay. */
const told = (kinds: NonNullable<StartOver['counted']>['kinds']) => ({ goes: kinds[0]!.goes, ...Object.fromEntries(kinds[0]!.stays.map(({ why, count }) => [why, count])) });

beforeAll(() => {
  // The worker's environment, before its job is imported. The Alpha holds nobody at a ceiling.
  vi.stubEnv('APP_DATABASE_URL', asAppUser(PG_CONNECTION_STRING));
  vi.stubEnv('SYSTEM_DATABASE_URL', asSystemRole(PG_CONNECTION_STRING));
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  const hosts = [NEXTCLOUD && new URL(NEXTCLOUD).hostname, JMAP_URL && new URL(JMAP_URL).hostname, IMAP_HOST].flatMap((host) => (host ? [byName(host)] : []));
  vi.stubEnv('OWNPACE_REACHABLE_HOSTS', [...new Set(hosts)].join(','));
});
afterAll(() => void vi.unstubAllEnvs());

if (!NEXTCLOUD) console.warn('[a-migration-started-over] Skipping the files: needs the integration Nextcloud (NEXTCLOUD_WEBDAV_URL).');
describe.skipIf(!NEXTCLOUD)('files that are started over, from one Nextcloud account to another', () => {
  const DAV = ((url) => {
    url.hostname = byName(url.hostname);
    return url.toString().replace(/\/$/, '');
  })(new URL(NEXTCLOUD ?? 'http://localhost'));
  const ADMIN = { user: process.env.NEXTCLOUD_USERNAME || 'testadmin', password: process.env.NEXTCLOUD_PASSWORD || 'testadmin_password' };
  const [OLD, NEW] = [`over-old-${RUN}`, `over-new-${RUN}`];
  /** Long and mixed, for the password policy app Nextcloud ships enabled. */
  const PASSWORD = `${randomBytes(18).toString('base64url')}-Aa1`;
  const INTO = `Van vroeger ${RUN}`;
  const TREE: Readonly<Record<string, string>> = {
    'brief.txt': 'a letter',
    'vakantie/strand.txt': 'the beach',
    'vakantie/berg.txt': 'the mountain',
    'werk/plan.txt': 'the plan',
    'werk/oud.txt': 'thrown away in the old account',
  };
  const files = migration('0190a505-e29b-41d4-a716-4466554400', 'file');

  const basic = ({ user, password }: { user: string; password: string }) => `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;
  async function asAdmin(method: string, path: string, form?: Record<string, string>): Promise<void> {
    const answer = await fetch(`${new URL(DAV).origin}/ocs/v2.php/cloud/users${path}?format=json`, {
      method,
      headers: { Authorization: basic(ADMIN), 'OCS-APIRequest': 'true', Accept: 'application/json', ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
      ...(form ? { body: new URLSearchParams(form).toString() } : {}),
    });
    const body = await answer.text();
    if (answer.status !== 200 || !body.includes('"status":"ok"')) throw new Error(`Nextcloud's user API answered ${method} ${path || '/'} with ${answer.status}: ${body.slice(0, 300)}`);
  }
  const dav = (user: string, method: string, path: string, more: { body?: string; headers?: Record<string, string> } = {}): Promise<Response> =>
    fetch(`${DAV}/files/${encodeURIComponent(user)}/${path.split('/').map(encodeURIComponent).join('/')}`, {
      method,
      headers: { Authorization: basic({ user, password: PASSWORD }), ...more.headers },
      ...(more.body === undefined ? {} : { body: more.body }),
    });
  /** Everything under the folder in the new account, by its path, with what each file says. A folder ends in a slash. */
  async function stands(folder = INTO): Promise<Record<string, string>> {
    const listed = await dav(NEW, 'PROPFIND', `${folder}/`, { headers: { Depth: '1' } });
    if (listed.status === 404) return {};
    expect(listed.status).toBe(207);
    const all: Record<string, string> = {};
    const own = `/files/${encodeURIComponent(NEW)}/`;
    for (const [, href] of (await listed.text()).matchAll(/<d:href>([^<]+)<\/d:href>/g)) {
      const path = href!.slice(href!.indexOf(own) + own.length).split('/').map(decodeURIComponent).join('/');
      if (path === `${folder}/`) continue;
      const short = path.slice(INTO.length + 1);
      if (path.endsWith('/')) Object.assign(all, { [short]: '' }, await stands(path.slice(0, -1)));
      else all[short] = await (await dav(NEW, 'GET', path)).text();
    }
    return all;
  }
  const WITH_FOLDERS = { ...TREE, 'vakantie/': '', 'werk/': '' };
  const THEIRS = { 'werk/van mijzelf.txt': 'something of their own', 'brief.txt': 'a letter that they wrote on in the new account' };
  const LEFT = { 'werk/': '', ...THEIRS, 'werk/oud.txt': TREE['werk/oud.txt']! };

  beforeAll(async () => {
    for (const user of [OLD, NEW]) {
      await asAdmin('POST', '', { userid: user, password: PASSWORD });
      // Its first request makes the account's files, and Nextcloud's own examples in them.
      expect((await dav(user, 'PROPFIND', '')).status, user).toBe(207);
    }
    for (const folder of ['Reis', 'Reis/vakantie', 'Reis/werk']) expect((await dav(OLD, 'MKCOL', folder)).status).toBe(201);
    for (const [path, body] of Object.entries(TREE)) expect((await dav(OLD, 'PUT', `Reis/${path}`, { body })).status).toBe(201);
    await seedMigration(files.db.$pool, '0190a505-e29b-41d4-a716-4466554400', {
      source: { kind: 'webdav', config: { host: '', url: `${DAV}/files/${OLD}/Reis/` }, secretRef: stored(OLD, PASSWORD) },
      target: { kind: 'nextcloud', config: { url: DAV }, secretRef: stored(NEW, PASSWORD) },
    });
    await files.seeded();
    await files.db.$pool.query('UPDATE mailbox_mapping SET target_folder_prefix = $2 WHERE tenant_id = $1', [files.tenantId, INTO]);
  }, 180_000);
  afterAll(async () => {
    await files.forget();
    for (const user of [OLD, NEW]) await asAdmin('DELETE', `/${encodeURIComponent(user)}`);
  }, 120_000);

  it('copies, counts, removes what it copied and no more, and has it all back once after a new start', async () => {
    await files.pass();
    expect(await stands()).toEqual(WITH_FOLDERS);
    const meter = await files.metered();
    expect(meter).toBe(Object.values(TREE).join('').length);

    for (const [path, body] of Object.entries(THEIRS)) expect([201, 204]).toContain((await dav(NEW, 'PUT', `${INTO}/${path}`, { body })).status);
    expect((await dav(OLD, 'DELETE', 'Reis/werk/oud.txt')).status).toBe(204);
    const before = await stands();

    const counted = await files.order();
    expect([counted.state, told(counted.counted!.kinds)]).toEqual(['counted', { goes: 3, changed_there: 1, only_copy: 1 }]);
    expect(await stands(), 'a count changes nothing').toEqual(before);

    const ended = await files.confirm(counted);
    expect([ended.state, ended.because, told(ended.removed!.kinds)]).toEqual(['ended', undefined, { goes: 3, changed_there: 1, only_copy: 1 }]);
    // The folder that is empty now went, and the one with something in it did not.
    expect(await stands()).toEqual(LEFT);
    expect(await files.rows(), 'a draft again').toBe(0);

    await files.start();
    await files.pass();
    expect(await stands()).toEqual({ ...LEFT, 'vakantie/': '', 'vakantie/strand.txt': TREE['vakantie/strand.txt'], 'vakantie/berg.txt': TREE['vakantie/berg.txt'], 'werk/plan.txt': TREE['werk/plan.txt'] });
    await files.pass();
    expect(Object.keys(await stands()), 'and nothing is there twice').toHaveLength(8);
    expect(await files.metered(), 'what was copied once is not counted again').toBe(meter);
  }, 300_000);
});

if (!IMAP_HOST || !JMAP_URL) console.warn('[a-migration-started-over] Skipping the mail: needs Stalwart (STALWART_IMAP_HOST, STALWART_JMAP_URL).');
describe.skipIf(!IMAP_HOST || !JMAP_URL)('mail that is started over, from an IMAP mailbox into a JMAP one (Stalwart)', () => {
  const PORT = parseInt(process.env.STALWART_IMAP_PORT || '993', 10);
  const JMAP = new URL(JMAP_URL ?? 'http://localhost');
  JMAP.hostname = byName(JMAP.hostname);
  const at = (user: string, password: string): ImapTestClientConfig => ({ host: IMAP_HOST!, port: PORT, user, password });
  const OLD = at('source@dev.local', 'source_password');
  const NEW = at(process.env.STALWART_JMAP_USERNAME || 'target@dev.local', process.env.STALWART_JMAP_PASSWORD || 'target_password');
  const FOLDER = `Over ${RUN}`;
  const letter = (name: string) => ({ messageId: `<${name}-${RUN}@over.dev.local>`, subject: name, body: `this is ${name}` });
  const [ONE, TWO, THROWN, THEIRS] = ['one', 'two', 'thrown-away', 'of-their-own'].map(letter) as [ReturnType<typeof letter>, ReturnType<typeof letter>, ReturnType<typeof letter>, ReturnType<typeof letter>];
  const mail = migration('0190a506-e29b-41d4-a716-4466554400', 'email');

  /** Which letters lie in the folder, by their ids, each as often as it is there. */
  const inTheFolder = (who: ImapTestClientConfig): Promise<string[]> =>
    withImapTestClient(who, async (client) => {
      const path = (await listMailboxPaths(client)).find((one) => one.endsWith(FOLDER));
      if (path === undefined) return [];
      const ids: string[] = [];
      const lock = await client.getMailboxLock(path);
      try {
        if (client.mailbox && client.mailbox.exists > 0) for await (const one of client.fetch('1:*', { envelope: true })) ids.push(one.envelope?.messageId ?? '');
      } finally {
        lock.release();
      }
      return ids.sort();
    });
  const ids = (...letters: { messageId: string }[]) => letters.map(({ messageId }) => messageId).sort();
  const empty = async () => {
    for (const who of [OLD, NEW]) {
      await withImapTestClient(who, async (client) => {
        await purgeAllMailboxes(client);
        for (const path of await listMailboxPaths(client)) if (path.endsWith(FOLDER)) await client.mailboxDelete(path);
      });
    }
  };

  beforeAll(async () => {
    await empty();
    await withImapTestClient(OLD, async (client) => {
      await ensureMailbox(client, FOLDER);
      await seedMailbox(client, [ONE, TWO, THROWN], FOLDER);
    });
    await seedMigration(mail.db.$pool, '0190a506-e29b-41d4-a716-4466554400', {
      // The harness's IMAPS listener has a self-signed certificate: verification off, as its other suites set it.
      source: { kind: 'imap', config: { type: 'imap-oauth2', host: byName(IMAP_HOST!), port: PORT, user: OLD.user, tlsVerify: false }, secretRef: stored(OLD.user, OLD.password) },
      target: {
        kind: 'jmap',
        config: { host: JMAP.hostname, port: Number(JMAP.port), useSsl: false, type: 'jmap', baseUrl: JMAP.origin, user: NEW.user },
        secretRef: stored(NEW.user, NEW.password),
      },
    });
    await mail.seeded();
  }, 180_000);
  afterAll(async () => {
    await mail.forget();
    await empty();
  }, 120_000);

  it('removes what it copied, read or not, leaves their own and the only one left, and brings back what lies in the bin by then', async () => {
    await mail.pass();
    expect(await inTheFolder(NEW)).toEqual(ids(ONE, TWO, THROWN));
    const meter = await mail.metered();

    await withImapTestClient(NEW, async (client) => {
      const path = (await listMailboxPaths(client)).find((one) => one.endsWith(FOLDER))!;
      await seedMailbox(client, [THEIRS], path);
      const lock = await client.getMailboxLock(path);
      try {
        await client.messageFlagsAdd({ header: { 'Message-ID': ONE.messageId } }, ['\\Seen', '\\Flagged']);
      } finally {
        lock.release();
      }
    });
    await withImapTestClient(OLD, async (client) => {
      const lock = await client.getMailboxLock(FOLDER);
      try {
        await client.messageDelete({ header: { 'Message-ID': THROWN.messageId } });
      } finally {
        lock.release();
      }
    });
    expect(await inTheFolder(OLD)).toEqual(ids(ONE, TWO));

    const counted = await mail.order();
    expect([counted.state, told(counted.counted!.kinds)]).toEqual(['counted', { goes: 2, only_copy: 1 }]);
    expect(await inTheFolder(NEW), 'a count changes nothing').toEqual(ids(ONE, TWO, THROWN, THEIRS));

    const ended = await mail.confirm(counted);
    expect([ended.state, ended.because, told(ended.removed!.kinds)]).toEqual(['ended', undefined, { goes: 2, only_copy: 1 }]);
    expect(await inTheFolder(NEW)).toEqual(ids(THROWN, THEIRS));
    expect(await mail.rows(), 'a draft again').toBe(0);

    await mail.start();
    await mail.pass();
    await mail.pass();
    // In the folder, each once: the copies of before lie in this account's bin, and that is not "there already".
    expect(await inTheFolder(NEW)).toEqual(ids(ONE, TWO, THROWN, THEIRS));
    expect(await mail.metered(), 'what was copied once is not counted again').toBe(meter);
  }, 300_000);
});
