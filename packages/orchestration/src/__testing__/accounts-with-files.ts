// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * TWO ACCOUNTS WITH FILES, AND A MIGRATION FROM THE ONE TO THE OTHER, over the real tables and with the real WebDAV writer.
 *
 * The new account answers as a Nextcloud does, and can be told to answer one question otherwise (`instead`). The old account
 * is of any kind that there is: it lists all its files on every pass or only what changed, names what left it or not, has
 * a bin or none, numbers its files or not.
 */
import { createRealVerificationDeps, runFileSync, runVerification } from '@openmig/core';
import { WebDAVTargetWriter } from '@openmig/engines';
import { ConfirmationStore, createLedgerVerificationReader, createPgliteDb, PgCursorStore, PgLedger, runMigrations, withTenant, type LedgerDriver } from '@openmig/ledger';
import { asMappingId, asTenantId, bodyOfBytes, buildCompletionReport, fileNaturalKeyHash, notCopiedStatuses, type MappingId, type SyncCursor } from '@openmig/shared';

const P = '00580230-e29b-41d4-a716-4466554488';
export const TENANT = asTenantId(`${P}01`);
export const [ONE, OTHER] = [asMappingId(`${P}02`), asMappingId(`${P}03`)];
export const ROOT = '/remote.php/dav/files/noor';
export type HttpRequestOptions = Parameters<NonNullable<ConstructorParameters<typeof WebDAVTargetWriter>[1]['httpClient']>['request']>[0];
export type HttpResponse = Awaited<ReturnType<NonNullable<ConstructorParameters<typeof WebDAVTargetWriter>[1]['httpClient']>['request']>>;
export const SPRING = '2026-04-01T09:00:00.000Z';
export const bytes = (text: string) => new TextEncoder().encode(text);

