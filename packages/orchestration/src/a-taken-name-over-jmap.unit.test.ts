// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A TAKEN NAME IN AN ACCOUNT OVER JMAP, through whole passes (0058 T23; 2027-01-01).
 *
 * A node there has no date of its file, so which file it is, is told by its blob. And the documents that Google renders for us are
 * compared by the check before the switch as they were.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { JmapFileTarget } from '@openmig/connectors';
import { createRealVerificationDeps, runFileSync, runVerification } from '@openmig/core';
import { ConfirmationStore, createLedgerVerificationReader, PgCursorStore, PgLedger } from '@openmig/ledger';
import { docx } from '../../connectors/src/__testing__/a-rendered-document.ts';
import { bytes, clean, down, inDb, oldAccount, ONE, SPRING, TENANT, up } from './__testing__/accounts-with-files.ts';

beforeAll(up, 120_000);
afterAll(down);

/** An account that holds files over JMAP: nodes with a blob each, and their bytes. */
let nodes: Map<string, { id: string; name: string; parentId: string | null; nodeType: string; blobId?: string; size?: number }>;
let blobs: Map<string, Uint8Array>;
let n = 0;
let downloads: string[];
const put = (name: string, text: string | Uint8Array): void => {
  const content = typeof text === 'string' ? bytes(text) : text;
  const there = [...nodes.values()].find((node) => node.name === name);
  const blobId = `blob-${(n += 1)}`;
  blobs.set(blobId, content);
  const id = there?.id ?? `n${n}`;
  nodes.set(id, { id, name, parentId: null, nodeType: 'file', blobId, size: content.byteLength });
};
beforeEach(async () => {
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  await clean();
  [nodes, blobs, downloads] = [new Map(), new Map(), []];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    if (url.includes('/.well-known/jmap')) {
      return json({ accounts: { acct: { email: 'noor@new.test' } }, primaryAccounts: { 'urn:ietf:params:jmap:filenode': 'acct' }, capabilities: {}, downloadUrl: 'http://jmap.test/jmap/download/{accountId}/{blobId}/{name}?accept={type}' });
    }
    if (url.includes('/upload/')) {
      const blobId = `up-${(n += 1)}`;
      blobs.set(blobId, new Uint8Array(await new Response(init.body as ReadableStream).arrayBuffer()));
      return json({ blobId });
    }
    const download = /\/download\/acct\/([^/]+)\//.exec(url);
    if (download) {
      downloads.push(download[1]!);
      return new Response(Buffer.from(blobs.get(download[1]!)!), { status: 200 });
    }
    const [method, args] = (JSON.parse(String(init.body)) as { methodCalls: Array<[string, Record<string, unknown>]> }).methodCalls[0]!;
    if (method === 'FileNode/get') {
      const ids = args.ids as string[] | null;
      return json({ methodResponses: [[method, { list: ids === null ? [...nodes.values()] : ids.flatMap((id) => nodes.get(id) ?? []) }, 'c1']] });
    }
    const made: Record<string, { id: string }> = {};
    for (const [key, value] of Object.entries((args.create ?? {}) as Record<string, { name: string; parentId: string | null; blobId?: string }>)) {
      const id = `n${(n += 1)}`;
      nodes.set(id, { id, nodeType: value.blobId ? 'file' : 'directory', ...value, ...(value.blobId ? { size: blobs.get(value.blobId)!.byteLength } : {}) });
      made[key] = { id };
    }
    return json({ methodResponses: [[method, { created: made }, 'c1']] });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const target = () => new JmapFileTarget({ baseUrl: 'http://jmap.test', username: 'noor@new.test', password: 'p' });
const pass = (from: ReturnType<typeof oldAccount>) =>
  inDb((db) =>
    runFileSync({
      tenantId: TENANT, mappingId: ONE, source: from.source() as never, target: target(), ledger: new PgLedger(db), cursors: new PgCursorStore(db), concurrency: 3,
      sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true,
    }),
  );
const list = async () =>
  Object.fromEntries((await inDb((db) => new ConfirmationStore(db).rowsFor({ tenantId: TENANT, mappingId: ONE }))).map(({ naturalKey, state }) => [naturalKey, state]));
const textOf = (name: string) => new TextDecoder().decode(blobs.get([...nodes.values()].find((node) => node.name === name)!.blobId!));

describe('over JMAP', () => {
  it('another file is told, comes once its name is free, and nothing is asked for an ordinary one', async () => {
    const from = oldAccount();
    from.put('cv.pdf', 'the cv of the old account');
    from.put('notes.txt', 'notes');
    put('cv.pdf', 'theirs');
    await pass(from);
    expect(await list()).toMatchObject({ 'cv.pdf': 'name-taken' });
    [...nodes.values()].find((node) => node.name === 'cv.pdf')!.name = 'mine.pdf';
    await pass(from);
    expect(textOf('cv.pdf')).toBe('the cv of the old account');
    expect(textOf('mine.pdf')).toBe('theirs');
  });

  it('its owner puts the file of the old account over theirs by hand, which is as large', async () => {
    const from = oldAccount();
    from.put('budget.xls', 'rent 900');
    put('budget.xls', 'rent 950');
    await pass(from);
    expect(await list()).toEqual({ 'budget.xls': 'name-taken' });
    put('budget.xls', 'rent 900');
    for (let passes = 0; passes < 3; passes += 1) await pass(from);
    expect(await list()).toEqual({ 'budget.xls': 'yours' });
  });

  it('ordinary Google documents: the check before the switch compares them, as it did until now', async () => {
    let time = 0;
    const from = oldAccount({ renders: (path) => docx(`the text of ${path}`, (time += 1)) });
    for (const name of ['Plan.docx', 'Budget.xlsx', 'Talk.pptx']) from.put(name, name, SPRING);
    expect(await pass(from)).toMatchObject({ created: 3 });
    const said = await inDb((db) =>
      runVerification(
        createRealVerificationDeps({
          tenantId: TENANT, mappingId: ONE, config: { checksumSamplePercentage: 0.05, minSampleSize: 10, maxSampleSize: 1000, requiredMatchPercentage: 0.99, maxDiscrepancyPercentage: 0.01, verifyMail: false, verifyCalendar: false, verifyContacts: false, verifyFiles: true, verifyTasks: false },
          verificationReader: createLedgerVerificationReader({ db }), targetReindexers: { files: target() },
        }),
      ),
    );
    expect({ compared: said.files!.checksumMatches, without: said.files!.checksumUnavailable, evidence: said.contentEvidence }).toEqual({ compared: 3, without: 0, evidence: 'checked' });
  });
});
