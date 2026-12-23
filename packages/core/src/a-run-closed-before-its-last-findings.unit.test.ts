// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A RUN CLOSED BEFORE ITS LAST FINDINGS WERE WRITTEN (an outside, read-only
 * check of 2026-12-01, RSK-01 F13).
 *
 * Both editions' recorder buffers findings and writes them five hundred at a
 * time. The pass closed its run row (`succeeded`, or `cancelled` by a close)
 * and only then did its caller write the last batch, in a `finally`. So a
 * screen that read the confirmed list the moment the run landed could miss
 * up to 499 answers, and a last write that failed was only logged: the run
 * stayed `succeeded` over findings nobody wrote down.
 *
 * The pass now writes what its recorder still holds as the last step of its
 * work, before the run row says it is over, and a write that fails closes the
 * run `failed`, as any other failure does (rule 1).
 */

import { describe, expect, it } from 'vitest';
import { runConfirmationPass, type ConfirmationRecorder, type ConfirmationRunLog } from './confirmation-run.ts';
import type { ConfirmationReader } from './confirmation-pass.ts';
import type { DiscoveryDomain, MappingId, TenantId } from '@openmig/shared';

const TENANT = 'tenant-1' as TenantId;
const MAPPING = 'mapping-1' as MappingId;

/** A target that confirms everything it is asked about. */
const reader: ConfirmationReader = {
  isPresent: async () => true,
  hashOnTarget: async () => 'h',
};

/**
 * A recorder that keeps what it is given until it is flushed, as both
 * editions' does, and a run log that notes, as it closes the run, how much had
 * been written by then.
 */
function world(count: number, { failTheWrite = false } = {}) {
  const buffered: string[] = [];
  const written: string[] = [];
  const closed: Array<{ outcome: string; writtenByThen: number; stats?: Record<string, unknown> }> = [];
  const ledger: ConfirmationRecorder = {
    async *itemsToConfirm() {
      for (let i = 0; i < count; i += 1) {
        yield { itemId: `item-${i}`, naturalKeyHash: `h-${i}`, status: 'copied', contentHash: 'h' };
      }
    },
    record: async ({ finding }) => {
      buffered.push(finding.itemId);
    },
    flush: async () => {
      if (failTheWrite) throw new Error('the ledger refused the write');
      written.push(...buffered.splice(0));
    },
  };
  const runs: ConfirmationRunLog = {
    startRun: async () => 'run-1',
    finishRun: async (_runId, outcome, stats) => {
      closed.push({ outcome, writtenByThen: written.length, ...(stats ? { stats } : {}) });
    },
    noteProgress: async () => {},
  };
  return { ledger, runs, written, closed };
}

const pass = (w: ReturnType<typeof world>, over: Partial<Parameters<typeof runConfirmationPass>[0]> = {}) =>
  runConfirmationPass({
    tenantId: TENANT,
    mappingId: MAPPING,
    domains: ['contact' as DiscoveryDomain],
    ledger: w.ledger,
    runs: w.runs,
    readerFor: () => reader,
    ...over,
  });

describe('a run closed before its last findings were written', () => {
  it('writes every finding before the run row says the pass succeeded', async () => {
    const w = world(3);
    const result = await pass(w);

    expect(result.recorded).toBe(3);
    expect(w.closed).toEqual([expect.objectContaining({ outcome: 'succeeded', writtenByThen: 3 })]);
  });

  it('writes them before a pass the close stopped is closed as cancelled, too', async () => {
    // The close lands during the second read: the two answers bought are kept
    // (rule 3), and written before the row says why the pass stopped.
    const w = world(5);
    let asked = 0;
    const result = await pass(w, {
      accessEnded: async () => ((asked += 1) <= 2 ? null : { because: 'organisation_closed' }),
    });

    expect(result.stoppedBecause).toBe('organisation_closed');
    expect(w.closed).toEqual([expect.objectContaining({ outcome: 'cancelled', writtenByThen: 2 })]);
  });

  it('closes the run failed, not succeeded, when the last write fails, and says so', async () => {
    const w = world(3, { failTheWrite: true });

    await expect(pass(w)).rejects.toThrow('the ledger refused the write');
    expect(w.closed).toHaveLength(1);
    expect(w.closed[0]).toMatchObject({
      outcome: 'failed',
      stats: expect.objectContaining({ message: 'the ledger refused the write', errors: 1 }),
    });
  });

  it('asks nothing of a recorder that writes each finding as it goes', async () => {
    // `flush` is optional: a recorder with nothing buffered has nothing to say.
    const w = world(2);
    const { flush: _unused, ...writesAsItGoes } = w.ledger;
    const result = await pass(w, { ledger: writesAsItGoes });

    expect(result.recorded).toBe(2);
    expect(w.closed).toEqual([expect.objectContaining({ outcome: 'succeeded' })]);
  });
});