let driver: LedgerDriver;
export const q = async (sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> => {
  const conn = await driver.acquire();
  try {
    return (await conn.query(sql, params)).rows as Array<Record<string, unknown>>;
  } finally {
    conn.release();
  }
};
export async function up(): Promise<void> {
  driver = (await createPgliteDb({})).driver;
  await runMigrations({ driver, logger: () => {} });
  await q('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'two accounts with files']);
  await q(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','webdav','t','{}'::jsonb,'connected')`, [`${P}10`, TENANT]);
  await q(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1,$2,$3,'user')`, [`${P}11`, TENANT, `${P}10`]);
  for (const mapping of [ONE, OTHER]) await q(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [mapping, TENANT, `${P}11`]);
}
export const down = async (): Promise<void> => driver?.end();
export async function clean(): Promise<void> {
  for (const table of ['item', 'cursor']) await q(`DELETE FROM ${table} WHERE tenant_id = $1`, [TENANT]);
}
export const inDb = <T>(work: Parameters<typeof withTenant<T>>[2]) => withTenant(driver, TENANT, work);

/** A new account with files in it, as a Nextcloud answers. */
export function newAccount() {
  const files = new Map<string, { bytes: Uint8Array; at: Date; etag: string }>();
  const folders = new Set(['']);
  const asked: string[] = [];
  let version = 0;
  const refuses = { writes: 0 };
  /** What a test wants answered instead, or undefined. */
  const instead: { answer?: (method: string, path: string, o: HttpRequestOptions) => number | 'throws' | undefined } = {};
  /** Called once a write is stored, before it is answered. */
  const after: { write?: (path: string) => void } = {};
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
    const other = instead.answer?.(o.method, path, o);
    if (other === 'throws') throw new TypeError('fetch failed');
    if (other !== undefined) return say(other, 'not now');
    const there = files.get(path);
    const header = (name: string) => Object.entries(o.headers ?? {}).find(([key]) => key.toLowerCase() === name)?.[1];
    if (o.method === 'PROPFIND') {
      if (!there && !folders.has(path)) return say(404);
      const all = header('depth') === '1' && !there ? [path, ...[...folders, ...files.keys()].filter(inside(path))] : [path];
      return say(207, `<d:multistatus xmlns:d="DAV:">${all.map(entry).join('')}</d:multistatus>`);
    }
    if (o.method === 'MKCOL') {
      if (folders.has(path)) return say(405);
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
      after.write?.(path);
      return say(there ? 204 : 201, '', { headers: { etag: files.get(path)!.etag } });
    }
    if (o.method === 'DELETE') {
      if (!there) return say(404);
      if (header('if-match') !== undefined && header('if-match') !== there.etag) return say(412);
      files.delete(path);
      return say(204);
    }
    return say(501);
  };
  return {
    files, folders, asked, refuses, instead, after, put, answer,
    says: (path: string) => (files.has(path) ? new TextDecoder().decode(files.get(path)!.bytes) : undefined),
    rename(from: string, to: string) {
      files.set(to, files.get(from)!);
      files.delete(from);
    },
  };
}

interface Kind {
  /** On every pass all that it has, or only what changed since. */
  readonly tells?: 'all' | 'what changed';
  /** What was deleted since a cursor is named by number, by the top folder alone, as OneDrive does it. */
  readonly saysWhatLeft?: boolean;
  /** It has a bin that can be read. */
  readonly bin?: boolean;
  /** It says which files a folder holds (`listKeys`). */
  readonly keys?: boolean;
  /** A file has a number of its own that it keeps under another name. */
  readonly numbers?: boolean;
  /** What it hands over is a rendering it makes anew each time. */
  readonly renders?: (path: string) => Uint8Array;
}

/** An old account with files, of one kind or another. */
export function oldAccount(kind: Kind = {}) {
  const { tells = 'all', saysWhatLeft = false, bin = true, keys = true, numbers = false, renders } = kind;
  const files = new Map<string, { bytes: Uint8Array; at: string; change: number; id: string }>();
  let changes = 0;
  let n = 0;
  const gone: string[] = [];
  const left: Array<{ id: string; change: number }> = [];
  const folderOf = (path: string) => path.split('/').slice(0, -1).join('/');
  const more = new Set<string>();
  return {
    files,
    fetched: [] as string[],
    /** Folders read from their beginning, one entry for each time. */
    readInFull: [] as string[],
    folders: more,
    put(path: string, text: string, at = SPRING) {
      files.set(path, { bytes: bytes(text), at, change: (changes += 1), id: files.get(path)?.id ?? `id-${(n += 1)}` });
    },
    throwAway(path: string) {
      left.push({ id: files.get(path)!.id, change: (changes += 1) });
      files.delete(path);
      gone.push(path);
    },
    rename(from: string, to: string) {
      files.set(to, { ...files.get(from)!, change: (changes += 1) });
      files.delete(from);
    },
    source() {
      const { fetched, readInFull } = this;
      return {
        ...(numbers ? { refStaysWithFile: true } : {}),
        ...(saysWhatLeft ? { saysOnceWhatLeft: true } : {}),
        ...(renders ? { rendersDocuments: true } : {}),
        async listFolders() {
          return [...new Set(['', ...more, ...[...files.keys()].map(folderOf)])].map((path) => ({ path, name: path }));
        },
        async listSince(folder: { path: string }, cursor?: SyncCursor) {
          if (cursor === undefined) readInFull.push(folder.path);
          const since = tells === 'all' || cursor === undefined ? 0 : Number(cursor.value);
          const items = [...files].filter(([path, file]) => folderOf(path) === folder.path && file.change > since);
          const removed = saysWhatLeft && folder.path === '' && cursor !== undefined ? left.filter(({ change }) => change > Number(cursor.value)).map(({ id }) => id) : [];
          return {
            items: items.map(([path, { bytes: content, at, change, id }]) => ({
              item: { path, name: path.split('/').pop()!, ...(renders ? {} : { size: content.byteLength }), etag: `v${change}`, modifiedAt: at, sourceRef: numbers || saysWhatLeft ? id : `id of ${path}` },
            })),
            ...(removed.length > 0 ? { removed } : {}),
            nextCursor: { value: String(changes) },
          };
        },
        ...(keys
          ? {
              async listKeys(folder: { path: string }) {
                return [...files.keys()].filter((path) => folderOf(path) === folder.path);
              },
            }
          : {}),
        ...(bin
          ? {
              async listTrashedPaths() {
                return { paths: gone, unnameable: 0 };
              },
            }
          : {}),
        async fetch(item: { path: string }) {
          fetched.push(item.path);
          if (renders) return { item, content: renders(item.path), rendering: true as const };
          return { content: files.get(item.path)!.bytes };
        },
      };
    },
  };
}

export function migration(from: ReturnType<typeof oldAccount>, to: ReturnType<typeof newAccount>, mappingId: MappingId = ONE) {
  const writer = (ledger: PgLedger) =>
    new WebDAVTargetWriter({ url: `https://cloud.example${ROOT}`, username: 'noor', password: 'p' }, { ledger, tenantId: TENANT, mappingId, httpClient: { request: to.answer } });
  const pass = (phase: 'before the switch' | 'after the switch' = 'before the switch', more: object = {}) =>
    inDb((db) => {
      const ledger = new PgLedger(db);
      return runFileSync({
        tenantId: TENANT, mappingId, source: from.source() as never, target: writer(ledger), ledger, cursors: new PgCursorStore(db), concurrency: 3,
        sourceIsAuthorityOnExistence: phase === 'before the switch', stillTheAuthority: async () => phase === 'before the switch', ...more,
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
  return { pass, list, check, report, row, writer };
}

export const OURS = 'the cv of the old account, with the newest job in it';
export const THEIRS = 'another cv, in the new account';
