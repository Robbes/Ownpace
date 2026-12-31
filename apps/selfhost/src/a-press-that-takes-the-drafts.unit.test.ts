// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHOSE PASS TAKES THE DRAFTS, ON THE APPLIANCE (workplan 0092 T19).
 *
 * A pass that comes by itself leaves a draft alone until it has rested a day; one that somebody asks for
 * takes it as it is. The appliance runs one pass of a migration at a time, and *Sync now* joins the one
 * under way. That one came by itself, so it has left the drafts, and the press would have been for
 * nothing: the next pass takes them.
 *
 * The real appliance on PGlite, its passes replaced by ones that say what they were asked, and its
 * schedule firing every second.
 */

import { describe, it, expect, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { passes, held } = vi.hoisted(() => ({
  /** Of each pass that began: whether it leaves drafts to rest. */
  passes: [] as boolean[],
  held: { until: undefined as Promise<void> | undefined },
}));
vi.mock('@openmig/orchestration', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration')>()),
  runAllDomains: async (...asked: unknown[]) => {
    passes.push(asked[7] as boolean);
    await held.until;
    return [];
  },
}));
const { start } = await import('./index.ts');

const dirs: string[] = [];
const dir = (prefix: string): string => {
  dirs.push(mkdtempSync(join(tmpdir(), prefix)));
  return dirs.at(-1)!;
};
afterAll(() => {
  for (const one of dirs) rmSync(one, { recursive: true, force: true });
});

// UUID family 0092d119-…, unused elsewhere in the repo.
const TENANT = '0092d119-e29b-41d4-a716-446655440001';
const MAPPING = '0092d119-e29b-41d4-a716-446655440002';

const account = (user: string) => ({
  type: 'caldav',
  url: 'http://127.0.0.1:1/remote.php/dav',
  user,
  auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
});

async function appliance(cron: string) {
  const configDir = dir('ownpace-drafts-cfg-');
  const calendar = { enabled: true, source: account('source'), target: account('target') };
  writeFileSync(
    join(configDir, 'mapping.json'),
    JSON.stringify({ tenantId: TENANT, mappingId: MAPPING, schedule: { cron }, source: calendar.source, target: calendar.target, domains: { calendar } }),
  );
  passes.length = 0;
  held.until = undefined;
  const handle = await start({ persistence: 'pglite', pgliteDataDir: dir('ownpace-drafts-db-'), configDir, port: 0, host: '127.0.0.1' });
  const post = (what: 'start' | 'run') => fetch(`http://127.0.0.1:${handle.port}/mappings/${MAPPING}/${what}`, { method: 'POST' });
  return { handle, post };
}

describe('a pass on the appliance', () => {
  it('leaves the drafts to rest when it came by itself, and takes them when somebody pressed Sync now', async () => {
    const { handle, post } = await appliance('0 5 31 2 *'); // 31 February: valid, never fires.
    try {
      expect((await post('start')).status).toBe(200);
      await vi.waitFor(() => expect(passes).toEqual([true]));
      expect((await post('run')).status).toBe(200);
      expect(passes).toEqual([true, false]);
    } finally {
      await handle.stop();
    }
  }, 60_000);

  it('takes them in the next one when the press joined a pass under way, and once', async () => {
    const { handle, post } = await appliance('* * * * * *');
    try {
      let letGo!: () => void;
      held.until = new Promise((resolve) => (letGo = resolve));
      expect((await post('start')).status).toBe(200);
      await vi.waitFor(() => expect(passes).toEqual([true]));
      const pressed = post('run');
      // The press is in, and joined: one pass still, and it is not over.
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(passes).toEqual([true]);
      held.until = undefined;
      letGo();
      expect((await pressed).status).toBe(200);
      await vi.waitFor(() => expect(passes.length).toBeGreaterThan(3), { timeout: 15_000, interval: 100 });
      expect(passes.slice(0, 4)).toEqual([true, false, true, true]);
    } finally {
      await handle.stop();
    }
  }, 60_000);
});
