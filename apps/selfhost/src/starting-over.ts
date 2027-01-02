// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ORDER TO START OVER, ON THE APPLIANCE (workplan 0190 T5): what the managed edition's run and its sync tick do together.
 *
 * What is counted and removed is core's, and what both editions do around it is in `@openmig/orchestration/starting-over`. Here:
 *
 * - **In the place of a pass.** `runMapping` asks first whether there is an order, and where there is, it copies nothing. It runs under the
 *   migration's id on the scheduler, so never beside a pass.
 * - **It goes on by itself.** An order pauses its migration, and a paused migration has no schedule here. So the orders are looked at once when
 *   the appliance starts, and each minute after that (`goOn`): one whose time was up, that was cut off by a restart, or whose
 *   places somebody answered about, goes on then. After a run that failed, or in which an account gave no answer, a quarter of an hour later.
 * - **While it waits for its owner nothing runs**, and the run history gets no line for it.
 * - **Once its copies are gone the old account is counted again** (0190 T10), for *Review and start*: that count is made as the appliance starts, and
 *   went with the rest.
 *
 * Nothing kills a run here, and each has its hour all the same, so that a *Stop* of the appliance never waits for longer than that, and the
 * run history says how far it is.
 */

import { OLD_COPIES_UNTIL_IN_A_PASS_MS } from '@openmig/core';
import { PgCursorStore, RunStore, STARTING_OVER_STAT, isBeforeEverySwitch, readPathPhases, withTenant, type LedgerDriver, type PgLedger, type RunOutcome, type RunStats } from '@openmig/ledger';
import { openForStartingOver } from '@openmig/orchestration';
import { AFTER_NO_ANSWER_MS, startOverInThePlaceOfAPass } from '@openmig/orchestration/starting-over';
import { log, loggableWords, startOverAsksOfAPass, type MappingConfig, type MappingId, type PassPhases, type StartOverOf, type TenantId } from '@openmig/shared';
import type { LoadedMapping } from './config-dir.ts';

export class OrdersToStartOver {
  readonly #driver: LedgerDriver;
  readonly #ledger: PgLedger;
  readonly #cursors: PgCursorStore;
  readonly #ledgerOptions: Parameters<typeof openForStartingOver>[2];
  readonly #countTheOldAccount: (m: LoadedMapping) => void;
  /** Before when nothing is tried again for a migration, by the id of its row. Forgotten by a restart, which then tries at once. */
  readonly #notBefore = new Map<string, number>();

  constructor(books: {
    readonly driver: LedgerDriver;
    readonly ledger: PgLedger;
    readonly cursors: PgCursorStore;
    readonly ledgerOptions: Parameters<typeof openForStartingOver>[2];
    /** Count what the old account holds, for *Review and start*. Not waited for. */
    readonly countTheOldAccount: (m: LoadedMapping) => void;
  }) {
    this.#driver = books.driver;
    this.#ledger = books.ledger;
    this.#cursors = books.cursors;
    this.#ledgerOptions = books.ledgerOptions;
    this.#countTheOldAccount = books.countTheOldAccount;
  }

  #of(m: LoadedMapping): StartOverOf {
    return { cursors: this.#cursors, tenantId: m.config.tenantId as TenantId, mappingId: m.mailboxMappingId as MappingId };
  }
  #phases(m: LoadedMapping): Promise<PassPhases> {
    return withTenant(this.#driver, m.config.tenantId, (db) => readPathPhases(db, m.config.tenantId, m.mailboxMappingId));
  }
  #beforeEverySwitch(m: LoadedMapping): Promise<boolean> {
    return withTenant(this.#driver, m.config.tenantId, (db) => isBeforeEverySwitch(db, m.config.tenantId, m.mailboxMappingId));
  }

