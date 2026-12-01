// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// The job a person starts (workplan 0117 T2, slice 4).
//
// D7(a): *"confirm every item by re-reading it from the target, for files and
// mail, offered as a job the person starts and we report on rather than a wait
// before the list appears."* Slice 2 built the deciding, slice 3 the recording,
// #915 made the evidence cross between them. This is the thing that runs.
//
// ## What it is, and what it deliberately is not
//
// It drives: ledger rows in, `confirmEach` over them, findings recorded, run
// row closed. It performs no I/O against a provider itself — the
// `ConfirmationReader` is handed in, which is what keeps this testable against
// a real database with a fake target, and keeps the adapter over the real
// connectors somewhere it can be built per domain.
//
// ## Three rules, and each one is a way the list could lie
//
// 1. **The run row always closes.** A pass that dies leaves `failed`, never a
//    row stuck in `running` (0120's rule). A person who pressed the button is
//    owed an answer, and "still going" three days later is not one.
//
// 2. **Only a CONSULTED finding is recorded.** Where `needsTargetRead` waives a
//    status the answer is a placeholder, and storing it would write *we looked
//    and it is not there* about an item nobody asked about. `item.confirmed_answer`
//    means "what the target said", and a NULL there is load-bearing.
//
// 3. **What was confirmed before a failure stays confirmed.** Evidence is not
//    all-or-nothing: fifty thousand items read and recorded before the network
//    dropped are fifty thousand real answers, and throwing them away would make
//    the next pass pay for them again.
//
// ## The fourth rule, added with the budget (D9)
//
// 4. **A pass that runs out of the day's bytes STOPS, and is not a failure.**
//    D9: *"it shares the tenant's budget... a large confirmation will slow a
//    migration running at the same time. That slowdown must be visible rather
//    than avoided."* 0090 T4 already settled the shape of the stop and this
//    reuses it whole — `BudgetPause`, no ledger row, nothing retried into the
//    ceiling, because the reported penalty for crossing it is a ~24-hour
//    lockout of the customer's own live account.
//
//    Stopping matters more here than in a sync. A confirmation that kept going
//    with an exhausted budget would not merely be slow: the reader's refusal
//    becomes `unreachable`, so every remaining item would be RECORDED as
//    `unchecked` — *we asked and could not tell* about items nobody asked
//    about. The gate is in this loop rather than in the reader for exactly
//    that reason: only the loop can stop taking new work.
//
//    Visible, per D9, means it reaches the run row: the pause and its numbers
//    go into `finishRun`'s stats and come back on the result, so the person who
//    pressed the button is told the limit, how much of it went, and when it
//    resets — not left watching a pass that mysteriously did half an account.
//
// ## The fifth rule, added with the close (workplan 0139 T7)
//
// 5. **A pass whose organisation is closed while it runs reads nothing more.**
//    Terms §11 promises that from the moment an account is closed nothing
//    uses the access it gave. The readers were built before the close, so the
//    builders' refusal never reached a pass already running, and the close
//    cancels only the runs whose row names the orchestrator's run, which this
//    one's does not. So the pass asks the caller's `organisationIsOpen` before
//    each item it reads the target for: the item in flight when the close
//    lands finishes and is recorded (rule 3), and no other item is read. The
//    rest keep their NULL answer, UNASKED, as after a budget pause. Only
//    before an item `needsTargetRead` says is read: the others are decided
//    from the ledger alone, and a question before each of them would guard no
//    read and cost a transaction apiece, on the appliance its one connection
//    (the review of 2026-09-29).
//
//    The run row closes `cancelled`, the ledger's word for it, with
//    `stoppedBecause: 'organisation_closed'` and the data type it stopped
//    before in its stats. Not `failed`: nothing failed. Not `succeeded`: it
//    did not finish. Nothing is thrown, so the plane does not retry a run the
//    builders would only refuse again.

import type {
  ConfirmableItem,
  ConfirmationReader,
  ConfirmedFinding,
} from './confirmation-pass.ts';
import { confirmEach, tally, type ConfirmationTally } from './confirmation-pass.ts';
import {
  log,
  needsTargetRead,
  type BudgetPause,
  type ByteBudgetState,
  type DiscoveryDomain,
  type DownloadMeter,
  type MappingId,
  type TenantId,
} from '@openmig/shared';
import type { OrganisationIsOpen } from './while-the-organisation-is-open.ts';

/**
 * One item to decide about, and the id a finding is recorded against.
 *
 * `ConfirmableItem` — what the pass reasons over — plus the ledger's own id,
 * which is what `record` writes against and what `naturalKeyHash` is not.
 */
