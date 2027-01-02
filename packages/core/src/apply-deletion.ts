// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Removing the target's copy of an item — the only place this product destroys
 * anything.
 *
 * (And starting over, since 2027-01-02: workplan 0190, near the end of this file, with gates of its own. All that follows is about the two
 * that take one item each, by what the OLD account says of it.)
 *
 * TWO REASONS TO REMOVE, IN ONE FILE, deliberately. `applyDeletion` acts on an
 * item the owner deleted on the source. `applyRelocation` (ADR-0030) acts on the
 * OLD copy of an item that moved or was renamed, once the same bytes are on the
 * target under the new key. They share every gate but the evidence one, and
 * keeping them together is what makes "the destructive path" a place a reviewer
 * can read rather than a phrase. Everything else in this product reports:
 * failures, moves and deletions all go into queues that change nothing on either
 * side.
 *
 * The rest of this comment is about `applyDeletion`; `applyRelocation` states
 * its own differences at its definition, and there are exactly two.
 *
 * Hard rule 2 forbids this tool deleting or overwriting on a target OF ITS OWN
 * ACCORD, and §11.1 says source deletions are never auto-propagated. Neither says
 * the OWNER may not decide about their own data — §11.2 reserves exactly that to
 * them. So the distinction this file has to keep true is: nothing here is ever
 * automatic, batched, or inferred. One item, one decision, one call.
 *
 * SIX GATES, and each one exists because of a specific way this could destroy
 * something it should not have. They keep the numbers 2 to 7: until alpha.21 a
 * gate 1 stood in front of them, a per-mapping switch (`allowApplyDeletions`)
 * that had to be turned on before anything could be removed. The owner removed
 * it on 2026-11-25 (workplan 0173, ADR-0024's amendment of that date): every
 * delete is already two presses on the page, and the switch checked nothing
 * about WHICH item may go. That is what the gates below are for.
 *
 * 2. **The target can remove.** A writer that has not implemented
 *    `TargetRemover` makes this refuse and SAY so. Silently doing nothing would
 *    report success for a removal that never happened.
 * 3. **Positive evidence only.** `reported` (the source named the object) or
 *    `trashed` (we found it in the owner's bin). Never `inferred`, however many
 *    passes it has been absent: a throttled listing, a permissions blip and a
 *    connector having a bad ten minutes all look identical to a deletion, and
 *    acting on that is the worst thing this product could do. And not for an
 *    item the source also holds elsewhere (`isAlsoElsewhere`): what was said
 *    is about one place, and the item may be alive in the other.
 * 4. **We wrote it.** `copied` or `updated` only. `adopted` bytes are the
 *    customer's own — they were on the target before we arrived — and removing
 *    them would delete data this migration never created.
 * 5. **They have not edited our copy.** The recorded target version must still
 *    match, and the check happens in the removal itself: on DAV the server
 *    decides, from `If-Match`, so there is no gap between reading and acting;
 *    JMAP contacts and files read the copy first and refuse if that read fails;
 *    IMAP compares UIDVALIDITY. An item the owner has changed in the new system
 *    is theirs now. And a copy with no version recorded is not removed at all
 *    (`version_unknown`, workplan 0149 T3): nothing could tell.
 * 6. **This does not look like a mass event.** See `MASS_DELETION_FRACTION`.
 *    The gate is about the EVIDENCE being wrong in bulk, not about an operator
 *    clicking too fast. `applyRelocation` measures relocations as well as
 *    deletions, because nothing else in this file can see past one item.
 * 7. **The ledger still agrees.** The row is flipped by a conditional UPDATE that
 *    re-checks 3 and 4 in SQL, so two concurrent applies cannot both succeed.
 *
 * AND NOTHING AFTER CUTOVER (2026-10-05), in front of 3 for both functions.
 * Once a data type's cutover is executed its old system no longer decides
 * what exists (0117 D4, 2026-09-09: *"after cutover the source is no longer
 * the authority on what exists, so we will not delete in target based on
 * changes in the source"*), and no pass draws a deletion or a move from it
 * any more. But the queues keep what was recorded before, or by a pass still
 * running when execute was pressed, and a press on one of those removed the
 * copy on the new system by the rules from before. Asked whether such a press
 * should be refused, the owner chose *"Refuse after cutover (Recommended)"*.
 * So each of the four functions asks the data type's phase, fresh, through
 * the question its caller hands in (`stillTheAuthority`), and refuses with
 * `after_cutover`. A rollback makes the old system decide again (ADR-0047),
 * and the same press is admitted again, for an entry nobody has answered: a
 * kept one stays kept.
 *
 * AND NEVER AFTER A KEEP (2026-11-22), right behind the cutover check, in
 * both deletion functions. `keep` and `apply` are the two answers to one
 * question, and no press made after a keep removes the copy: see `keptCheck`.
 *
 * ORDER MATTERS: remove first, record second. A failure between them leaves the
 * row claiming the item is on the target when it is not, which §20 verification
 * reports as `missingOnTarget` — loud, and correctable by hand. The other order
 * leaves the row claiming the item is gone while the copy sits there, which
 * nothing in the system would ever notice.
 *
 * AND THAT FAILURE IS SAID AS WHAT IT IS, AND ENDS BY ITSELF (2026-12-24). Our
 * database failing at that moment came out as its own error, so the page and
 * the receipt said that removing had gone wrong while the copy was gone. The
 * record is tried again for as long as a restart takes (`writeItDown`). Past
 * that the answer is `removed_record_pending`: removed, not written down yet.
 * The next try or press meets every gate again and finds the copy gone, so it
 * removes nothing and records. When a copy that is not there counts as removed
 * is said to the writer (`goneCounts`): for a deletion once an earlier try of
 * this decision sent the removal (`removalWasSent`), because a mail that is not
 * in its folder may have been moved by its owner; for a move always, because
 * the target has just said that it holds the new copy.
 */

import {
  applyTargetFolderPrefix,
  areOneFile,
  canConfirmPresence,
  canOnlyLook,
  canRemove,
  canSayHowItStands,
  canSayNamesAreApart,
  isAlsoElsewhere,
  isOnTarget,
  log,
  sameFingerprintVersion,
  type Ledger,
  type LedgerRecord,
  type MappingId,
  type RemovalKind,
  type RemovalResult,
  type StandsAs,
  type TargetRemover,
  type TenantId,
  askingAbout,
  keywordsOfVersion,
  namesOf,
  withoutEither,
} from '@openmig/shared';
import type { DiscoveryDomain, MailFolder, WhyItStays } from '@openmig/shared';
import { copyIsAnotherMigrationsToo, keysThere } from './a-copy-for-two-accounts.ts';
import { copyIsAnothersToo, hasACopy, othersWithThisCopy } from './further-places.ts';
import { isCalledDrafts } from './letters-under-one-id.ts';
import type { WhatTheOldAccountHolds } from './start-over.ts';
import { CopiesOnADisk, inCapitalsAlone, nameOnADisk } from './two-names-in-one.ts';

/**
 * Share of a domain's migrated items that may be pending deletion before every
 * apply is refused.
 *
 * The circuit breaker, and it guards against the wrong thing being believed
 * rather than against a hasty operator. If a fifth of a corpus is suddenly
 * "deleted on the source", by far the likeliest explanations are a source outage
 * misread, a mailbox that was wiped and is being restored, or a connector
 * enumerating the wrong account — not that the owner deleted a fifth of their
 * data between two passes. In that situation NO individual removal is trustworthy,
 * including the one an operator happens to be looking at, so the honest answer is
 * to refuse all of them and say why.
 *
 * A fraction rather than a count, because "200 deletions" means something
 * completely different in a 300-item mailbox and a 2,000,000-item one.
 */
export const MASS_DELETION_FRACTION = 0.2;

/**
 * Below this many migrated items, the fraction is not applied.
 *
 * One deletion out of three items is 33% and means nothing; a corpus that small
 * makes the breaker fire on ordinary tidying. The floor is what keeps the gate a
 * signal instead of an obstacle.
 */
export const MASS_DELETION_MIN_ITEMS = 20;

/**
 * Gate 5 with nothing to compare (workplan 0149 T3): the writer removed nothing,
 * because no version was recorded for the copy. The words are the plan's.
 */
function versionUnknown(): ApplyDeletionOutcome {
  return {
    ok: false,
    code: 'version_unknown',
    reason:
      'This copy was written without a version from the new provider, so there is no way to tell ' +
      'whether somebody has changed it there since. It was left alone. Delete it in the new ' +
      'account yourself if you are sure, then choose `keep`.',
  };
}

/**
 * The copy lists guests the target can mail a cancellation (workplan 0160;
 * 0190): the writer removed nothing. Said so a person can decide it themselves.
 */
function keptForGuests(): ApplyDeletionOutcome {
  return {
    ok: false,
    code: 'kept_for_guests',
    reason:
      'This event still lists its guests in the new account, and that provider can email each guest a ' +
      'cancellation when such an event is deleted. So it was left as it is, and nobody was ' +
      'emailed. If it should go even so, delete it in the new account yourself, then choose `keep`.',
  };
}

/** The target cannot take out one item without others that somebody marked as deleted (workplan 0190): the writer removed nothing. */
function othersWouldGo(): ApplyDeletionOutcome {
  return {
    ok: false,
    code: 'target_cannot_remove',
    reason:
      'The mail server of the new account cannot remove one email by itself: every other one that is marked as deleted in ' +
      'that folder would go with it. So nothing was removed. Delete it in the new account yourself, then choose `keep`.',
  };
}

/** Why an apply was refused, or how it succeeded. */
export type ApplyDeletionOutcome =
  /** The copy was removed. `kind` says how final that was. */
  | { readonly ok: true; readonly kind: RemovalKind }
  /**
   * Nothing was removed, but for the two codes that say it was
   * (`removed_not_recorded`, `removed_record_pending`). `reason` is safe to
   * show an operator verbatim.
   */
  | {
      readonly ok: false;
      readonly code: ApplyRefusal;
      readonly reason: string;
      /** With `removed_record_pending`: what the write failed with, for a caller that tries again. */
      readonly unwritten?: unknown;
    };

/** The distinct ways this refuses. Stable strings, for an API to switch on. */
export type ApplyRefusal =
  | 'target_cannot_remove'
  | 'not_found'
  | 'not_confirmed'
  | 'weak_evidence'
  | 'not_ours'
  | 'already_applied'
  /**
   * The data type is past its cutover: its old system no longer decides what
   * exists, so nothing is removed on its account (2026-10-05; the owner's
   * "Refuse after cutover (Recommended)"). Until a rollback.
   */
  | 'after_cutover'
  | 'edited_on_target'
  /**
   * No version was recorded for this copy, so the writer removed nothing
   * (workplan 0149 T3, the owner's D1).
   *
   * Its own code rather than `edited_on_target`, because nobody is known to
   * have edited anything: the check had nothing to compare. A row written
   * before versions existed, a server that returns none, or only a weak one.
   */
  | 'version_unknown'
  /**
   * The copy still lists guests whom the target can mail a cancellation when
   * such an event is deleted (workplan 0160; at every target since 0190), so
   * nothing was removed.
   *
   * Its own code because nothing is wrong with the copy or its version: what
   * would happen to other people is the reason, and only the owner can decide
   * that they may be mailed, by deleting it there themselves.
   */
  | 'kept_for_guests'
  /**
   * Another migration brings another old account to the same new one, and this copy is that one's as well
   * (0092 T24). Its own code because the copy is ours to remove, and the evidence is good: it is the other
   * old account that still has the item.
   */
  | 'another_migrations_too'
  | 'mass_deletion_suspected'
  /**
   * So much of this domain has relocated at once that the correlation itself
   * is in doubt (ADR-0030).
   *
   * Its own code rather than `mass_deletion_suspected` because an operator can
   * act on it and the two actions differ: a mass deletion means check the
   * SOURCE, a mass relocation means the paths this connector reports have
   * changed wholesale, and the thing to check is why.
   */
  | 'mass_relocation_suspected'
  /**
   * The owner already saw this move and chose `keep` (ADR-0030), or this
   * deletion, and chose `keep` (2026-11-22).
   *
   * Distinct from `already_applied`, which means the copy is gone. This one
   * means it is still there, on purpose.
   */
  | 'already_kept'
  /** No relocation is recorded against this item (ADR-0030). */
  | 'not_relocated'
  /** A relocation is recorded, but the new copy is not verifiably on the target. */
  | 'relocation_unconfirmed'
  /** The target cannot be asked whether the relocated copy is there (ADR-0030). */
  | 'target_cannot_confirm'
  /**
   * The copy WAS removed and the ledger would not record it.
   *
   * Its own code because the alternative was `not_found`, which every caller
   * maps to 404 "there is nothing here to act on" — the opposite of what
   * happened. An operator reading that would believe their copy is still there.
   */
  | 'removed_not_recorded'
  /**
   * The copy WAS removed, and we could not write that down: our own database
   * failed right after it, for longer than it was tried again (2026-12-24).
   *
   * Not `removed_not_recorded`, which has nothing left to try. This one is
   * ended by the next try or press, and that is what it tells the reader.
   */
  | 'removed_record_pending';

export interface ApplyDeletionDeps {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly domain: DiscoveryDomain;
  readonly ledger: Ledger;
  /** The domain's target writer. Removal happens only if it implements `TargetRemover`. */
  readonly target: unknown;
  /**
   * The mapping's `targetFolderPrefix`, when it has one.
   *
   * The ledger's `collection` records the SOURCE folder — move detection
   * depends on that — but under a prefix the COPY lives at
   * `prefix/collection`, and an IMAP removal opens the mailbox it is told.
   * Without this, every mail apply on a prefixed mapping opened the
   * unprefixed mailbox: at best a stale-handle refusal, at worst a UID
   * belonging to a different message. Applied through the same
   * `applyTargetFolderPrefix` the sync engines create folders with, so the
   * two cannot drift.
   */
  readonly targetFolderPrefix?: string;
  /**
   * Whether this data type's old system still decides what exists, asked at
   * the moment of the apply (`SourceAuthority.stillTheAuthority`, 2026-10-05):
   * the data type's own phase, read fresh from `readPathPhases` each time it
   * is asked. After cutover every function here refuses (`after_cutover`).
   *
   * REQUIRED, with no default, like `sourceIsAuthorityOnExistence` on a pass:
   * a caller that cannot ask must not compile. A question that cannot be
   * answered rejects, and nothing is removed (hard rule 9).
   */
  readonly stillTheAuthority: () => Promise<boolean>;
  /**
   * An earlier try of this same decision sent the removal, and nothing says how
   * that ended: our database failed after it, or the worker stopped
   * (2026-12-24). Then a copy that is not there any more counts as removed
   * (`goneCounts`). Read by `applyDeletion` alone: a move's old copy counts
   * always.
   */
  readonly removalWasSent?: boolean;
  /**
   * Called right before the removal is sent, once every gate has said yes, for
   * a caller that keeps that it was. It throws when it cannot keep it, and then
   * nothing is removed: a database that takes no write now takes none after.
   */
  readonly beforeTheRemoval?: () => Promise<void>;
  /**
   * This is one of all the old copies that somebody ordered with one press (`removeOldCopiesAsOrdered`, 0058 T31). It
   * then goes only where both copies are of ONE file beyond doubt (`areOneFile`): with one number in the old account and the
   * same content. So how many moved at once is not asked, for that question is whether the pairs are right, and here
   * each pair shows it by itself. Whether the list of what is gone looks wrong is asked once for all of them. Every other
   * gate is the press's for one. Read by `applyRelocation` alone.
   */
  readonly oneOfMany?: true;
  /** Where the copies of all files stand, as a disk may take their names: read once by whoever removes many. Read by `applyRelocation` alone. */
  readonly onADisk?: CopiesOnADisk;
}

/**
 * The refusal after cutover, written once so all four functions say the same
 * thing. `what` is the queue the press came from.
 */
async function afterCutoverCheck(
  deps: Pick<ApplyDeletionDeps, 'stillTheAuthority'>,
  what: 'deletion' | 'move',
): Promise<Extract<ApplyDeletionOutcome, { ok: false }> | undefined> {
  if (await deps.stillTheAuthority()) return undefined;
  return {
    ok: false,
    code: 'after_cutover',
    reason:
      `This data type is past its cutover, so the old account no longer decides what exists, and ` +
      `nothing is removed from the new account because of it. This ${what} was recorded before the ` +
      'cutover, or by a pass that was still running when it was executed. Nothing was removed: the ' +
      'copy stays. Choose `keep` to clear it from the queue; a kept entry stays kept, and a rollback ' +
      'of the cutover admits this press again only while nobody has answered it.',
  };
}

/**
 * The LEDGER-side gates alone — no target, no removal (workplan 0017 T4).
 *
 * The managed edition's route calls this synchronously before it enqueues
 * anything: a refusal is an answer to the operator's question and must come
 * back on the request they made, not as "check back later" from a job result.
 * Four of the six gates need only the ledger; the two
 * that need the TARGET — whether it can remove at all (gate 2) and whether the
 * owner has edited our copy (gate 5, checked at the moment of removal, where
 * the ETag is) — cannot be answered from a request thread and land on the
 * receipt instead.
 *
 * This deliberately DUPLICATES those gates rather than being called by
 * `applyDeletion`: folding it in would reorder gate 2 relative to the ledger
 * reads and change which refusal wins when several apply, on the one path in
 * the product that destroys data. The two are locked together by
 * `apply-deletion-evaluate.unit.test.ts`, which runs BOTH against the same
 * ledger for every ledger-side case and fails on any divergence in code — so
 * the route can never promise what the job then refuses.
 *
 * A permitted outcome here is a PREDICTION, not a guarantee: the job re-runs
 * every gate (including these, freshly) and the ledger's conditional UPDATE
 * (gate 7) stays the final word under concurrency.
 */
export async function evaluateApplyDeletion(
  deps: Omit<ApplyDeletionDeps, 'target'>,
  naturalKeyHash: string,
): Promise<{ ok: true; domain: ApplyDeletionDeps['domain'] } | Extract<ApplyDeletionOutcome, { ok: false }>> {
  const { tenantId, mappingId, domain, ledger } = deps;

  const row = await ledger.find(tenantId, mappingId, domain, naturalKeyHash);
  if (!row) {
    return { ok: false, code: 'not_found', reason: 'No migrated item under that natural key.' };
  }

  if (row.deletionAppliedAt !== undefined || row.status === 'tombstoned') {
    return {
      ok: false,
      code: 'already_applied',
      reason: 'The target copy of this item has already been removed.',
    };
  }

  // NOTHING AFTER CUTOVER: the data type's phase, asked now.
  const cutOver = await afterCutoverCheck(deps, 'deletion');
  if (cutOver) return cutOver;

  // NEVER AFTER A KEEP: the owner already answered this one.
  const kept = keptCheck(row);
  if (kept) return kept;

  // GATE 3: positive evidence only.
  const evidence =
    row.deletionReportedAt !== undefined
      ? 'reported'
      : row.deletionTrashedAt !== undefined
        ? 'trashed'
        : 'inferred';
  if (evidence === 'inferred') {
    const absent = row.absentPasses ?? 0;
    return {
      ok: false,
      code: absent > 0 ? 'weak_evidence' : 'not_confirmed',
      reason:
        absent > 0
          ? `This item is only INFERRED to be deleted: it has been missing from ${absent} ` +
            'complete scan(s) and nothing has stated it was deleted. Absence has innocent causes ' +
            'that all look identical, so it is never enough to remove anything. Delete it in the ' +
            'new account yourself if you are sure, then choose `keep`.'
          : 'Nothing says this item was deleted on the source.',
    };
  }
  const elsewhere = await elsewhereCheck(ledger, row);
  if (elsewhere) return elsewhere;

  // GATE 4: it is ours to remove.
  const ownership = ownershipCheck(row) ?? (await anotherMigrationsCheck(ledger, row));
  if (ownership) return ownership;

  // GATE 6: does this look like a mass-deletion event?
  const breaker = await massDeletionCheck(deps);
  if (breaker) return breaker;

  return { ok: true, domain };
}

/**
 * How long a removal that happened is tried again to be written down, wait by
 * wait: some ten seconds, which a restart of our database or a lost connection
 * fits in, and which the request behind a press can wait for.
 */
const WRITE_IT_DOWN_AGAIN_AFTER_MS = [250, 1_000, 3_000, 6_000] as const;

/**
 * GATE 7's write, tried again while our own database fails: the copy is gone,
 * so giving up on the first error would leave a removal nobody wrote down.
 * Nothing is sent to the target here, however often it is tried.
 *
 * `false` is the ledger's own answer that the row changed. After a try that
 * failed it can also mean that the failed one was written and only its answer
 * was lost, so the row is asked.
 */
async function writeItDown(
  { tenantId, mappingId, domain, ledger }: Pick<ApplyDeletionDeps, 'tenantId' | 'mappingId' | 'domain' | 'ledger'>,
  naturalKeyHash: string,
  write: () => Promise<boolean>,
): Promise<'recorded' | 'row_changed' | { readonly unwritten: unknown }> {
  return tryToWrite(write, async () => {
    const row = await ledger.find(tenantId, mappingId, domain, naturalKeyHash);
    return row?.deletionAppliedAt !== undefined || row?.status === 'tombstoned';
  });
}

async function tryToWrite(write: () => Promise<boolean>, isWritten: () => Promise<boolean>): Promise<'recorded' | 'row_changed' | { readonly unwritten: unknown }> {
  for (let failed = 0; ; failed++) {
    try {
      if (await write()) return 'recorded';
      if (failed === 0) return 'row_changed';
      return (await isWritten()) ? 'recorded' : 'row_changed';
    } catch (err) {
      const wait = WRITE_IT_DOWN_AGAIN_AFTER_MS[failed];
      if (wait === undefined) return { unwritten: err };
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}

/** The log's half of `removed_record_pending`: what went, and what our database said. */
function logNotWrittenDown(domain: DiscoveryDomain, naturalKeyHash: string, what: string, unwritten: unknown): void {
  log.error(
    `[apply] ${domain}: removed ${what} of item ${naturalKeyHash.slice(0, 12)}, and could not write that down in ` +
      `${WRITE_IT_DOWN_AGAIN_AFTER_MS.length + 1} tries. The row still says it is on the target. The next try of ` +
      'this decision finds it gone, removes nothing and records it:',
    unwritten,
  );
}

/**
 * Apply one owner decision to remove the target's copy of a deleted item.
 *
 * Returns rather than throws for every refusal, because each one is a sentence an
 * operator needs to read — "this looks like a mass deletion" and "somebody edited
 * that item in the new system" are answers, not errors.
 */
export async function applyDeletion(
  deps: ApplyDeletionDeps,
  naturalKeyHash: string,
): Promise<ApplyDeletionOutcome> {
  const { tenantId, mappingId, domain, ledger, target } = deps;

  // GATE 2: the target is capable of it. Checked before anything is read, so a
  // target that cannot remove never produces a half-finished decision.
  if (!canRemove(target)) {
    return {
      ok: false,
      code: 'target_cannot_remove',
      reason:
        `The ${domain} target does not support removing items, so this cannot be carried out ` +
        'automatically. Delete the item in the new account yourself, then choose `keep`.',
    };
  }

  const row = await ledger.find(tenantId, mappingId, domain, naturalKeyHash);
  if (!row) {
    return { ok: false, code: 'not_found', reason: 'No migrated item under that natural key.' };
  }

  if (row.deletionAppliedAt !== undefined || row.status === 'tombstoned') {
    return {
      ok: false,
      code: 'already_applied',
      reason: 'The target copy of this item has already been removed.',
    };
  }

  // NOTHING AFTER CUTOVER (2026-10-05): the data type's phase, asked at the
  // press, not when the route evaluated it. Asked of an item there is still
  // something to decide about, and before anything is read from the target.
  const cutOver = await afterCutoverCheck(deps, 'deletion');
  if (cutOver) return cutOver;

  // NEVER AFTER A KEEP, at the same point as in `evaluateApplyDeletion`, and
  // asked again here because the managed job runs this after the route's
  // answer: a keep recorded while the removal waited in the queue wins.
  const kept = keptCheck(row);
  if (kept) return kept;

  // GATE 3: positive evidence only. The whole safety argument in one condition.
  const evidence =
    row.deletionReportedAt !== undefined
      ? 'reported'
      : row.deletionTrashedAt !== undefined
        ? 'trashed'
        : 'inferred';
  if (evidence === 'inferred') {
    const absent = row.absentPasses ?? 0;
    return {
      ok: false,
      code: absent > 0 ? 'weak_evidence' : 'not_confirmed',
      reason:
        absent > 0
          ? `This item is only INFERRED to be deleted: it has been missing from ${absent} ` +
            'complete scan(s) and nothing has stated it was deleted. Absence has innocent causes ' +
            'that all look identical, so it is never enough to remove anything. Delete it in the ' +
            'new account yourself if you are sure, then choose `keep`.'
          : 'Nothing says this item was deleted on the source.',
    };
  }
  const elsewhere = await elsewhereCheck(ledger, row);
  if (elsewhere) return elsewhere;

  // GATE 4: it is ours to remove.
  const ownership = ownershipCheck(row) ?? (await anotherMigrationsCheck(ledger, row));
  if (ownership) return ownership;

  // GATE 6: does this look like a mass-deletion event? Read before touching the
  // target, since the point is to refuse while the evidence is in doubt.
  const breaker = await massDeletionCheck(deps);
  if (breaker) return breaker;

  // GATE 5 happens INSIDE the removal, where the version is: the writer refuses
  // if the target no longer reports the version we recorded, and removes
  // nothing when none was recorded. Doing it here would leave a window between
  // reading the version and acting on it.
  // `collection` goes down with it because an IMAP UID is only meaningful
  // inside the mailbox it was issued in — see `TargetRemover.removeItem`. Every
  // other writer's id stands on its own and ignores it.
  const otherCopies = domain === 'email' ? await otherCopiesOf(ledger, row) : [];
  await deps.beforeTheRemoval?.();
  const removal = await askingAbout(namesOf(row), () =>
    target.removeItem(row.targetId, {
      ...(row.targetVersion !== undefined ? { expectedTargetVersion: row.targetVersion } : {}),
      ...(row.collection !== undefined
        ? { collection: applyTargetFolderPrefix(deps.targetFolderPrefix, row.collection) }
        : {}),
      ...(row.targetCollection !== undefined ? { writtenIn: row.targetCollection } : {}),
      ...(deps.removalWasSent === true ? { goneCounts: true } : {}),
      ...(domain === 'email' && row.naturalKey !== undefined
        ? { naturalKey: row.naturalKey, otherCopies, ...(row.sizeBytes !== undefined ? { sizeBytes: row.sizeBytes } : {}), ...(row.sentAt !== undefined ? { sentAt: row.sentAt } : {}) }
        : {}),
      ...wasStillBeingWritten(row),
    }),
  );

  // A draft that its owner finished there is theirs as well, though no version of a mail is compared.
  if (removal.conflicted || removal.noDraftAnyMore) {
    return {
      ok: false,
      code: 'edited_on_target',
      reason:
        'Somebody has edited this item in the new account since we copied it, so it was left ' +
        'alone — those changes are theirs (hard rule 2). Nothing was removed.',
    };
  }
  // Read before `!removal.kind` too: nothing was removed, on purpose.
  if (removal.keptForGuests) return keptForGuests();
  // Read before `!removal.kind`, or a copy left alone for want of a version
  // would read as a target that cannot remove (workplan 0149 T3).
  if (removal.unversioned) return versionUnknown();
  if (removal.othersWouldGo) return othersWouldGo();
  if (!removal.kind) {
    return {
      ok: false,
      code: 'target_cannot_remove',
      reason: 'The target reported no removal, so nothing has been changed.',
    };
  }

  // GATE 7: the ledger re-checks the evidence and ownership in SQL. Recorded only
  // now, after the copy is actually gone — see the note at the top on ordering.
  const recorded = await writeItDown(deps, naturalKeyHash, () =>
    ledger.applyDeletion(tenantId, mappingId, domain, naturalKeyHash),
  );
  if (typeof recorded === 'object') {
    logNotWrittenDown(domain, naturalKeyHash, 'the target copy', recorded.unwritten);
    return {
      ok: false,
      code: 'removed_record_pending',
      reason:
        'The copy was removed from the new account. Something on our side failed right after that, so ' +
        'it is not written down yet and this list still shows the item. Delete it here once more ' +
        'later: that only writes it down, and removes nothing more.',
      unwritten: recorded.unwritten,
    };
  }
  if (recorded === 'row_changed') {
    // The copy IS gone and the row says otherwise. Said loudly rather than
    // swallowed (hard rule 9): §20 will report it as missing on the target, which
    // is the correct thing for an operator to be shown.
    log.error(
      `[apply] ${domain}: removed the target copy of item ${naturalKeyHash.slice(0, 12)} but the ` +
        'ledger refused to record it: the row changed under the removal. Unless another ' +
        'removal recorded it first, the row still claims the item is on the target, and ' +
        'Verification will report it as missing until this is reconciled by hand.',
    );
    return {
      ok: false,
      code: 'removed_not_recorded',
      // Two causes, and the words true for both (0164 T3, the third review):
      // a pass saw the item again while it was removed, or another removal
      // recorded it first, which leaves nothing missing.
      reason:
        'The copy WAS removed from the target, and the ledger could not record this removal: ' +
        'the row changed while it ran (a pass saw the item again, or another removal recorded it ' +
        'first). Nothing is left to retry: the removal happened. Unless another removal recorded ' +
        'it, Verification will report this item as missing on the target until that is ' +
        'reconciled by hand.',
    };
  }

  log.warn(
    `[apply] ${domain}: removed the target copy of item ${naturalKeyHash.slice(0, 12)} ` +
      `(${removal.kind}), on ${evidence} evidence, by an explicit owner decision.`,
  );
  return { ok: true, kind: removal.kind };
}

/**
 * The LEDGER-side gates for a relocation — no target, no removal (ADR-0030).
 *
 * The managed route's half, exactly as `evaluateApplyDeletion` is for a
 * deletion, and duplicated from `applyRelocation` for the same reason: folding
 * one into the other would reorder the target gate relative to the ledger reads
 * on the path that destroys data. `apply-deletion-evaluate.unit.test.ts` runs
 * both against the same ledger and fails on any divergence.
 */
export async function evaluateApplyRelocation(
  deps: Omit<ApplyDeletionDeps, 'target'>,
  naturalKeyHash: string,
): Promise<
  { ok: true; domain: ApplyDeletionDeps['domain'] } | Extract<ApplyDeletionOutcome, { ok: false }>
> {
  const { tenantId, mappingId, domain, ledger } = deps;

  const row = await ledger.find(tenantId, mappingId, domain, naturalKeyHash);
  if (!row) {
    return { ok: false, code: 'not_found', reason: 'No migrated item under that natural key.' };
  }
  if (row.deletionAppliedAt !== undefined || row.status === 'tombstoned') {
    return {
      ok: false,
      code: 'already_applied',
      reason: 'The target copy of this item has already been removed.',
    };
  }

  const cutOver = await afterCutoverCheck(deps, 'move');
  if (cutOver) return cutOver;

  const relocation = await relocationCheck(deps, row);
  if (relocation) return relocation;

  const ownership = ownershipCheck(row) ?? (await anotherMigrationsCheck(ledger, row));
  if (ownership) return ownership;

  // Both halves of gate 6, in the same order as `applyRelocation`.
  const breaker = (await massDeletionCheck(deps)) ?? (await massRelocationCheck(deps));
  if (breaker) return breaker;

  return { ok: true, domain };
}

/**
 * Remove the target's OLD copy of an item the source moved or renamed (ADR-0030).
 *
 * TWO DIFFERENCES FROM `applyDeletion`, and no others.
 *
 * **1. The evidence.** A deletion needs `reported` or `trashed` — somebody must
 * have SAID the item is gone, because absence alone has innocent causes that all
 * look identical. A relocation needs neither, because nothing was deleted: what
 * stands in place of the evidence is a recorded relocation, written by the pass
 * that correlated the disappearance with an arrival carrying the same bytes.
 *
 * **2. What that buys, which is the whole argument for allowing this at all.**
 * Applying a deletion destroys the last copy under this product's control.
 * Applying a relocation destroys a copy that is, by construction, redundant —
 * `relocationCheck` re-reads the ledger and refuses unless the arrival is on the
 * target, was written BY US (`copied`/`updated`, never `adopted`), and carries
 * the same content hash. So this is strictly safer than the operation ADR-0024
 * already permits, which is why it is admitted on evidence a deletion could not
 * use.
 *
 * Everything else is identical and deliberately so: the target capability check, the ownership rule, the ETag re-check inside the
 * removal, the remove-then-record ordering, and the ledger's own conditional
 * UPDATE having the final word. The mass breaker is the one gate that is WIDER
 * here: it measures relocations as well as deletions, because the per-item
 * argument above is exactly what a bulk correlation failure satisfies.
 *
 * A press by hand needs no switch, here as for a deletion (ADR-0024's
 * amendment of 2026-11-25). Removing them UNATTENDED is another matter, and has
 * its own switch: see `autoApplyRelocations` (ADR-0031).
 */
export async function applyRelocation(
  deps: ApplyDeletionDeps,
  naturalKeyHash: string,
): Promise<ApplyDeletionOutcome> {
  const { tenantId, mappingId, domain, ledger, target } = deps;

  // GATE 2: the target is capable of it, checked before anything is read.
  if (!canRemove(target)) {
    return {
      ok: false,
      code: 'target_cannot_remove',
      reason:
        `The ${domain} target does not support removing items, so this cannot be carried out ` +
        'automatically. Delete the old copy in the new account yourself, then choose `keep`.',
    };
  }

  const row = await ledger.find(tenantId, mappingId, domain, naturalKeyHash);
  if (!row) {
    return { ok: false, code: 'not_found', reason: 'No migrated item under that natural key.' };
  }
  if (row.deletionAppliedAt !== undefined || row.status === 'tombstoned') {
    return {
      ok: false,
      code: 'already_applied',
      reason: 'The target copy of this item has already been removed.',
    };
  }

  // NOTHING AFTER CUTOVER (2026-10-05), as for a deletion: the data type's
  // phase, asked at the press. Auto-apply reaches here too, and asked first.
  const cutOver = await afterCutoverCheck(deps, 'move');
  if (cutOver) return cutOver;

  // GATE 3, in its relocation form: a recorded relocation whose arrival is
  // verifiably on the target. See the note above on why this is admissible.
  const relocation = await relocationCheck(deps, row);
  if (relocation) return relocation;

  // GATE 4: it is ours to remove.
  const ownership = ownershipCheck(row) ?? (await anotherMigrationsCheck(ledger, row));
  if (ownership) return ownership;

  // GATE 6, BOTH HALVES: does the queue look like an incident?
  //
  // A relocation is not a deletion and does not enter that count, but a mapping
  // whose deletion evidence has gone wrong in bulk is one whose listings cannot
  // be trusted — including the listing that produced this correlation. So the
  // deletion breaker still applies here.
  //
  // And relocations are counted in their own right, because until this they
  // were measured by nothing at all: a whole corpus could relocate and every
  // individual apply would sail through, each one truthfully reporting that the
  // bytes are on the target under the new key.
  // One of many that somebody ordered with one press is measured otherwise (`oneOfMany`).
  const breaker = deps.oneOfMany ? undefined : (await massDeletionCheck(deps)) ?? (await massRelocationCheck(deps));
  if (breaker) return breaker;

  // THE ARRIVAL, ASKED OF THE TARGET ITSELF (ADR-0030, amended).
  //
  // Everything above this consulted the LEDGER, and the ledger is a claim.
  // ADR-0024 deliberately removes-then-records, so a crash or a failed write
  // between those two steps leaves a row saying `copied` for a copy that is
  // already gone — and trusting such a row is exactly how the last copy of a
  // file gets destroyed by an operation that reports the opposite.
  //
  // So the last thing before removing anything is to ask the target whether the
  // NEW copy is really there. A target that cannot answer does not get to host
  // this operation: the whole admissibility argument is presence, and an
  // unanswerable question is not a yes.
  const arrivalRow = await ledger.find(tenantId, mappingId, domain, row.movedToNaturalKeyHash!);
  if (!canConfirmPresence(target)) {
    return {
      ok: false,
      code: 'target_cannot_confirm',
      reason:
        `The ${domain} target cannot be asked whether the relocated copy is really there, and ` +
        'removing this one is only safe if it is. Remove the old copy in the new account ' +
        'yourself if you are sure, then choose `keep`.',
    };
  }
  // THE WRONG ONE OF THE TWO (0058 T31). Once a switch was undone a copy can stand under another name than its row's (T30). So the old one
  // can be the very copy that stands where the file is now, and the new one stands under a name that the old account does not have.
  const asPath = (path: string): string => withoutEither(path, '/').normalize('NFC');
  if (arrivalRow!.naturalKey !== undefined && asPath(row.targetId) === asPath(arrivalRow!.naturalKey)) {
    return {
      ok: false,
      code: 'relocation_unconfirmed',
      reason:
        'Of the two copies in the new account, this one stands under the name that the file has now, and the other one does not. So it ' +
        'was not removed. Look at the two there, and remove the one that you do not need yourself.',
    };
  }
  const stands = await askingAbout(namesOf(arrivalRow!), async (): Promise<StandsAs> => {
    if (canSayHowItStands(target)) return target.standsAs(arrivalRow!.targetId, arrivalRow!.targetVersion, arrivalRow!.naturalKey);
    const there = await target.hasItem(arrivalRow!.targetId, {
      ...(arrivalRow!.collection !== undefined
        ? { collection: applyTargetFolderPrefix(deps.targetFolderPrefix, arrivalRow!.collection) }
        : {}),
    });
    return there ? 'unknown' : 'gone';
  });
  if (stands === 'gone') {
    return {
      ok: false,
      code: 'relocation_unconfirmed',
      reason:
        'The target does not have the relocated copy, whatever the ledger says — so this is the ' +
        'only copy left and it will not be removed. Verification will report the other one as ' +
        'missing until that is reconciled.',
    };
  }
  // AND IT IS STILL WHAT WE WROTE, WHERE WE WROTE IT (0058 T31, 2027-01-02). Its owner can have worked on the new copy, or put a file of
  // their own in its place. Something is there then, and what came over is in the old copy alone. Or they threw the new folder away as a
  // whole, for they saw everything twice, and then the old one is what they kept. For one of many nobody looked at the two, so what the
  // target cannot say is a no as well.
  if (stands === 'changed' || (stands === 'unknown' && deps.oneOfMany)) {
    return {
      ok: false,
      code: 'relocation_unconfirmed',
      reason:
        stands === 'changed'
          ? 'Somebody changed the new copy in the new account since we made it, put something else in its place, or moved it. So the ' +
            'old copy can be the only one that still holds what came over, and it was not removed. Look at the two there, and ' +
            'remove the old one yourself if you do not need it.'
          : 'The new account does not say whether the new copy is still as we made it, so the old one was not removed.',
    };
  }

  /** Whether the target keeps two names apart there that differ in capitals. What it cannot say is undefined, and a no for whoever asks. */
  const keepsApartAt = async (its: Parameters<typeof namesOf>[0] & { readonly targetId: string }): Promise<boolean | undefined> =>
    canSayNamesAreApart(target) ? askingAbout(namesOf(its), () => target.keepsNamesApart(its.targetId)) : undefined;

  // AND NO OTHER FILE'S (0058 T32). The two of this row are asked about below. But a third one can have its copy at one of their places. On a
  // disk that counts no capitals, under a target that has names of its own:
  // - at the place of the old copy: *Photos* became *Archive*, and a new folder *photos* has files of the same names. What stands there is
  //   theirs by now, and their only copy;
  // - at the place of the new one: what came over is in the old copy alone, for another file was written over it since, under its own name.
  // So each folder is asked about that has another one in it. Of capitals alone, for of an accent or of a dot at the end it says nothing.
  const onADisk = deps.onADisk ?? new CopiesOnADisk(ledger, tenantId, mappingId, domain, canSayNamesAreApart(target));
  for (const [ours, itsOther] of [[row, arrivalRow!], [arrivalRow!, row]] as const) {
    for (const their of await onADisk.besides(ours, itsOther)) {
      // The new copy is as we wrote it, so another row that names that very one takes nothing from this file.
      if (their === ours.targetId && ours !== row) continue;
      if (their !== ours.targetId && inCapitalsAlone(their, ours.targetId) && (await keepsApartAt(ours)) === true) continue;
      return {
        ok: false,
        code: 'relocation_unconfirmed',
        reason:
          their === ours.targetId
            ? 'By our books this copy is the copy of another file as well. So removing it would take that one with it. Nothing was removed.'
            : 'Another file has a copy whose name differs in so little that the two can be one file in the new account, and it does not say that ' +
              'they are two. Then removing this one can take the only copy of a file with it. Nothing was removed.',
      };
    }
  }

  // TWO NAMES, AND PERHAPS ONE FILE (0058 T31). A folder that another version of ours had read in other capitals has each of its files
  // twice in a new account that keeps the two apart. Where a disk does not, both names are the one copy there is, and removing it by the
  // old name leaves nothing. So where their names can be one on a disk, the target is asked whether it keeps such names apart, and what it
  // cannot say is a no. Nowhere else, for a server over such a disk can have one name more in its list once it was asked.
  //
  // What it says of capitals says nothing of an accent, or of a dot at the end. There the versions speak: two files have one each, and the
  // old copy goes only in the one on its own row (gate 5). It stays where both rows have the same one, or the target does not tell it now.
  if (nameOnADisk(row.targetId) === nameOnADisk(arrivalRow!.targetId)) {
    const apart = await keepsApartAt(row);
    if (apart !== true || row.targetVersion === arrivalRow!.targetVersion || stands === 'unknown') {
      return {
        ok: false,
        code: 'relocation_unconfirmed',
        reason:
          apart === false
            ? 'The new account takes names that differ only in capitals for one. So the old copy is the new one under another name, and ' +
              'removing it would take that one with it. Nothing was removed.'
            : 'The names of the old copy and the new one differ in so little that they can be one file under two names there, and the ' +
              'new account does not say that they are two. Then removing the one can take the other with it. Nothing was removed.',
      };
    }
  }

  // GATE 5 happens INSIDE the removal, where the ETag is. An old copy that is
  // not there counts as removed: the target has just said it holds the new one.
  await deps.beforeTheRemoval?.();
  const removal = await askingAbout(namesOf(row), () =>
    target.removeItem(row.targetId, {
      ...(row.targetVersion !== undefined ? { expectedTargetVersion: row.targetVersion } : {}),
      ...(row.collection !== undefined
        ? { collection: applyTargetFolderPrefix(deps.targetFolderPrefix, row.collection) }
        : {}),
      ...(row.targetCollection !== undefined ? { writtenIn: row.targetCollection } : {}),
      goneCounts: true,
    }),
  );

  if (removal.conflicted) {
    return {
      ok: false,
      code: 'edited_on_target',
      reason:
        'Somebody has edited this item in the new account since we copied it, so it was left ' +
        'alone — those changes are theirs (hard rule 2). Nothing was removed.',
    };
  }
  // Read before `!removal.kind` too: nothing was removed, on purpose.
  if (removal.keptForGuests) return keptForGuests();
  // Read before `!removal.kind`, or a copy left alone for want of a version
  // would read as a target that cannot remove (workplan 0149 T3).
  if (removal.unversioned) return versionUnknown();
  if (removal.othersWouldGo) return othersWouldGo();
  if (!removal.kind) {
    return {
      ok: false,
      code: 'target_cannot_remove',
      reason: 'The target reported no removal, so nothing has been changed.',
    };
  }

  // GATE 7: the ledger re-checks the relocation and ownership in SQL. Recorded
  // only now, after the copy is actually gone — same ordering, same reason.
  const recorded = await writeItDown(deps, naturalKeyHash, () =>
    ledger.applyRelocation(tenantId, mappingId, domain, naturalKeyHash),
  );
  if (typeof recorded === 'object') {
    logNotWrittenDown(domain, naturalKeyHash, "the target's old copy", recorded.unwritten);
    return {
      ok: false,
      code: 'removed_record_pending',
      reason:
        'The old copy was removed from the new account. Something on our side failed right after ' +
        'that, so it is not written down yet and this list still shows the move. Remove the old ' +
        'copy here once more later: that only writes it down, and removes nothing more.',
      unwritten: recorded.unwritten,
    };
  }
  if (recorded === 'row_changed') {
    log.error(
      `[apply] ${domain}: removed the target's old copy of relocated item ` +
        `${naturalKeyHash.slice(0, 12)} but the ledger refused to record it: the row changed ` +
        'under the removal. Unless another removal recorded it first, the row still claims the ' +
        'item is on the target, and Verification will report it as missing until this is ' +
        'reconciled by hand.',
    );
    return {
      ok: false,
      code: 'removed_not_recorded',
      reason:
        'The old copy WAS removed from the target, and the ledger could not record this removal: ' +
        'the row changed while it ran, for example because another removal recorded it first. ' +
        'Nothing is left to retry: the removal happened. Unless another removal recorded it, ' +
        'Verification will report this item as missing on the target until that is reconciled ' +
        'by hand.',
    };
  }

  log.warn(
    `[apply] ${domain}: removed the target's OLD copy of relocated item ` +
      `${naturalKeyHash.slice(0, 12)} (${removal.kind}) — the same bytes remain on the target ` +
      'under the key the source moved it to, by an explicit owner decision.',
  );
  return { ok: true, kind: removal.kind };
}

/**
 * A deletion the owner answered with `keep` is never applied (2026-11-22).
 *
 * `keep` and `apply` are the two answers to one question, and no press made
 * after a keep removes the copy, as `relocationCheck` holds for a move. Until
 * this, nothing on the deletion path read the answer: `applyDeletion` removed
 * a kept row's copy and the ledger's write closed it again as applied, so the
 * row said *deleted on the new system too* and nothing kept the keep. The page
 * offers no button on a kept row, so what reached it was a page read before
 * the keep (another tab, another person), a call to the API, and on managed a
 * removal that waited in the queue while somebody kept it. The review of
 * workplan 0164 T3's *Delete all of these here too* found it: a keep pressed
 * in another tab during a run was removed when the run reached it.
 *
 * WHERE IT IS ASKED, and why there. After `already_applied`, because a
 * removal's own write sets `deletion_acknowledged_at` beside
 * `deletion_applied_at` (it closes the entry, ledger.ts `applyDeletion`), so a
 * second press on a removed row must still say it is removed. After the
 * cutover check, as `already_kept` comes after it for a move. Before the
 * evidence gate and the removal: nothing is sent to the target for a row
 * somebody kept.
 *
 * WHAT IT CANNOT STOP: a keep that lands while a removal is already under
 * way. The copy is removed before the row is recorded, so the keep is too
 * late for it, and the removal is recorded as what it was (ledger.ts
 * `applyDeletion`: tombstoned and applied, with the keep's time kept).
 *
 * NOT FOREVER: a keep ends with its cause. `clearAbsent` clears the
 * acknowledgement when an item with a recorded absence or deletion is seen
 * on the source again, so such an item that comes back and is deleted again
 * is a new question, asked afresh. `clearEarlierExport` does the same for a
 * keep given to an earlier export (0042 T8 (b)) once its name is a current
 * name again (workplan 0164): a later deletion of it is offered afresh.
 */
function keptCheck(row: {
  readonly deletionAcknowledgedAt?: string;
}): Extract<ApplyDeletionOutcome, { ok: false }> | undefined {
  if (row.deletionAcknowledgedAt === undefined) return undefined;
  return {
    ok: false,
    code: 'already_kept',
    reason:
      "Somebody already looked at this deletion and chose to keep the target's copy, so it will " +
      'not be removed now. If that was the wrong call, delete it in the new account yourself — ' +
      'this decision is not re-opened here.',
  };
}

/**
 * Gate 3's other half (2026-12-23): the evidence is about one place, and a pass
 * has seen the item in another.
 *
 * One mail in *Inbox* and in *Sent* is one row and one copy. The bin, or a
 * removal the source reports, says that one of them went, and the row cannot
 * tell which; removing the copy would take the only one there is of a mail that
 * may be alive, and no later pass makes it again (the row is a tombstone). No
 * pass claims such a row any more; this refuses a claim an earlier version
 * left, and a press from a page read before.
 *
 * `not_confirmed`, the code for evidence that is not there: that is what it
 * is, and a run over many stops at it, because its list is no longer true.
 */
async function elsewhereCheck(
  ledger: ApplyDeletionDeps['ledger'],
  row: LedgerRecord,
): Promise<Extract<ApplyDeletionOutcome, { ok: false }> | undefined> {
  // Nor one whose copy is the copy of another folder's mail as well (0092 T13): with a copy
  // in each of its folders a mail is no longer one row, but on a server that keeps a message
  // once the two can be one message still.
  if (!isAlsoElsewhere(row) && !(await copyIsAnothersToo(ledger, row))) return undefined;
  return {
    ok: false,
    code: 'not_confirmed',
    reason:
      'The old account was last seen to hold this item in another place than the one it was copied ' +
      'from. So finding it in the bin there, or removed from one place, does not say that it is gone, ' +
      'and nothing was removed: this is the only copy of it here. If you are sure it is gone, delete ' +
      'it in the new account yourself.',
  };
}

/**
 * Gate 4, shared: only a copy this migration actually wrote may be removed.
 *
 * MIRRORS THE LEDGER'S OWN WHERE CLAUSE — `status IN ('copied','updated')` —
 * and this has to be an equality, not an approximation. It used to be
 * `isOnTarget(status) && status !== 'adopted'`, which is WIDER: `pending`,
 * `skipped`, `deleted_source` and a row with no status at all pass that and are
 * refused by the SQL. The consequence was not a harmless extra refusal, because
 * of the ordering this file insists on: the removal happens FIRST and the ledger
 * records it second. So such a row went all the way to `target.removeItem`, the
 * copy was destroyed, and the conditional UPDATE then matched nothing — landing
 * in `removed_not_recorded`, the one outcome with nothing left to retry. The
 * gate did not race into that state, it guaranteed it.
 *
 * `isOnTarget` is still consulted first, because "this item is not on the target"
 * is a better sentence for `failed`/`left_behind`/`tombstoned` than the general
 * one, and an operator reading a refusal deserves the specific reason.
 */
function ownershipCheck(row: {
  readonly status?: LedgerRecord['status'];
}): Extract<ApplyDeletionOutcome, { ok: false }> | undefined {
  if (row.status === 'copied' || row.status === 'updated') return undefined;

  if (!isOnTarget(row.status)) {
    return {
      ok: false,
      code: 'not_ours',
      reason: `This item is not on the target (status ${row.status ?? 'unknown'}), so there is nothing to remove.`,
    };
  }
  if (row.status === 'adopted') {
    return {
      ok: false,
      code: 'not_ours',
      reason:
        'The copy on the target was already there before this migration ran — those bytes are ' +
        "the account owner's, not ours to delete (hard rule 2). Remove it yourself if you want " +
        'it gone, then choose `keep`.',
    };
  }
  // Everything else: on the target as far as the status column is concerned,
  // but not recorded as something we wrote. The ledger would refuse to record
  // the removal, so it must not happen.
  return {
    ok: false,
    code: 'not_ours',
    reason:
      `The ledger does not record this copy as one this migration wrote (status ` +
      `${row.status ?? 'unknown'}). Only items recorded as \`copied\` or \`updated\` can be ` +
      'removed. Delete it in the new account yourself if you want it gone, then choose `keep`.',
  };
}

/**
 * Gate 4's other half (0092 T24): the copy is ours, and another migration's as well, which brought another old
 * account to the same new one and found it there. What one old account no longer has can be the other's still.
 */
async function anotherMigrationsCheck(
  ledger: ApplyDeletionDeps['ledger'],
  row: LedgerRecord,
): Promise<Extract<ApplyDeletionOutcome, { ok: false }> | undefined> {
  if (!(await copyIsAnotherMigrationsToo(ledger, row))) return undefined;
  return {
    ok: false,
    code: 'another_migrations_too',
    reason:
      'This item is in another of your old accounts too, which goes to the same new account. The new account ' +
      'holds one copy for both, so nothing was removed. If it may go for both, delete it there yourself.',
  };
}

/**
 * WHAT WAS STILL BEING WRITTEN WHEN IT WAS COPIED goes only while it still is (workplan 0190, 2027-01-02). Its owner can finish a draft in the new account
 * and send it from there, and with some mail programs our copy is the letter that they sent. By the keywords that the copy was given last, and else by the
 * folder that it lies in in the old account: by its role (`folder`) or by its name. A row from before the keywords were written down says nothing of a
 * mark, and mostly there was one.
 */
function wasStillBeingWritten(row: LedgerRecord, folder?: object): Pick<HowToRemove, 'ofADraft'> {
  if (row.itemType !== 'email') return {};
  const keywords = keywordsOfVersion(row.sourceVersion);
  if (keywords?.includes('$draft')) return { ofADraft: 'marked' };
  const isOfDrafts = (folder as Partial<MailFolder> | undefined)?.specialUse === 'drafts' || (row.collection !== undefined && isCalledDrafts(row.collection));
  return isOfDrafts ? { ofADraft: keywords === undefined ? 'marked' : 'unmarked' } : {};
}

/**
 * The other rows that the books have of a mail, with a copy: of its other folders (0092 T13), and of another old account that goes to the same new
 * one (T24). `sameOldAccountToo`: and of a second migration of the same old account, for starting over (`Ledger.copiesOfOtherMigrations`).
 */
async function otherRowsOf(ledger: ApplyDeletionDeps['ledger'], row: LedgerRecord, more: { readonly sameOldAccountToo?: true } = {}): Promise<LedgerRecord[]> {
  const { tenantId, mappingId, naturalKeyHash, placeOf } = row;
  const itemKey = placeOf ?? naturalKeyHash;
  const [first, places, theirs] = await Promise.all([
    placeOf === undefined ? undefined : ledger.find(tenantId, mappingId, 'email', placeOf),
    ledger.placesOf?.(tenantId, mappingId, 'email', [itemKey]) ?? [],
    ledger.copiesOfOtherMigrations?.(tenantId, mappingId, 'email', { itemKey, orKeys: keysThere(row), ...more }) ?? [],
  ]);
  return [...(first ? [first] : []), ...places.filter((one) => one.naturalKeyHash !== naturalKeyHash), ...theirs].filter(hasACopy);
}

/**
 * The ids of the copies that the books have of a mail beside this one (0092 T39). Only what was written for them. A row that found its
 * letter there (`adopted`) can have found this very copy, under the id that it has by now.
 */
async function otherCopiesOf(...of: Parameters<typeof otherRowsOf>): Promise<string[]> {
  const written = (await otherRowsOf(...of)).filter((one) => one.status !== 'adopted');
  return [...new Set(written.map(({ targetId }) => targetId))].filter((id) => id !== of[1].targetId);
}

/**
 * The gate that carries ADR-0030's whole safety argument.
 *
 * Removing the old copy of a relocated item is allowed BECAUSE the same bytes
 * are already on the target under the new key. That has to be true at the moment
 * of acting, not merely when the correlation was made — an owner may press this
 * days later, and in between the arrival could have been tombstoned by another
 * decision, or the row could turn out to be one the target already had.
 *
 * So all three are re-read here: the arrival exists, it is ON the target and was
 * written by US (`adopted` bytes are the account owner's and prove nothing about
 * ours), and its content hash still matches the copy about to be removed.
 */
async function relocationCheck(
  deps: Omit<ApplyDeletionDeps, 'target'>,
  row: {
    readonly naturalKeyHash: string;
    readonly movedToNaturalKeyHash?: string;
    readonly moveAcknowledgedAt?: string;
    readonly contentHash?: string;
    readonly targetId?: string;
    readonly movedByIdentity?: boolean;
    readonly sourceRef?: string;
    readonly status?: LedgerRecord['status'];
  },
): Promise<Extract<ApplyDeletionOutcome, { ok: false }> | undefined> {
  const { tenantId, mappingId, domain, ledger } = deps;

  // THE OWNER ALREADY ANSWERED THIS QUESTION, and said leave it.
  //
  // `keep` and `apply` are the two mutually exclusive answers to one question,
  // and until this the server accepted the second after recording the first.
  // `mayOfferRelocationApply` refused to offer the button — and claimed, in its
  // own documentation, that the server enforced this and more. It did not, so
  // the only thing standing between a recorded `keep` and a destroyed copy was
  // a UI that happened not to render a button.
  //
  // Which matters most where nothing renders at all: two operators, one
  // choosing `keep` and the other `apply`, both succeeded, and the copy went
  // despite a decision on the row saying it should not. Gate 7 is meant to be
  // the last word under concurrency; it could not speak about this.
  //
  // THE COST: an owner who chose `keep` and later changes their mind cannot
  // undo it here. That is deliberate — nothing in this product re-opens a
  // carried-out decision — and the refusal says the same thing every other
  // refusal in this file says: do it in the new account yourself.
  if (row.moveAcknowledgedAt !== undefined) {
    return {
      ok: false,
      code: 'already_kept',
      reason:
        'Somebody already looked at this move and chose to leave the old copy alone, so it will ' +
        'not be removed now. If that was the wrong call, remove it in the new account ' +
        'yourself — this decision is not re-opened here.',
    };
  }

  const arrivalKey = row.movedToNaturalKeyHash;
  if (arrivalKey !== undefined && arrivalKey === row.naturalKeyHash) {
    // A row pointing at ITSELF would verify itself: the arrival lookup returns
    // this same row, every check passes trivially, and the copy is removed on
    // the strength of its own existence. Detection cannot produce one — an
    // arrival is a key the ledger did not already hold — but this is the gate
    // that must not be talked into it.
    return {
      ok: false,
      code: 'relocation_unconfirmed',
      reason:
        'This item records a relocation to its own key, which cannot be evidence of anything. ' +
        'Nothing was removed.',
    };
  }
  if (!arrivalKey) {
    return {
      ok: false,
      code: 'not_relocated',
      reason:
        'No relocation is recorded for this item, so there is no new copy to point at and ' +
        'nothing here may be removed. A move that only changed FOLDER on a source keyed by a ' +
        'stable id — mail, calendar, contacts — is reported for you to look at, and the target ' +
        'is left exactly as it is (§11.1).',
    };
  }

  const arrival = await ledger.find(tenantId, mappingId, domain, arrivalKey);
  const refused = await refusalOfTheArrival(
    row,
    arrival,
    // Which of several with the same content it is, its number says. So for one of many nobody counts them.
    async () => (deps.oneOfMany ? 2 : (await ledger.placedItems(tenantId, mappingId, domain)).filter((item) => item.contentHash === row.contentHash).length),
  );
  if (refused || !deps.oneOfMany || areOneFile(row, arrival!)) return refused;
  return {
    ok: false,
    code: 'relocation_unconfirmed',
    reason:
      'One press for all old copies removes only what is surely the same file: with the same number in the old account and ' +
      'the same content in both copies. Of this one that is not so, or not recorded, so it was left. Look at it by itself.',
  };
}

/**
 * WHETHER WHAT ARRIVED VOUCHES FOR THE OLD COPY OF AN ITEM THAT MOVED, and why not where it does not.
 * `howManyShare` is asked only when the pair was made by its bytes: how many items of this migration hold them.
 */
async function refusalOfTheArrival(
  row: { readonly targetId?: string; readonly contentHash?: string; readonly movedByIdentity?: boolean; readonly sourceRef?: string },
  arrival: LedgerRecord | undefined,
  howManyShare: () => Promise<number>,
): Promise<Extract<ApplyDeletionOutcome, { ok: false }> | undefined> {
  if (!arrival) {
    return {
      ok: false,
      code: 'relocation_unconfirmed',
      reason:
        'The item this one was relocated to is no longer in the ledger, so the bytes cannot be ' +
        'confirmed present on the target. Nothing was removed.',
    };
  }
  // `copied` or `updated`, EXACTLY — not `isOnTarget`, which is a different and
  // much weaker question. It admits `pending`, `skipped` and `deleted_source`,
  // none of which means bytes were ever written; ADR-0030 says written by us,
  // and this is the gate that has to mean it.
  if (arrival.status !== 'copied' && arrival.status !== 'updated') {
    return {
      ok: false,
      code: 'relocation_unconfirmed',
      reason:
        `The relocated copy is not one we can vouch for (status ${arrival.status ?? 'unknown'}). ` +
        'Removing this copy is only safe while the same bytes are on the target under the new ' +
        'key, WRITTEN BY THIS MIGRATION. Nothing was removed.',
    };
  }
  if (arrival.targetId && arrival.targetId === row.targetId) {
    // Both keys resolved to ONE object on the target. Some writers derive a
    // target id from something coarser than the natural key, and where they do,
    // "remove the old copy" and "the new copy" name the same bytes — so the
    // removal would take the survivor with it.
    return {
      ok: false,
      code: 'relocation_unconfirmed',
      reason:
        'The old copy and the relocated copy are the same object on the target, so removing ' +
        'one would remove both. Nothing was removed.',
    };
  }
  // A FILE THAT MOVED, PAIRED BY THE NUMBER THAT ITS PROVIDER GAVE IT (ADR-0030, amended;
  // the owner's decisions of 2026-09-23 for a Google document, and of 2027-01-01 for every file).
  // Its two copies can differ: two exports of one document do, and so do a file's copies when it was
  // changed as it moved. Or several files hold the same bytes, and those say nothing of which one
  // moved. So the bytes gates below could never pass. What stands in for them is the
  // same line held another way: the new copy is of the SAME FILE (same number), WRITTEN BY THIS
  // MIGRATION (the status check above), and, asked of the target itself before anything is
  // removed, PRESENT THERE. The ambiguity gate has nothing to count either: a number names one
  // file, where a hash can name any number of them.
  //
  // The number must be the one the pair was made by. A row whose move was paired
  // by bytes goes through the bytes gates, whatever number it carries.
  if (row.movedByIdentity === true) {
    if (!row.sourceRef || arrival.sourceRef !== row.sourceRef) {
      return {
        ok: false,
        code: 'relocation_unconfirmed',
        reason:
          'This move was recognised by the file’s own number in the old account, and the new copy ' +
          'no longer carries that number, so there is no way to tell it is the same file. Nothing ' +
          'was removed.',
      };
    }
    return undefined;
  }

  // An UNKNOWN hash is not a matching hash. Both sides default to `''` when a
  // row never recorded one, and `'' === ''` would sail through this gate on two
  // rows that say nothing about each other — on the one path that destroys a
  // copy. Detection cannot currently produce such a pair (it correlates only
  // rows that have a hash), which is exactly why this belongs here: the gate has
  // to hold on its own, for a caller that does not exist yet.
  if (!row.contentHash || !arrival.contentHash) {
    return {
      ok: false,
      code: 'relocation_unconfirmed',
      reason:
        'This item has no recorded content hash, so there is no way to confirm the relocated ' +
        'copy holds the same bytes. Nothing was removed.',
    };
  }
  // TWO SCHEMES ARE NOT A DISAGREEMENT — ADR-0046 rule (d), and here it changes
  // only the SENTENCE, never the outcome. The gate below already refuses, since
  // two differently-tagged values can never be equal; what it would say is
  // "probably edited after it was moved", which is a specific claim about the
  // customer's behaviour and would be untrue. A hash recorded by a build that
  // hashed whole files, against one taken over a container's parts, is not
  // evidence of an edit — it is evidence of nothing.
  if (!sameFingerprintVersion(arrival.contentHash, row.contentHash)) {
    return {
      ok: false,
      code: 'relocation_unconfirmed',
      reason:
        'These two copies were fingerprinted by different methods — one of them was recorded ' +
        'by an older version of this product — so there is no way to tell whether they hold ' +
        'the same bytes. That is not evidence they differ, and it is not enough to remove ' +
        'anything on. Nothing was removed.',
    };
  }
  if (arrival.contentHash !== row.contentHash) {
    return {
      ok: false,
      code: 'relocation_unconfirmed',
      reason:
        'The relocated copy no longer has the same content as this one, so removing this copy ' +
        'would lose something. The item was probably edited after it was moved. Nothing was ' +
        'removed.',
    };
  }

  // AMBIGUITY. The correlation that produced this relocation is a content-hash
  // match, and a content-hash match is not proof of a move — it is proof that
  // two files hold the same bytes. Where a THIRD item shares the hash, the pass
  // could have paired the wrong two: a folder briefly missing from a listing
  // makes a live file look disappeared, an unrelated arrival with identical
  // content explains it, and applying that removes the target's copy of a file
  // nobody touched. It is not exotic — every empty file in a Drive has the same
  // hash as every other.
  //
  // Detection is allowed to be optimistic; it only reports. This is the gate in
  // front of a removal, so here the answer is no.
  const sharing = await howManyShare();
  if (sharing > 2) {
    return {
      ok: false,
      code: 'relocation_unconfirmed',
      reason:
        `${sharing} items in this migration hold exactly these bytes, so which one moved ` +
        'is a guess — and removing the wrong copy takes a file nobody touched. This is what an ' +
        'empty file looks like, and what a duplicate looks like. Remove the old copy in the ' +
        'new account yourself if you are sure, then choose `keep`.',
    };
  }
  return undefined;
}

/**
 * Refuse everything while the deletion queue looks like an incident.
 *
 * Deliberately compares against what is actually ON the target for this domain
 * rather than a configured absolute: the same number of pending deletions is
 * routine in one mailbox and alarming in another.
 *
 * The denominator is `placedItems`, which — deliberately, for its OTHER
 * purpose of move-detection — keeps a `tombstoned` row (one already removed
 * by a previous `apply`) in the count rather than dropping it. That means the
 * corpus size used here only ever grows, never shrinks, as individual
 * deletions are legitimately carried out one at a time; the practical effect
 * is that the computed share is, if anything, an UNDERESTIMATE once a mapping
 * has some history of ordinary, one-by-one applies behind it. Accepted rather
 * than "fixed" by adding a new ledger query for one narrower count: the
 * evidence-and-ownership gates above are the load-bearing safety checks, this
 * breaker is a second layer against a sudden spike, and the one existing
 * corpus-size query already answers that question well enough not to justify
 * a new one.
 */
export async function massDeletionCheck(
  deps: Omit<ApplyDeletionDeps, 'target'>,
): Promise<Extract<ApplyDeletionOutcome, { ok: false }> | undefined> {
  const { tenantId, mappingId, domain, ledger } = deps;

  const placed = await ledger.placedItems(tenantId, mappingId, domain);
  if (placed.length < MASS_DELETION_MIN_ITEMS) return undefined;

  const pending = (await ledger.listDeletions(tenantId, mappingId, domain)).filter(
    (d) => d.confirmed && d.acknowledgedAt === undefined,
  );
  const share = pending.length / placed.length;
  if (share <= MASS_DELETION_FRACTION) return undefined;

  const percent = Math.round(share * 100);
  return {
    ok: false,
    code: 'mass_deletion_suspected',
    reason:
      `${pending.length} of ${placed.length} migrated ${domain} items (${percent}%) are pending ` +
      'deletion, which is more likely to be a source problem — an outage, a restored account, a ' +
      'connector reading the wrong place — than an owner deleting that much on purpose. While ' +
      'that is true, no individual removal is trustworthy either, so all of them are refused. ' +
      'Check the source, let a pass run, and if the deletions are real, remove the items in the ' +
      'new account yourself.',
  };
}

/**
 * The same breaker for RELOCATIONS, which until now nothing measured.
 *
 * Every gate in front of `applyRelocation` reads one item. Each is satisfied by
 * a correlation that is locally perfect — the bytes really are on the target
 * under the new key — and none of them can see that the same thing just happened
 * to the entire corpus. So a whole migration could relocate at once and every
 * individual apply would sail through, truthfully reporting redundancy each time.
 *
 * WHAT THAT LOOKS LIKE WHEN IT IS WRONG, and it is not exotic: a connector
 * change that alters how paths are normalised gives every file a new natural
 * key, so every file "moves". Or a sync client on somebody's desktop renames
 * ten thousand files and they are about to restore from backup. Applying the
 * relocations removes the target's copies at the ORIGINAL paths — and restoring
 * the source does not undo it, because the old rows are tombstoned and
 * `classifyKnownItem` refuses to re-create a tombstone. The target is then
 * permanently missing the files at the paths that were correct, which is a loss
 * no later pass repairs.
 *
 * THE COST OF THIS GATE, said plainly because it is real: dragging one large
 * folder to another place in a path-keyed source relocates every file under it,
 * which is a legitimate thing to do and will trip this. The owner is not stuck —
 * the refusal says what to do — but they are made to do it in the new account
 * instead. That is the same trade ADR-0024 already accepts for a genuine mass
 * deletion, and it is accepted here for the same reason: at the moment the share
 * is that high, this code cannot tell the deliberate reorganisation from the
 * accident, and only one of those is recoverable.
 *
 * The threshold and the floor are shared with the deletion breaker deliberately.
 * Two numbers to tune would be two numbers to get wrong, and nothing about a
 * relocation makes 20% mean something different from what it means for a
 * deletion.
 */
async function massRelocationCheck(
  deps: Omit<ApplyDeletionDeps, 'target'>,
): Promise<Extract<ApplyDeletionOutcome, { ok: false }> | undefined> {
  const { tenantId, mappingId, domain, ledger } = deps;

  const placed = await ledger.placedItems(tenantId, mappingId, domain);
  if (placed.length < MASS_DELETION_MIN_ITEMS) return undefined;

  // RELOCATIONS only — a move that changed the natural key. A move recorded
  // with a collection alone cannot be applied at all, so counting it would let
  // a mail folder reorganisation refuse a file rename in the same mapping.
  // OPEN only: one whose old copy a deletion already removed is listed as
  // decided (`listMoves`, workplan 0164), since nothing is left to remove.
  const pending = (await ledger.listMoves(tenantId, mappingId, domain)).filter(
    (m) => m.toNaturalKeyHash !== undefined && m.acknowledgedAt === undefined,
  );
  const share = pending.length / placed.length;
  if (share <= MASS_DELETION_FRACTION) return undefined;

  const percent = Math.round(share * 100);
  return {
    ok: false,
    code: 'mass_relocation_suspected',
    reason:
      `${pending.length} of ${placed.length} migrated ${domain} items (${percent}%) are recorded ` +
      'as moved or renamed and still open. At that scale the correlation itself is in doubt — a ' +
      'change in how this connector reports paths gives every file a new key, and looks exactly ' +
      'like this. Removing the old copies is not undoable by a later pass, so all of them are ' +
      'refused while it is true. Remove all old copies goes by the number that the old account gives a ' +
      'file, and takes each one of which that shows that it is the same file. If the reorganisation is ' +
      'real and that press is not offered, press Leave them all where they are, and remove the old ' +
      'copies in the new account yourself.',
  };
}

// ---------------------------------------------------------------------------
// Starting over (workplan 0190; ADR-0024, amended 2027-01-02)
// ---------------------------------------------------------------------------

export interface CopyOfAStartOver {
  readonly ledger: Ledger;
  readonly target: unknown;
  readonly targetFolderPrefix?: string;
  readonly holds: Pick<WhatTheOldAccountHolds, 'has' | 'collections'>;
  /** Why this row was told to stay when it was counted, or undefined. */
  readonly toldToStay?: (row: LedgerRecord) => WhyItStays | undefined;
  /** Whether another migration counts on this copy, where the caller asked that of many at once (`copiesThatOthersCountOn`). Without it, each is asked about. */
  readonly anothersToo?: (row: LedgerRecord) => boolean | Promise<boolean>;
  /** Of files: where the copies of all rows stand, by the place that a disk can take two of them for. */
  readonly onADisk?: CopiesOnADisk;
}

/** What becomes of one row. `none`: nothing of it is in the new account, so there is nothing to ask. */
export type GoesOrStays =
  | { readonly goes: RemovalKind; /** The other rows that have this very copy, and go with it. */ readonly with: readonly LedgerRecord[] }
  | { readonly gone: true }
  | { readonly stays: WhyItStays }
  | 'none';

/**
 * WHETHER A COPY GOES WHEN A MIGRATION STARTS OVER. The one question, for the count and for the removal: the writer looks at all that it
 * looks at before it removes, and removes nothing (`onlyLook`). Each no is a reason of its own, and any of them keeps the copy.
 *
 * `wasSending`: an earlier run wrote that it was about to remove this one, and was killed. A copy that is not there is then the one that went.
 */
export async function whatBecomesOf(deps: CopyOfAStartOver, row: LedgerRecord, { wasSending = false }: { readonly wasSending?: boolean } = {}): Promise<GoesOrStays> {
  const askTheBooks = (one: LedgerRecord) => copyIsAnotherMigrationsToo(ledger, one, { whoeverHasIt: true });
  const { ledger, target, holds, toldToStay, anothersToo = askTheBooks, onADisk } = deps;
  if (!hasACopy(row) || row.targetId === '') return 'none';
  // Another file has its name there: that one is no copy of it.
  if (row.status === 'adopted') return typeof row.nameTaken === 'string' ? 'none' : { stays: 'theirs' };
  const look = async () => {
    if (!canOnlyLook(target)) throw new Error(`The ${row.itemType} target cannot look at a copy without removing it, so nothing is removed there.`);
    return askingAbout(namesOf(row), async () => target.removeItem(row.targetId, { ...(await howToRemove(deps, row)), onlyLook: true }));
  };
  // First of all: whatever the old account says by now, one that is gone is not one that stays.
  if (wasSending) {
    const now = await look();
    if (now.gone || (!now.kind && whyItStaysThere(now) === undefined)) return { gone: true };
  }
  const told = toldToStay?.(row);
  if (told !== undefined) return { stays: told };
  if (row.status === 'deleted_source') return { stays: 'only_copy' };
  // Written by us, and nothing else is: not one of which the last try failed, or that was never finished.
  if (row.status !== 'copied' && row.status !== 'updated') return { stays: 'no_version' };

  const notThere = (one: LedgerRecord): WhyItStays | undefined => {
    const is = holds.has(one);
    return is === 'there' ? undefined : is === 'not_there' ? 'only_copy' : is;
  };
  const gone = notThere(row);
  if (gone !== undefined) return { stays: gone };
  /** The other rows that have this very copy, or why it stays for one of them, or for another migration. */
  const whoElseHasIt = async (copy: LedgerRecord, anothers = anothersToo): Promise<{ readonly stays: WhyItStays } | { readonly sharing: readonly LedgerRecord[] }> => {
    // A server that keeps a message once shows it in each of its folders. Taken out for the one, it is gone for the others.
    const sharing = await othersWithThisCopy(ledger, copy);
    for (const other of sharing) {
      if (other.status === 'adopted') return { stays: 'theirs' };
      const why = toldToStay?.(other) ?? (other.status === 'copied' || other.status === 'updated' ? notThere(other) : 'no_version');
      if (why !== undefined) return { stays: why };
    }
    return (await anothers(copy)) ? { stays: 'another_migrations_too' } : { sharing };
  };
  const others = await whoElseHasIt(row);
  if ('stays' in others) return others;
  // AND NOT WHERE IT CAN BE THE FILE OF ANOTHER ROW (0058 T32, as `applyRelocation` has it). On a disk that counts no capitals, under a target that has names of its
  // own, two paths of ours are one file. What lies there can be the other one's by now, whatever version the target still tells for this path. And it is gone for
  // both, though the other one is to stay: its item is not in the old account any more, say.
  for (const their of (await onADisk?.besides(row, row)) ?? []) {
    if (their === row.targetId) continue;
    if (inCapitalsAlone(their, row.targetId) && canSayNamesAreApart(target) && (await askingAbout(namesOf(row), () => target.keepsNamesApart(row.targetId))) === true) continue;
    return { stays: 'no_version' };
  }

  const looked = await look();
  // Read before "gone" and before no answer at all.
  const why = whyItStaysThere(looked);
  if (why !== undefined) return { stays: why };
  if (looked.gone) return { gone: true };
  if (!looked.kind) return { stays: 'moved_there' };
  if (looked.nowAs !== undefined) {
    // Under another id than in our books. Whoever came since has it in theirs by that one, so the same is asked once more by it. And where the books have a
    // copy of this letter that is not ours, the one that is left there can be that one. Of the books themselves, for what was asked of many at once
    // was asked by the ids that they have there.
    const since = await whoElseHasIt({ ...row, targetId: looked.nowAs }, askTheBooks);
    if ('stays' in since) return since;
    const beside = await otherRowsOf(ledger, row, { sameOldAccountToo: true });
    if (beside.some(({ mappingId, status }) => mappingId !== row.mappingId || status === 'adopted')) return { stays: 'cannot_tell' };
  }
  return { goes: looked.kind, with: others.sharing };
}

/** Why a copy stays that is there, as its writer says it. Undefined where it says none of this: then the copy goes, or is not where we put it. */
function whyItStaysThere(answer: RemovalResult): WhyItStays | undefined {
  if (answer.conflicted || answer.noDraftAnyMore) return 'changed_there';
  if (answer.keptForGuests) return 'guests';
  if (answer.unversioned) return 'no_version';
  if (answer.othersWouldGo) return 'others_go_too';
  return answer.unsure ? 'cannot_tell' : undefined;
}

type HowToRemove = NonNullable<Parameters<TargetRemover['removeItem']>[1]>;

/** What the writer is told of a copy, the same for the look and for the removal. */
async function howToRemove({ ledger, targetFolderPrefix, holds }: CopyOfAStartOver, row: LedgerRecord): Promise<HowToRemove> {
  const folder = row.itemType === 'email' ? holds.collections.find(({ path }) => path === row.collection)?.place : undefined;
  return {
    comesAgain: true,
    ...(row.targetVersion !== undefined ? { expectedTargetVersion: row.targetVersion } : {}),
    ...(row.collection !== undefined ? { collection: applyTargetFolderPrefix(targetFolderPrefix, row.collection) } : {}),
    ...(row.targetCollection !== undefined ? { writtenIn: row.targetCollection } : {}),
    ...(row.itemType === 'email' && row.naturalKey !== undefined
      ? {
          naturalKey: row.naturalKey,
          otherCopies: await otherCopiesOf(ledger, row, { sameOldAccountToo: true }),
          ...(row.sizeBytes !== undefined ? { sizeBytes: row.sizeBytes } : {}),
          ...(row.sentAt !== undefined ? { sentAt: row.sentAt } : {}),
        }
      : {}),
    ...(folder !== undefined ? { folder } : {}),
    ...wasStillBeingWritten(row, folder),
  };
}

/** What came of removing one. `unknown`: it was sent, and nobody said what became of it. */
export type RemovedOrNot = { readonly removed: RemovalKind } | { readonly stays: WhyItStays } | { readonly unknown: unknown };

/**
 * REMOVE THE ONE COPY that `whatBecomesOf` just said goes. Asked through the same writer with the same options, which looks again and is
 * held to the version by the server where it can be. The caller wrote down which one it is, before.
 */
export async function removeForAStartOver(deps: CopyOfAStartOver, row: LedgerRecord): Promise<RemovedOrNot> {
  const { target } = deps;
  if (!canOnlyLook(target)) throw new Error(`The ${row.itemType} target cannot remove what it cannot look at first.`);
  try {
    const how = await howToRemove(deps, row);
    const removal = await askingAbout(namesOf(row), () => target.removeItem(row.targetId, { ...how, goneCounts: true }));
    const why = whyItStaysThere(removal);
    if (why !== undefined) return { stays: why };
    return removal.kind ? { removed: removal.kind } : { stays: 'moved_there' };
  } catch (err) {
    return { unknown: err };
  }
}

/** Write down that it is gone: its row goes, and what the pass keeps of its step is written in the same transaction. */
export async function forgetWhatWent(ledger: Ledger, row: LedgerRecord, note: { readonly key: string; readonly value: string }): Promise<'recorded' | 'row_changed' | { readonly unwritten: unknown }> {
  const { tenantId, mappingId, itemType, naturalKeyHash, targetId, targetVersion } = row;
  return tryToWrite(
    () => ledger.forgetCopy!(tenantId, mappingId, itemType, naturalKeyHash, { targetId, ...(targetVersion !== undefined ? { targetVersion } : {}) }, note),
    async () => (await ledger.find(tenantId, mappingId, itemType, naturalKeyHash)) === undefined,
  );
}

// ---------------------------------------------------------------------------
// Auto-apply (ADR-0031, accepted 2026-08-16)
// ---------------------------------------------------------------------------

/**
 * At most this many auto-applies per mapping per pass (ADR-0031 gate 4).
 *
 * A number for the owner to move, not a law: it bounds the worst wrong batch,
 * and makes a runaway visible across several passes rather than complete in
 * one. Deliberately NOT a way to proceed under a mass event — the breaker is
 * evaluated against the FULL open set before the batch starts, so the cap
 * cannot nibble through something a human was supposed to look at.
 */
export const AUTO_APPLY_RELOCATIONS_CAP = 50;

/** What one auto-apply pass did, for the caller to record and narrate. */
export interface AutoApplyRelocationsReport {
  /** False = the mapping has not opted in; nothing was read or attempted. */
  readonly enabled: boolean;
  /** Open relocations found (the candidates). */
  readonly considered: number;
  /** Removed old copies — each one also re-passed every manual gate. */
  readonly applied: ReadonlyArray<{ naturalKeyHash: string; kind: RemovalKind }>;
  /** Candidates left in the queue, with the gate that said no. */
  readonly leftForReview: ReadonlyArray<{
    naturalKeyHash: string;
    code: string;
    reason: string;
  }>;
  /**
   * Set when the mass breaker, or the cutover, stopped the WHOLE pass before any
   * item, or when a removal could not be written down and stopped the rest of it
   * (2026-12-24).
   */
  readonly stopped?: string;
  /**
   * Which of them, as a stable code for the caller's run log: `after_cutover`
   * (2026-10-05), the breaker's own refusal code, or `removed_record_pending`.
   */
  readonly stoppedCode?: ApplyRefusal;
}

/**
 * Why nothing is applied unattended after cutover, in the words the run logs
 * of both editions use.
 */
export const AUTO_APPLY_AFTER_CUTOVER =
  'relocation auto-apply not run: after cutover the old account no longer decides what exists';

/** Why a run stops at a removal we could not write down (2026-12-24), for the same run logs. */
export const AUTO_APPLY_NOT_WRITTEN_DOWN =
  'an old copy was removed, and something on our side failed before that was written down. The next pass writes it ' +
  'down and goes on with the rest';

/**
 * Apply open relocations unattended — ADR-0031's four gates in front of the
 * existing `applyRelocation`, never a second destructive path.
 *
 * The manual path's gates all run again per item (capability,
 * ownership, ambiguity, the ask-the-target presence check, the ETag, the
 * ledger's conditional UPDATE). What this adds is what replaces the human who
 * is no longer looking:
 *
 *  1. UNIQUE pairing — no other placed item shares the content hash at all.
 *     The manual ambiguity gate refuses a third sharer too; it is re-asked
 *     here BEFORE the removal machinery is engaged, and named separately
 *     because under auto-apply the pairing IS the decision — nobody sees the
 *     from/to paths who could notice nonsense.
 *  2. SURVIVED A PASS — `recordedAt` must predate `passStartedAt`, so a
 *     correlation born of a flaky listing (a folder that answered one pass
 *     empty) self-corrects on the next pass instead of being acted on in the
 *     seconds the illusion lasts. Manual apply is protected by human latency;
 *     this is that latency, restored.
 *  3. The BREAKER DECIDES FOR THE PASS — both halves evaluated once against
 *     the full open set before anything runs. If the share would trip it,
 *     auto-apply does nothing this pass, rather than applying a polite number
 *     under the cap and trying again tomorrow.
 *  4. The CAP, and attribution: every removal is logged as performed by
 *     `system:auto-apply` — the caller lands the durable half (receipts and
 *     audit rows where that edition has them) via `onApplied`.
 *
 * DELETIONS NEVER AUTO-APPLY. This function reads the moves queue only.
 *
 * AND AFTER CUTOVER NOTHING IS APPLIED UNATTENDED (2026-10-05). A pass after
 * cutover correlates no moves (0117 D4), but a move recorded before it stayed
 * open: nothing closes open moves at cutover, and the last pass before it
 * always leaves its own for one more pass (gate 2). The first file pass after
 * cutover then removed the old copy on the new system, signed
 * `system:auto-apply`, with nobody pressing anything — the operation D4
 * forbids, under another name. The owner, 2026-10-05: *"after cross over the
 * bin reading and deleting on target should stop, because perhaps
 * source-leavers clean up ALL after the cross over."* So the data type's phase
 * is asked HERE, fresh, through the question its deps builder made
 * (`stillTheAuthority`, the file deps' own), before the queue is read; both
 * editions call this function, so neither can apply what the other refuses.
 * Turning the switch on after cutover applies none of the old moves either.
 * `applyRelocation` asks it again per item, as it does for a press by hand.
 */
export async function autoApplyRelocations(
  deps: ApplyDeletionDeps & {
    /** ADR-0031's per-mapping opt-in. Defaults to FALSE: nothing is removed unattended unless the owner turned it on. */
    readonly autoApplyRelocations?: boolean;
    /** Durable attribution, where the edition has somewhere to put it. */
    readonly onApplied?: (applied: {
      naturalKeyHash: string;
      kind: RemovalKind;
    }) => Promise<void>;
  },
  passStartedAt: string,
  cap: number = AUTO_APPLY_RELOCATIONS_CAP,
): Promise<AutoApplyRelocationsReport> {
  const { tenantId, mappingId, domain, ledger } = deps;

  if (deps.autoApplyRelocations !== true) {
    return { enabled: false, considered: 0, applied: [], leftForReview: [] };
  }

  // After cutover: refused before the queue is even read. Not a gate per item
  // that could be wrong once, and not the pass's answer from its start, which
  // a cutover executed during it has made stale.
  if (!(await deps.stillTheAuthority())) {
    log.info(
      `[auto-apply] ${domain}: ${AUTO_APPLY_AFTER_CUTOVER}. Nothing was removed; a move recorded ` +
        'before the cutover stays in the Moves queue, and the target keeps both copies.',
    );
    return {
      enabled: true,
      considered: 0,
      applied: [],
      leftForReview: [],
      stopped: AUTO_APPLY_AFTER_CUTOVER,
      stoppedCode: 'after_cutover',
    };
  }

  const open = (await ledger.listMoves(tenantId, mappingId, domain)).filter(
    (m) => m.toNaturalKeyHash !== undefined && m.acknowledgedAt === undefined,
  );
  if (open.length === 0) {
    return { enabled: true, considered: 0, applied: [], leftForReview: [] };
  }

  // Gate 3: the breaker sees the WHOLE open set, once, before any item runs.
  const breaker = (await massDeletionCheck(deps)) ?? (await massRelocationCheck(deps));
  if (breaker) {
    log.warn(
      `[auto-apply] ${domain}: ${open.length} open relocation(s) NOT auto-applied — ` +
        `${breaker.code}. A human decides: ${breaker.reason}`,
    );
    return {
      enabled: true,
      considered: open.length,
      applied: [],
      leftForReview: [],
      stopped: breaker.reason,
      stoppedCode: breaker.code,
    };
  }

  // Gate 1's corpus view, computed once: how many placed items hold each hash.
  const hashCount = new Map<string, number>();
  for (const item of await ledger.placedItems(tenantId, mappingId, domain)) {
    hashCount.set(item.contentHash, (hashCount.get(item.contentHash) ?? 0) + 1);
  }

  const applied: Array<{ naturalKeyHash: string; kind: RemovalKind }> = [];
  const leftForReview: Array<{ naturalKeyHash: string; code: string; reason: string }> = [];
  // Where all copies stand, read once for all of these.
  const onADisk = new CopiesOnADisk(ledger, tenantId, mappingId, domain, canSayNamesAreApart(deps.target));

  for (const move of open) {
    if (applied.length >= cap) {
      leftForReview.push({
        naturalKeyHash: move.naturalKeyHash,
        code: 'cap_reached',
        reason:
          `This pass already auto-applied ${cap} relocations (the per-pass cap). ` +
          'The rest stay in the queue and the next pass continues.',
      });
      continue;
    }

    // Gate 2: survived a pass. A missing recordedAt is a row from before
    // migration 0013 whose backfill has not run — not evidence of age.
    if (!move.recordedAt || move.recordedAt >= passStartedAt) {
      leftForReview.push({
        naturalKeyHash: move.naturalKeyHash,
        code: 'not_survived_pass',
        reason:
          'This relocation was recorded during the current pass. Unattended apply waits one ' +
          'further pass so a correlation born of a flaky listing can self-correct first.',
      });
      continue;
    }

    // Gate 1: the pair must be the ONLY holders of these bytes. Exactly two —
    // the disappeared row and its arrival. Every empty file in a corpus shares
    // a hash with every other, so under auto-apply they are simply never
    // eligible; a human can still apply one, looking.
    const row = await ledger.find(tenantId, mappingId, domain, move.naturalKeyHash);
    // A FILE PAIRED BY ITS OWN NUMBER and not by bytes alone (0042 T10; ADR-0030). A person
    // may apply it, looking at both names; unattended apply acts only on a pair whose bytes
    // are the whole proof, so this one waits in the queue. Said as what it is, rather than as
    // a hash count of one.
    if (row?.movedByIdentity === true) {
      leftForReview.push({
        naturalKeyHash: move.naturalKeyHash,
        code: 'paired_by_identity',
        reason:
          'This move was recognised by the file’s own number in the old account, not by equal bytes ' +
          'alone, and unattended apply removes only byte-for-byte pairs. Review it in the Moves queue.',
      });
      continue;
    }
    const sharers = row?.contentHash ? (hashCount.get(row.contentHash) ?? 0) : 0;
    if (sharers !== 2) {
      leftForReview.push({
        naturalKeyHash: move.naturalKeyHash,
        code: 'hash_not_unique',
        reason:
          `${sharers} items in this migration hold these bytes, and unattended apply requires ` +
          'exactly the pair — the pairing is the whole decision when nobody is looking at the ' +
          'paths. Review it in the Moves queue.',
      });
      continue;
    }

    // Every manual gate, again, per item — this is the same applyRelocation a
    // human's button presses, including the ask-the-target presence check.
    const outcome = await applyRelocation({ ...deps, onADisk }, move.naturalKeyHash);
    if (outcome.ok) {
      applied.push({ naturalKeyHash: move.naturalKeyHash, kind: outcome.kind });
      log.warn(
        `[auto-apply] ${domain}: removed the target's OLD copy of relocated item ` +
          `${move.naturalKeyHash.slice(0, 12)} (${outcome.kind}) by system:auto-apply — ` +
          'the same bytes remain on the target under the key the source moved it to ' +
          '(ADR-0031; this mapping opted in via autoApplyRelocations).',
      );
      // The durable half of the attribution, written HERE so both editions
      // record identically (workplan 0048): one audit row per removal, actor
      // system:auto-apply, which is also what the digest counts. The removal
      // has already happened, so a failed write is reported loudly rather
      // than allowed to fail the pass — losing the record is bad, losing the
      // pass over a record is worse.
      try {
        await ledger.recordAuditEvent(tenantId, {
          actor: 'system:auto-apply',
          action: 'auto_apply_relocation',
          entity: 'item',
          detail: { mappingId, naturalKeyHash: move.naturalKeyHash, kind: outcome.kind },
        });
      } catch (err) {
        log.error(
          `[auto-apply] ${domain}: removed ${move.naturalKeyHash.slice(0, 12)} but could not ` +
            'write its audit row — the attribution for this removal exists only in this log.',
          err,
        );
      }
      if (deps.onApplied) {
        await deps.onApplied({ naturalKeyHash: move.naturalKeyHash, kind: outcome.kind });
      }
    } else {
      leftForReview.push({
        naturalKeyHash: move.naturalKeyHash,
        code: outcome.code,
        reason: outcome.reason,
      });
      // Our database takes no write, so the next copy would go with nothing to
      // say so either. The next pass writes this one down and goes on.
      if (outcome.code === 'removed_record_pending') {
        log.warn(`[auto-apply] ${domain}: ${applied.length} of ${open.length} applied, then stopped: ${AUTO_APPLY_NOT_WRITTEN_DOWN}`);
        return {
          enabled: true,
          considered: open.length,
          applied,
          leftForReview,
          stopped: AUTO_APPLY_NOT_WRITTEN_DOWN,
          stoppedCode: outcome.code,
        };
      }
    }
  }

  log.info(
    `[auto-apply] ${domain}: ${applied.length} old cop${applied.length === 1 ? 'y' : 'ies'} ` +
      `removed automatically (system:auto-apply), ${leftForReview.length} left for review, ` +
      `of ${open.length} open relocation(s).`,
  );
  return { enabled: true, considered: open.length, applied, leftForReview };
}
