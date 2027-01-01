// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LARGE FILE HAS ITS OWN FINGERPRINT ON ITS ROW (0058 T24, 2027-01-01).
 *
 * It goes by as a stream, so the pass has nothing to take a fingerprint of, and the writer that counted the bytes has to say
 * it. It did not where the first try had failed, nor where the file was written again after a change, and then the row
 * said that the file is empty. The check before the switch called that copy another one, and with one such file among the
 * samples nobody could switch. Whole passes, with the writer that writes to a Nextcloud.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runFileSync } from '@openmig/core';
import { WebDAVTargetWriter } from '@openmig/engines';
import { asMappingId, asTenantId, bodyOfBytes, fileContentHash, fileNaturalKeyHash } from '@openmig/shared';
import { MemoryCursorStore, MemoryLedger } from '../../core/src/__testing__/memory.ts';

const TENANT = asTenantId('00580241-e29b-41d4-a716-446655442401');
const MAPPING = asMappingId('00580241-e29b-41d4-a716-446655442402');
const ROOT = '/remote.php/dav/files/noor';

beforeEach(() => {
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

it.each(['copied at the first try', 'copied at the second try', 'written again after a change'] as const)('%s', async (how) => {
  const disk = new Map<string, Uint8Array>();
  const old = { text: 'a large film', version: 1 };
  let refused = how === 'copied at the second try' ? 1 : 0;
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const say = (status: number, body = '', headers: Record<string, string> = {}) => ({ status, headers, body, bodyBytes: new Uint8Array() }) as never;
  const target = new WebDAVTargetWriter({ url: `https://cloud.example${ROOT}`, username: 'noor', password: 'p' }, {
    ledger, tenantId: TENANT, mappingId: MAPPING,
    httpClient: {
      request: async (o) => {
        const at = decodeURIComponent(new URL(o.url).pathname).slice(ROOT.length + 1).replace(/\/$/, '');
        if (o.method === 'PROPFIND' && at === '') return say(207, `<d:multistatus xmlns:d="DAV:"><d:response><d:href>${ROOT}/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop></d:propstat></d:response></d:multistatus>`);
        if (o.method !== 'PUT') return say(404);
        const bytes = new Uint8Array(await new Response(o.body as ReadableStream).arrayBuffer());
        if (refused > 0) {
          refused -= 1;
          return say(403, 'not now');
        }
        disk.set(at, bytes);
        return say(201, '', { etag: `"${old.version}"` });
      },
    },
  });
  const source = {
    listFolders: async () => [{ path: '', name: '' }],
    listSince: async () => ({ items: [{ item: { path: 'film.mov', name: 'film.mov', size: old.text.length, etag: `v${old.version}`, modifiedAt: '2026-01-01T00:00:00Z' } }], nextCursor: { value: 'x' } }),
    fetch: async () => ({ body: bodyOfBytes(new TextEncoder().encode(old.text)) }),
  };
  const pass = () => runFileSync({ tenantId: TENANT, mappingId: MAPPING, source: source as never, target, ledger, cursors, concurrency: 1, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true });
  await pass();
  if (how === 'written again after a change') Object.assign(old, { text: 'a large film, with another end', version: 2 });
  if (how !== 'copied at the first try') await pass();
  expect(new TextDecoder().decode(disk.get('film.mov'))).toBe(old.text);
  expect((await ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash('film.mov')))?.contentHash).toBe(fileContentHash(disk.get('film.mov')!));
});