export interface ConfirmableRowRef extends ConfirmableItem {
  readonly itemId: string;
}

/**
 * What this needs from the ledger — the two verbs, and nothing else.
 *
 * A port rather than the concrete `ConfirmationStore` so the runner can be
 * driven against a real database in one test and a counting fake in another,
 * and so `@openmig/core` does not reach for drizzle.
 */
export interface ConfirmationRecorder {
  itemsToConfirm(args: {
    tenantId: TenantId;
    mappingId: MappingId;
    domain: DiscoveryDomain;
  }): AsyncIterable<ConfirmableRowRef>;
  record(args: {
    tenantId: TenantId;
    runId: string;
    finding: { itemId: string; answer: ConfirmedFinding['answer'] };
  }): Promise<void>;
  /**
   * Write whatever `record` is still holding. Optional: a recorder that writes
   * each finding as it is recorded holds nothing.
   *
   * The pass awaits it as the last step of its work, BEFORE the run row says
   * the pass is over, so the confirmed list is complete the moment the run
   * lands, and a write that fails closes the run `failed` rather than leaving
   * it `succeeded` over answers nobody wrote down (an outside, read-only check
   * of 2026-12-01, RSK-01 F13).
   */
  flush?(): Promise<void>;
}

/**
 * How many items go by between progress notes on the run row.
 *
 * A pass over a real account is not quick: 7,468 items took twenty-seven
 * minutes against a live Nextcloud on 2026-09-13. The contract sends a screen
 * watching a pass to `GET {mappingPath}/runs` precisely because that read is
 * one row — but the row only learned anything at `finishRun`, so the number on
 * it was `0` for all twenty-seven minutes and the pass was indistinguishable
 * from a hung one.
 *
 * 100 is chosen against that measurement rather than by feel: at the rate
 * observed it is a write every twenty seconds or so, which moves a number
 * three times a minute, and it costs one UPDATE per hundred target round
 * trips — noise beside the reads it reports on. A pass small enough never to
 * reach it finishes before anybody could wonder.
 */
export const PROGRESS_EVERY = 100;

/** What this needs from the run ledger. */
export interface ConfirmationRunLog {
  startRun(input: {
    tenantId: TenantId;
    mappingId: MappingId;
    kind: 'confirm';
    trigger: 'manual' | 'schedule' | 'event';
  }): Promise<string>;
  finishRun(
    runId: string,
    outcome: 'succeeded' | 'failed' | 'cancelled',
    stats?: Record<string, unknown>,
  ): Promise<void>;
  /**
   * Move the open run's counters, so a watcher can see the pass advance.
   *
   * Required rather than optional: an implementation that cannot say how far
   * it has got is exactly the one that produced a screen nobody could read,
   * and a `?` here would let a test fake keep passing while the product
   * regressed to it.
   */
  noteProgress(runId: string, stats: Record<string, unknown>): Promise<void>;
}

/** What one finished pass reports. */
export interface ConfirmationRunResult {
  readonly runId: string;
  readonly tally: ConfirmationTally;
  /** How many findings were written down. Never more than `tally.total`. */
  readonly recorded: number;
  /**
   * Set when the pass stopped at the day's download ceiling (rule 4). Its
   * presence is the difference between "this is the whole account" and "this
   * is as far as today's bytes went" — which is the one thing a person must
   * not have to guess about a list they delete their originals on.
   */
  readonly budgetPause?: BudgetPause;
  /**
   * Set when the organisation was closed while the pass ran (rule 5): the pass
   * read nothing more, and the run row closed `cancelled`.
   */
  readonly stoppedBecause?: 'organisation_closed';
  /** The data type whose next item the pass did not read, with `stoppedBecause`. */
  readonly stoppedBefore?: DiscoveryDomain;
}

/**
 * Run a confirmation pass over one mapping's domains, and report on it.
 *
 * `readerFor` is asked per domain and may answer `undefined` — a domain with no
 * way to re-read the target is skipped, and its rows keep their NULL answer and
 * read as `unchecked`. That is the honest outcome: the alternative is a domain
 * silently reported as confirmed by a pass that never asked it anything.
 */
