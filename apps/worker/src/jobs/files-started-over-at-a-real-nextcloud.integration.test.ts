// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * FILES THAT ARE STARTED OVER, THE WHOLE STORY, FROM ONE NEXTCLOUD ACCOUNT TO ANOTHER (workplan 0190). By the managed job itself, with the
 * builders, the ledger and the writers of a deployment, and nothing stood in for:
 *
 *  1. It copies. Then somebody puts something of their own beside the copies, changes one, and throws one away in the old account.
 *  2. They order it, and it is counted: how many go, and how many stay and why. Nothing has gone.
 *  3. They confirm the number. The copies go, and the folder that is empty then. What is theirs, what they changed, and what is the only one
 *     left stand where they stood, byte for byte.
 *  4. The migration is a draft. Started again, all is back, and nothing is there twice. And nothing was counted twice on the meter.
 *
 * UUID family: `0190a505-…`, built from a prefix.
 */

process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPgDb } from '@openmig/ledger';
import { asAppUser, asSystemRole, byName } from '../../../../packages/testing/src/managed-job.ts';
import { seedMigration } from '../../../../packages/testing/src/seeded-migration.ts';
import { migration, stored, told } from './__testing__/a-migration-to-start-over.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL ?? '';
if (!PG_CONNECTION_STRING) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const NEXTCLOUD = process.env.NEXTCLOUD_WEBDAV_URL;
const RUN = randomUUID().slice(0, 8);

beforeAll(() => {
  // The worker's environment, before its job is imported. The Alpha holds nobody at a ceiling.
  vi.stubEnv('APP_DATABASE_URL', asAppUser(PG_CONNECTION_STRING));
  vi.stubEnv('SYSTEM_DATABASE_URL', asSystemRole(PG_CONNECTION_STRING));
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  const hosts = NEXTCLOUD ? [new URL(NEXTCLOUD).hostname] : [];
  vi.stubEnv('OWNPACE_REACHABLE_HOSTS', hosts.map((host) => byName(host)).join(','));
});
afterAll(() => void vi.unstubAllEnvs());

if (!NEXTCLOUD) console.warn('[files-started-over] Skipping the files: needs the integration Nextcloud (NEXTCLOUD_WEBDAV_URL).');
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
  const files = migration(createPgDb(PG_CONNECTION_STRING), '0190a505-e29b-41d4-a716-4466554400', 'file', () => import('./run-delta-sync.ts'));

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
    expect(counted.counted!.kinds.map(({ forGood }) => forGood), 'a Nextcloud has a bin for files').toEqual([0]);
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
