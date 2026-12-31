// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * NO ADDRESS OF A FILE LEADS OUT OF THE FOLDER IT BELONGS IN (workplan 0042 T12, 2026-12-31).
 *
 * A path becomes an address by encoding each part of it, and `.` and `..` are encoded as
 * themselves. An address is resolved at them before it is sent. So a file called `../x` was
 * written beside its folder, and one with more of them outside the files altogether. A name
 * can come from anybody who may add a file to a folder that is shared.
 *
 * So the writer makes no address with such a part, whichever of its doors is asked and
 * whatever source the name came from. The item is refused by itself, as a name that the new
 * account does not take, and nothing is sent for it.
 *
 * The source that did give such names gives others (`names-that-are-no-path-in-a-drive`, in
 * connectors), so there every file arrives.
 */

import { describe, expect, it } from 'vitest';
import { isAboutOneFolder, statedFailureCategoryOf, type Ledger, type MappingId, type RawFileItem, type TenantId } from '@openmig/shared';
import { WebDAVTargetWriter, type HttpRequestOptions, type HttpResponse } from './webdav-target-writer.ts';

const FILES = '/remote.php/dav/files/ana';
const INTO = 'From Google';

/** A writer at a server that says yes to everything, and every address it asked, as it is sent. */
function writer(targetFolderPrefix: string | undefined = INTO) {
  const asked: string[] = [];
  const request = async (options: HttpRequestOptions): Promise<HttpResponse> => {
    asked.push(`${options.method} ${new URL(options.url).pathname}`);
    const answered = { PROPFIND: 404, HEAD: 200, GET: 200, DELETE: 204, MKCOL: 201 }[options.method] ?? 201;
    return { status: answered, headers: {}, body: '', bodyBytes: new Uint8Array() } as HttpResponse;
  };
  const made = new WebDAVTargetWriter(
    { url: `https://cloud.example${FILES}`, username: 'ana', password: 'p', ...(targetFolderPrefix === undefined ? {} : { targetFolderPrefix }) },
    { ledger: { find: async () => undefined, recordIfAbsent: async () => undefined } as unknown as Ledger, tenantId: 't' as TenantId, mappingId: 'm' as MappingId, httpClient: { request } },
  );
  return { made, asked };
}

const raw = (path: string): RawFileItem =>
  ({ item: { path, name: path.split('/').at(-1), isDirectory: false, size: 3 }, content: new Uint8Array([1, 2, 3]) }) as unknown as RawFileItem;
const entry = (path: string) => ({ naturalKey: path, targetId: path, mailboxId: '' });

/** Every door of the writer that takes a path. */
const DOORS: ReadonlyArray<readonly [string, (made: WebDAVTargetWriter, path: string) => Promise<unknown>]> = [
  ['the folder is made', (made, path) => made.ensureDirectory({ path } as never)],
  ['the file is written', (made, path) => made.upsertFile('', raw(path))],
  ['the file is written again', (made, path) => made.upsertFile('', raw(path), { overwrite: true, expectedTargetVersion: '"1"' } as never)],
  ['the file is looked for', (made, path) => made.findFileByNaturalKey('', path)],
  ['the folder is listed', async (made, path) => { for await (const one of made.listEntries(path)) void one; }],
  ['the copy is taken away', (made, path) => made.removeItem(path, { expectedTargetVersion: '"1"' })],
  ['the copy is asked for', (made, path) => made.hasItem(path)],
];

const LEADS_OUT = ['..', '.', '../x.txt', 'Shared/../../Documents/will.pdf', '../../../calendars/ana/personal/x.ics', 'Shared/./x.txt', 'Shared\\..\\..\\x.txt', 'Shared/..', '..\\x.txt'];

describe.each(DOORS)('a name with a way out in it, when %s', (_door, ask) => {
  it.each(LEADS_OUT)('%s is refused as a name, for a person to decide on, and nothing is sent to where it leads', async (path) => {
    const { made, asked } = writer();
    const refused = await ask(made, path).then(() => undefined, (error: unknown) => error as Error & { needsDecision?: boolean });
    expect(refused?.message).toMatch(/^A part of this name is “\.{1,2}”, which an address does not read as a name but as (the same folder|one folder up)\. Nothing was written; rename it at the source\.$/);
    expect(statedFailureCategoryOf(refused)).toBe('format_refused');
    expect(refused?.needsDecision).toBe(true);
    // A folder with such a name is left out by itself, and the pass goes on with the rest.
    expect(isAboutOneFolder(refused)).toBe(true);
    for (const one of asked) expect(one).toMatch(new RegExp(`^(PROPFIND|MKCOL) ${FILES}/(${encodeURIComponent(INTO)}(/Shared)?/?)?$`));
  });
});

describe('a name with a way out in it, when the check reads it', () => {
  it.each(LEADS_OUT)('%s cannot be read, which the check counts as that, and nothing is asked', async (path) => {
    const { made, asked } = writer();
    expect(await made.contentHashFor(entry(path))).toBeUndefined();
    expect(asked).toEqual([]);
  });
});

describe('any other name', () => {
  it.each(['...', '..txt', 'a..b', '.profile', '%2e%2e/x.txt', '%2E.', '. .', '‥/x', 'Tax 2024.'])('%s is a name like any other, and stays in its folder', async (name) => {
    const { made, asked } = writer();
    await made.upsertFile('', raw(`Shared/${name}`));
    const put = asked.filter((one) => one.startsWith('PUT '));
    expect(put).toEqual([`PUT ${FILES}/${encodeURIComponent(INTO)}/Shared/${name.split('/').map(encodeURIComponent).join('/')}`]);
  });

  it('whatever it is made of, no address leaves the folder that the copies go into', async () => {
    const parts = ['..', '.', '...', 'a', 'Documents', '%2e%2e', '..%2f', ' ', '.. ', '\u2025', 'x.txt', ''];
    let seed = 42;
    const pick = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648);
    let written = 0;
    let refused = 0;
    for (let n = 0; n < 600; n += 1) {
      const path = Array.from({ length: 1 + (pick() % 5) }, () => parts[pick() % parts.length]!).join(pick() % 4 === 0 ? '\\' : '/');
      const { made, asked } = writer();
      for (const [, ask] of [...DOORS, ['', (at: WebDAVTargetWriter, one: string) => at.contentHashFor(entry(one))] as const]) {
        await ask(made, path).then(() => (written += 1), () => (refused += 1));
      }
      for (const one of asked) {
        const at = one.split(' ')[1]!;
        expect(at === `${FILES}/` || at === `${FILES}/${encodeURIComponent(INTO)}` || at.startsWith(`${FILES}/${encodeURIComponent(INTO)}/`), `${JSON.stringify(path)}: ${one}`).toBe(true);
      }
    }
    // Both happened, so neither half of this says nothing.
    expect(Math.min(written, refused)).toBeGreaterThan(500);
  });
});
