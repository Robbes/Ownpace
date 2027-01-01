// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ANOTHER FILE HAS ITS NAME IN THE NEW ACCOUNT (0058 T23; the owner, 2027-01-01).
 *
 * Somebody has a *cv.pdf* in the old account, and another *cv.pdf* in the new one. Theirs is left alone, so ours is not
 * copied, and all that was said of it was *Yours already*. Whoever then emptied the old account had lost it. Now the list
 * of what the new provider can confirm names it, the report counts it, and the check before the switch tells it. Nobody has
 * to answer anything. And once its name is free there, the next pass copies it after all.
 *
 * Whole passes, over the real tables, with the writer that writes to a Nextcloud.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRealVerificationDeps, runFileSync, runVerification } from '@openmig/core';
import { WebDAVTargetWriter } from '@openmig/engines';
import { ConfirmationStore, createLedgerVerificationReader, createPgliteDb, PgCursorStore, PgLedger, runMigrations, withTenant, type LedgerDriver } from '@openmig/ledger';
import { asMappingId, asTenantId, bodyOfBytes, buildCompletionReport, fileContentHash, fileNaturalKeyHash, notCopiedStatuses, type MappingId, type SyncCursor } from '@openmig/shared';

// UUID family 00580230-…, unused elsewhere in the repo.
const P = '00580230-e29b-41d4-a716-4466554423';
const TENANT = asTenantId(`${P}01`);
const [ONE, OTHER] = [asMappingId(`${P}02`), asMappingId(`${P}03`)];
const ROOT = '/remote.php/dav/files/noor';
type HttpRequestOptions = Parameters<NonNullable<ConstructorParameters<typeof WebDAVTargetWriter>[1]['httpClient']>['request']>[0];
type HttpResponse = Awaited<ReturnType<NonNullable<ConstructorParameters<typeof WebDAVTargetWriter>[1]['httpClient']>['request']>>;
const SPRING = '2026-04-01T09:00:00.000Z';
const bytes = (text: string) => new TextEncoder().encode(text);

