# ADR-0024: `apply` — an explicit, gated exception to non-destructiveness

- **Status:** Accepted 2026-07-30; amended nine times (2026-09-27, 2026-10-05, 2026-11-21, 2026-11-22, 2026-11-25, 2026-12-24, 2026-12-31, 2027-01-01, 2027-01-02)
- **Date:** 2026-07-30
- **Relates to:** ADR-0005 (idempotency via ledger, non-destructive by default), ADR-0020 (ledger as rebuildable cache). Arch doc §11.1, §11.2, §20.

## Operative rules

<!-- What holds NOW. Amend these bullets in place when a later decision changes them;
     the narrative below stays append-only. Assembled into OPERATIVE.md by
     scripts/adr-operative.mjs (drift-guarded by scripts/adr-operative.unit.test.ts). -->

- Two paths destroy: `apply` and **starting over**. In `apply` each item is decided by itself, owner-called,
  never automatic. Relocations go through `applyRelocation`, behind the same gates
  (ADR-0030/0031), in `packages/core/src/apply-deletion.ts`.
- **Starting over** (2027-01-02): an owner has this migration's copies removed before any switch.
  Counted first, confirmed with the number. Only what it wrote, as it wrote it, and the old account,
  read whole in that run, still has. Rows are forgotten; places go only when empty. *Amendment, 2027-01-02*.
- **Six gates** in `applyDeletion` (numbered 2 to 7): (2) `TargetRemover`; (3) **positive evidence
  only**, never `inferred`; (4) `copied`/`updated` only, never `adopted`, nor shared
  (`another_migrations_too`); (5) no edit since; **no recorded version, no removal**, JMAP mail
  exempt (`a-removal-the-server-checks`); (6) mass breaker, 20% of ≥20; (7) the ledger's
  conditional UPDATE re-checks.
- **After cutover nothing is applied, by hand either** (2026-10-05): every removing function
  refuses `after_cutover`. A rollback re-admits what nobody answered
  (ADR-0047; `an-apply-pressed-after-cutover`).
- **One owner action may apply many** (2026-11-21): one confirmation over a frozen set naming the
  count, the bin's apart, then each row's own apply through all gates, the next only after an
  answer (`a-delete-all-through-every-gate`).
- Gate 6 bounds one confirmation: every row of a data type under 20 `placedItems`, else at most a
  fifth. The breaker, an unrecorded removal, withdrawn evidence, or an unanswered or unstarted
  press **stops the whole run**.
- **A kept deletion is never applied** (2026-11-22): `already_kept`; the keep ends with its cause;
  removing closes its relocation (`a-deletion-the-owner-kept`).
- Order is **remove-then-record** (`a-removal-that-was-not-written-down`); `apply` tombstones,
  never deletes; a removed item that reappears is **never re-copied**; another numbered file
  under its name is (`a-new-file-under-a-removed-name`); outcomes state `binned|deleted`.

## Context
Hard rule 2 and ADR-0005 say the target is never auto-deleted or overwritten, and that source deletions surface as user decisions rather than being propagated. That produced a **deletions queue** (§11.1): items the source no longer lists, evidenced as `reported` (the source's own removal report), `trashed` (found in the owner's bin) or `inferred` (repeated absence), reported at `GET /deletions` with a `keep` action that only ever acknowledges.

"Surfaced as a user decision" implied a second action alongside `keep` from the moment the queue existed — an owner who reviews a confirmed deletion and wants the target to match has had no way to say so except leaving this tool's scope entirely and deleting the item by hand in the target system. That gap was accepted as a placeholder ("Removing the target's copy is the first destructive operation this product would perform, and it needs its own path, its own confirmation and its own review") until this ADR.

## Decision
Add `apply`, reached only via an explicit, single-item operator call (`POST /mappings/{id}/deletions/{hash}/apply`, `applyDeletion` in `@openmig/core`). It is the **only** code path in the product that removes anything from a target. Hard rule 2's "never auto-delete" is preserved in full: nothing here is automatic, scheduled, or batched — an owner deciding about their own data is what §11.2 already reserved to them, and `apply` is that decision made real rather than a new exception to the rule.

Seven gates stand in front of every call, enforced in `applyDeletion` and re-checked in the ledger's own conditional `UPDATE`:

1. **Per-mapping opt-in.** Off unless `MappingConfig.allowApplyDeletions === true`. A destructive capability must be turned on, never turned off.
2. **Target capability.** The target writer must implement `TargetRemover` (`canRemove()`); one that does not refuses with `target_cannot_remove` rather than silently no-opping.
3. **Positive evidence only.** `reported` or `trashed` — never `inferred`. Absence has innocent causes that all look identical (a throttled listing, a permissions blip, a connector having a bad ten minutes), and acting on it would be the single worst outcome this feature could produce.
4. **Ownership.** Only `copied`/`updated` rows — items this tool actually wrote. An `adopted` row was on the target before the migration existed, and hard rule 2 forbids touching it regardless of what the source now says.
5. **No edit since.** The writer re-checks the recorded target ETag at the moment of removal (the same mechanism as the shadow-sync overwrite guard) and refuses with `edited_on_target` if it no longer matches.
6. **Mass-deletion circuit breaker.** If more than `MASS_DELETION_FRACTION` (20%) of a domain's migrated items — with at least `MASS_DELETION_MIN_ITEMS` (20) in the corpus — are confirmed-pending deletion at once, every `apply` call for that domain is refused (`mass_deletion_suspected`) until the share drops. The premise: that pattern is far more likely to be a source outage, a restored account or a misconfigured connector than genuine bulk owner intent, and once the evidence looks that wrong in bulk, no single item in the queue — including the one an operator is looking at — is trustworthy either.
7. **Ledger re-check.** The status/evidence conditions are re-verified inside the same conditional `UPDATE` that flips the row, so two concurrent `apply` calls cannot both succeed.

