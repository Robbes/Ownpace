// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A RUN THE LAST START LEFT OPEN (2026-12-23).
 *
 * The appliance runs its passes and its read-backs in its own process, so a
 * restart ends whatever was going, and the run row it had opened said
 * `running` for ever: the run history showed a pass that never ended, and
 * *Read everything back* joined a read-back nobody was doing any more, on
 * every press.
 *
 * Now the start closes such rows, before anything of this process opens one:
 * the appliance is one process, so nothing of an earlier one is still going.
 * Each says it was cut off, and a run that had ended keeps its own word.
 *
 * And two presses of that button at once are one read-back: the second used to
 * find no row yet, and started another beside the first. It goes on for as long
 * as this process is at it, on the list too: nothing here ends a part, so one
 * very large file can take its row past the hour that says a part is dead.
 *
 * Driven: a real start, a stop, the rows written into its database while it is
 * down, and a second start, read over its own route.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPgliteDb } from '@openmig/ledger';
import type { ByMapping, ConfirmedListQueue, RunsResponse } from '@openmig/shared';
import { start, type SelfhostHandle } from './index.ts';

const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

// UUID family 0143d1ee-…, unused elsewhere in the repo.
const TENANT = '0143d1ee-e29b-41d4-a716-446655440001';
const MAPPING = '0143d1ee-e29b-41d4-a716-446655440002';

let handle: SelfhostHandle | undefined;
const dbDir = tempDir('ownpace-left-open-db-');
const configDir = tempDir('ownpace-left-open-cfg-');

const startIt = async (): Promise<string> => {
  handle = await start({ persistence: 'pglite', pgliteDataDir: dbDir, configDir, port: 0, host: '127.0.0.1' });
  return `http://127.0.0.1:${handle.port}`;
};
const stopIt = async (): Promise<void> => {
  await handle?.stop();
  handle = undefined;
};

/** The destination: it takes a request and answers when it is told to, as a slow one would. */
let destination: Server;
let answer: () => void = () => {};
const answered = new Promise<void>((resolve) => (answer = resolve));
const SECRET = 'OWNPACE_TEST_LEFT_OPEN';

beforeAll(async () => {
  process.env[SECRET] = 'a-stand-in';
  destination = createServer((_req, res) => void answered.then(() => res.writeHead(404).end()));
  await new Promise<void>((resolve) => destination.listen(0, '127.0.0.1', resolve));
  writeFileSync(
    join(configDir, 'mapping.json'),
    JSON.stringify({
      tenantId: TENANT,
      mappingId: MAPPING,
      schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
      source: {
        type: 'imap-oauth2',
        host: '127.0.0.1',
        port: 1,
        user: 'nobody@invalid',
        auth: { kind: 'login', passwordFromEnv: SECRET },
      },
      target: {
        type: 'jmap',
        baseUrl: `http://127.0.0.1:${(destination.address() as AddressInfo).port}`,
        user: 'nobody@invalid',
        auth: { kind: 'basic', passwordFromEnv: SECRET },
      },
    }),
  );
});

afterAll(async () => {
  answer();
  await stopIt();
  destination.closeAllConnections();
  await new Promise((resolve) => destination.close(resolve));
  delete process.env[SECRET];
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

describe('a start of the appliance', () => {
  it('closes the runs an earlier process left open, and says they were cut off', async () => {
    await startIt();
    await stopIt();

    // What a restart in the middle of a pass and a read-back leaves behind.
    const { driver, close } = await createPgliteDb({ dataDir: dbDir });
    const conn = await driver.acquire();
    try {
      const { rows } = await conn.query<{ id: string }>('SELECT id FROM mailbox_mapping');
      expect(rows).toHaveLength(1);
      for (const [kind, status] of [
        ['incremental', 'running'],
        ['confirm', 'running'],
        ['incremental', 'succeeded'],
      ]) {
        await conn.query(
          `INSERT INTO run (tenant_id, mapping_id, kind, trigger, status, started_at) VALUES ($1, $2, $3, 'manual', $4, now())`,
          [TENANT, rows[0]!.id, kind, status],
        );
      }
    } finally {
      conn.release();
      await close();
    }

    const base = await startIt();
    const res = await fetch(`${base}/mappings/${MAPPING}/runs`);
    expect(res.status).toBe(200);
    const { runs } = (await res.json()) as RunsResponse;
    const said = runs.map((r) => ({ kind: r.kind, status: r.status, cutOff: r.cutOff ?? false }));
    expect(said).toHaveLength(3);
    expect(said).toContainEqual({ kind: 'incremental', status: 'failed', cutOff: true });
    expect(said).toContainEqual({ kind: 'confirm', status: 'failed', cutOff: true });
    expect(said).toContainEqual({ kind: 'incremental', status: 'success', cutOff: false });

    // The button is free again, and pressed twice it starts one: the first
    // is still waiting for its destination when the second comes.
    const press = async () => {
      const pressed = await fetch(`${base}/confirm`, { method: 'POST' });
      expect(pressed.status).toBe(202);
      return ((await pressed.json()) as Record<string, { started: boolean }>)[MAPPING]!.started;
    };
    expect((await Promise.all([press(), press()])).sort()).toEqual([false, true]);
    expect(await press()).toBe(false);

    // Two hours on, and still waiting: going, by the process that is at it.
    const lastPass = async () => {
      const list = (await (await fetch(`${base}/confirmed-list`)).json()) as ByMapping<ConfirmedListQueue>;
      return list[MAPPING]!.lastPass.state;
    };
    await expect.poll(lastPass, { timeout: 10_000 }).toBe('running');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * 3_600_000 });
    try {
      expect(await lastPass()).toBe('running');
      expect(await press()).toBe(false);
    } finally {
      vi.useRealTimers();
    }

    // Once it has ended, a press starts the next.
    answer();
    await expect.poll(press, { timeout: 20_000, interval: 250 }).toBe(true);
  }, 120_000);
});
