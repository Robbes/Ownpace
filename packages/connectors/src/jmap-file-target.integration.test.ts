// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * `JmapFileTarget` against a REAL Stalwart (workplan 0031 T3).
 *
 * The unit tests run against a fake transport, so they pin the connector's
 * shape and prove nothing about the server. Everything this file asserts was
 * established by hand in `scripts/jmap-target-spike.ts` (rung 2, 2026-08-06) —
 * this is that evidence turned into something that fails when it stops being
 * true.
 *
 * **The assertion this file exists for is the checksum one.** The spike found
 * that the blobId read back off a node is NOT the one the upload returned:
 * Stalwart re-issues the handle once the blob is attached. A connector holding
 * the upload's handle does not fail at write time — the write succeeds, the
 * count is correct, and §20's content leg quietly returns
 * `checksumUnavailable` forever. No fake transport can catch that, because the
 * fake is written by the same person who got it wrong. Only the real server
 * can.
 *
 * NOTHING NEEDS CONFIGURING. `vitest.global-setup.ts` provisions a Stalwart
 * with Testcontainers and exports `STALWART_JMAP_URL`, `STALWART_JMAP_USERNAME`
 * and `STALWART_JMAP_PASSWORD` before any test file loads, so this runs — and
 * is gated in CI — under:
 *
 *     pnpm test:integration
 *
 * The skip below says WHAT WAS NOT VERIFIED rather than "skipped", because a
 * suite that goes green having checked nothing is the failure mode this repo
 * keeps finding. Under the integration project it is effectively unreachable —
 * the harness always sets the URL — so it guards the case of someone running
 * this file outside the harness, and nothing else.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { JmapFileTarget } from './jmap-file-target.ts';
import { loadJmapSession } from './jmap-session.ts';
import { askJmap, destroyJmapFixtures } from './__testing__/jmap-fixture-cleanup.ts';
import type { RawFileItem, TargetEntry } from '@openmig/shared';
import { fileNaturalKeyHash, fileContentHash } from '@openmig/shared';

const BASE = process.env.STALWART_JMAP_URL;
// The names the global setup exports, not names of this file's own invention.
const USER = process.env.STALWART_JMAP_USERNAME ?? 'target@dev.local';
/**
 * The dev fixture credential, applied only against loopback.
 *
 * `target_password` is not a secret: it is `setup-stalwart.sh`'s committed
 * fixture password, in the repo in plain text, for a throwaway container of
 * `dev.local` accounts. What hard rule 3 is about is a real credential
 * reaching a real server, so the default stops at the boundary where that
 * becomes possible.
 */
const LOOPBACK = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/.test(BASE ?? '');
const PASSWORD = process.env.STALWART_JMAP_PASSWORD ?? (LOOPBACK ? 'target_password' : undefined);

function raw(path: string, content: Uint8Array, mimeType = 'text/plain'): RawFileItem {
  return {
    item: {
      path,
      isDirectory: false,
      size: content.byteLength,
      modifiedAt: '2026-08-06T10:00:00.000Z',
      mimeType,
      sourceRef: `/dav/files/${path}`,
    },
    content,
  };
}