let driver: LedgerDriver;
const q = async (sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> => {
  const conn = await driver.acquire();
  try {
    return (await conn.query(sql, params)).rows as Array<Record<string, unknown>>;
  } finally {
    conn.release();
  }
};
beforeAll(async () => {
  driver = (await createPgliteDb({})).driver;
  await runMigrations({ driver, logger: () => {} });
  await q('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'a name that is taken']);
  await q(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','webdav','t','{}'::jsonb,'connected')`, [`${P}10`, TENANT]);
  await q(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1,$2,$3,'user')`, [`${P}11`, TENANT, `${P}10`]);
  for (const mapping of [ONE, OTHER]) await q(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [mapping, TENANT, `${P}11`]);
}, 120_000);
afterAll(async () => {
  await driver?.end();
});
beforeEach(async () => {
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  for (const table of ['item', 'cursor']) await q(`DELETE FROM ${table} WHERE tenant_id = $1`, [TENANT]);
});

/** A new account with files in it, as a Nextcloud answers. */
function newAccount() {
  const files = new Map<string, { bytes: Uint8Array; at: Date; etag: string }>();
  const folders = new Set(['']);
  const asked: string[] = [];
  let version = 0;
  /** How often the next writes are refused, as a busy server does it. */
  const refuses = { writes: 0 };
  const put = (path: string, text: string | Uint8Array, at = new Date('2026-06-01T10:00:00Z')) => {
    files.set(path, { bytes: typeof text === 'string' ? bytes(text) : text, at, etag: `"${(version += 1)}"` });
  };
  const inside = (folder: string) => (path: string) => path !== folder && (folder === '' || path.startsWith(`${folder}/`)) && !path.slice(folder === '' ? 0 : folder.length + 1).includes('/');
  const entry = (path: string): string => {
    const file = files.get(path);
    const about = file
      ? `<d:resourcetype/><d:getcontentlength>${file.bytes.byteLength}</d:getcontentlength><d:getlastmodified>${file.at.toUTCString()}</d:getlastmodified><d:getetag>${file.etag.replaceAll('"', '&quot;')}</d:getetag>`
      : '<d:resourcetype><d:collection/></d:resourcetype>';
    return `<d:response><d:href>${encodeURI(`${ROOT}/${path}`)}</d:href><d:propstat><d:prop>${about}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
  };
  const answer = async (o: HttpRequestOptions): Promise<HttpResponse> => {
    const path = decodeURIComponent(new URL(o.url).pathname).slice(ROOT.length + 1).replace(/\/$/, '');
    asked.push(`${o.method} ${path}`);
    const say = (status: number, body = '', more: Partial<HttpResponse> = {}) => ({ status, headers: {}, body, bodyBytes: bytes(body), ...more }) as HttpResponse;
    const there = files.get(path);
    const header = (name: string) => Object.entries(o.headers ?? {}).find(([key]) => key.toLowerCase() === name)?.[1];
    if (o.method === 'PROPFIND') {
      if (!there && !folders.has(path)) return say(404);
      const all = header('depth') === '1' && !there ? [path, ...[...folders, ...files.keys()].filter(inside(path))] : [path];
      return say(207, `<d:multistatus xmlns:d="DAV:">${all.map(entry).join('')}</d:multistatus>`);
    }
    if (o.method === 'MKCOL') {
      folders.add(path);
      return say(201);
    }
    if (o.method === 'HEAD') return there ? say(200, '', { headers: { etag: there.etag } }) : say(404);
    if (o.method === 'GET') return there ? say(200, '', { bodyBytes: there.bytes, ...(o.stream ? { bodyStream: await bodyOfBytes(there.bytes).open() } : {}) }) : say(404);
    if (o.method === 'PUT') {
      const sent = o.body instanceof ReadableStream ? new Uint8Array(await new Response(o.body).arrayBuffer()) : (o.body as Uint8Array);
      if (refuses.writes > 0) {
        refuses.writes -= 1;
        return say(423, 'locked');
      }
      if (header('if-none-match') === '*' && there) return say(412);
      if (header('if-match') !== undefined && header('if-match') !== there?.etag) return say(412);
      const at = header('x-oc-mtime');
      put(path, sent, at === undefined ? new Date() : new Date(Number(at) * 1000));
      return say(there ? 204 : 201, '', { headers: { etag: files.get(path)!.etag } });
    }
    return say(501);
  };
  return {
    files, folders, asked, refuses, put, answer,
    says: (path: string) => (files.has(path) ? new TextDecoder().decode(files.get(path)!.bytes) : undefined),
    rename(from: string, to: string) {
      files.set(to, files.get(from)!);
      files.delete(from);
    },
  };
}

/** An old account with files. `tells`: on every pass all that it has, or only what changed since. */
function oldAccount(tells: 'all' | 'what changed' = 'all') {
  const files = new Map<string, { bytes: Uint8Array; at: string; change: number }>();
  let changes = 0;
  const gone: string[] = [];
  const folderOf = (path: string) => path.split('/').slice(0, -1).join('/');
  return {
    fetched: [] as string[],
    put(path: string, text: string, at = SPRING) {
      files.set(path, { bytes: bytes(text), at, change: (changes += 1) });
    },
    throwAway(path: string) {
      files.delete(path);
      gone.push(path);
    },
    rename(from: string, to: string) {
      files.set(to, { ...files.get(from)!, change: (changes += 1) });
      files.delete(from);
    },
    source() {
      const { fetched } = this;
      return {
        async listFolders() {
          return [...new Set(['', ...[...files.keys()].map(folderOf)])].map((path) => ({ path, name: path }));
        },
        async listSince(folder: { path: string }, cursor?: SyncCursor) {
          const since = tells === 'all' || cursor === undefined ? 0 : Number(cursor.value);
          const items = [...files].filter(([path, file]) => folderOf(path) === folder.path && file.change > since);
          return {
            items: items.map(([path, { bytes: content, at, change }]) => ({
              item: { path, name: path.split('/').pop()!, size: content.byteLength, etag: `v${change}`, modifiedAt: at, sourceRef: `id of ${path}` },
            })),
            nextCursor: { value: String(changes) },
          };
        },
        async listKeys(folder: { path: string }) {
          return [...files.keys()].filter((path) => folderOf(path) === folder.path);
        },
        async listTrashedPaths() {
          return { paths: gone, unnameable: 0 };
        },
        async fetch({ path }: { path: string }) {
          fetched.push(path);
          return { content: files.get(path)!.bytes };
        },
      };
    },
  };
}

function migration(from: ReturnType<typeof oldAccount>, to: ReturnType<typeof newAccount>, mappingId: MappingId = ONE) {
  const inDb = <T>(work: Parameters<typeof withTenant<T>>[2]) => withTenant(driver, TENANT, work);
  const writer = (ledger: PgLedger) =>
    new WebDAVTargetWriter({ url: `https://cloud.example${ROOT}`, username: 'noor', password: 'p' }, { ledger, tenantId: TENANT, mappingId, httpClient: { request: to.answer } });
  const pass = (phase: 'before the switch' | 'after the switch' = 'before the switch') =>
    inDb((db) => {
      const ledger = new PgLedger(db);
      return runFileSync({
        tenantId: TENANT, mappingId, source: from.source() as never, target: writer(ledger), ledger, cursors: new PgCursorStore(db), concurrency: 3,
        sourceIsAuthorityOnExistence: phase === 'before the switch', stillTheAuthority: async () => phase === 'before the switch',
      });
    });
  const list = async () =>
    Object.fromEntries((await inDb((db) => new ConfirmationStore(db).rowsFor({ tenantId: TENANT, mappingId }))).map(({ naturalKey, state }) => [naturalKey, state]));
  const check = () =>
    inDb((db) =>
      runVerification(
        createRealVerificationDeps({
          tenantId: TENANT, mappingId, config: { checksumSamplePercentage: 0.05, minSampleSize: 10, maxSampleSize: 1000, requiredMatchPercentage: 0.99, maxDiscrepancyPercentage: 0.01, verifyMail: false, verifyCalendar: false, verifyContacts: false, verifyFiles: true, verifyTasks: false },
          verificationReader: createLedgerVerificationReader({ db }), targetReindexers: { files: writer(new PgLedger(db)) },
        }),
      ),
    );
  const report = async (lifecycle = 'active') => {
    const notCopied = await inDb((db) => new PgLedger(db).listNotCopied(TENANT, mappingId, { statuses: notCopiedStatuses(lifecycle), perReason: 200 }));
    const adopted = await inDb((db) => new PgLedger(db).countAdoptedByDomain(TENANT, mappingId));
    return buildCompletionReport({
      mappingId, sourceType: 'webdav', targetType: 'webdav', lifecycle, generatedAt: '2027-01-02T00:00:00Z', moves: [], deletions: [], failures: [], notCopied,
      domains: [{ domain: 'file', state: 'completed', itemsSynced: 1, itemsFailed: 0, bytesTransferred: 1, itemsRetrying: 0, itemsNeedingDecision: 0, itemsAdopted: adopted.file, lastActiveAt: '' }],
    } as never);
  };
  const row = (path: string) => inDb((db) => new PgLedger(db).find(TENANT, mappingId, 'file', fileNaturalKeyHash(path)));
  return { pass, list, check, report, row };
}

const OURS = 'the cv of the old account, with the newest job in it';
const THEIRS = 'another cv, in the new account';

describe('a file whose name another file has in the new account', () => {
  it('is left out, is named on the list, and is counted in the report as not copied', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('Documents/cv.pdf', OURS);
    from.put('Documents/notes.txt', 'notes');
    to.folders.add('Documents');
    to.put('Documents/cv.pdf', THEIRS);
    const one = migration(from, to);
    expect(await one.pass()).toMatchObject({ created: 1, adopted: 1, namesTaken: 1, failed: 0 });
    expect(to.says('Documents/cv.pdf')).toBe(THEIRS);
    expect(await one.list()).toEqual({ 'Documents/cv.pdf': 'name-taken', 'Documents/notes.txt': 'unchecked' });
    const report = await one.report();
    expect(report.verdict).toBe('complete_with_items_not_copied');
    expect(report.domains[0]).toMatchObject({ itemsNameTaken: 1 });
    expect(report.domains[0]).not.toHaveProperty('itemsAdopted');
    expect(report.notCopied).toMatchObject([{ domain: 'file', category: 'name_taken', count: 1, items: [{ name: 'cv.pdf', place: 'Documents' }] }]);
    expect((await one.report('done')).notCopied).toHaveLength(1);
  });

  it('is told by the check before the switch, and does not hold it up', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('cv.pdf', OURS);
    from.put('notes.txt', 'notes');
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    const said = await one.check();
    // A warning, as of any new account that holds something of its owner's. It used to be a copy that differs, and held the switch.
    expect(said).toMatchObject({ overallStatus: 'WARN', canProceedToCutover: true, files: { sourceCount: 1, checksumMismatches: 0, missingOnTarget: 0, namesTaken: 1 } });
    expect(said.files!.issues.map(({ id, severity }) => [id, severity])).toContainEqual(['NAME_TAKEN_files', 'WARNING']);
  });

  it.each(['all', 'what changed'] as const)('comes after all once its owner gave theirs another name, from an account that tells %s', async (tells) => {
    const [from, to] = [oldAccount(tells), newAccount()];
    from.put('cv.pdf', OURS);
    from.put('notes.txt', 'notes');
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    await one.pass();
    expect(from.fetched.filter((path) => path === 'cv.pdf')).toHaveLength(1);
    to.rename('cv.pdf', 'cv of Noor.pdf');
    expect(await one.pass()).toMatchObject({ created: 1, updated: 0, failed: 0 });
    expect([to.says('cv.pdf'), to.says('cv of Noor.pdf')]).toEqual([OURS, THEIRS]);
    expect(await one.row('cv.pdf')).toMatchObject({ status: 'copied', contentHash: fileContentHash(bytes(OURS)) });
    expect(await one.row('cv.pdf')).not.toHaveProperty('nameTaken');
    expect((await one.report()).notCopied).toBeUndefined();
    // From here on it is a copy like any other, and follows the old account.
    from.put('cv.pdf', `${OURS}, and one more`);
    await one.pass();
    expect(to.says('cv.pdf')).toBe(`${OURS}, and one more`);
  });

  it('comes after the switch as well, for it was never copied', async () => {
    const [from, to] = [oldAccount('what changed'), newAccount()];
    from.put('cv.pdf', OURS);
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    to.rename('cv.pdf', 'mine.pdf');
    await one.pass('after the switch');
    expect(to.says('cv.pdf')).toBe(OURS);
  });

  it('never goes over theirs, also where the first try at the free name fails and they use it again', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('cv.pdf', OURS);
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    to.rename('cv.pdf', 'mine.pdf');
    to.refuses.writes = 50;
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    let done = false;
    const trying = one.pass().finally(() => (done = true));
    while (!done) await vi.advanceTimersByTimeAsync(10_000);
    vi.useRealTimers();
    expect(await trying).toMatchObject({ failed: 1 });
    expect(await one.row('cv.pdf')).toMatchObject({ status: 'failed', targetId: '' });
    to.refuses.writes = 0;
    to.put('cv.pdf', 'a third one of theirs');
    await one.pass();
    expect(to.says('cv.pdf')).toBe('a third one of theirs');
    expect(await one.list()).toMatchObject({ 'cv.pdf': 'name-taken' });
  });

  it('is missed no more once the old account threw it away', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('cv.pdf', OURS);
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    expect((await one.report()).notCopied).toMatchObject([{ count: 1 }]);
    from.throwAway('cv.pdf');
    await one.pass();
    expect((await one.report()).notCopied).toBeUndefined();
    expect(await one.list()).toEqual({ 'cv.pdf': 'yours' });
  });

  it.each(['all', 'what changed'] as const)('is copied under the name that it gets in the old account, and then the old name is missed no more: %s', async (tells) => {
    const [from, to] = [oldAccount(tells), newAccount()];
    from.put('cv.pdf', OURS);
    from.put('notes.txt', 'notes');
    to.put('cv.pdf', THEIRS);
    const one = migration(from, to);
    await one.pass();
    from.rename('cv.pdf', 'my cv.pdf');
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect([to.says('my cv.pdf'), to.says('cv.pdf')]).toEqual([OURS, THEIRS]);
    expect((await one.report()).notCopied).toBeUndefined();
    expect(await one.list()).toMatchObject({ 'cv.pdf': 'yours', 'my cv.pdf': 'unchecked' });
    expect((await one.check()).files).not.toHaveProperty('namesTaken');
  });
});

