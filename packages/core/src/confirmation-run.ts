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
// 5. **A pass whose access ends while it runs reads nothing more.** It ends
//    when the organisation is closed, and when the person who gave the access
//    takes it back, after which a pass read on until 2026-12-23.
//    Terms §11 promises that from the moment an account is closed nothing
//    uses the access it gave. The readers were built before that, so the
//    builders' refusal never reached a pass already running, and the close
//    does not cancel this one: a cancel kills, and would lose the last answers
//    it had bought. So the pass asks the caller's `accessEnded` before each
//    item it reads the target for: the item in flight when the close lands
//    finishes and is recorded (rule 3), and no other item is read. The rest
//    keep their NULL answer, UNASKED, as after a budget pause. Only before an
//    item `needsTargetRead` says is read: the others are decided from the
//    ledger alone, and a question before each of them would guard no read and
//    cost a transaction apiece, on the appliance its one connection (the
//    review of 2026-09-29).
//
//    The run row closes `cancelled`, the ledger's word for it, with the reason
//    as `stoppedBecause` (`organisation_closed`, `grant_withdrawn`) and the
//    data type it stopped before in its stats. Not `failed`: nothing failed.
//    Not `succeeded`: it did not finish. Nothing is thrown, so the plane does
//    not retry a run the builders would only refuse again.
//
// ## The sixth rule, added with the parts (2026-12-23)
//
// 6. **A pass stops well before its job would be killed, and the next one reads
//    on.** The queue gives a job an hour, some 36,000 items, and does not try
//    one again that reached it. So on a larger account the pass was killed at
//    every press, its row left open (rule 1 cannot hold for a killed process),
//    and the next press began at the first item again. A read-back is made of
//    PARTS now (`read-back.ts` in shared), and this runs one: it looks at its
//    deadline before each row it would take, the item in flight finishes, what
//    was found is written (rule 3), the next part is asked for, and only then
//    does the row close, `succeeded` and saying that the read-back continues. A
//    next part that cannot be asked for is this pass's failure.
//
//    **A large file does not get the job killed either.** One can take longer
//    to read than what is left of the hour after the deadline. So where a kill
//    is coming, the pass leaves the read in flight a little before it: nothing
//    is written to either account, and the next part begins with that item. One
//    that had a whole part to itself and is still not read is answered without
//    its bytes, *there, and not compared*, or every read-back would end on it.
//
//    **A part that read nothing asks for no other.** What comes before the
//    first item can take the whole of it: listing a very large destination. The
//    next would list it again and be no further, so the read-back ends there,
//    `failed`, and says why.

import type {
  ConfirmableItem,
  ConfirmationReader,
  ConfirmedFinding,
} from './confirmation-pass.ts';
import { confirmEach, confirmFinding, tally, type ConfirmationTally } from './confirmation-pass.ts';
import {
  log,
  needsTargetRead,
  type AccessEnded,
  type BudgetPause,
  type ByteBudgetState,
  type DiscoveryDomain,
  type DownloadMeter,
  type MappingId,
  type ReadBackPart,
  type TenantId,
} from '@openmig/shared';
import type { AccessEndedNow } from './while-the-organisation-is-open.ts';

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
   * Set when the migration's access ended while the pass ran (rule 5), and
   * why: the pass read nothing more, and the run row closed `cancelled`.
   */
  readonly stoppedBecause?: AccessEnded['because'];
  /** The data type whose next item the pass did not read, with `stoppedBecause`. */
  readonly stoppedBefore?: DiscoveryDomain;
  /**
   * Set when the part stopped at its deadline (rule 6): `continues` once the
   * next part was asked for, `nothing_read` when it read no item in its time,
   * and the read-back ended there.
   */
  readonly outOfTime?: 'continues' | 'nothing_read';
}