if (!BASE || !PASSWORD) {
  console.warn(
    '[jmap-files] NOT RUN: no STALWART_JMAP_URL. Under `pnpm test:integration` the global ' +
      'setup provides one, so seeing this means the harness did not start Stalwart.',
  );
  describe.skip('JMAP files target — NOT VERIFIED against a real server', () => {
    it('was not run, so nothing below is known to hold', () => {
      expect(true).toBe(true);
    });
  });
} else {
  describe('JmapFileTarget against a real Stalwart', () => {
    // Unique per run, so a previous run's leftovers cannot make an assertion
    // pass for the wrong reason. The SPACE in the nested segment is
    // deliberate: it is the character a percent-encoding reconstruction gets
    // wrong, and getting it wrong is silent.
    const stamp = `${process.pid}-${Math.floor(Math.random() * 1e6)}`;
    const root = `openmig-it-${stamp}`;
    const nested = `${root}/Meeting notes/report.txt`;
    const CONTENT = new TextEncoder().encode(`openmig integration fixture ${stamp}\n`);

    const target = new JmapFileTarget({ baseUrl: BASE, username: USER, password: PASSWORD });
    const written: string[] = [];
    let dirId: string;

    beforeAll(async () => {
      dirId = await target.ensureDirectory({ path: root, name: root });
      expect(dirId).toBeTruthy();
    }, 60_000);

    afterAll(async () => {
      // Leave the fixture account as we found it. A test that litters makes
      // the NEXT run's "already exists" look like a finding.
      // Straight on the server, not through `removeItem`: since workplan 0149 T3 a
      // removal needs the version the item was written with, and a cleanup
      // has none. See `__testing__/jmap-fixture-cleanup.ts`. An id already
      // gone is answered inside the server's 200, so a throw here means the
      // cleanup did not happen, and fails the hook.
      const fixtures = { baseUrl: BASE!, username: USER, password: PASSWORD!, type: 'FileNode' } as const;
      await destroyJmapFixtures({ ...fixtures, ids: written });
      await destroyJmapFixtures({ ...fixtures, ids: [dirId] });
    }, 60_000);

    it('writes a file and keys it by the reconstructed path', async () => {
      const result = await target.upsertFile(dirId, raw(nested, CONTENT));
      expect(result.created).toBe(true);
      written.push(result.targetId);

      // The natural key is the whole point: a FileNode carries no path, so the
      // key is rebuilt from the parent chain, and it has to be the same string
      // `WebdavFileSource.toRelativePath` would have produced for the same
      // file. Asserted through the SAME hash the ledger uses — comparing
      // strings would pass a reconstruction that agreed by accident.
      const entries: TargetEntry[] = [];
      for await (const entry of target.listEntries()) entries.push(entry);
      const mine = entries.find((e) => e.targetId === result.targetId);
      expect(mine, 'nothing in listEntries matched the id just written').toBeDefined();
      expect(mine!.naturalKey).toBe(nested);
      expect(fileNaturalKeyHash(mine!.naturalKey)).toBe(fileNaturalKeyHash(nested));

      // The node reports its own size, so §20 can report `totalBytesTarget` as
      // a measurement. Contacts have no equivalent and get counts alone; this
      // domain does not have to narrow that promise.
      expect(mine!.sizeBytes).toBe(CONTENT.byteLength);
    }, 60_000);

    it('adopts on a second pass instead of writing a duplicate', async () => {
      // A duplicate is a SUCCESSFUL write nobody notices until a drive is
      // twice its size, which is why this is the assertion that matters most
      // in the file. A FRESH writer, so the LEDGER-facing behaviour is what is
      // on trial rather than this instance's cached tree.
      const fresh = new JmapFileTarget({ baseUrl: BASE, username: USER, password: PASSWORD });
      const again = await fresh.upsertFile(dirId, raw(nested, CONTENT));
      expect(again.created).toBe(false);
      expect(again.adopted).toBe(true);
      expect(again.targetId).toBe(written[0]);
    }, 60_000);

    it('content-verifies the stored file through the blobId ON THE NODE', async () => {
      // THE SPIKE'S FINDING, GATED. Stalwart re-issues the blob handle once it
      // is attached to a node, so a connector that kept the upload's handle
      // would GET a 404 here and report `checksumUnavailable` — a check that
      // looks like it ran. This passes only if the handle came off the node.
      const hash = await target.contentHashFor({
        naturalKey: nested,
        targetId: written[0]!,
        mailboxId: dirId,
      });
      expect(hash, 'no content hash: the blob could not be downloaded').toBeDefined();
      // The same function the ledger recorded the SOURCE hash with, so this is
      // the comparison §20 actually makes.
      expect(hash).toBe(fileContentHash(CONTENT));
    }, 60_000);

    it('refuses to rewrite a file whose stored node has moved under us', async () => {
      const result = await target.upsertFile(dirId, raw(nested, CONTENT), {
        overwrite: true,
        expectedTargetVersion: 'a fingerprint this node has never had',
      });
      // Hard rule 2 on a transport with no ETag: the guard is a fingerprint of
      // the node as stored. An owner who edited our copy in the new system —
      // which shadow migration positively invites — keeps their edit.
      expect(result.conflicted).toBe(true);
    }, 60_000);

    it('rewrites when the version we hold still matches, and re-verifies', async () => {
      const changed = new TextEncoder().encode(`openmig integration fixture ${stamp} v2\n`);
      const first = await target.upsertFile(dirId, raw(nested, changed), { overwrite: true });
      expect(first.updated).toBe(true);
      expect(first.targetVersion).toBeDefined();

      const second = await target.upsertFile(dirId, raw(nested, changed), {
        overwrite: true,
        expectedTargetVersion: first.targetVersion,
      });
      // Same bytes in, so the stored node is unchanged and the fingerprint
      // must be stable. An unstable one would report a conflict on every pass
      // and silently stop update propagation working at all.
      expect(second.conflicted).toBeUndefined();
      expect(second.updated).toBe(true);

      // And the rewrite actually replaced the bytes — a `notUpdated` the
      // connector failed to read would leave the old content in place while
      // the pass counted `updated: 1`.
      const hash = await target.contentHashFor({
        naturalKey: nested,
        targetId: written[0]!,
        mailboxId: dirId,
      });
      expect(hash).toBe(fileContentHash(changed));
    }, 60_000);

    it('removes a file and reports it as deleted rather than binned', async () => {
      const doomedPath = `${root}/doomed.txt`;
      const created = await target.upsertFile(dirId, raw(doomedPath, CONTENT));
      // With the version it was written with: without one nothing is removed
      // (workplan 0149 T3).
      const removal = await target.removeItem(created.targetId, {
        ...(created.targetVersion !== undefined ? { expectedTargetVersion: created.targetVersion } : {}),
      });
      // Nothing has established that a JMAP `FileNode/set destroy` lands in a
      // recoverable bin on Stalwart, unlike a Nextcloud WebDAV DELETE.
      expect(removal.kind).toBe('deleted');

      const entries: TargetEntry[] = [];
      for await (const entry of target.listEntries()) entries.push(entry);
      expect(entries.some((e) => e.naturalKey === doomedPath)).toBe(false);
    }, 60_000);
  });

  /**
   * WHAT CHANGED, AND WHAT THE SERVER WILL NOT TAKE (2026-12-24).
   *
   * The cases above hold a made-up version against a file, and an account of a
   * few files. These hold the version a file really had against somebody
   * else's change of it, a file as large as a source hands over in a stream, an
   * empty one, what the server refuses, and a drive larger than one of the
   * server's answers. How many copies stand there is asked of the server itself
   * (`askJmap`): the writer keys by path, so it would show two as one.
   */
  describe('a file that changed, and one the server refuses, against a real Stalwart', () => {
    const stamp = `${process.pid}-${Math.floor(Math.random() * 1e6)}`;
    const root = `openmig-changed-${stamp}`;
    const server = { baseUrl: BASE, username: USER, password: PASSWORD, type: 'FileNode' } as const;
    const files: string[] = [];
    const folders: string[] = [];
    let rootId = '';

    /** A writer of its own for each step, as each pass has. */
    const writer = () => new JmapFileTarget({ baseUrl: BASE, username: USER, password: PASSWORD });
    const text = (words: string) => new TextEncoder().encode(words);
    const ANOTHER_DAY = text('what the old drive has today, and it is longer\n');

    const copied = async (path: string, content = text('what the old drive had\n')) => {
      const result = await writer().upsertFile('', raw(path, content));
      expect(result.created, path).toBe(true);
      files.push(result.targetId);
      return { id: result.targetId, version: result.targetVersion };
    };
    const changed = (path: string, version: string | undefined, content = ANOTHER_DAY) =>
      writer().upsertFile('', raw(path, content), {
        overwrite: true,
        ...(version !== undefined ? { expectedTargetVersion: version } : {}),
      });
    /** What stands at a path: its size, and the hash of the bytes the server gives back. */
    const at = async (path: string) => {
      const target = writer();
      for await (const entry of target.listEntries()) {
        if (entry.naturalKey === path) return { id: entry.targetId, size: entry.sizeBytes, hash: await target.contentHashFor(entry) };
      }
      return undefined;
    };
    /** How many nodes have this name: every name below is of this run alone. */
    const copiesOf = async (path: string): Promise<number> => {
      const { list } = await askJmap<{ list: Array<{ name: string }> }>(server, 'FileNode/get', { ids: null, properties: ['name'] });
      return list.filter((node) => node.name === path.split('/').pop()).length;
    };

    beforeAll(async () => {
      rootId = await writer().ensureDirectory({ path: root, name: root });
    }, 60_000);

    // Files before the folders they are in: the server keeps a folder that is not empty.
    afterAll(() => destroyJmapFixtures({ ...server, ids: [...files, ...folders, rootId] }), 120_000);

    it('rewrites a changed file in place, and the version it leaves lets the next change through', async () => {
      const path = `${root}/changed-${stamp}.txt`;
      const first = await copied(path);

      const second = await changed(path, first.version);

      expect(second).toMatchObject({ targetId: first.id, updated: true });
      expect(await at(path)).toEqual({ id: first.id, size: ANOTHER_DAY.byteLength, hash: fileContentHash(ANOTHER_DAY) });
      const last = text('and shorter again\n');
      expect(await changed(path, second.targetVersion, last)).toMatchObject({ targetId: first.id, updated: true });
      expect(await at(path)).toMatchObject({ hash: fileContentHash(last) });
      expect(await copiesOf(path)).toBe(1);
    }, 60_000);

    it('keeps what somebody else wrote over it, against a change and against a removal', async () => {
      const path = `${root}/edited-${stamp}.txt`;
      const first = await copied(path);
      const theirs = text('what somebody wrote over it on the new drive\n');
      // Another program on the same account: it holds no version, so it writes over whatever is there.
      expect(await changed(path, undefined, theirs)).toMatchObject({ targetId: first.id, updated: true });

      expect(await changed(path, first.version)).toMatchObject({ targetId: first.id, conflicted: true });
      expect(await writer().removeItem(first.id, { expectedTargetVersion: first.version! })).toEqual({ conflicted: true });

      expect(await at(path)).toMatchObject({ id: first.id, hash: fileContentHash(theirs) });
    }, 60_000);

    it('says a file somebody deleted there is gone, and makes it not again', async () => {
      const path = `${root}/gone-${stamp}.txt`;
      const first = await copied(path);
      await destroyJmapFixtures({ ...server, ids: [first.id] });

      expect(await changed(path, first.version)).toMatchObject({ created: false, goneFromTarget: true });
      const remove = (goneCounts: boolean) => writer().removeItem(first.id, { expectedTargetVersion: first.version!, goneCounts });
      // Not found is what a wrong id gets as well, so it counts only for a removal that was sent before.
      await expect(remove(false)).rejects.toThrow(/could not destroy .*notFound/);
      expect(await remove(true)).toEqual({ kind: 'deleted' });
      expect(await at(path)).toBeUndefined();
    }, 60_000);

    it('writes no second file when somebody else wrote it since this writer looked', async () => {
      const path = `${root}/raced-${stamp}.txt`;
      const early = writer();
      // Asking for the folder makes it look at what is there: this file is not yet.
      await early.ensureDirectory({ path: root, name: root });
      const first = await copied(path);

      const again = await early.upsertFile('', raw(path, ANOTHER_DAY));

      expect(again).toMatchObject({ targetId: first.id, created: false, adopted: true });
      expect(await copiesOf(path)).toBe(1);
    }, 60_000);

    it('takes a file handed over as a stream whole, and an empty one as empty', async () => {
      const large = new Uint8Array(8 * 1024 * 1024 + 321).map((_, i) => (i * 31 + (i >> 8)) % 251);
      const path = `${root}/streamed-${stamp}.bin`;
      const item = raw(path, large, 'application/octet-stream').item;
      const body = { sizeBytes: large.byteLength, open: async () => new Blob([large]).stream() };
      const streamed = await writer().upsertFile('', { item, body });
      files.push(streamed.targetId);
      expect(streamed.created).toBe(true);
      expect(await at(path)).toEqual({ id: streamed.targetId, size: large.byteLength, hash: fileContentHash(large) });

      const empty = `${root}/empty-${stamp}.txt`;
      const { id } = await copied(empty, new Uint8Array(0));
      expect(await at(empty)).toEqual({ id, size: 0, hash: fileContentHash(new Uint8Array(0)) });
    }, 120_000);

    it('refuses a file larger than the server takes, by the server’s own limit, and does not read it', async () => {
      const authorization = `Basic ${Buffer.from(`${USER}:${PASSWORD}`).toString('base64')}`;
      const session = await loadJmapSession(`${BASE}/.well-known/jmap`, authorization);
      const { maxSizeUpload } = session.capabilities?.['urn:ietf:params:jmap:core'] as { maxSizeUpload: number };
      const path = `${root}/not made/too-large-${stamp}.bin`;
      let read = false;
      const body = {
        sizeBytes: maxSizeUpload + 1,
        open: async () => {
          read = true;
          return new Blob([]).stream();
        },
      };

      await expect(writer().upsertFile('', { item: raw(path, new Uint8Array(0)).item, body })).rejects.toThrow(
        /This JMAP server takes files up to .+ in one upload, so it would refuse this one\. Nothing was copied/,
      );

      expect(read).toBe(false);
      expect(await copiesOf('not made')).toBe(0);
    }, 60_000);

    it('says what the server refused, in the words it gave, and writes the next one', async () => {
      const path = `${root}/${stamp}-${'n'.repeat(300)}.txt`;
      await expect(writer().upsertFile('', raw(path, ANOTHER_DAY))).rejects.toThrow(/^FileNode\/set refused .+: \w+/);
      expect(await copiesOf(path)).toBe(0);

      await copied(`${root}/next-${stamp}.txt`);
    }, 60_000);

    it('finds a folder past the most the server gives in one answer, and writes into it', async () => {
      const authorization = `Basic ${Buffer.from(`${USER}:${PASSWORD}`).toString('base64')}`;
      const session = await loadJmapSession(`${BASE}/.well-known/jmap`, authorization);
      const limits = session.capabilities?.['urn:ietf:params:jmap:core'] as { maxObjectsInGet: number; maxObjectsInSet: number };
      const names = Array.from({ length: limits.maxObjectsInGet + 20 }, (_, i) => `many-${stamp}-${i}`);
      const step = Math.min(limits.maxObjectsInSet, 200);
      for (let from = 0; from < names.length; from += step) {
        const create = Object.fromEntries(
          names.slice(from, from + step).map((name, i) => [`k${i}`, { '@type': 'Directory', name, parentId: rootId }]),
        );
        const { created, notCreated } = await askJmap<{ created?: Record<string, { id: string }>; notCreated?: object | null }>(
          server,
          'FileNode/set',
          { create },
        );
        expect(notCreated ?? {}).toEqual({});
        folders.push(...Object.values(created ?? {}).map((made) => made.id));
      }
      // What the writer asked before: every node at once. The server stops at its limit, and says nothing of the rest.
      const { list } = await askJmap<{ list: Array<{ name: string }> }>(server, 'FileNode/get', { ids: null, properties: ['name'] });
      expect(list).toHaveLength(limits.maxObjectsInGet);

      const first = new Set(list.map((node) => node.name));
      const past = names.find((name) => !first.has(name))!;
      const path = `${root}/${past}/brief.txt`;
      const { id } = await copied(path);

      expect(await at(path)).toMatchObject({ id });
      expect(await writer().upsertFile('', raw(path, ANOTHER_DAY))).toMatchObject({ targetId: id, adopted: true });
      expect(await changed(path, undefined)).toMatchObject({ targetId: id, updated: true });
    }, 180_000);
  });
}
