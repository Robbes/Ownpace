// Copyright 2026 The Ownpace authors (Apache-2.0)

import { describe, it, expect } from 'vitest';
import type { MigrationStatus } from '@openmig/shared';
import { buildStatusReport } from './status.ts';

function status(over: Partial<MigrationStatus>): MigrationStatus {
  return {
    id: 'id',
    tenantId: 't' as MigrationStatus['tenantId'],
    mappingId: 'm' as MigrationStatus['mappingId'],
    domain: 'email',
    state: 'completed',
    itemsSynced: 0,
    itemsFailed: 0,
    bytesTransferred: 0,
    startedAt: '2026-07-20T00:00:00Z',
    updatedAt: '2026-07-20T00:01:00Z',
    ...over,
  };
}

describe('buildStatusReport', () => {
  it('maps per-mapping domain status into a serializable report', () => {
    const report = buildStatusReport([
      {
        mappingId: 'inbox',
        migrationStatus: 'active',
        statuses: [
          status({ domain: 'email', state: 'completed', itemsSynced: 42, bytesTransferred: 1000, completedAt: '2026-07-20T00:02:00Z' }),
          status({ domain: 'calendar', state: 'in_progress' }),
        ],
      },
    ]);

    expect(report.status).toBe('ok');
    expect(report.mappings).toHaveLength(1);
    expect(report.mappings[0]!.mappingId).toBe('inbox');
    expect(report.mappings[0]!.domains[0]).toMatchObject({
      domain: 'email',
      state: 'completed',
      itemsSynced: 42,
      bytesTransferred: 1000,
      lastSyncedAt: '2026-07-20T00:02:00Z',
    });
    expect(report.mappings[0]!.domains[1]).toMatchObject({ domain: 'calendar', state: 'in_progress' });
    // Whether the migration is still running at all. Without it, a finished
    // migration and a stalled one look identical here: both show their last
    // completed pass and nothing since.
    expect(report.mappings[0]!.migrationStatus).toBe('active');
    // JSON-serializable end to end.
    expect(() => JSON.stringify(report)).not.toThrow();
  });

  it('surfaces the last error verbatim (SAD §11.2)', () => {
    const report = buildStatusReport([
      { mappingId: 'm', migrationStatus: 'active', statuses: [status({ state: 'failed', lastError: 'connector auth failed: 401' })] },
    ]);
    expect(report.mappings[0]!.domains[0]!.lastError).toBe('connector auth failed: 401');
  });

  it('carries each stop as the page offers it, and whose stop a stopped row is (0128 T4, slice 3c)', () => {
    const stops = [
      { domain: 'email' as const, stopped: true, offer: 'resume' as const },
      { domain: 'calendar' as const, stopped: false, offer: null, held: 'last_one_copying' as const },
    ];
    const report = buildStatusReport([
      {
        mappingId: 'm',
        migrationStatus: 'active',
        statuses: [
          status({ domain: 'email', state: 'stopped', stoppedByOwner: true }),
          status({ domain: 'calendar', state: 'in_progress' }),
        ],
        stops,
      },
    ]);
    expect(report.mappings[0]!.stops).toEqual(stops);
    expect(report.mappings[0]!.domains[0]!.stoppedByOwner).toBe(true);
    expect('stoppedByOwner' in report.mappings[0]!.domains[1]!).toBe(false);
    // A caller that read no stops says nothing, rather than "none to offer".
    const without = buildStatusReport([{ mappingId: 'm', migrationStatus: 'active', statuses: [] }]);
    expect('stops' in without.mappings[0]!).toBe(false);
  });

  it('carries each ending as the Finish page offers it, and none from a caller that read none (0128 T5, slice 7b)', () => {
    const endings = [
      { domain: 'email' as const, phase: 'done', stopped: false, offers: ['keep' as const] },
      { domain: 'file' as const, phase: 'continuous', stopped: false, offers: ['end' as const] },
    ];
    const report = buildStatusReport([{ mappingId: 'm', migrationStatus: 'continuous', statuses: [], endings }]);
    expect(report.mappings[0]!.endings).toEqual(endings);
    const without = buildStatusReport([{ mappingId: 'm', migrationStatus: 'continuous', statuses: [] }]);
    expect('endings' in without.mappings[0]!).toBe(false);
  });

  it('names where a migration goes and what its file calls it, and says nothing of either when not given (0153 T8)', () => {
    const report = buildStatusReport([
      { mappingId: 'a', migrationStatus: 'active', sourceType: 'gmail', targetType: 'jmap', name: 'Mail', statuses: [] },
      { mappingId: 'b', migrationStatus: 'paused', sourceType: 'gmail', statuses: [] },
    ]);
    expect(report.mappings[0]).toMatchObject({ sourceType: 'gmail', targetType: 'jmap', name: 'Mail' });
    // Absent is "not said", not 'unknown' and not an empty name.
    expect(report.mappings[1]).not.toHaveProperty('targetType');
    expect(report.mappings[1]).not.toHaveProperty('name');
  });

  it('sets each data type beside what discovery found of it, and says nothing when not given (0154 T2)', () => {
    const report = buildStatusReport([
      {
        mappingId: 'a',
        migrationStatus: 'active',
        statuses: [status({ domain: 'email' }), status({ domain: 'contact' })],
        found: { email: { items: 19_000, bytes: 3_650_000_000 } },
      },
      { mappingId: 'b', migrationStatus: 'active', statuses: [status({ domain: 'email' })] },
    ]);
    const [email, contact] = report.mappings[0]!.domains;
    expect(email).toMatchObject({ itemsFound: 19_000, bytesFound: 3_650_000_000 });
    // Absent is "nobody counted", never 0 (hard rule 9).
    expect(contact).not.toHaveProperty('itemsFound');
    expect(report.mappings[1]!.domains[0]).not.toHaveProperty('itemsFound');
  });

  it('carries whether it was read back, and says nothing of it from a caller that did not read (0189, F22)', () => {
    const input = { mappingId: 'm', migrationStatus: 'active' as const, statuses: [] };
    const done = { state: 'done' as const, at: '2026-10-02T13:30:00.000Z' };
    expect(buildStatusReport([{ ...input, readBack: done }]).mappings[0]?.readBack).toEqual(done);
    expect(buildStatusReport([{ ...input, readBack: { state: 'running' } }]).mappings[0]?.readBack).toEqual({
      state: 'running',
    });
    // Not read is not *not run*: the row has no such key.
    expect('readBack' in buildStatusReport([input]).mappings[0]!).toBe(false);
  });

  it('omits lastError/lastSyncedAt when absent', () => {
    const report = buildStatusReport([{ mappingId: 'm', migrationStatus: 'paused', statuses: [status({ state: 'pending' })] }]);
    const d = report.mappings[0]!.domains[0]!;
    expect(d.lastError).toBeUndefined();
    expect(d.lastSyncedAt).toBeUndefined();
  });
});