  /** What an order of this migration asks of a run. One that waits asks nothing, but where a data type has switched over since: then a run ends it. */
  async #asks(m: LoadedMapping): Promise<'nothing' | 'waits' | 'a run'> {
    const step = await startOverAsksOfAPass(this.#of(m));
    if (step === undefined) return 'nothing';
    return step === 'waits' && (await this.#beforeEverySwitch(m)) ? 'waits' : 'a run';
  }

  /**
   * Whether there was an order, which was then carried out, or waits. Then this firing is no pass. Throws where the books cannot be asked, and
   * then it is none either. What goes wrong in carrying it out is in the run history and in the log, and the order goes on later.
   */
  async cameInThePlaceOfAPass(m: LoadedMapping): Promise<boolean> {
    const asks = await this.#asks(m);
    if (asks === 'nothing') return false;
    if (asks === 'waits') {
      log.info(`[selfhost] ${m.config.mappingId}: this migration is starting over and waits for somebody to confirm it, so nothing is copied`);
      return true;
    }
    await this.#carryOut(m);
    return true;
  }

  async #carryOut(m: LoadedMapping): Promise<void> {
    const { tenantId, mappingId } = this.#of(m);
    const config: MappingConfig = { ...m.config, mappingId: m.mailboxMappingId };
    const inTheBooks = <T>(work: (runs: RunStore) => Promise<T>): Promise<T> => withTenant(this.#driver, tenantId, (db) => work(new RunStore(db)));
    const stats: RunStats = { [STARTING_OVER_STAT]: await startOverAsksOfAPass(this.#of(m)), itemsProcessed: 0 };
    // As for a pass: the run history never stands in the way of what it tells of.
    const runId = await inTheBooks((runs) => runs.startRun({ tenantId, mappingId, kind: 'incremental', trigger: 'schedule', stats })).catch((err: unknown) => {
      log.error(`[selfhost] ${m.config.mappingId}: failed to open run row:`, loggableWords(err));
      return undefined;
    });
    const ends = async (how: RunOutcome, said: string): Promise<void> => {
      log[how === 'failed' ? 'error' : 'info'](`[selfhost] ${m.config.mappingId}: ${said}`);
      if (runId === undefined) return;
      await inTheBooks(async (runs) => {
        await runs.logEvent(tenantId, runId, how === 'failed' ? 'error' : 'info', said);
        await runs.finishRun(runId, how, { ...stats, errors: how === 'failed' ? 1 : 0 });
      }).catch((err: unknown) => log.error(`[selfhost] ${m.config.mappingId}: failed to close run row:`, loggableWords(err)));
    };
    try {
      const ran = await startOverInThePlaceOfAPass(
        {
          tenantId,
          mappingId,
          ledger: this.#ledger,
          cursors: this.#cursors,
          open: (domain) => openForStartingOver(config, domain, this.#ledgerOptions),
          beforeEverySwitch: () => this.#beforeEverySwitch(m),
          // The appliance's one organisation is always open, and nobody holds it. And never that the migration is paused, for the order did that.
          whyItStops: async () => {
            const phases = await this.#phases(m);
            return phases === null ? 'no_longer_there' : phases.grantWithdrawnAt !== null ? 'grant_withdrawn' : null;
          },
        },
        Date.now() + OLD_COPIES_UNTIL_IN_A_PASS_MS,
      );
      if (ran?.did?.ended === 'goes_on' && ran.did.because === 'no_answer') this.#notBefore.set(m.mailboxMappingId, Date.now() + AFTER_NO_ANSWER_MS);
      else this.#notBefore.delete(m.mailboxMappingId);
      if (ran?.did?.step === 'removal' && ran.did.ended === 'done') this.#countTheOldAccount(m);
      await ends('succeeded', ran?.line ?? 'starting over: it was stopped before this run got to it. Nothing was copied');
    } catch (err) {
      this.#notBefore.set(m.mailboxMappingId, Date.now() + AFTER_NO_ANSWER_MS);
      await ends('failed', `starting over failed: ${loggableWords(err)}`);
    }
  }

  /** Have the orders go on that ask for a run: `run` is the migration's own on the scheduler, which joins one that is going. */
  async goOn(mappings: readonly LoadedMapping[], run: (m: LoadedMapping) => void, now: number = Date.now()): Promise<void> {
    for (const m of mappings) {
      if ((this.#notBefore.get(m.mailboxMappingId) ?? 0) > now) continue;
      try {
        if ((await this.#asks(m)) === 'a run') run(m);
      } catch (err) {
        // One migration that cannot be asked keeps no other from it, and the next minute asks again.
        log.error(`[selfhost] ${m.config.mappingId}: could not ask whether it is starting over:`, loggableWords(err));
      }
    }
  }
}