**Write order is remove-then-record.** A crash between the two leaves the ledger claiming an item is still on the target when it is not; §20 verification then reports it as `missingOnTarget` — loud, and correctable by hand. The reverse order (record then remove) would leave the ledger claiming an item gone while the copy still sits on the target, which nothing in the system would ever notice — the worse failure of the two, so the ordering is deliberate.

**Rows are never deleted, only tombstoned.** A successful `apply` sets `status = 'tombstoned'` (a value the schema's CHECK constraint has permitted since migration 0001 and that nothing had ever written) plus `deletion_applied_at`, and closes the queue entry the same way `keep` does. The row remains as the audit trail: this item existed, was migrated, and was removed on this date by this decision. `isOnTarget()` treats `tombstoned` as NOT on the target — the one status this product creates by destroying something.

**A reappearance is never re-copied.** If the source later lists the same natural key again — legitimate for `trashed` evidence, since an owner may `apply` a removal for an item the source still technically has — `classifyKnownItem` returns a `'tombstoned'` action ahead of every version rule, and the sync loop leaves the row exactly as it is, counting the event (`reappearedAfterRemoval`) rather than treating it as an ordinary "source changed, rewrite" case. The reasoning: this code cannot distinguish "the owner changed their mind" from "this was an erasure request, and restoring it is a compliance failure" — so the only answer that is never wrong in an unrecoverable way is to leave the tombstone standing and say so.

**Recoverability is reported, not assumed.** The outcome carries a `kind`: `binned` when the target's own removal goes to a recoverable place (a JMAP account's `\Trash`-role mailbox; a Nextcloud files DELETE, which lands in that account's trashbin), `deleted` when it does not (a plain WebDAV DELETE; calendar/contact removals always, since whether a given Nextcloud version retains a deleted calendar object is not something this code can determine from the outside — understating recoverability is the safe direction to be wrong in).

## Consequences
- The product now has exactly one destructive code path, and it is small, gated, and shaped so that every refusal is a sentence an operator can read as-is (`ApplyRefusal` is a closed set of stable string codes).
- **Implemented for every target this product has** — CalDAV, CardDAV, WebDAV, JMAP and IMAP/DAV. That is the whole list: `parseTarget` accepts `jmap`, `imap-dav`, `caldav`, `carddav` and `webdav` and rejects everything else. Microsoft Graph is a **source** family only (calendar, contacts, drive), because this product migrates off Microsoft 365 rather than onto it, and Graph is a Microsoft-proprietary API no other vendor implements. Earlier revisions of this ADR and of the runbook said "the Graph target writer does not implement removal", which described a writer that has never existed.
- **`removeItem` takes the ledger row's `collection`,** because not every target id is globally unique. A JMAP Email id and a DAV href identify an object on their own and those writers ignore it; an IMAP UID is mailbox-scoped, so `ImapDavMailTarget` requires it and REFUSES rather than guessing when it is absent — a guessed mailbox would remove a different message under the same number. Rows written before the `collection` column was populated therefore cannot be applied against that target, which is the correct failure.
- **Gate 5 means UIDVALIDITY on IMAP, not an ETag.** An IMAP message cannot be edited in place (RFC 3501 has no such command; a client that "edits" one appends and deletes, producing a new UID), so the thing that invalidates our handle is the MAILBOX being recreated — which resets UIDVALIDITY and re-issues every UID. `ImapDavMailTarget` records the mailbox UIDVALIDITY as `targetVersion` on write and refuses the removal outright if it has changed. That is a thrown error rather than `conflicted: true`, because `conflicted` tells an operator "somebody edited your copy", which here would be a specific and false explanation.
- `DomainSyncResult`/`ReconcileResult` gain `reappearedAfterRemoval`, and `Ledger` gains `applyDeletion`, mirrored in both `PgLedger` and the in-memory test fake with the same evidence/ownership gates duplicated in SQL — consistent with every other ledger write in this codebase that has ever mattered for safety.
- Every other consequence of ADR-0005 stands unchanged: deletions are still never auto-propagated, the target still defaults to becoming a fuller archive than a shrinking source, and `apply` changes nothing about that for any mapping that has not explicitly opted in.

## Alternatives considered
- **Keep `keep` as the only action, forever.** Rejected — it was always the intended second half of "surfaced as a user decision" (§11.1's own words), and leaving an owner's only recourse as "go delete it by hand outside this tool" is a worse operator experience than a well-gated in-product action, not a safer one.
- **Bulk/batch apply.** Rejected for this slice. A batch action is easier to fire by accident and harder to reason about per-item; per-item calls, one at a time, keep the blast radius of any single mistake to one item. Revisit if operators need it for large cleanups, but only alongside stronger confirmation (e.g. requiring the caller to state an expected count).
- **Act on `inferred` evidence once confirmed (i.e., after `DELETION_CONFIRMATIONS` passes).** Rejected — absence is never strong enough on its own, however many times it repeats; more repetitions of a weak signal do not make it a strong one.
- **No mass-deletion breaker.** Rejected — the other six gates all reason about a single item in isolation, and none of them would catch a systemic misread (a wrong account, an outage) that made many items look deletable at once. The breaker is the one gate that reasons about the queue as a whole.

## Amendment, 2026-09-27: the server checks the version, and without one nothing is removed

Workplan 0149 T3, from the owner's D1: *apply deletions* is offered to testers, so removal has
to fail closed. Gate 5 did not, in two ways.

- **The check had a gap.** The writer HEADed the copy, compared ETags, and then sent the DELETE
  as a separate request; an edit that landed between the two was removed. A HEAD that failed
  meant "proceed". The DELETE now carries `If-Match` with the recorded version, so the server
  decides in the request itself. A 412 is read with one HEAD: gone is already removed, present
  is `edited_on_target`, and a HEAD that cannot say throws with nothing removed. The rewrite PUT
  carries the same condition, and a 412 there is a conflict, counted and left alone.
- **No version meant no check.** A row written before versions existed, from a server that
  returns no ETag on PUT, or recorded `copied` after a 412 on create (0149 T1), was removed with
  nothing compared. Such a removal now sends nothing: the writer answers `unversioned`, and core
  refuses with a new code, `version_unknown` (the closed set above gains one). A weak ETag counts
  as none, because `If-Match` compares strongly and could never match; the writers record a weak
  one with its `W/` so they can tell (D4).

On JMAP contacts and files there is no condition for one object on `/set`, so the read and the
destroy stay two calls, and what changes is that a read that fails refuses instead of proceeding.
On IMAP a row without UIDVALIDITY is refused the same way. JMAP mail is unchanged: it records no
version, because JMAP gives no per-message ETag and a message is immutable apart from its flags.

A **rewrite** without a version still goes ahead, as the owner kept it (0149 D3): refusing would
stop source changes from reaching every such row. What changed for rewrites is how the check is
made, not which rows are rewritten.

## Amendment, 2026-10-05: after cutover nothing is applied, by hand either

After cutover the old system no longer decides what exists (workplan 0117 D4, 2026-09-09:
*"after cutover the source is no longer the authority on what exists, so we will not delete in
target based on changes in the source"*), and no pass draws a deletion or a move from it any
more. But the Deletions and Moves queues keep what was recorded before the cutover, or by a pass
still running when it was executed, and `apply` on one of those removed the copy on the target by
the rules from before: none of `evaluateApplyDeletion`, `applyDeletion`,
`evaluateApplyRelocation` and `applyRelocation` asked the phase, and the button showed regardless,
after Finish too. Asked on 2026-10-05 *"should pressing Apply on a deletion or move that was
queued before cutover be refused?"*, the owner chose **"Refuse after cutover (Recommended)"**.

So `ApplyDeletionDeps` carries a REQUIRED `stillTheAuthority`, the data type's phase read afresh
from `readPathPhases` through `sourceStillDecides` each time it is asked, and each of the four
asks it once the item is found (an item already removed still answers `already_applied`) and
before any evidence or relocation gate, refusing with the stable code `after_cutover` and a
reason that says nothing was removed. The managed route asks it on the request and the job asks
it again at the removal; the appliance hands its reader to `applyMappingDeletion` and
`applyMappingRelocation`. Both editions' queues carry `afterCutover` (`dataTypesPastCutover`),
and `mayOfferApply` and `mayOfferRelocationApply` take it as a required argument: no button for
a data type past its cutover, and one sentence above the rows saying why. A rollback makes the
old system the authority again (ADR-0047) and re-admits the same press.

## Amendment, 2026-11-21: per item reads as each item decided by itself

Workplan 0164 T0 (b), decided by the owner on 2026-11-21 as advised: *bulk apply yes, with one
confirmation and every gate kept*. The owner wants the old and the new system kept in step during
a migration, and a removal on *Deleted on the old system* took one press per item. So "per item"
reads as **each item decided by itself**: one owner action may apply many, and each item goes
through all seven gates by itself, through the code path a single press uses. The Decision's
"nothing here is automatic, scheduled, or batched" reads the same way: a press for many is many
single presses, one after another. As built after the pull request's three reviews (2026-11-22):

- **The press.** *Delete all of these here too*, on the Deletions page, is offered only where a
  single *Delete it here too* is: deleting by hand on, rows that `mayOfferApply` offers (positive
  evidence, not past their data type's cutover), two at least.
- **Both kinds of positive evidence, the bin's counted apart.** A run takes the rows the old
  system reported deleted and the rows found in its bin (`trashed`), as a single press does.
  When some came from the bin, the confirmation names how many, apart from the reported ones.
  When one of them is mail, it also says why that matters: a message can be in the bin and in a
  live folder at once, so a copy here may be one still in use, and once deleted it is never
  copied again (a tombstoned item's reappearance is never re-copied). Both numbers are counted
  from the frozen set, and nothing is ordered unless each row still has the evidence it was
  counted with, on the page and in the list read again. When no row came from the bin, the
  confirmation says nothing about it.
- **What one confirmation can remove.** Every row the page offers, the bin's included, each
  through all seven gates, so what bounds a run is gate 6. Per migration and data type, it counts
  the items placed on the target (`placedItems`: removed and adopted ones included; failed,
  left-behind and superseded ones, and rows with no recorded collection, not), and refuses every
  apply once more than a fifth (`MASS_DELETION_FRACTION`, 0.2) of them are waiting to be
  deleted; below 20 of them (`MASS_DELETION_MIN_ITEMS`) it does not apply. It is asked afresh at
  every press and caps no total: once a run's removals have left the queue, a second
  confirmation can remove another fifth. So one confirmation can remove at most a fifth of a
  data type with 20 placed items or more, and every listed item of a smaller one.
- **The confirmation, and how it relates to "the caller states an expected count".** The rejected
  alternative above asked, before bulk apply was revisited, for stronger confirmation, "e.g.
  requiring the caller to state an expected count". T0 (b) asked for one confirmation that names
  how many. Here the person states the count by confirming it. The button opens a confirmation
  of its own, over the rows as they were when it opened (the set is frozen then), which names
  their number. A double click cannot pass it: its *Cancel* comes first and takes the focus, and
  its *Delete N* ignores the second click of a double click and any click within 800 ms of
  opening. The focus stays in it until it closes, unless it moves into another open
  confirmation, such as another migration's, and Escape closes it from anywhere in it. Nothing is ordered unless the page's
  rows at that press, and the list read again from the server, are both the frozen set, each row
  with the evidence it was counted with. From that press on, no row of the run has a button of
  its own, the reading of the list included, so nothing is kept or pressed on it beside the run.
  So what is ordered is never more than the rows the person counted. The check is the page's:
  the server is told no count. It sees single presses, each through every gate.
- **The same path.** The page presses each row's own apply (`applyEachInTurn` in
  `@openmig/shared`, `DeleteAllPanel` in the web app): the same request, the same route, the same
  `evaluateApplyDeletion` and `applyDeletion`, and on managed the same receipt, audit row
  (`apply_deletion.ordered`, with the person who pressed) and job per item. No route was added,
  and nothing on the server can tell a row of a run from one pressed by hand.
- **The next only once one has answered.** The appliance's answer, or a managed receipt read to
  `applied`, `refused` or `failed` within five minutes, is read before the next row is pressed.
  A press that did not answer stops the run, with its row *not known*. That covers a fault, a
  time-out, a receipt that failed (its job may be tried again) or did not land, and any answer
  that is not a gate's refusal (a 403 or 404 with a refusal code, or the 500
  `removed_not_recorded`). Its removal may still be running, and a next press beside it could
  pass a refusal it never got to say. A press the server started nothing for (a 409 hold or
  closed account, or the 502 that could not queue the removal) is known not to be deleted, and
  stops the run too, as the next press would meet the same. So a run has one removal at a time
  under way for its migration, as a person pressing would. It does not wait for a single press
  still under way, for another migration's run on the same page (each migration's breaker
  counts by itself), or for a run on another page or by another person.
- **A refusal that speaks for every item stops the run.** Gate 6 refuses every apply while the
  queue looks like a source problem, because no single item in it is trustworthy then. What it
  suspects, a restored account, an outage or the wrong place read, is the whole account's. So
  once an item of a run is refused as a mass deletion, on the request or on its receipt, no
  later item of any data type is ordered in that run, even if the share has dropped by the time
  it is reached. Deleting by hand turned off (`not_enabled`) stops it the same way. So does
  `removed_not_recorded`, the one answer that proves the ledger changed under a removal (a pass
  saw the item back, or another tab removed it first): when the owner restores a folder at the
  source mid-run, its next items are still reported until the pass reaches them, and a run that
  went on would remove them. So does evidence withdrawn during the run: every item had positive
  evidence when the list was read again, so `not_confirmed` (none left) or `weak_evidence` (only
  absence left) means a pass saw it back, the same sign. A press made afterwards, by hand or in a
  new run, is decided afresh.
- **Every other refusal is that item's answer**, said with its reason, and the next item is
  ordered: one that speaks for that item alone (`not_found`, `not_ours`, `edited_on_target`,
  `version_unknown`, `target_cannot_remove`, `kept_for_guests`, `another_migrations_too`,
  `after_cutover`, `already_applied`). That includes `already_kept`: a row somebody kept during the run, in
  another tab or by another person, is refused if the keep was recorded before its removal began
  (*Amendment, 2026-11-22*).
- **Afterwards** the page says what was deleted, whose copy had already been removed, what was
  not, and what is not known, with each reason, in English and Dutch: a sentence per refusal code
  in the reader's language, the server's own words and code beside it, verbatim. A copy already
  removed (`already_applied`) is said and counted apart, never as deleted: an earlier removal
  took it, a move's included, and the item may live on, moved.
- **Still never by itself.** Hard rule 2 stands: nothing is removed without a person's press, and
  removal by itself (workplan 0164 §4.3, T4) stays parked. A run orders nothing more once the
  person presses *Stop*, offered from the reading of the list on, or the page closes; what was
  ordered finishes where it runs.

## Amendment, 2026-11-22: a deletion the owner kept is never applied

On *Deleted on the old system*, `keep` and `apply` are the two answers to one question, and
nothing on the deletion path read the first. `applyDeletion` and `evaluateApplyDeletion` never
looked at `deletion_acknowledged_at`, and the ledger's conditional UPDATE did not either, so a
press on a row somebody had kept removed the copy, and the write closed the row again as
applied: it then said *deleted on the new system too*, and nothing was left of the keep. The
page offers no button on a kept row. What reached one was a page read before the keep (another
tab, another person), a call to the API, and on managed a removal still waiting for its job
while somebody kept the copy. It was found in the review of workplan 0164 T3, the press for all
rows, where a keep pressed in another tab during a run was removed when the run reached it; it
held for a single press as well, so it is fixed on its own. It is the correction ADR-0030 made
for a move on 2026-08-15 (*`keep` was enforced by a button*), made for a deletion.

- **Core refuses it, in both functions, at the same point.** After `already_applied`, because a
  removal's own write sets `deletion_acknowledged_at` beside `deletion_applied_at` and a second
  press on a removed row must still say it is removed; after the phase, as `already_kept` comes
  after it for a move (a kept row past its cutover says `after_cutover`); before the evidence
  gate and the removal, so nothing is sent to the target. The code is `already_kept`, already in
  the closed set, with its own reason. The managed job asks `applyDeletion` again at the removal,
  so a keep recorded while the job waited wins there too, and the receipt says `refused
  already_kept`.
- **A keep that lands while a removal is already under way cannot stop it.** The copy is removed
  before the row is recorded, so such a keep is too late for that removal, and the ledger records
  the removal as what it was: tombstoned and applied. `PgLedger.applyDeletion` (and `MemoryLedger`)
  writes `deletion_acknowledged_at` as `COALESCE(deletion_acknowledged_at, now())`, so the keep's
  own time stays on the row.
- **Not forever, for the rows `clearAbsent` clears.** It clears the acknowledgement when an item
  with a recorded absence or deletion is seen on the old system again, so such an item that comes
  back and is deleted again is asked afresh. Known and older than this amendment: a keep given in
  the earlier-exports queue (workplan 0042 T8 (b)) is not cleared by `clearEarlierExport`, so a
  later deletion of that item arrives already kept; that queue already files it as decided and
  never offers it. Whether `clearEarlierExport` should clear it is a follow-up in workplan 0164.
- **The `after_cutover` reason says what holds.** It advised *keep* to clear the entry and said a
  rollback lets the old system decide again. A keep is final, for a deletion now as for a move
  since 2026-08-15, so the reason says a kept entry stays kept and a rollback admits the press
  again only while nobody has answered it.

No route changed: both editions answer the refusal as they answer the others (403, the code and
the reason), and the screens show the reason as served.

## Amendment, 2026-11-22, later: what a carried-out removal closes, and when a keep ends

Two follow-ups of workplan 0164 T3, both found in its reviews and recorded in the amendment above
and in the workplan's Status block.

- **A removal closes the relocation it carried out.** `applyRelocation` has always closed a
  deletion entry the same row carried, because one left open goes on counting toward the
  mass-deletion breaker "on the strength of decisions already carried out". `applyDeletion` did
  not do the same for a move. So once *Deleted on the old system* removed the old copy of a renamed
  file, by one press or by *Delete all of these here too*, its relocation stayed open on Moves,
  offering a press that could only answer `already_applied`, and counted toward
  `mass_relocation_suspected` until somebody pressed *keep*. Enough of them refused every move still
  waiting in that data type. The move is now **closed, not listed apart**. A relocation exists to
  remove that old copy, so once it is gone the move is decided. `ItemMove.decided` already reads
  `applied` for "a deletion carried out on the same row", and the pass already skips a row with
  `deletion_applied_at` as decided (`domain-sync.ts`). Moves already says *Old copy removed on the
  new system*, which is true. `PgLedger.listMoves` (and `MemoryLedger`) reads such a relocation as
  decided at the removal's time; `resolveMove` answers a keep on it with *no open move*. It is
  read, not written by `applyDeletion`, for two reasons. `listDeletions` tells a relocation's
  removal from a deletion's by the move's time equal to the removal's, so a write in the same
  statement would call the deletion a move there. And rows removed before this change close the
  same way, with no migration. The breaker's meaning holds for every other case: a relocation
  whose old copy is still there (its deletion open, reported or kept) still counts. A move that
  kept its key (mail, calendar) is not changed: its old copy is its only copy, which is 0159 §6
  item 6's follow-up. Guards: `packages/core/src/apply-relocation.unit.test.ts` (gate 6),
  `a-row-that-says-what-was-decided` (core, PGlite and Postgres).
- **A keep given to an earlier export ends when its name is current again.** A keep pressed in
  the earlier-exports queue (workplan 0042 T8 (b)) answered *leave this earlier export on the new
  system*. When the format is switched back, `clearEarlierExport` makes the copy the current one
  again, an earlier export of nothing, so that question is gone. It kept the keep, and a later
  deletion of the document arrived already decided and was never offered. That was the opposite
  of `clearAbsent`'s rule for an item seen again: "there is no longer anything to have agreed to,
  and a stale acknowledgement would silently suppress the report the next time". So
  `clearEarlierExport` now clears it too, only on a row that is an earlier export. The pass
  calls it where it first meets the item listed under that name again, before any write. A
  document edited while its copy was an earlier export is rewritten on that pass (`recordUpdate`,
  or `recordFailure` if the export fails), and those writes take the mark off by themselves, so
  the call after the loop found nothing to clear and the keep stayed (found in the review of this
  change). `recordUpdate` and `recordFailure` are not changed: the pass reaches them only through
  that branch, so the keep keeps one write that clears it. A later deletion is offered afresh and
  goes through every gate. Nothing is removed by this change. Guards:
  `packages/core/src/a-name-the-document-outgrew.unit.test.ts` (unedited and edited, through
  `runFileSync`), `packages/ledger/src/a-deletion-the-owner-kept` (PGlite and Postgres).

## Amendment, 2026-11-25: deleting by hand needs no switch

Workplan 0173. The owner, 2026-11-25: *"i want the manual delete Activation removed and manual
delete default active through the Delete-page. I want this because one always already has to press
each item or bulk twice, so one is away of what one is doing."* Offered the choice between
removing the switch and keeping it as a way to turn deleting by hand off, the owner chose to
remove it: *"Manual deleting in by default. I don't think I makes sense then to keep the feature
for turning it off. Alpha 21 is ok."*

**Gate 1 is removed**, from core and from both editions, in alpha.21. The Decision's *"A
destructive capability must be turned on, never turned off"* no longer holds for deleting by
hand. The switch never checked which item may go: what makes a removal safe is gates 2 to 7, the
refusals after cutover and after a keep, and a person's own press, each confirmed. The gates keep
their numbers 2 to 7, so every reference to "gate 6" and the rest stays true.

- **Core.** `ApplyDeletionDeps.allowApplyDeletions` and the refusal `not_enabled` are gone from
  `evaluateApplyDeletion`, `applyDeletion`, `evaluateApplyRelocation`, `applyRelocation` and the
  unattended pass. `not_enabled` leaves `ApplyRefusal`, `APPLY_REFUSAL_CODES` and
  `RUN_STOPPING_REFUSALS`: a server from before alpha.21 that still answers it is shown in its own
  words, and stops nothing.
- **Managed.** No route or job reads `mailbox_mapping.allow_apply_deletions`. The column stays in
  the schema, unread, with its old default, and a later release drops it (read against the
  migration-lock report, workplan 0165); no data is changed in alpha.21. `GET .../apply-deletions`
  answers `autoApplyRelocations` and `source` only, and the owner-only `PATCH` takes
  `autoApplyRelocations` only and refuses a body that still sends `allowApplyDeletions`, by name.
- **The appliance.** The mapping file's `allowApplyDeletions` is still parsed as a boolean, so a
  file that has it loads; nothing reads it but one warning at start for a mapping whose file says
  `false` (`ignoredDeleteSwitchWarning`). The key can be removed from the file.
- **The page.** The *Deletions* page no longer opens with *Turn on deleting by hand*. What the
  warning in front of that switch said (positive evidence only, our own copies only, mail not
  checked for edits) is shown above the rows that offer a delete. The single *Delete it here too*
  ignores the second click of a double click and any click within 800 ms of arming, as *Delete N*
  does since 2026-11-21, because the two presses now carry the consent alone.
- **What is accepted with it** (workplan 0173 §3, §10): an admin can delete by hand without the
  owner's say; nobody can turn deleting by hand off for a migration; an appliance file's `false`
  stops counting; and at the API, which asks no confirmation, one call is one removal.
- **Unchanged:** `autoApplyRelocations` stays off by default and owner only. It no longer extends
  this switch; it is its own (ADR-0031, amended the same day).

The Consequences' *"`apply` changes nothing about that for any mapping that has not explicitly
opted in"* reads, from this amendment, *"`apply` changes nothing about that until a person presses
a delete and confirms it"*.

## Amendment, 2026-12-24: a removal our own database did not write down

Remove-then-record leaves a moment in which the copy is gone and our row still says that it is there.
This ADR called that loud and correctable by hand. What a person read at that moment was not what had
happened. Our database's error came out as it was, so the page, the receipt and the log said that
removing had gone wrong. The next try ended it where a target answers *deleted* for a copy that is not
there, as the DAV writers and Cirrux do. On a mail server it was answered *"nothing has been changed"*,
because a message that is not in its folder may have been moved by its owner, and over JMAP a contact,
a file or a mail on an account without a bin was answered with an error.

- **The record is tried again,** for some ten seconds, which a restart of the database or a lost
  connection fits in. The removal is not sent a second time for it.
- **Past that, what is said is what happened:** `removed_record_pending`, the copy is gone and that is
  not written down yet. On managed the receipt stays under way while the queue has tries left, and the
  next one ends it. On its last try, and on the appliance at once, the answer says that pressing once
  more only writes it down.
- **A copy that is gone counts as removed only by our own hand.** The writer is told so (`goneCounts`)
  when an earlier try of the same decision sent the removal. Managed keeps that on the press's receipt
  right before the removal is sent, and removes nothing when it cannot; the appliance keeps it in its
  process, so a restart forgets it. A mail that its owner filed elsewhere is refused as before. A
  move's old copy counts always, because the target has just been asked whether it holds the new one.
- **Every gate is met again** by that next try or press, and nothing is removed that nobody approved.
- **Nothing more goes while that lasts:** `removed_record_pending` stops *Delete all of these here
  too*, and the unattended moves of ADR-0031.

What is left: a gate that says no between the two tries, a keep pressed in those seconds for one, is
said as that gate says it, though the copy is gone. Verification reports the item as missing on the
target, as before.

## Amendment, 2027-01-01: another file under the name of a removed one

*A reappearance is never re-copied* was written for the item that was removed: an owner may have had it
erased, and nothing may bring it back by itself. But a file is known by its path, and a path outlives its
file. Somebody throws *report.pdf* away, has its copy removed here, and makes a new *report.pdf* in the same folder a
month later. That one was never copied, and the only word of it was a line in the operator's log. Asked
*"Shall I build that for alpha.61: a new file under the name of a removed one is copied again?"*, the
owner said *"Yes"*.

- **Another file is a new file.** It is copied as any other is, and has a row of its own. The row of the one that was removed
  steps aside, under a key that its number is part of, so what was removed, and when, stays on record.
- **The file that was removed stays away when it comes back under that name**, also when it is worked on after that, whatever
  file has had the name since, and also where it had been told as moved as well, to a copy that somebody made of it. A file that
  only moved has its own copy where it went, by its number. Whichever press took the old one, it is copied again when it goes back.
- **A copy that its owner threw away by hand, in the new account, is no other case** (0058 T30, 2027-01-02): that was done to the
  file, and another one under its name is copied. The very same file is not made again there.
- **Only where the provider gives each file a number that no other one gets**: Dropbox, OneDrive, Google Drive and Box. Elsewhere, as
  at a Nextcloud, there is only its path. Nobody can tell a new file there from the one that was put back and worked on, so the
  name stays closed.
- Left as it was: under another name a removed file is copied when it comes back, as any file with a new name is, and after the
  switch it is not (0058 T22). A Google Drive that holds two files of one name has our reader give the later one another name.
- Nothing changes for mail, calendars, tasks and contacts: their keys belong to the item, and no other one gets them.

## Amendment, 2026-12-31: a copy that two old accounts share

Gate 4 asks whether the copy is one that this migration wrote. That is one half of whose it is. Somebody can
bring two old accounts to one new one, and some mails lie in both: they were sent to both addresses, or the
one account forwards to the other by itself. So does an appointment that both were invited to. The first
migration copies it. The second finds it there and makes none (`adopted`), so there is one copy for both.
Thrown away in the first old account, it was offered there, every gate said yes, and the press removed it.
The second old account still had the mail. The new one had it no more, and no later pass would bring it.

- **Such a copy stays while the other old account has the item** (`another_migrations_too`), for a deletion
  and for the old copy of a file that moved, by hand and unattended. It goes when that one has said that the
  item is gone there too, unless its owner chose to keep the copy there.
- **The same old account in two migrations is one account.** What is gone there is gone for both.
- **A migration that is past its switch counts.** What it brought is in use there.
- **It is that item's answer**, and a run over many goes on with the next one.

What is left: when the other migration was taken away with its records, nothing here knows of it any more.
And a copy that the second migration found there stays on its own list with an answer it cannot give: for
that one it *was there before*, as it said until now.

## Amendment, 2027-01-02: starting over

The owner, 2027-01-02: *"One might then like to empty the target of only what one migrated there using Ownpace."* And of the
plan for it, with its five answers as advised: *"ok, also i take your advice you gave for the questions."* (workplan 0190, §1).

Until now `apply` was the one way in which the product removed anything, each time for one item that the old account said was
gone. This is another: **everything that one migration wrote, of the kinds its owner chose**, because its owner wants to begin
again. So the evidence is turned round. `apply` removes a copy because the old account does NOT have the item any more. Starting
over removes it only while the old account still HAS it. That is what makes it admissible: each thing that goes is a copy of
something that is there, and can be copied again.

- **An owner's press, and a number.** On managed the owner of the organisation, on the appliance its operator. Nothing goes before
  they confirmed how many. The count and the removal are one function with a switch, so they cannot drift apart. What was counted
  as staying stays, also where it would go by the time of the removal.
- **Never after a switch.** Once any data type has switched over, there is no button, and an order that stands has ended. Undoing the
  switch does not bring it back.
- **Gate 3, turned round.** Whether an item is still in the old account is known from a listing of its collection that came to its
  end, made in the run that removes. What lies in a collection that could not be read stays. So does what nobody can tell.
- **Gates 2, 4, 5 and the guests (ADR-0043) as they are.** Only `copied` and `updated`, never what another migration holds too, only in
  the version on its row, and with no version nothing goes. Mail has no version over JMAP, and goes where it was read or moved.
- **Gate 6, over the old account.** Where more than a fifth of what we copied of a kind, of twenty at least, is not there any more and
  nobody chose to keep it, nothing goes of any kind. It is as likely to be a listing that went wrong. Measured against all that was copied,
  with what this order took out already.
- **The old account is asked once more after the first copy of each kind.** Its name can lead to the new account by now, and then every copy that goes
  is the last one. Where that item is gone there as well, the two are one, and the order ends.
- **A thing goes only as what it was.** A copy of a draft while it is one, for a mail program can have sent it. A folder while it is the one that was written
  down, and not another under its path or its number. A file while no other row's copy can be the same one on a disk (ADR-0030 §4).
- **Written down before and after.** Before each removal, which one it is. After it the row goes and the count goes up, in one
  transaction. A removal that could not be written down ends the run.
- **What went is forgotten, and not tombstoned.** A tombstone means that it never comes back, and here it has to. The tombstones of
  `apply` stay, for they can be something that somebody had to have erased.
- **Folders, calendars, address books and lists** go as well, if this migration made them and wrote that down then, or if its owner says
  of an empty one that it may. The deepest first, and only while empty: the server is asked right before, and the removal is held to that
  where the protocol can. Never a removal that takes along what lies in it.
- **Nothing else runs beside it.** While an order stands no pass of the migration copies. It is carried out in the place of a pass,
  in both editions. And while its copies go, no other migration copies into the same new account.
- **Anybody in the organisation may stop it.** To order it and to confirm it is the owner's.

## Amendment log

- **2027-01-02** — Starting over: an owner has everything that one migration wrote removed from the new account, before any switch, as
  far as the old account still has it (workplan 0190). Record: *Amendment, 2027-01-02: starting over*.
- **2027-01-01** — Another file under the name of one that was removed here is a new file, and is copied, where the
  provider numbers its files. The one that was removed still is not, when it comes back (the owner's *"Yes"*; workplan 0058 T26).
  Record: *Amendment, 2027-01-01: another file under the name of a removed one*.

- **2026-12-31** — A copy that another migration, of another old account, counts on as well is not removed
  while that account has the item: `another_migrations_too`, gate 4's other half (workplan 0092 T24).
  Record: *Amendment, 2026-12-31: a copy that two old accounts share*.

- **2026-12-24** — A removal our own database did not write down is tried again, said as what it is
  (`removed_record_pending`) and ended by the next try or press; a copy that is gone counts as
  removed only when an earlier try sent the removal. Record: *Amendment, 2026-12-24: a removal our
  own database did not write down*.

- **2026-11-25** — Deleting by hand needs no switch: gate 1 (`allowApplyDeletions`, refused as
  `not_enabled`) is removed from core and both editions, with no way to turn it off; the managed
  column stays unread until a later release drops it; an appliance file's `false` is parsed and
  warned about once; the single press ignores a double click (workplan 0173, alpha.21). Record:
  *Amendment, 2026-11-25: deleting by hand needs no switch*.

- **2026-11-22, later** — A removal closes the relocation it carried out, so it leaves Moves'
  open rows and `mass_relocation_suspected`'s count; a keep given to an earlier export ends when
  its name is current again (workplan 0164, T3's two follow-ups). Record: *Amendment, 2026-11-22,
  later: what a carried-out removal closes, and when a keep ends*.

- **2026-11-22** — A deletion the owner kept is never applied: `already_kept` in
  `evaluateApplyDeletion` and `applyDeletion`, and the `after_cutover` reason no longer says a
  rollback re-opens a kept entry. The change follows the review finding on workplan 0164 T3.
  Record: *Amendment, 2026-11-22: a deletion the owner kept is never applied*.

- **2026-11-21** — Per item reads as each item decided by itself: one owner action may apply many,
  each through all seven gates, after one confirmation over a frozen set, the next only once one
  has answered; a breaker refusal, `not_enabled`, `removed_not_recorded`, evidence withdrawn
  during the run, or a press that did not answer or started nothing stops the run (workplan 0164
  T0 (b), T3). The confirmation counts the rows found in the source's bin apart; one confirmation
  removes at most a fifth of a data type of 20 placed items or more, removed and adopted ones
  counted, and every listed item of a smaller one. Record: *Amendment, 2026-11-21: per item reads
  as each item decided by itself*.

- **2026-10-05** — After cutover nothing is applied, by hand either: `after_cutover`, and no Apply
  offered (the owner's "Refuse after cutover (Recommended)"). Record: *Amendment, 2026-10-05: after
  cutover nothing is applied, by hand either*.

- **2026-09-27** — The server checks the version on removal and rewrite, and without a recorded
  version nothing is removed (workplan 0149 T3). Record: *Amendment, 2026-09-27: the server checks
  the version, and without one nothing is removed*.
- **2026-10-03** — Operative rules cut to the [ADR-0051](./0051-an-adr-reads-as-it-stands.md) budget; nothing was
  decided. Their earlier wording, with the reasons and examples the budget left out, is in the
  record: [history/0024-explicit-owner-deletion-apply.md](./history/0024-explicit-owner-deletion-apply.md).