/** What a pass that is one part of a read-back is told of it (rule 6). */
export interface ConfirmationPart {
  /** What its run row keeps of the read-back, whatever word it closes with. */
  readonly readBack: ReadBackPart;
  /** The moment it stops taking new items, epoch ms. */
  readonly deadline: number;
  /**
   * The moment it ends whatever it is reading, epoch ms, on an edition whose
   * job is killed soon after. Absent, the read in flight is waited for.
   */
  readonly endsBy?: number;
  readonly now?: () => number;
  /** Ask for the next part. Called once, before the row closes, and only when this part read something. */
  readonly carryOn: () => Promise<void>;
}

/** What the row of a part that read nothing in its time says (rule 6). */
export const NOTHING_READ_IN_TIME =
  'Listing the destination took all the time one part of a read-back has, so no item was read. ' +
  'A next part would list it again and get no further.';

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
   * Has the migration's access ended? (rule 5, workplan 0139 T7) Asked before
   * each item the pass reads the target for, and before no other. Absent
   * means nobody asks.
   */
  accessEnded?: AccessEndedNow;
  /** The part of a read-back this is (rule 6). Absent means no clock stops the pass. */
  part?: ConfirmationPart;
  /** The run row, where the caller opened it: listing the target comes first, and takes minutes. */
  runId?: string;
}): Promise<ConfirmationRunResult> {
  const runId =
    args.runId ??
    (await args.runs.startRun({
      tenantId: args.tenantId,
      mappingId: args.mappingId,
      kind: 'confirm',
      // `manual` by default: D7(a) made this a job a PERSON starts. A pass that
      // arrives on a schedule is a different product decision, and it should have
      // to say so rather than inherit the word.
      trigger: args.trigger ?? 'manual',
    }));
  // Beside every closing word: what read-back the row is a part of (rule 6).
  const ofReadBack = args.part ? { readBack: args.part.readBack } : {};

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
   * Set the moment the access reads ended, and never cleared (rule 5): why,
   * and the data type whose next item was not handed to the target.
   */
  let stopped: { readonly because: AccessEnded['because']; readonly before: DiscoveryDomain } | undefined;
  const accessEnded = args.accessEnded;

  /** Set the moment the part's deadline is seen to have passed, and never cleared (rule 6). */
  let outOfTime = false;
  /** The row the target is being asked about, until its answer comes. */
  let handed: ConfirmableRowRef | undefined;
  const part = args.part;
  const now = part?.now ?? Date.now;

  /**
   * One data type's rows, each handed on only while the part has time left
   * (rule 6), and one the target is read for only while the migration's access
   * stands.
   *
   * Asked HERE, as the next row is pulled, because that is the moment before
   * the target is asked about it: `confirmEach` reads the target for a row
   * before it yields, so a question asked in the loop body below would come
   * after the read it means to prevent. The ledger's row is read first; the
   * ledger is not the account. A row whose status `needsTargetRead` waives is
   * decided from the ledger alone (`confirmFinding`), so it passes unasked.
   */
  async function* whileItMayGoOn(
    domain: DiscoveryDomain,
    rows: AsyncIterable<ConfirmableRowRef>,
  ): AsyncIterable<ConfirmableRowRef> {
    for await (const row of rows) {
      if (part !== undefined && now() >= part.deadline) {
        outOfTime = true;
        return;
      }
      const ended = accessEnded && needsTargetRead(row.status) ? await accessEnded() : null;
      if (ended !== null) {
        stopped = { because: ended.because, before: domain };
        log.info(
          `[confirm] pass stopped before its next ${domain} item: ` +
            (ended.because === 'grant_withdrawn'
              ? 'the person being migrated took their permission back. '
              : 'this organisation was closed. ') +
            `Nothing failed, and nothing reads the access it gave. The items already confirmed keep ` +
            `their answers; the rest are left UNASKED.`,
        );
        return;
      }
      // The part ended while that was asked: nobody waits for this row, and
      // the next part reads it.
      if (outOfTime) return;
      handed = row;
      yield row;
    }
  }

  /** The findings as they come, until the part has to end: the read in flight is left where it is (rule 6). */
  async function* untilThePartEnds<T>(findings: AsyncIterable<T>): AsyncIterable<T> {
    if (part?.endsBy === undefined) {
      yield* findings;
      return;
    }
    const from = findings[Symbol.asyncIterator]();
    for (;;) {
      const next = from.next();
      // Left behind, it may still fail, and nobody is waiting for it.
      next.catch(() => undefined);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const theEnd = new Promise<'ended'>((resolve) => {
        timer = setTimeout(() => resolve('ended'), Math.max(0, part.endsBy! - now()));
      });
      const found = await Promise.race([next, theEnd]).finally(() => clearTimeout(timer));
      if (found === 'ended') {
        outOfTime = true;
        return;
      }
      if (found.done) return;
      yield found.value;
    }
  }

  // EVERYTHING INSIDE THE TRY, so rule 1 holds for a throw anywhere — the
  // reader, the ledger, or the stream itself.
  try {
    for (const domain of args.domains) {
      if (budgetPause || stopped || outOfTime) break;
      const reader = args.readerFor(domain);
      if (!reader) continue;
      // Whether THIS domain's reads cost bytes: the ceiling is only asked
      // about where it can be reached.
      const spends = reader.hashOnTarget !== undefined;
      if (await outOfBytes(spends)) break;
      const items = whileItMayGoOn(
        domain,
        args.ledger.itemsToConfirm({
          tenantId: args.tenantId,
          mappingId: args.mappingId,
          domain,
        }),
      );
      for await (const found of untilThePartEnds(confirmEach(domain, items, reader))) {
        handed = undefined;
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
      if (handed !== undefined && recorded === 0) {
        // Rule 6: it had this part to itself, and its bytes are still coming.
        const { answer, row } = await confirmFinding(domain, handed, { isPresent: (item) => reader.isPresent(item) });
        rows.push(row);
        await args.ledger.record({ tenantId: args.tenantId, runId, finding: { itemId: handed.itemId, answer } });
        recorded += 1;
        log.warn(
          `[confirm] one ${domain} item takes longer to read back than a part of a read-back has, so its bytes ` +
            'are not compared: it is listed as there, not as verified. The other items are read on.',
        );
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
    // Rule 6: the next part, asked for while this row can still fail over it.
    if (part !== undefined && outOfTime && recorded > 0) {
      await part.carryOn();
      log.info(
        `[confirm] this part stopped at its deadline with ${recorded} item(s) read. Nothing failed: ` +
          'the next part reads on from here.',
      );
    }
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
      ...ofReadBack,
    });
    throw err;
  }

  const counted = tally(rows);
  if (outOfTime && recorded === 0) {
    // Rule 6's other half. Not thrown: the plane would only try the same again.
    log.error(`[confirm] ${NOTHING_READ_IN_TIME}`);
    await args.runs.finishRun(runId, 'failed', {
      itemsProcessed: counted.total,
      errors: 1,
      recorded,
      message: NOTHING_READ_IN_TIME,
      ...ofReadBack,
    });
    return { runId, tally: counted, recorded, outOfTime: 'nothing_read' };
  }
  if (stopped !== undefined) {
    // Rule 5: cancelled, with how far it got and why it stopped.
    await args.runs.finishRun(runId, 'cancelled', {
      itemsProcessed: counted.total,
      errors: 0,
      recorded,
      verified: counted.verified,
      byState: counted.byState,
      stoppedBecause: stopped.because,
      stoppedBefore: stopped.before,
      ...(budgetPause ? { budgetPause } : {}),
      ...ofReadBack,
    });
    return {
      runId,
      tally: counted,
      recorded,
      stoppedBecause: stopped.because,
      stoppedBefore: stopped.before,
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
    ...(part ? { readBack: { ...part.readBack, ...(outOfTime ? { continues: true as const } : {}) } } : {}),
  });
  return {
    runId,
    tally: counted,
    recorded,
    ...(budgetPause ? { budgetPause } : {}),
    ...(outOfTime ? { outOfTime: 'continues' as const } : {}),
  };
}
