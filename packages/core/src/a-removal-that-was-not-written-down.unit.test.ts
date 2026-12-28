// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REMOVAL THAT REACHED THE NEW SYSTEM AND WAS NOT WRITTEN DOWN (ADR-0024;
 * 2026-12-24).
 *
 * `applyDeletion` and `applyRelocation` remove first and record second. When
 * our own database failed between the two, the error came out as it was, so
 * the page, the receipt and the log said that removing had failed while the
 * copy was gone. And where the target cannot tell a removed copy from a moved
 * one (a mail server's), the next press said that nothing had been changed.
 *
 *  - The record is tried again, for as long as a restart or a lost connection
 *    takes, and the removal is never sent twice for it.
 *  - One that was written while only its answer was lost is recorded.
 *  - Past that, what is said is what happened: removed, and not written down
 *    yet (`removed_record_pending`), in the answer and in the log.
 *  - The next try ends it: it removes nothing, and records. For a deletion on
 *    a target that cannot tell a removed copy from a moved one, a copy that is
 *    not there counts as that only when an earlier try of the same decision sent
 *    the removal; from anybody else's hand it stays a refusal. A move's old copy
 *    counts always: the target has just said that it holds the new one.
 *  - What a caller keeps of a removal is kept before it is sent, and when that
 *    cannot be kept, nothing is removed.
 *  - The unattended run stops at the first one it could not write down.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { applyDeletion, applyRelocation, autoApplyRelocations, type ApplyDeletionDeps } from './apply-deletion.ts';
import { MemoryLedger } from './__testing__/memory.ts';
import { asMappingId, asTenantId, type LedgerRecord, type RemovalResult } from '@openmig/shared';

const TENANT = asTenantId('0024b2a0-e29b-41d4-a716-4466554401aa');
const MAPPING = asMappingId('0024b2a0-e29b-41d4-a716-4466554401bb');
const MAIL = 'nk-mail';
const OLD = 'Docs/report.pdf';
const NEW = 'Docs/summary.pdf';

function row(key: string, over: Partial<LedgerRecord> = {}): LedgerRecord {
  return {
    tenantId: TENANT,
    mappingId: MAPPING,
    itemType: 'file',
    naturalKeyHash: key,
    contentHash: 'h-same',
    targetId: `target/${key}`,
    createdAt: new Date().toISOString(),
    sizeBytes: 10,
    status: 'copied',
    collection: 'Docs',
    ...over,
  };
}

/** Our own database, as a lost connection says it: an error with a SQLSTATE and a severity. */
const lost = () => Object.assign(new Error('terminating connection due to administrator command'), { code: '57P01', severity: 'FATAL' });

/** A ledger whose record of a removal fails so many times, before the write or once it was made. */
class FailingLedger extends MemoryLedger {
  /** Tries of a record so far. */
  tries = 0;
  readonly #fails: number;
  readonly #written: boolean;
  constructor(fails: number, written = false) {
    super();
    this.#fails = fails;
    this.#written = written;
  }
  async #record(write: () => Promise<boolean>): Promise<boolean> {
    this.tries += 1;
    if (this.tries > this.#fails) return write();
    if (this.#written) await write();
    throw lost();
  }
  override applyDeletion(...args: Parameters<MemoryLedger['applyDeletion']>): Promise<boolean> {
    return this.#record(() => super.applyDeletion(...args));
  }
  override applyRelocation(...args: Parameters<MemoryLedger['applyRelocation']>): Promise<boolean> {
    return this.#record(() => super.applyRelocation(...args));
  }
}

/**
 * A target holding these copies. It removes one that is there. One that is not
 * it answers as a DAV server's writer does, `deleted`, or as a mail server's:
 * nothing removed, unless it was told that a copy which is gone counts.
 */
function targetWith(ids: readonly string[], kind: 'dav' | 'mail' = 'dav') {
  const there = new Set(ids);
  return {
    there,
    removeItem: vi.fn(async (id: string, options?: { goneCounts?: boolean }): Promise<RemovalResult> => {
      if (there.delete(id)) return { kind: 'binned' };
      if (kind === 'dav') return { kind: 'deleted' };
      return options?.goneCounts === true ? { kind: 'binned' } : {};
    }),
    hasItem: vi.fn(async (id: string) => there.has(id)),
  };
}

const deps = (ledger: MemoryLedger, target: unknown, domain: ApplyDeletionDeps['domain'], more: Partial<ApplyDeletionDeps> = {}) => ({
  tenantId: TENANT,
  mappingId: MAPPING,
  domain,
  ledger,
  target,
  stillTheAuthority: async () => true,
  ...more,
});

/** The two destructive functions, each over its own item. */
const OPERATIONS = [
  {
    name: 'applyDeletion',
    apply: applyDeletion,
    domain: 'email' as const,
    key: MAIL,
    seed: (ledger: MemoryLedger) => ledger.recordIfAbsent(row(MAIL, { itemType: 'email', deletionReportedAt: new Date().toISOString() })),
    held: [`target/${MAIL}`],
  },
  {
    name: 'applyRelocation',
    apply: applyRelocation,
    domain: 'file' as const,
    key: OLD,
    seed: async (ledger: MemoryLedger) => {
      await ledger.recordIfAbsent(row(OLD));
      await ledger.recordIfAbsent(row(NEW));
      await ledger.recordMove(TENANT, MAPPING, 'file', OLD, 'Docs', NEW);
    },
    held: [`target/${OLD}`, `target/${NEW}`],
  },
];

let said: string[] = [];
beforeEach(() => {
  vi.useFakeTimers();
  said = [];
  for (const level of ['error', 'warn', 'log', 'info'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void said.push(args.map(String).join(' ')));
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** Runs it to its end, whatever it waits for. */
async function toTheEnd<T>(running: Promise<T>): Promise<T> {
  running.catch(() => undefined);
  await vi.runAllTimersAsync();
  return running;
}

describe.each(OPERATIONS)('$name, when our own database fails once the copy is gone', ({ apply, domain, key, seed, held }) => {
  it('writes the removal down when the database is back, and sends it once', async () => {
    const ledger = new FailingLedger(2);
    await seed(ledger);
    const target = targetWith(held);

    expect(await toTheEnd(apply(deps(ledger, target, domain), key))).toEqual({ ok: true, kind: 'binned' });

    expect(target.removeItem).toHaveBeenCalledTimes(1);
    expect((await ledger.find(TENANT, MAPPING, domain, key))?.status).toBe('tombstoned');
  });

  it('takes one that was written, with only its answer lost, as recorded', async () => {
    const ledger = new FailingLedger(1, true);
    await seed(ledger);

    expect(await toTheEnd(apply(deps(ledger, targetWith(held), domain), key))).toEqual({ ok: true, kind: 'binned' });
  });

  it('says that it was removed and is not written down yet, never that removing failed', async () => {
    const ledger = new FailingLedger(Number.POSITIVE_INFINITY);
    await seed(ledger);
    const target = targetWith(held);

    const outcome = await toTheEnd(apply(deps(ledger, target, domain), key));

    expect(outcome).toMatchObject({ ok: false, code: 'removed_record_pending' });
    if (outcome.ok) throw new Error('unreachable');
    expect(outcome.reason).toMatch(/was removed from the new account/);
    expect(outcome.reason).not.toMatch(/fail(ed)? to remove|nothing (was|has been) (removed|changed)/i);
    expect(target.removeItem).toHaveBeenCalledTimes(1);
    // A request waits for this answer: seconds, not minutes.
    expect(ledger.tries).toBeGreaterThan(2);
    // The log says the same, with what the database said.
    const line = said.find((s) => s.includes('[apply]'))!;
    expect(line).toMatch(/removed the target.* could not write that down in 5 tries/);
    expect(line).toContain('terminating connection');
  });

  it('is ended by the next try, which removes nothing more', async () => {
    const ledger = new FailingLedger(Number.POSITIVE_INFINITY);
    await seed(ledger);
    const target = targetWith(held);
    await toTheEnd(apply(deps(ledger, target, domain), key));
    // The database is back.
    const back = new MemoryLedger();
    await seed(back);
    const left = [...target.there];

    expect(await toTheEnd(apply(deps(back, target, domain), key))).toEqual({ ok: true, kind: 'deleted' });

    expect([...target.there]).toEqual(left);
    expect((await back.find(TENANT, MAPPING, domain, key))?.status).toBe('tombstoned');
  });

  it('keeps that it is sent before it is, and removes nothing when that cannot be kept', async () => {
    const ledger = new MemoryLedger();
    await seed(ledger);
    const target = targetWith(held);

    await expect(
      toTheEnd(apply(deps(ledger, target, domain, { beforeTheRemoval: () => Promise.reject(lost()) }), key)),
    ).rejects.toThrow('terminating connection');
    expect(target.removeItem, 'removed with nothing kept of it').not.toHaveBeenCalled();

    const order: string[] = [];
    target.removeItem.mockImplementationOnce(async () => (order.push('removed'), { kind: 'deleted' }));
    await toTheEnd(apply(deps(ledger, target, domain, { beforeTheRemoval: async () => void order.push('kept') }), key));
    expect(order).toEqual(['kept', 'removed']);
  });

  it('keeps nothing for a press that a gate refuses', async () => {
    const ledger = new MemoryLedger();
    await seed(ledger);
    const beforeTheRemoval = vi.fn(async () => {});

    await toTheEnd(apply({ ...deps(ledger, targetWith(held), domain, { beforeTheRemoval }), stillTheAuthority: async () => false }, key));

    expect(beforeTheRemoval).not.toHaveBeenCalled();
  });
});

describe('a copy that is not there, on a target that cannot tell a removed one from a moved one', () => {
  it('counts for a deletion only when an earlier try of the decision sent the removal', async () => {
    const [deletion] = OPERATIONS;
    const ledger = new MemoryLedger();
    await deletion!.seed(ledger);
    const target = targetWith([], 'mail');

    // Its owner may have filed it elsewhere: nothing is recorded, and it stays a question.
    expect(await applyDeletion(deps(ledger, target, 'email'), MAIL)).toMatchObject({ ok: false, code: 'target_cannot_remove' });
    expect((await ledger.find(TENANT, MAPPING, 'email', MAIL))?.status).toBe('copied');

    expect(await applyDeletion(deps(ledger, target, 'email', { removalWasSent: true }), MAIL)).toEqual({ ok: true, kind: 'binned' });
    expect((await ledger.find(TENANT, MAPPING, 'email', MAIL))?.status).toBe('tombstoned');
  });

  it('counts for the old copy of a move, for the target holds the new one', async () => {
    const relocation = OPERATIONS[1]!;
    const ledger = new MemoryLedger();
    await relocation.seed(ledger);

    expect(await applyRelocation(deps(ledger, targetWith([`target/${NEW}`], 'mail'), 'file'), OLD)).toEqual({ ok: true, kind: 'binned' });
    expect((await ledger.find(TENANT, MAPPING, 'file', OLD))?.status).toBe('tombstoned');
  });
});

describe('moves applied unattended (ADR-0031)', () => {
  it('stop at the first removal that could not be written down, and the next pass ends it', async () => {
    const seedPairs = async (ledger: MemoryLedger) => {
      for (const n of [1, 2, 3]) {
        await ledger.recordIfAbsent(row(`old-${n}`, { contentHash: `h-${n}` }));
        await ledger.recordIfAbsent(row(`new-${n}`, { contentHash: `h-${n}` }));
        await ledger.recordMove(TENANT, MAPPING, 'file', `old-${n}`, 'Docs', `new-${n}`);
      }
    };
    const NEXT_PASS = '9999-01-01T00:00:00.000Z';
    const ledger = new FailingLedger(Number.POSITIVE_INFINITY);
    await seedPairs(ledger);
    const target = targetWith([1, 2, 3].flatMap((n) => [`target/old-${n}`, `target/new-${n}`]));

    const report = await toTheEnd(autoApplyRelocations({ ...deps(ledger, target, 'file'), autoApplyRelocations: true }, NEXT_PASS));

    expect(target.removeItem, 'a second copy went with nothing to say so').toHaveBeenCalledTimes(1);
    expect(report.applied).toEqual([]);
    expect(report.leftForReview.map((l) => l.code)).toEqual(['removed_record_pending']);
    expect(report.stoppedCode).toBe('removed_record_pending');

    // The next pass, with the database back: the first is only written down, and the others follow.
    const back = new MemoryLedger();
    await seedPairs(back);
    const next = await toTheEnd(autoApplyRelocations({ ...deps(back, target, 'file'), autoApplyRelocations: true }, NEXT_PASS));
    expect(next.applied.map((a) => a.kind)).toEqual(['deleted', 'binned', 'binned']);
    expect([...target.there]).toEqual(['target/new-1', 'target/new-2', 'target/new-3']);
  });
});