describe('a file that the new account had already', () => {
  it('is the same file: with the same date nothing is read for it, and with another date it is read', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    for (const path of ['same date.txt', 'other date.txt']) from.put(path, 'the same words');
    to.put('same date.txt', 'the same words', new Date(SPRING));
    to.put('other date.txt', 'the same words');
    const one = migration(from, to);
    expect(await one.pass()).toMatchObject({ adopted: 2 });
    expect(await one.list()).toEqual({ 'same date.txt': 'yours', 'other date.txt': 'yours' });
    expect(to.asked.filter((line) => line.startsWith('GET'))).toEqual(['GET other date.txt']);
  });

  it('is another one where it is as large and says something else', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('budget.xls', 'rent 900');
    to.put('budget.xls', 'rent 950');
    const one = migration(from, to);
    await one.pass();
    expect(await one.list()).toEqual({ 'budget.xls': 'name-taken' });
  });

  it('becomes an older version once the old account has a newer one, and that is told; once they are the same again it is not', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('letter.txt', 'dear');
    to.put('letter.txt', 'dear');
    const one = migration(from, to);
    await one.pass();
    from.put('letter.txt', 'dear Noor');
    expect(await one.pass()).toMatchObject({ changedButAdopted: 1, updated: 0 });
    expect(to.says('letter.txt')).toBe('dear');
    expect(await one.list()).toEqual({ 'letter.txt': 'name-taken' });
    // Asked for once, and not on every pass.
    const fetched = from.fetched.length;
    await one.pass();
    expect(from.fetched).toHaveLength(fetched);
    to.put('letter.txt', 'dear Noor,');
    from.put('letter.txt', 'dear Noor,');
    await one.pass();
    expect(await one.list()).toEqual({ 'letter.txt': 'yours' });
  });

  it('that we had copied, and that changed on both sides since, is another version at once; the same change on both is not', async () => {
    const [from, to] = [oldAccount('what changed'), newAccount()];
    for (const path of ['letter.txt', 'list.txt']) from.put(path, 'dear');
    const one = migration(from, to);
    await one.pass();
    to.put('letter.txt', 'dear you');
    to.put('list.txt', 'milk, eggs');
    from.put('letter.txt', 'dear Noor');
    from.put('list.txt', 'milk, eggs');
    expect(await one.pass()).toMatchObject({ conflicted: 2, updated: 0 });
    expect(to.says('letter.txt')).toBe('dear you');
    expect(await one.list()).toEqual({ 'letter.txt': 'name-taken', 'list.txt': 'yours' });
    to.rename('letter.txt', 'my letter.txt');
    await one.pass();
    expect([to.says('letter.txt'), to.says('my letter.txt')]).toEqual(['dear Noor', 'dear you']);
  });

  it('is not made again where its owner threw it away, however it changes in the old account', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('letter.txt', 'dear');
    to.put('letter.txt', 'dear');
    const one = migration(from, to);
    await one.pass();
    to.files.delete('letter.txt');
    from.put('letter.txt', 'dear Noor');
    await one.pass();
    expect(to.says('letter.txt')).toBeUndefined();
  });
});