export async function runConfirmationPass(args: {
  tenantId: TenantId;
  mappingId: MappingId;
  domains: readonly DiscoveryDomain[];
  readerFor: (domain: DiscoveryDomain) => ConfirmationReader | undefined;
  ledger: ConfirmationRecorder;
  runs: ConfirmationRunLog;
  trigger?: 'manual' | 'schedule' | 'event';
  /**
   * The tenant's byte meter for the TARGET's provider (D9, rule 4) — the same
   * instance the readers spend, so the state read here is the state their
   * fetches moved. Absent means no ceiling is known for that target and the
   * pass runs to the end, which is the right answer for a server that has one
   * and would be a dangerous one for a server that has none.
   */
  meter?: DownloadMeter;
  /**
   * Is the organisation still open? (rule 5, workplan 0139 T7) Asked before
   * each item the pass reads the target for, and before no other. Absent
   * means nobody asks: the appliance's one organisation is always open.
   */
  organisationIsOpen?: OrganisationIsOpen;
}): Promise<ConfirmationRunResult> {
  const runId = await args.runs.startRun({
    tenantId: args.tenantId,
    mappingId: args.mappingId,
    kind: 'confirm',
    // `manual` by default: D7(a) made this a job a PERSON starts. A pass that
    // arrives on a schedule is a different product decision, and it should have
    // to say so rather than inherit the word.
    trigger: args.trigger ?? 'manual',
  });

  const rows: ConfirmedFinding['row'][] = [];
  let recorded = 0;

  /**
   * Set the moment the meter reads empty, and never cleared: the pass stops
   * taking new work — this domain and every domain after it. Copied in
   * SEMANTICS from `domain-sync`'s `pauseNow`, not in code: that one also
   * withholds a cursor, and there is no cursor here. What is the same is the
   * contract — no ledger row, no retry, no failure — and the sentence.
   */
  const meter = args.meter;
  let budgetPause: BudgetPause | undefined;
  const pauseNow = (state: ByteBudgetState): void => {
    if (budgetPause) return;
    budgetPause = {
      provider: meter!.provider,
      ceilingBytes: state.ceilingBytes,
      spentBytes: state.spentBytes,
      windowResetsAt: state.windowResetsAt ? state.windowResetsAt.toISOString() : null,
    };
    log.info(
      `[confirm] the day's download budget for ${budgetPause.provider} is spent — ` +
        `${budgetPause.spentBytes} of ${budgetPause.ceilingBytes} bytes. This is a scheduled ` +
        `pause, not an error: the items already confirmed keep their answers, the rest are ` +
        `left UNASKED rather than recorded as unchecked, and the next pass carries on` +
        (budgetPause.windowResetsAt ? ` after the window resets at ${budgetPause.windowResetsAt}` : ' tomorrow') +
        `. It is not retried into: the ceiling's reported penalty is a lockout of the account's ` +
        `own live mail.`,
    );
  };

  /**
   * Has the day's budget run out? Read BEFORE the item that would spend it, so
   * the ceiling bounds what the pass starts rather than what it finishes.
   *
   * Only asked for a domain that can actually read bytes. `hashOnTarget` is
   * absent for CalDAV and CardDAV by design (§7d), so a calendar pass spends
   * nothing, and charging it a round trip per item to discover that would be
   * this file paying for a limit it cannot reach.
   */
  const outOfBytes = async (spends: boolean): Promise<boolean> => {
    if (!meter || !spends) return false;
    const state = await meter.budget.state(meter.tenantId, meter.provider);
    if (state.remainingBytes > 0) return false;
    pauseNow(state);
    return true;
  };

  /**
   * Set the moment the organisation reads closed, and never cleared (rule 5):
   * the data type whose next item was not handed to the target.
   */
  let stoppedBefore: DiscoveryDomain | undefined;
  const isOpen = args.organisationIsOpen;

  /**
   * One data type's rows, each one the target is read for handed on only while
   * the organisation is open.
   *
   * Asked HERE, as the next row is pulled, because that is the moment before
   * the target is asked about it: `confirmEach` reads the target for a row
   * before it yields, so a question asked in the loop body below would come
   * after the read it means to prevent. The ledger's row is read first; the
   * ledger is not the account. A row whose status `needsTargetRead` waives is
   * decided from the ledger alone (`confirmFinding`), so it passes unasked.
   */
  async function* whileOpen(
    domain: DiscoveryDomain,
    rows: AsyncIterable<ConfirmableRowRef>,
  ): AsyncIterable<ConfirmableRowRef> {
    for await (const row of rows) {
      if (isOpen && needsTargetRead(row.status) && !(await isOpen())) {
        stoppedBefore = domain;
        log.info(
          `[confirm] pass stopped before its next ${domain} item: this organisation was closed. ` +
            `Nothing failed, and nothing reads the access it gave. The items already confirmed keep ` +
            `their answers; the rest are left UNASKED.`,
        );
        return;
      }
      yield row;
    }
  }

  // EVERYTHING INSIDE THE TRY, so rule 1 holds for a throw anywhere — the
  // reader, the ledger, or the stream itself.
  try {
    for (const domain of args.domains) {
      if (budgetPause || stoppedBefore) break;
      const reader = args.readerFor(domain);
      if (!reader) continue;
      // Whether THIS domain's reads cost bytes: the ceiling is only asked
      // about where it can be reached.
      const spends = reader.hashOnTarget !== undefined;
      if (await outOfBytes(spends)) break;
      const items = whileOpen(
        domain,
        args.ledger.itemsToConfirm({
          tenantId: args.tenantId,
          mappingId: args.mappingId,
          domain,
        }),
      );
      for await (const found of confirmEach(domain, items, reader)) {
        // By the time `confirmEach` yields, the target has ALREADY been asked
        // about this item and its bytes are already spent. So it is counted and
        // recorded like any other — dropping it here would throw away an answer
        // that was paid for — and the gate below stops the NEXT one.
        rows.push(found.row);
        // Say how far this has got, on the row the contract sends a watching
        // screen to. NEVER allowed to end the pass: a progress note is
        // bookkeeping ABOUT the work, not the work, and letting one failed
        // UPDATE throw here would take rule 3 with it — every answer bought
        // and not yet flushed, discarded over a number on a screen.
        if (rows.length % PROGRESS_EVERY === 0) {
          await args.runs
            .noteProgress(runId, { itemsProcessed: rows.length })
            .catch((err: unknown) => {
              log.warn(
                `[confirm] could not note progress at ${rows.length} items: ` +
                  `${err instanceof Error ? err.message : String(err)}. The pass carries on; ` +
                  `the screen watching it will not move until the next note lands.`,
              );
            });
        }
        // Rule 2. `consulted` is the pass's own word for "the target was asked",
        // and it is the only thing that may put a value in that column.
        if (found.consulted) {
          await args.ledger.record({
            tenantId: args.tenantId,
            runId,
            finding: { itemId: found.item.itemId, answer: found.answer },
          });
          recorded += 1;
        }
        // The gate for the item that has not been asked about yet. Breaking
        // here leaves the remaining rows with their NULL answer — UNASKED,
        // which reads as `unchecked` — rather than recording `unreachable`
        // about items nobody looked at, which is what letting the loop run on
        // an exhausted budget would write down.
        if (await outOfBytes(spends)) break;
      }
    }
    // Rule 3, before the row closes: the answers the recorder still holds are
    // written while the pass can still fail over them. The row closed first
    // used to say `succeeded`, or `cancelled`, while up to a batch of answers
    // was still unwritten, so a list read when the run landed could miss
    // them, and a write that then failed was only logged (an outside,
    // read-only check of 2026-12-01, RSK-01 F13). Inside the try, so a
    // failed write closes the run `failed`, as any other failure does.
    await args.ledger.flush?.();
  } catch (err) {
    // Rule 3: what is already recorded stays recorded — nothing is undone here.
    // The counters go on the row so a person can see how far it got, which is
    // the difference between "it failed" and "it failed after 50,000 items".
    await args.runs.finishRun(runId, 'failed', {
      itemsProcessed: rows.length,
      errors: 1,
      recorded,
      message: err instanceof Error ? err.message : String(err),
      // A pass can pause and THEN fail — on the very next domain's ledger read,
      // say. Both are true and both are reported: the failure is the outcome,
      // the pause explains why the counts stop where they do.
      ...(budgetPause ? { budgetPause } : {}),
    });
    throw err;
  }

  const counted = tally(rows);
  if (stoppedBefore !== undefined) {
    // Rule 5: cancelled by the close, with how far it got and why it stopped.
    await args.runs.finishRun(runId, 'cancelled', {
      itemsProcessed: counted.total,
      errors: 0,
      recorded,
      verified: counted.verified,
      byState: counted.byState,
      stoppedBecause: 'organisation_closed',
      stoppedBefore,
      ...(budgetPause ? { budgetPause } : {}),
    });
    return {
      runId,
      tally: counted,
      recorded,
      stoppedBecause: 'organisation_closed',
      stoppedBefore,
      ...(budgetPause ? { budgetPause } : {}),
    };
  }
  // `succeeded`, pause or no pause: 0090 T4's rule is that a scheduled stop is
  // not a failure, and calling it one here would put a red run on the page of
  // somebody whose account is fine and whose budget is merely spent. The pause
  // rides in the stats instead, which is what D9's "visible" means concretely —
  // the run row carries the limit, what went, and when it resets.
  await args.runs.finishRun(runId, 'succeeded', {
    itemsProcessed: counted.total,
    errors: 0,
    recorded,
    verified: counted.verified,
    byState: counted.byState,
    ...(budgetPause ? { budgetPause } : {}),
  });
  return { runId, tally: counted, recorded, ...(budgetPause ? { budgetPause } : {}) };
}
