// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A BLOCKING CALL IN ASYNC CODE: an async function read a file or ran a
 * process with the synchronous call, and held the event loop while it did
 * (an outside, read-only check, PERF-1).
 *
 * Three places did it. `applyOne` in `packages/ledger/src/migrate.ts` read
 * each migration with `readFileSync` while the API and the appliance start up;
 * `runMigration` in `vitest.global-setup.ts` listed and read the migration
 * chains with `readdirSync` and `readFileSync`; and `serveTheTemplate` in
 * `scripts/nginx-on-this-machine.ts` wrote the document root and nginx.conf,
 * read its logs and ran `nginx -t`, all synchronously. Each now awaits the
 * `node:fs/promises` call, or `execFile`, in the same order as before.
 *
 * WHAT THIS HOLDS. Each named async function's own text calls none of the
 * synchronous file or process calls it used to. The one left on purpose is
 * `serveTheTemplate`'s `openSync`/`closeSync`: `spawn` takes the log's file
 * descriptor for its stderr, and that has to be open when spawn is called.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The text of one top-level async function, from its signature to its closing brace. */
function body(file: string, name: string): string {
  const text = readFileSync(join(ROOT, file), 'utf8');
  const start = text.search(new RegExp(`^(?:export )?async function ${name}\\(`, 'm'));
  if (start === -1) throw new Error(`${file} has no async function ${name}`);
  const end = text.indexOf('\n}\n', start);
  if (end === -1) throw new Error(`${file}: ${name} has no closing brace at the start of a line`);
  return text.slice(start, end + 2);
}

const PLACES: Array<{ file: string; name: string; was: string[] }> = [
  { file: 'packages/ledger/src/migrate.ts', name: 'applyOne', was: ['readFileSync'] },
  { file: 'vitest.global-setup.ts', name: 'runMigration', was: ['readdirSync', 'readFileSync'] },
  {
    file: 'scripts/nginx-on-this-machine.ts',
    name: 'serveTheTemplate',
    was: ['mkdtempSync', 'chmodSync', 'mkdirSync', 'writeFileSync', 'readFileSync', 'existsSync', 'spawnSync', 'rmSync'],
  },
];

describe('the async functions an outside check found blocking (PERF-1)', () => {
  it.each(PLACES.map((p) => [`${p.file} ${p.name}`, p]))('%s awaits its file and process calls', (_, { file, name, was }) => {
    const text = body(file, name);
    expect(text.length).toBeGreaterThan(200);
    for (const call of was) expect(text, `${name} calls ${call} again`).not.toMatch(new RegExp(`\\b${call}\\(`));
  });

  it('finds a synchronous call when one is there, so the check above is not vacuous', () => {
    // listMigrationVersions is synchronous by design (it is called from sync code) and reads with readdirSync.
    const text = readFileSync(join(ROOT, 'packages/ledger/src/migrate.ts'), 'utf8');
    expect(text).toMatch(/export function listMigrationVersions[\s\S]*?\breaddirSync\(/);
  });
});
