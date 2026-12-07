// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * FEWER PARTS THAN APPLE GAVE, SAID ON TEST AND ON THE COUNT (workplan 0171 T2).
 *
 * The reader refuses a folder holding fewer `.zip` parts than the person
 * said (T1, §2.3). Two surfaces opened it with the provider and the path
 * alone, so the count never reached it there: Test on the connection, and the
 * qualification that counts an export before anything moves. Both now pass
 * the location whole. And the refusal is a code with its two numbers, not
 * only an English sentence, so a screen says it in its reader's language
 * (`account.archiveProvider.apple.fewerParts`).
 */

import { describe, it, expect, afterEach } from 'vitest';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { probeSourceConnection } from './probe-connection.ts';
import { qualifyArchive } from './account-qualification.ts';
import { ARCHIVE_CONNECTION_KIND } from './archive-source-factory.ts';

const made: string[] = [];

/** A folder holding one `.zip` part. Its bytes are never read: the count comes first. */
async function onePart(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'apple-parts-'));
  made.push(root);
  await writeFile(join(root, 'iCloud Drive-part1.zip'), Buffer.from('not opened before the count'));
  return root;
}

afterEach(async () => {
  await Promise.all(made.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

describe('Test on an Apple export with a part missing', () => {
  it('counts against the number given, and says so as a code with both numbers', async () => {
    const path = await onePart();
    const r = await probeSourceConnection(
      ARCHIVE_CONNECTION_KIND,
      { type: 'archive', provider: 'apple-privacy', path, parts: 3 },
      {},
    );
    expect(r.ok).toBe(false);
    expect(r.outcome).toEqual({ code: 'fewerParts', found: 1, expected: 3 });
    // The English stays the reason, for a log and an API reader.
    expect(!r.ok && r.reason).toContain('found 1 of the 3 parts');
  });
});

describe('the count before anything moves', () => {
  it('refuses fewer parts too, as unknown and never as an empty export', async () => {
    const path = await onePart();
    const q = await qualifyArchive('archive', { type: 'archive', provider: 'apple-privacy', path, parts: 2 });
    expect(q?.domains.file?.answer).toBe('unknown');
    expect(q?.domains.file?.detail).toContain('found 1 of the 2 parts');
  });
});
