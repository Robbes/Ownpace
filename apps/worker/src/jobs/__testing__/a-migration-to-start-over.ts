// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE MIGRATION THAT IS STARTED OVER, BY THE MANAGED JOB ITSELF (workplan 0190): its passes, the presses that its owner's page sends, and what the
 * books say then. For the two suites that do it at real servers, the files at Nextcloud and the mail at Stalwart.
 */

import { expect, vi } from 'vitest';
import { SecretStore } from '@openmig/core/secret-store';
import { PgCursorStore, createPgDb } from '@openmig/ledger';
import { asMappingId, asTenantId, confirmStartOver, orderStartOver, readStartOver, type DiscoveryDomain, type StartOver } from '@openmig/shared';
import { asAppUser, asSystemRole, byName, NOTHING_ASKED } from '../../../../../packages/testing/src/managed-job.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

/** A sign-in as the create door stores it. */
export const stored = (username: string, password: string): string => JSON.stringify(SecretStore.encryptCredentials({ username, password }).encrypted);

/** One migration of one kind, its passes, and the presses that its owner's page sends. */
export function migration(prefix: string, domain: DiscoveryDomain) {
  const db = createPgDb(PG_CONNECTION_STRING!);
  const [tenantId, mappingId] = [asTenantId(`${prefix}01`), asMappingId(`${prefix}02`)];
  const of = { cursors: new PgCursorStore(db), tenantId, mappingId };
  const value = async <T>(sql: string): Promise<T | undefined> => (await db.$pool.query<{ v: T }>(sql, [mappingId])).rows[0]?.v;
  const status = (word: string) => db.$pool.query('UPDATE mailbox_mapping SET status = $2 WHERE id = $1', [mappingId, word]);
  const run = async () => (await import('../run-delta-sync.ts')).runDeltaSyncRun({ tenantId, mappingId }, NOTHING_ASKED);
  /** As the tick has it: a run after a run, until the order waits for somebody or is over. */
  const until = async (state: StartOver['state']): Promise<StartOver> => {
    for (let n = 0; n < 5; n += 1) {
      const order = (await readStartOver(of))!;
      if (order.state === state || order.state === 'ended') return order;
      await run();
    }
    return (await readStartOver(of))!;
  };
  return {
    db,
    tenantId,
    seeded: () => db.$pool.query('INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)', [tenantId, mappingId, domain]),
    /** A pass that copied what there was, with nothing that failed. */
    pass: async () => {
      await run();
      expect((await db.$pool.query(`SELECT e.message FROM run_event e JOIN run r ON r.id = e.run_id WHERE r.mapping_id = $1 AND e.level = 'error'`, [mappingId])).rows).toEqual([]);
      expect(await value('SELECT count(*)::int AS v FROM item WHERE mapping_id = $1 AND status = \'failed\'')).toBe(0);
    },
    order: async () => {
      await status('paused');
      await orderStartOver(of, { kinds: [domain] }, new Date());
      return until('counted');
    },
    confirm: async ({ counted }: StartOver) => {
      expect(await confirmStartOver(of, { countedAt: counted!.at, goes: counted!.goes }, new Date())).toMatchObject({ state: 'removing' });
      return until('ended');
    },
    start: () => status('active'),
    /** What is left of it in the books: a draft has none. */
    rows: () => value<number>('SELECT count(*)::int AS v FROM item WHERE mapping_id = $1'),
    metered: async () => Number((await db.$pool.query<{ bytes: string }>('SELECT bytes FROM bytes_moved WHERE tenant_id = $1', [tenantId])).rows[0]?.bytes ?? 0),
    forget: async () => {
      await db.$pool.query('DELETE FROM app_event WHERE tenant_id = $1', [tenantId]);
      await db.$pool.query('DELETE FROM tenant WHERE id = $1', [tenantId]);
      await db.close();
    },
  };
}
/** Of one kind: how many go, and why how many stay. */
export const told = (kinds: NonNullable<StartOver['counted']>['kinds']) => ({ goes: kinds[0]!.goes, ...Object.fromEntries(kinds[0]!.stays.map(({ why, count }) => [why, count])) });

/** The worker's environment, before its job is imported. The Alpha holds nobody at a ceiling. */
export function asTheWorkerRuns(hosts: readonly string[]): void {
  vi.stubEnv('APP_DATABASE_URL', asAppUser(PG_CONNECTION_STRING!));
  vi.stubEnv('SYSTEM_DATABASE_URL', asSystemRole(PG_CONNECTION_STRING!));
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  vi.stubEnv('OWNPACE_REACHABLE_HOSTS', hosts.map((host) => byName(host)).join(','));
}