describe('buildStatusReport — the notification channel (0043 T3)', () => {
  // Until this existed, the channel's state was one `log.info` at boot. An owner
  // who does not read container logs could not distinguish "nothing needs my
  // attention" from "the emails were never switched on" — two states that look
  // identical from the outside and mean opposite things.

  it('reports the channel as ON when it is enabled', () => {
    const report = buildStatusReport([], { enabled: true });
    expect(report.notifications).toEqual({ enabled: true });
  });

  it('reports OFF with the reason VERBATIM, not a paraphrase', () => {
    // The reason is the actionable part. `readNotifierConfig` distinguishes
    // nothing-set from half-set and names the missing variable; a summarised
    // reason is one an operator cannot act on (rule 9).
    const reason = 'SMTP_HOST is set but SMTP_FROM is missing';
    const report = buildStatusReport([], { enabled: false, reason });

    expect(report.notifications?.enabled).toBe(false);
    expect(report.notifications?.reason).toBe(reason);
  });

  it('says NOTHING when the caller has no channel to report', () => {
    // Deliberately absent rather than `enabled: false`. "Notifications are off"
    // and "nobody asked about notifications" are different claims, and only one
    // of them should send an owner hunting for a setting.
    const report = buildStatusReport([]);
    expect(report.notifications).toBeUndefined();
    expect('notifications' in report).toBe(false);
  });

  it('leaves the rest of the payload alone', () => {
    // The channel is additive: a caller that already read this payload must not
    // find its mappings moved or missing.
    const withChannel = buildStatusReport(
      [{ mappingId: 'inbox', migrationStatus: 'active', statuses: [status({ itemsSynced: 7 })] }],
      { enabled: true },
    );
    const without = buildStatusReport([
      { mappingId: 'inbox', migrationStatus: 'active', statuses: [status({ itemsSynced: 7 })] },
    ]);

    expect(withChannel.mappings).toEqual(without.mappings);
    expect(withChannel.status).toBe('ok');
  });
});