it('a copy whose row has the fingerprint of an empty file, from an earlier release, is no copy that differs (0058 T24)', async () => {
  const [from, to] = [oldAccount(), newAccount()];
  for (const path of ['film.mov', 'notes.txt']) from.put(path, `all of ${path}`);
  const one = migration(from, to);
  await one.pass();
  await q(`UPDATE item SET content_hash = $2 WHERE tenant_id = $1 AND natural_key = 'film.mov'`, [TENANT, fileContentHash(new Uint8Array(0))]);
  expect(await one.check()).toMatchObject({ overallStatus: 'PASS', files: { checksumMatches: 1, checksumMismatches: 0, checksumUnavailable: 1 } });
  // One that says something else about its file is a copy that differs, as ever.
  await q(`UPDATE item SET content_hash = $2 WHERE tenant_id = $1 AND natural_key = 'film.mov'`, [TENANT, fileContentHash(bytes('another film'))]);
  expect(await one.check()).toMatchObject({ overallStatus: 'FAIL', files: { checksumMismatches: 1 } });
});

describe('after the switch', () => {
  it('nothing is asked for a file that was there and changes in the old account, and nothing is written', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('letter.txt', 'dear');
    to.put('letter.txt', 'dear');
    const one = migration(from, to);
    await one.pass();
    from.put('letter.txt', 'dear Noor');
    const [asked, fetched] = [to.asked.length, from.fetched.length];
    expect(await one.pass('after the switch')).toMatchObject({ changedButAdopted: 1 });
    expect([to.asked.length, from.fetched.length]).toEqual([asked, fetched]);
    expect(await one.list()).toEqual({ 'letter.txt': 'yours' });
  });
});

