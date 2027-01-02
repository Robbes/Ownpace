# ADR-0030: A correlated relocation is positive evidence, and may be applied

- **Status:** Accepted 2026-08-15 (owner) and built the same day; amended eight times and corrected once (latest 2027-01-02); consolidated 2026-10-03 (ADR-0051); one line amended 2026-11-25 (ADR-0024's gate 1 removed)
- **Date:** 2026-08-15; consolidated 2026-10-03
- **Deciders:** owner
- **Relates to:** [ADR-0024](./0024-explicit-owner-deletion-apply.md) (`apply` and its gates, six since 2026-11-25), [ADR-0031](./0031-auto-apply-relocations.md) (unattended apply), [ADR-0005](./0005-idempotency-ledger-nondestructive.md), [ADR-0020](./0020-ledger-rebuildable-cache-recovery.md); arch doc §11.1; workplans [0042](../workplans/0042-google-drive-source.md) T2 and T10, [0150](../workplans/0150-dropbox-native-formats-and-the-downloads-that-will-not-hand-themselves-over.md) D8
- **History:** the record as it read before consolidation, word for word — [history/0030-relocation-is-positive-evidence.md](./history/0030-relocation-is-positive-evidence.md)

## Operative rules

<!-- What holds NOW, within the ADR-0051 budget that scripts/adr-operative.mjs enforces.
     Amend in place when a later decision changes it, then regenerate OPERATIVE.md:
     node scripts/adr-operative.mjs --write -->

- A **relocation** (a disappeared item paired with the copy of the same file under its new key) is **positive evidence**: `apply` may remove the **old** copy. Recorded by key (`movedToNaturalKeyHash`), so a move and a rename are one event, never a phantom deletion; the old copy is copied again if its key returns (`relocated-away`; `move-detection.unit.test.ts`).
- **ADR-0024's gates stand**, with no switch in front of them since 2026-11-25 (ADR-0024); gate 3 admits the relocation through `relocationCheck`: the arrival is **ours** (`copied`/`updated`, never `adopted`), holds the **same `contentHash`** under another key and in another target object, and **no third item shares the hash**; else `relocation_unconfirmed` (`apply-relocation.unit.test.ts`).
- **The target is asked** last how the arrival stands (`standsAs`): gone, or **changed since we wrote it**, refuses, as does one that cannot be asked (`target_cannot_confirm`). An error is not absence.
- **Gate 6 has two halves** on one threshold and floor: pending deletions, and open relocations (`mass_relocation_suspected`). **Gate 7's** `UPDATE` re-checks the arrival and `keep` in the same statement; `keep` and `apply` exclude each other (`already_kept`). Held by `apply-relocation.unit.test.ts` and `ledger.integration.test.ts`.
- **Paired by the file's own number** where its provider gives one (Dropbox, OneDrive, Google Drive, Box; `refStaysWithFile`), whenever the new copy was made; else by **content hash**, with an arrival of the same pass. Where equal bytes are no proof: `moved_by_identity`, whose `apply` asks for that number (`source_ref`) instead (owner, 2026-09-23 and 2027-01-01; `a-dropbox-file-that-only-moved`).
- **One press for all** (owner, 2027-01-02): an order that passes carry out, past gate 6's relocation half, for **one file beyond doubt**: both copies ours, one `source_ref` and `contentHash` (`areOneFile`; `all-old-copies-with-one-press`).
- Both editions serve manual apply: the appliance answers once the old copy is gone; the managed edition queues `run-apply-relocation` and answers on a `relocation` receipt. Unattended apply is ADR-0031's and leaves identity pairs for a person (`paired_by_identity`). Held by `apply-routes.integration.test.ts`.

## Context

**A file moved or renamed on a path-keyed source left a copy on the target that this product
would not remove, and gave the owner no way to remove it** (verified in
`move-detection.unit.test.ts`). The file domain keys items by normalized path (§10), so every
reorganisation changes the natural key:

| what the owner did | what the pass reported | what the owner could do |
|---|---|---|
| moved `a/report.pdf` → `b/report.pdf` | a **move**, correlated by content hash | `keep`. Nothing else existed. |
| renamed `a/report.pdf` → `a/summary.pdf` | nothing; after `DELETION_CONFIRMATIONS` clean passes, an **inferred deletion** | `keep`, or `apply`, which refuses: ADR-0024 gate 3 bars `inferred` evidence |

Either way the target kept both copies. The rename was missed because correlation required a
**different collection**; relaxing only that renders "moved from `a` to `a`", since
`movedToCollection` cannot say the NAME changed. The owner's requirement for the first Google
Drive customer is a target nobody works in that follows the source, **including moves**.

An exported document has no bytes of its own. Two Office or OpenDocument exports of an unchanged
Google document are not byte-identical (measured, workplan 0042 T3), so a renamed one was never
paired: two clean passes later it was reported **deleted in Google** while both copies stayed
(0042 T10). Nothing promises that two exports of a Dropbox Paper doc match either.

## Decision

A **relocation**, an item gone from one natural key and paired with an arrival under another, is
**positive evidence**, and `apply` may remove the target's **old** copy. That is categorically
safer than applying a deletion, which destroys the last copy under this product's control: the
old copy is redundant **once the new one is confirmed on the target, at the moment of acting**.
Detection may be optimistic, because it only reports. The gates in front of a removal may not.

### 1. Recorded by key, and paired by bytes where nothing better is known

- **Recorded by natural key** (`item.moved_to_natural_key_hash`, migration 0009;
  `ItemMove.toNaturalKeyHash`), so a cross-folder move and a rename in place are one event. A
  move that keeps its key (every mail, calendar and contacts move) is not a relocation: it is
  reported, `keep` is its only answer, and `apply` refuses it (`not_relocated`).
- **`detectPathKeyedMoves` pairs a disappeared row with an arrival created in the same pass with
  the same `contentHash`, in any collection.** An adopted or rewritten item is never an arrival,
  and one arrival explains one disappearance. A row with no hash is never paired by bytes, a row whose
  copy was removed takes no part, and a recorded move is remembered, not paired again.
- **A relocated row is not counted absent**: one relocation is reported, on the pass it happened.

### 2. Paired by the number that the provider gave the file

**Every file of a provider that gives it a number of its own** (Dropbox, OneDrive, Google Drive, Box;
`FileSource.refStaysWithFile`). It keeps that under another name, in another folder and with other bytes, and no other
file ever gets it. The row holds it as `source_ref`: that of the file which lies at its name now. Another file can take that
place. Where it holds the same nothing is written over, and the row takes its number all the same, at the end of the pass. Not while
the file before it is somewhere without a copy of its own, or can be: then this is the only one that it has. Where it holds something
else the row takes the number with the bytes, and not before: until then the copy is of the file that was there.

- **The number pairs first.** A disappeared row goes to the copy that this migration made of the same file under the name
  that is listed now, in whatever pass that was made. So a file that moved and changed is one that moved, and of two files with
  one photo each old copy goes to its own new one.
- **It corrects what was paired before**: a pair with a twin, a name that the file has left again, and a deletion that was
  concluded while the file is there. What its owner answered stands, whichever list it stood on.
- **Only a copy that is as new as the file pairs.** A file that was worked on elsewhere and put back has the copy at its first name
  that it had before it went. Until that is written over, the newer one is not offered.
- **Under another name without a copy of ours** (it could not be written yet, or its owner has a file of their own there) it pairs
  nothing, and is not counted absent either: it is there. Nor is a file counted so by a pass that stopped before it had listed every
  folder, for the next one goes on from there. A folder that refuses on every pass holds nothing up.
- **A number that is nowhere any more ends its pair**, unless the new place still holds the same bytes: the file moved, and was
  thrown away since. Its old copy is told as deleted then, by the word that the old account gave of its new one: Google and OneDrive
  name the last place of a file alone.
- **A file that is put back takes that word back**, under whatever name it comes: each claim that it is gone goes, whoever made it.
- **A tombstone of Dropbox says that a name is gone, and not its file.** So it counts once the pass before has missed the file too
  (`TrashListing.ofNames`). One that moves while a pass runs, into a folder that was listed by then, is nowhere in that pass.
- **Bytes stay the proof of a pair that they can prove**: where both copies hold the same ones and no third item does, it is
  recorded as a bytes pair, as before. Otherwise `moved_by_identity` is.
- An arrival whose number says which file it is explains no other disappearance. Only a file whose number is nowhere any more is
  still paired by its bytes: thrown away, and put back from a copy.

**And a document that a provider exports.** A Google document (a Doc, Sheet, Slides deck or Drawing, copied as a Drive export) carries its
**Drive file id** as `FileItem.sourceIdentity`; a Dropbox Paper doc, copied as a Markdown or HTML
export, carries its **Dropbox id**. A rename changes neither.

- **The id pairs first.** A disappeared row whose `source_ref` is an id this pass lists under
  another name, with a copy recorded on the target, is paired with that name. It asks what is
  listed now, so a rename the pass did not see (already reported as deleted, or whose new name
  failed its first copy) is paired too, and the old name's absence is cleared with any deletion
  reported from it. A name with no copy pairs nothing yet. Not consumed: an id names one
  document, and every old name it left is an old copy of it.
- **A bytes pair where the bytes repeat** (PDF and SVG exports do); otherwise the move is
  recorded with `moved_by_identity` (migration 0058).
- Such an arrival stays out of the bytes index, so one export's bytes never pair it with another
  file. An earlier export of the same document (a format switch, 0042 T8 (b)) is never paired.

### 3. The gates, in the order `applyRelocation` runs them

`applyRelocation` sits beside `applyDeletion` in `apply-deletion.ts`, one destructive path to read.

- **Gate 1, opt-in:** `allowApplyDeletions`. One capability, one switch: a second would refuse
  the safer operation to an owner who opted into the more dangerous one.
- **Gate 2, capability:** `TargetRemover`.
- **Gate 3, the relocation in place of deletion evidence** (`relocationCheck`). A kept move is
  refused (`already_kept`: the copy is there on purpose; `already_applied` says it is gone), and
  a row with no relocation is `not_relocated`. Otherwise it is `relocation_unconfirmed` unless the
  arrival:
  - exists under another key and is **written by us**: `copied` or `updated` exactly, never
    `adopted` (the account owner's bytes) nor `pending`, `skipped` or `deleted_source`;
  - is another object on the target (a shared `targetId` would take the survivor too);
  - for **a bytes pair**, holds the same recorded hash, and **no third item in the migration
    shares it**: a folder briefly missing from a listing can make a live file look gone and an
    unrelated arrival explain it, and all empty files share one hash; applying would then remove
    the copy of a file nobody touched;
  - for **an identity pair**, carries the same `source_ref`; an id names one document, so there
    is nothing to be ambiguous.
- **Gate 4, ownership** of the old copy: `copied`/`updated`.
- **Gate 6, the two-halves breaker**, on ADR-0024's threshold and floor (over 20% of at least 20 items):
  pending deletions (`mass_deletion_suspected`) and open relocations (`mass_relocation_suspected`).
  The other gates each read one row; only this one sees a whole corpus relocate at once, as a
  connector that changes how it normalises paths, or a misbehaving desktop sync client, would make
  it. A collection-only move is not counted.
- **The target is asked**, last (`TargetPresenceCheck.hasItem`, on the arrival), because **a
  ledger row is a claim**: remove-then-record can leave `copied` on a copy already gone.
  `WebDAVTargetWriter` sends a HEAD and `JmapFileTarget` a one-id `FileNode/get`; both throw when
  the server cannot say, since a 503 is not absence. Absent is `relocation_unconfirmed`; a target
  that cannot be asked refuses (`target_cannot_confirm`). Since 2027-01-02 the writers of files say more
  (`TargetStandsAs.standsAs`): whether the arrival is still in the version that we wrote. One that was changed
  or replaced there vouches for nothing, and is `relocation_unconfirmed` as well.
- **Gate 5, no edit since**, inside the removal (`edited_on_target`; `version_unknown` when no
  version was recorded).
- **Gate 7, the conditional `UPDATE`** (`Ledger.applyRelocation`), after the removal: the row
  holds a relocation, is unapplied, `copied`/`updated` and **not kept** (`move_acknowledged_at IS
  NULL`: the first of two answers wins), and an `EXISTS` **re-checks the arrival in the same
  statement** (another key, `copied`/`updated`, the same non-empty hash or, for an identity pair,
  `source_ref`), so a concurrent apply on the arrival cannot take both copies. It tombstones the
  row and closes any deletion entry on it. `ledger.integration.test.ts` runs it on Postgres.

### 4. Who presses it

- **Both editions serve a manual apply.** The appliance's `POST /mappings/{id}/moves/{hash}/apply`
  answers once the old copy is removed. The managed route answers the ledger-side gates on the
  request (`evaluateApplyRelocation`, held to `applyRelocation` by
  `apply-deletion-evaluate.unit.test.ts`), then queues `run-apply-relocation`, which re-runs every
  gate, asks the target, and lands the outcome on the relocation's own receipt
  (`apply_receipt.action`, migration 0010).
- The Moves screen offers the button only where `mayOfferRelocationApply` allows (an open
  relocation), and arms it before acting; the server decides.
- **One press for all of them** (workplan 0058 T31; the owner, 2027-01-02, once it was counted that this was so of every row: *"you may
  remove the old copies if you believe we made those, and such we know they are not the same file in different folders"*). It is for the
  open relocations of **one file beyond doubt** (`areOneFile`): this migration wrote both copies, they have one number in the old
  account, and one content. A file that somebody keeps in two folders has a number in each, so it is never among them.
  - **It is an order** (`packages/shared/src/old-copies.ts`), for the rows that the page showed, by their keys. Where the list is another
    one by then, it is refused (`list_changed`). It is kept with the migration, and the next passes carry it out at the end of their
    reading, also of one that was cut (`removeOldCopiesAsOrdered`, in both editions), at most a quarter of an hour in each. A pass that got
    further and had no time left is followed by the next one at once (T32, `goesOnAtOnce`), as one of a first copy is, and no other. So
    nothing of this migration runs beside it, and a page may be closed. What somebody was told has ended, by the switch for one, has: an
    undone switch does not wake it.
  - **Each goes through the gates above.** Two are asked otherwise. The half of gate 6 about relocations is not: it stands for a doubt
    whether the pairs are right, and here each pair shows that it is. The half about deletions is asked once, before the first.
  - **A few at a time** (T32), as many as a pass copies, and the next few only after an answer about each of these. **Never two that have to
    do with each other** (`apartFromEachOther`): no row and no place stands twice among them, as an old copy or as a new one. That the new
    copy is there is looked at right before its old one goes, so it must not be on its way out itself. Which ones are going is written down
    before, and the books say how many went, so that the count is right after a pass that was killed. One that gave no answer beside others
    is asked once more by itself, unless somebody stopped it since, or its time is up.
  - **The new copy has to be as we wrote it, where we wrote it** (`standsAs`: `written`, by the version on its row). Its owner can have
    worked on it, or put a file of their own in its place, and then the old copy is the only one that still holds what came over. Or they
    saw everything twice and threw the new folder away as a whole, and then the old one is what they kept. In a Nextcloud those files are
    gone, in Cirrux Drive each says that it is in the trash, and over JMAP the folders above a file have to be those of its path. That
    refuses the press for one as well. Where the target cannot say it, one of many stays.
  - **And so has the old copy.** The `DELETE` carries its version, but there are WebDAV servers that pass `If-Match` by. So the writer
    looks for itself first, for every removal of a file.
  - **And it has to be a file of its own.** On a disk that counts no capitals *photos* and *Photos* are one, and the old copy is the new one.
    So where the two names can be one file, a WebDAV server is asked for it under a name that nobody gives one (`keepsNamesApart`), once
    for a folder. Where something answers to that, or it is not to be told, the old copy stays. A dot or a space at the end of a name is
    not asked about: a pair that differs in that alone stays where both have one version, or none that is told. No other pair is asked
    about, for such a server can have the odd name in its list from then on.
  - **And no other file's** (T32). *Photos* became *Archive*, and a new folder *photos* has files of the same names: on such a disk the old copy
    is that one's copy by now, and its only one. Or the other file landed beside the new copy, and then what came over is in the old one
    alone. So the same question is put to each folder where any other row has a copy whose name differs from one of these two in capitals.
    Where it differs in an accent or in a dot at the end, or where another row names this very copy, the old one stays. For one press and
    for all, and unattended.
  - **Never the one that stands where the file is now.** Once a switch was undone a copy can stand under another name than its row's, and
    then the old one of the two can be the one in the right place. And where the file went on to a name under which something stood that
    is no copy of ours, the new copy is not where the file is, and the pair is not beyond doubt (`listMoves`).
  - **What is refused stays**, counted by its code, with its own press. An answer that is about all of them ends the order: the
    switch, a list of deletions that looks wrong, a removal that could not be written down, and five in a row about which the new
    account says nothing. *Stop* ends it between two.
  - Folders that are left empty stay: nothing says which of them this migration made.
- **Unattended apply is [ADR-0031](./0031-auto-apply-relocations.md)'s**, where a mapping opts in,
  behind four more gates. It leaves an identity pair for a person (`paired_by_identity`): its
  argument is that the bytes are the proof when nobody is looking.

## Consequences

- **The target can converge** without the owner leaving this product. `apply` is still the only
  destructive path; what may enter it widens, on a specific, checkable argument.
- **A deliberate large reorganisation trips the breaker**, as dragging one large folder does. Where the old
  account gives a file a number, one press takes all of them (§4). Else the refusal says what to do: close the
  entries with `keep`, which clears the count, and tidy the old copies in the target system. It is ADR-0024's trade for a mass deletion: at that share this
  code cannot tell a reorganisation from an accident.
- **`keep` is final here** for the move it answered; a later move to another folder or key is a
  new question. Nothing in this product re-opens a carried-out decision, so an owner who changes
  their mind acts in the target system.
- **A duplicate may be reported as a relocation.** Copying a file and deleting the original in
  one pass looks like a rename, with the same outcome. The report must not claim to know which
  happened.
- **One item can sit in both queues**, at a provider without numbers. If an arrival is missed once (a listing not fully
  enumerated), the old row can bank an absence before it is paired by bytes. Left so: the
  deletion is `inferred` and refuses, the relocation is gated, and the worst case is one question
  asked twice. An identity pair clears that absence (§2); an applied relocation closes the
  deletion entry (gate 7).
- **A relocation's tombstone is not an erasure.** If the source lists the old key again,
  `classifyKnownItem` returns `relocated-away` and the item is copied again, on a row that says
  nothing any more of the one that moved (0058 T17); a deletion's
  tombstone never is (`move-detection.unit.test.ts`).
- **A name that is the same one to the new account is no relocation** (0058 T19, 2026-12-31).
  Cirrux Drive counts no capitals, so *photos* and *Photos* have one copy between them. Its row
  goes on under the new key (`Ledger.renameItem`), the one place where a row's key changes.
  Where the old account has both, the second is refused (`two-names-in-one.unit.test.ts`).
- **The schema changes are additive** (migrations 0009, 0010 and 0058); existing rows read as
  before.

## Alternatives considered

- **Leave it as it is.** Defensible while every source was DAV; indefensible for Drive, and a
  rename ended as a reported deletion of a file that still exists, which is worse than silence.
- **Relax the collection filter only (the "one-liner").** It records `movedToCollection = a` for a
  file still in `a` and renders "moved from a to a": no convergence, and a queue entry that reads
  as a bug.
- **Report relocations as `reported` deletions.** It reuses `apply` untouched and is a lie:
  nothing reported anything, and gate 3 stops being readable once that class stops meaning "the
  source told us".
- **Key files by an opaque source id.** Moves and renames would become invisible. Rejected under
  ADR-0020 and in workplan 0042 T2: a content hash is recoverable from the target, a Drive
  `fileId` never is. The number in §2 only pairs; the key stays the path.
- **Have the sync loop move the target copy.** Most writers have no move or rename (a JMAP
  `Email/set` move is not a file rename; plain DAV servers vary on `MOVE`), and the loop would
  become destructive, which hard rule 2 forbids.
- **Trust the pairing, and the ledger.** This ADR first held that safety "does not depend on
  telling a rename from a copy", and took the arrival's row as proof of its bytes. The first
  holds only for a right pairing, so an ambiguous one is refused; the second is a claim, so the
  target is asked (owner, 2026-08-15).
- **Count collection-only moves in the relocation breaker.** They cannot be applied, and counting
  them would let a mail reorganisation refuse a file rename.
- **Clear the absence run whenever a relocation is recorded.** `clearAbsent` also wipes
  `deletionReportedAt`/`deletionTrashedAt`, by design for "the item is back", and silently
  discarding a source's own deletion report is a bigger change to the destructive path than the
  duplicate entry it tidies. An identity pair does clear it: its id is listed under the new name.
- **One receipt per item for both destructive actions.** One item can be in both queues (renamed,
  then the new name deleted), and a poller must be answered about the question it asked; a second
  press joins only a queued receipt for the same action.
- **Let unattended apply take identity pairs.** Its safety rests on the bytes being the proof
  when nobody is looking, and an identity pair has no such proof.
- **Auto-apply as part of this decision.** "The bytes are demonstrably elsewhere" makes one
  reviewed apply safe, not an unattended loop. Decided separately, with its own failure analysis,
  in ADR-0031.

## Amendment log

- **2026-08-15** — Accepted by the owner and built the same day: recorded by key, paired on the
  key, `apply` behind the arrival gate (workplan 0042 T2). Record: *Decision* and *What was
  built, 2026-08-15*.
- **2026-08-15** — The one overlap the decision creates recorded — an item can sit in both queues —
  with the alternative it rejected. Record: *Consequences* and *Alternatives considered*.
- **2026-08-15** — A same-day audit (five readers, each finding attacked) confirmed 19 defects.
  Three showed the gates weaker than this ADR's argument: the arrival gate admitted statuses that
  never wrote bytes, gate 7 could not see the arrival, and an ambiguous pairing was accepted.
  Also fixed: a relocation to its own key, an arrival sharing the old copy's `targetId`, a
  tombstoned row competing for arrivals, and a deletion entry left open on a tombstoned row.
  Record: *Amendment, 2026-08-15 (same day): the gates were weaker than this document said*.
- **2026-08-15** — The owner's answer: the target is asked before anything is removed, and a
  target that cannot be asked refuses. Record: *The owner's answer, 2026-08-15: ask the target*.
- **2026-08-15** — Gate 6 gained its relocation half. Record: *The gate that saw only one item at
  a time, 2026-08-15*.
- **2026-08-15** — `keep` enforced by the server (`already_kept`, and in gate 7's statement),
  where only a button had held it; the statement first run against Postgres. Record: *`keep` was
  enforced by a button, 2026-08-15*.
- **2026-08-15** — A fourth audit's one verified claim (no test kills the
  `moved_to_natural_key_hash IS NOT NULL` clause) was refuted as an equivalent mutant; the clause
  is commented as known-redundant. No change to the decision. Record: *The fourth audit,
  2026-08-15: one claim, refuted*.
- **2026-08-16** — Built: the managed route, `run-apply-relocation`, the receipt's `action`
  (migration 0010), and apply on the Moves screen in both editions (workplan 0042 T2). Record:
  the "Built, 2026-08-16" note under *What was built, 2026-08-15*.
- **2026-08-19** — `## Operative rules` added in the ADR-0038 backfill; the decision did not
  change.
- **2026-09-23** — Correction: the operative rule added on 2026-08-19 (ADR-0038) said manual
  relocation apply was appliance-only; both editions have served it since 2026-08-16. Record:
  the last bullet of the history file's *Operative rules*.
- **2026-09-23** — The owner: *"Yes, pair renamed Google documents by their Drive id"* and *"Yes,
  Apply may remove the old copy of a renamed Google filetype/document."* Unattended apply leaves
  such pairs for a person (workplan 0042 T10, migration 0058). Record: *Amendment, 2026-09-23: a
  renamed Google document is paired by its Drive id*.
- **2026-09-28** — A Dropbox Paper doc, now copied as an export, is paired by its Dropbox id the
  same way (the owner's 0150 D8; T3 and T4). Record: *2026-09-28: a Dropbox Paper doc is paired by
  its Dropbox id (workplan 0150 D8)*.
- **2026-10-03** — Consolidated in place (ADR-0051). Two reasons were restated to match the code
  — the breaker's, and the harm an ambiguous pairing does: the record said an applied relocation
  could not be undone by restoring the source, because `classifyKnownItem` will not re-create a
  tombstone. Since 2026-08-15, an item listed again at a
  relocation's old key is copied again (`relocated-away`), so the breaker rests on the pairing
  being in doubt.

- **2026-11-25** — ADR-0024 removed gate 1 (workplan 0173): a relocation applied by hand, like a
  deletion, needs no switch. *Gate 1, opt-in* in the gates above is history from that day. Record:
  ADR-0024's *Amendment, 2026-11-25: deleting by hand needs no switch*.
- **2027-01-01** — The owner had a large Dropbox with the same photos in two folders, and read that one had moved to the other.
  They asked for this: *"Moves: yes, build recognising moved and renamed files in Dropbox, OneDrive and Google Drive by the
  provider's own file number"*. §2 holds for every file of such a provider since, and not for exported documents alone. Box gives
  the same kind of number, so it goes along. Unattended apply takes what it took: unique pairs of equal bytes (workplan 0058 T25).

The full record, word for word as it read before this consolidation:
[history/0030-relocation-is-positive-evidence.md](./history/0030-relocation-is-positive-evidence.md).