it('one that was there stays its owner’s, whatever a writer makes of it', async () => {
  const [from, to] = [oldAccount(), newAccount()];
  from.put('letter.txt', 'dear');
  to.put('letter.txt', 'dear');
  const one = migration(from, to);
  await one.pass();
  from.put('letter.txt', 'dear Noor');
  // As one answered that took any row for a copy: nothing was made, and nothing is said of who has it.
  vi.spyOn(WebDAVTargetWriter.prototype, 'upsertFile').mockResolvedValueOnce({ targetId: 'letter.txt', created: false });
  await one.pass();
  expect(await one.row('letter.txt')).toMatchObject({ status: 'adopted' });
  vi.restoreAllMocks();
});

it('of two old accounts that each have one of that name, the second is told', async () => {
  const [home, work, to] = [oldAccount(), oldAccount(), newAccount()];
  home.put('cv.pdf', 'the cv at home');
  work.put('cv.pdf', 'the cv at the office');
  const [one, other] = [migration(home, to, ONE), migration(work, to, OTHER)];
  await one.pass();
  await other.pass();
  expect(to.says('cv.pdf')).toBe('the cv at home');
  expect([await one.list(), await other.list()]).toEqual([{ 'cv.pdf': 'unchecked' }, { 'cv.pdf': 'name-taken' }]);
});
