# Workplan 0117 — The conveyor belt, not the home

> **In one line:** A `continuous` lane keeping a mapping copying after cutover with deletion detectors off, a confirmed list (`Confirmed.tsx`) checking each target item by hash or fingerprint, and safety rules for draining the source with attributed tombstones.

## Status — 2026-12-31 (update this block at the end of every session)

**2026-12-31: the confirmed list finds a copy where it stands (T2; for alpha.59).** It looked for each
copy by the key of its item, and called missing what it did not find under that. Not every copy is
listed under it. A mail in two folders has a copy in each since alpha.58 (0092 T13), under one
Message-ID, and one of the two was called missing. So was the second copy of an event in two
calendars, and a file whose name a Mac had written with an accent (0058 T14). Nothing was gone, but
this is the page that somebody reads before they delete the originals. The check before the switch
knew of each. It had learned them one by one, in a function of its own.

- **One answer.** Whose copy a listed thing is stands in `packages/core/src/whose-copy-is-it.ts`, and
  the check and the read-back both ask it. A copy is its own by the id that the new account gave it,
  and only then by its name. Of two files whose names are one there, the one that could not be copied
  is missing, whatever name the other is listed by.
- **What was called missing stays so until it is read back again.** Press *Read everything back*.
- `a-copy-the-read-back-knows-where-it-stands.unit.test.ts`, on the real schema, through the read-back
  as both editions run it.
- **Asked at real servers** for every data type since the same day. The nightly run on the managed stack
  asks it of a list of tasks (0179 T10), and nothing asked it of mail, files, events or people. Now the
  tests that ask the check at a real Nextcloud and at real mailboxes read everything back as well
  (`packages/testing/src/the-confirmed-list.ts`), and the list has to miss what the check misses, and
  nothing else. And the nightly run on an appliance presses *Read everything back* right after its check
  (`selfhost-verification.e2e.test.ts`).

**2026-12-24, later: what nobody chose for is said as that (for alpha.44, merged in #2511).** For a
data type whose grace period ended while nobody chose between *End* and *Keep migrating*, *Check*,
the report and the confirmed list spoke of a next pass that changes the addresses, and no pass comes
for it. They name the choice now (0168's Status of the same day).

**2026-12-24: an answer is about the copy that was read (T2; for alpha.43, merged in #2506).** A
document that changed is copied again under its own row, and the row kept the answer about the copy
before it. So the list went on saying *Verified* about a copy nobody had read, and with nothing else
on it *Every item was re-read and matched*, on the page somebody decides on before they empty the old
account. The other way round it went on saying *Missing* or *Differs* about an item that a later pass
had put right.

- **Read:** an answer older than the copy is no answer (`isAboutAnEarlierCopy`,
  `packages/ledger/src/confirmation-store.ts`). The item reads *Not checked*, undated, on the page and
  in the download, as one copied for the first time after the read-back always did, until the next
  read-back. Dated by the copy's last write (`last_synced_at`), so a row that is only marked keeps its
  answer.
- **By one clock.** The database dated the copy, and the process that read it back dated the answer.
  With the database on a machine of its own those are two clocks, so the database dates both now.
- **Written down:** a read-back reads for hours beside the passes. An item copied again while it runs
  gets no answer from it, since the listing and the hash are of the copy before.
- *Not checked* means both now, in both languages: not read back since it was last copied, or the
  destination could not be asked.

Guards: `an-answer-a-later-word-would-have-frozen.unit.test.ts` (ledger),
`a-read-back-that-could-not-finish.unit.test.ts` (two cases through a whole read-back),
`Confirmed.unit.test.tsx`, and, on a real PostgreSQL,
`an-answer-dated-by-another-clock.integration.test.ts`. On the running stack the managed gate copies
a verified task again, finds it *Not checked*, and verified once it is read back (E2E (managed)
51557840653).

**2026-12-23: *Read everything back* finishes on a large account (T2).** Slice 7 made it one job, and
a job has an hour: at D9's ten reads a second some 36,000 items. On a larger account the job was
killed, and not tried again. Its run row said `running` from then on, the next press joined that row
whatever its age, so the button did nothing, and a press after somebody closed the row began at the
first item. What it is now, on both editions:

- **Parts.** A read-back is a chain of `confirm` runs, held together by `stats.readBack` on each row
  (`packages/shared/src/read-back.ts`: an id, when the read-back began, how many items were done
  before this part). A part takes no new item after 50 minutes, writes down what it read, asks for
  the next part, and only then closes its row. The managed edition puts that part on the queue, on
  the migration's own lane; the appliance's is the next turn of a loop.
- **What a part reads** is read off the items: those written before the read-back began whose answer
  is older than that. So no item is read twice, a part whose worker died goes on where it was, and a
  new press begins anew. An item copied after the read-back began is left for the next one: it was
  not in the listing the answers come from, and was called *missing*.
- **It always ends.** A large file still being read two minutes before the job's hour is left to the
  next part, which begins with it. One that had a part to itself and was still not read is answered
  without its bytes, *there, and not compared*. A part in which listing the destination took all the
  time asks for no other, and says so. Nothing ends a part on the appliance, so there a large file is
  waited for, however long it takes.
- **A dead row is closed.** One older than its job may take is closed as failed by the next press and
  shown as cut off by the list before that; the tick closes it sooner (0143, the same day). Two
  presses give one read-back, also while the first still waits in the queue.
- ***Cut off* is said once nothing of it is left.** Two hours after a part closed, the list called
  the read-back cut off, while its next part can wait longer than that: one part runs at a time on
  the whole stack, and an operator's hold can take hours. It asks the queue first now
  (`goesOnInTheQueue`), and goes by the rows where the queue cannot say. The appliance asks itself.
- **One next part a job, and a press that starts its own.** A job asks for its next part by a key of
  its own, so an attempt that takes over from one that was killed as it closed its row does not put a
  second one on the queue. And a press does not join a job of a read-back that is over
  (`readBackThatIsOver`): it reads nothing, and the page waited for it for up to an hour.
- **A deploy does not wait for a part that waits.** Under a hold a part puts itself back every five
  minutes, as a job for later. `deploy-live.sh` and `deploy-check.sh` counted that job as in flight,
  so live could not be deployed while any read-back was unfinished. They leave out a job that waits
  for its time; it stays in the queue, also through a move of pg-boss's own schema, and the worker
  after the deploy takes it.
- **Not counted among the passes in flight, on purpose.** A part takes one of the two places the
  worker has beside its passes. Counted, it would hold every migration for hours where one pass at a
  time may run; the runbook says what it costs, which is a tick that starts later while a cutover's
  final sync runs as well.
- ***Confirmed* says how far it is** over all the parts, and dates a read-back by its beginning.
- **It no longer holds the copying (D9).** The sync tick took an open `confirm` run for a pass, so a
  read-back of hours would have held the migration's passes for hours.

Guards: `packages/orchestration/src/a-read-back-that-could-not-finish.unit.test.ts` (24 cases over
PGlite), `apps/worker/src/jobs/a-read-back-asks-for-its-next-part.unit.test.ts`,
`apps/api/src/a-read-back-pressed-twice.unit.test.ts`, `Confirmed.unit.test.tsx`, and, on a real
PostgreSQL, `packages/scheduler/src/pg-boss/job-runner.integration.test.ts`.

**2026-12-23, the review of the same change: two rules of 0143 that were too strict (T4, T5).** Its
plan says how each works; this is what the review changed.

- **A file is too slow when it had nearly a whole pass** (0143 T4, `slow-files.ts`). It was when it
  had been copied for half an hour as the pass ended. During the mail's first copy the files begin
  near the 26th minute of every pass, so a file that needs 36 minutes was given up on after three,
  and it is in with the first pass after the mail's. What counts now is that the pass began it in its
  first quarter of an hour. Files of one folder share the connection, up to four at once, so once two
  or more of them have been noted that folder is copied one file at a time, until those are in or
  given up on. **The gap that stays:** where the other data types take more than the first quarter of
  an hour of every pass for good, a file that never fits is tried on every pass, as it was before.
- **A pass that was cut off after its mail got through does not slow the migration** (0143 T5,
  `failing-backoff.ts`). Which data types got through was written when the run closed, which a killed
  pass never does. Each writes its seconds as it ends now. The usage figures still count nothing for
  such a pass: they go by a run's end time, and it has none.

Guards: `packages/core/src/a-file-too-slow-for-one-pass.unit.test.ts`, and in `apps/worker/src/jobs`
`a-killed-pass-held-its-migration` and `a-migration-that-keeps-asking`.

**2026-11-01, records: T2 and T5 were merged in September.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-e9-records`. Both rows carried 🔨, built and not merged, while each said its
work was done. T2's slices merged as #908, #912, #914, #916, #918, #919, #920 and #921 (1 to 8,
2026-09-10/11), #935 (9, the screen, 2026-09-13) and #937 (10, the counter, 2026-09-13);
`apps/web/src/pages/Confirmed.tsx` and migration `0045_the_answer_the_target_gave.sql` are on
`main`. T5's lane half merged with #917 (2026-09-10: `site/pages/en/pricing.md`:34, `lane.*` in
`apps/web/src/i18n/strings/migrations.ts`:410) and its T2 half with #935. Both read ✅ now; T5's
D5 still defers with T3.

**2026-10-05: D4, ASKED AGAIN WHERE IT WAS ASKED ONCE — after cutover nothing is read
from the old system's bin, and nothing is concluded from it.** The owner, 2026-10-05:

> *"after cross over the bin reading and deleting on target should stop, because perhaps
> source-leavers clean up ALL after the cross over."*

That is D4 (below, 2026-09-09) said from the leaver's side, and an audit of both editions
against it found the rule held for every pass that STARTED after cutover and for none that
was already running. A pass decided `sourceIsAuthorityOnExistence` once, at its start;
`execute` neither waits for a running pass nor stops it, and during the grace period it is
told to carry on. So a managed pass of up to fifty minutes, or an appliance firing that read
the phases once and can run for days, drew its end-of-pass conclusions by the rules from
before the cutover: it resolved the removals the old system reported, read its bin, and
counted what had gone missing or moved there. A file pass halted by a declared cutover
(`no_longer_runs`) still counted absence in the folders it had finished.

**Built (fix 2 of the after-cutover findings).** The pass is handed the question again,
REQUIRED beside the answer it re-asks (`SourceAuthority.stillTheAuthority`, shared), built by
each edition from the one reader every gate asks (`readPathPhases` → `sourceStillDecides`):
the managed deps builder for every pass it builds, and the appliance's `runAllDomains` from
the reader it is now handed (`phasesNow`), which it also asks when each data type starts
rather than once per firing. `runDomainSync` asks it once, right before its conclusions; a
"no" leaves out all three producers, not run rather than filtered. A question that cannot be
answered fails the pass (hard rule 9). Guards:
`packages/core/src/a-cutover-during-a-pass.unit.test.ts` (each producer, each with its
before-cutover half; the halted file pass; mail's Trash and its scan cursor) and
`packages/orchestration/src/a-cutover-between-two-data-types.unit.test.ts`. ADR-0048's
grace-period sentence and the cutover runbook now say it.

**Built (fix 1): after cutover, unattended relocation apply removes nothing.** The one
deletion that still happened after cutover. §7b below accepted that after cutover a rename
leaves two copies, because a move is not correlated; but a move recorded BEFORE the cutover
stayed open (nothing closes open moves at cutover, and the last pass before it always leaves
its own for one more pass), and the first file pass after cutover applied it unattended,
removing the old copy on the new system as `system:auto-apply` — "the operation D4 forbids
wearing a different name", in this plan's own words of 2026-09-10. Now
`autoApplyRelocations` (core, so both editions) takes the same REQUIRED question, asks it
after the opt-in and before it reads the moves queue, and after cutover returns
`stoppedCode: 'after_cutover'` having removed nothing; both run logs say *"relocation
auto-apply not run: after cutover the old system no longer decides what exists"*. Turning
the switch on after cutover applies none of the old moves. Guards:
`packages/core/src/a-move-applied-after-cutover.unit.test.ts`, the appliance's half in
`packages/orchestration/src/a-pass-told-to-stop-on-the-appliance.unit.test.ts`, the managed
half in `apps/worker/src/jobs/a-move-applied-after-cutover.unit.test.ts`. ADR-0031 amended.

**Built (fix 3): the standalone worker reads the phases on every firing.** The dev tool
(`apps/worker/src/index.ts`, shipped, deployed by neither edition) read
`mailbox_mapping.status` once, when the process started, and assumed `active` when it could
not: a process left in scheduled mode kept its deletion detectors through a cutover, and
ignored a data type cut over on its own. Now each firing, `--once` and every cron tick, reads
`readPathPhases` itself, hands `runAllDomains` the reader, `pathRunsNow` and the stop question
the appliance hands (`stopReasonOf(stepFrom(…))`), and refuses the firing when the phases
cannot be read: a database that does not answer throws, a mapping with no row is refused by
name. Guard: the CLI case in `scripts/a-lane-one-edition-runs-and-the-other-does-not.unit.test.ts`.

**Guarded (fix 4): a mail pass that starts after cutover.** No behaviour changed; the rule
held, and nothing would have said so if it stopped. The per-producer guard calls
`runDomainSync` directly, so a mail wrapper (`runShadowPass`) that lost the answer on its
way down, a literal `true` where `reconcile.ts` passes `deps.sourceIsAuthorityOnExistence`,
left every unit test green. `packages/core/src/mail-after-cutover.unit.test.ts` runs the
leaver through the mail wrapper: a message thrown in the bin and another deleted outright
(Graph's `@removed`) after the switch. Trash is never listed, no removal is resolved, the
Deletions queue stays empty, the bin's scan cursor stays where the last pass before the
cutover left it, and the pass still copies what is new; the same leaver before the cutover
is heard, so the fixture can produce both signals. Proven to bite on main's sync code:
with that literal `true` it fails on Trash being listed. On this branch fix 2's question is a
second wall behind the first, so the same mutation is caught by the assertion that a pass
which started after cutover never asks it (and, with both pass-throughs mutated, by every
behavioural assertion). Beside it, `scripts/after-cutover-the-source-is-not-the-authority.unit.test.ts`
read `mailbox_mapping.status`'s legal values from migration 0001's CHECK, which migration
0044 replaced to add `continuous`: the one status that keeps copying after cutover was never
classified there, and `isAfterCutover` could drop it with that guard green. It now reads the
last migration that defines the CHECK.

**Corrected (fix 5): comments that said more than the code does.** No behaviour changed.
`runDomainSync`'s docblock said moves stop after cutover; only path-keyed moves do (§7b's
consequence stands). A folder move of mail, calendar, contacts or tasks is still recorded by the
loop and listed in the Moves queue after cutover, and nothing can act on it: it records no
arrival, so `relocationCheck` refuses it (`not_relocated`) and auto-apply never selects it.
(Since 2026-12-31 it is recorded and not listed: 0092 T23.)
ADR-0031's 2026-10-05 amendment now says the same. The Graph mail source's header said
`@removed` entries are skipped; they are returned by id, and the pass collects them only while
the old system decides what exists. The Google Tasks header, the bin comment in `reconcile.ts`
(the bin is mail's only deletion evidence over IMAP, not over Graph), the pass-through comments
in `reconcile.ts` and `dav-sync.ts`, `SourceAuthority`'s docblock and `build-deps.ts` now name
each data type's own phase (`readPathPhases`) instead of the migration's status, and no longer
claim that every data type of a firing shares one reading.

**Built (fix 6): after cutover, an apply pressed by hand removes nothing.** The owner, asked
on 2026-10-05 *"should pressing Apply on a deletion or move that was queued before cutover be
refused?"*, chose **"Refuse after cutover (Recommended)"**. After cutover no pass draws a
deletion or a move from the old system any more, but the queues keep what was recorded
before it, or by a pass still running when execute was pressed, and the Apply button on
each entry removed the copy on the new system by the rules from before: nothing in the four
functions that remove (`evaluateApplyDeletion`, `applyDeletion`, `evaluateApplyRelocation`,
`applyRelocation`, core) asked the phase, and the button showed regardless, even after
Finish. Now `ApplyDeletionDeps` carries the same REQUIRED question (`stillTheAuthority`), and
each of the four asks it, for the data type that holds the item, after the item is found and
before any evidence or relocation gate, and refuses with the stable code `after_cutover`
(403 on both editions) and a sentence that says nothing was removed and the copy stays. The
managed route asks it on the request, in the request's own transaction; the two jobs ask it
again at the removal through their deps builder's own question, so a cutover executed
between the press and the job wins; the appliance's two routes hand
`applyMappingDeletion`/`applyMappingRelocation` its reader (`phasesNow`, now a required
argument). Auto-apply, which goes through `applyRelocation`, asks it per item as well as
before the queue (fix 1's check stays). The Deletions and Moves queues of both editions now
carry `afterCutover` (`dataTypesPastCutover`, shared, from the same reading), and
`mayOfferApply`/`mayOfferRelocationApply` take it as a REQUIRED argument: no Apply button
for a data type past its cutover, and one sentence above the rows, in English and Dutch
(`queue.afterCutover`), saying why and naming the data types whose rows lost the button (none
named, no sentence). A rollback makes the old system decide again (ADR-0047) and brings the
button and the press back. Each guard below was shown red with the code reverted first
(26 failures across core, shared, orchestration, the jobs and both screens). Guards:
`packages/core/src/an-apply-pressed-after-cutover.unit.test.ts`
(the four functions in `cutover`, `continuous` and `done`, a data type cut over on its own, a
cutover between evaluate and apply, a rollback, an unanswerable question),
`packages/shared/src/a-button-offered-after-cutover.unit.test.ts`,
`packages/orchestration/src/an-apply-pressed-after-cutover-on-the-appliance.unit.test.ts`
(PGlite, the migration's own row moved), `apps/worker/src/jobs/an-apply-pressed-after-cutover.unit.test.ts`,
the Deletions and Moves screen tests, and against real Postgres
`apps/api/src/routes/migrations/apply-routes.integration.test.ts` and
`apps/selfhost/src/an-apply-pressed-after-cutover.integration.test.ts`.

**Built (fix 7): after cutover, a change at the old system overwrites nothing.** D4 kept
deletions out; 0128 D1 (a) said new and changed items are still copied after cutover, so a
leaver who blanked a contact or an event, or emptied a file, at the old system had the next
pass write that version over the copy on the new system, which for calendars and contacts
keeps no history. Asked whether that should stop, the owner chose **"Stop overwriting"**
(2026-10-05). Now `runDomainSync`, when `sourceIsAuthorityOnExistence` is false, turns
`classifyKnownItem`'s `'rewrite'` into a counted no-op before any fetch
(`DomainSyncResult.changedAfterCutover`); the ledger's source version is not advanced, so the
divergence is counted on every pass, as `changedButAdopted` is, and a rollback carries the
change over on its next pass. New items are still copied; mail, which carries no version, was
never rewritten. Both editions say it in the run log (the appliance's outcome and log line,
managed's `run-delta-sync` event). The lane's door says it in one more sentence (`lane.why`,
English and Dutch, the rest of the owner's approved wording of 2026-10-10 kept word for word).
Guard: the last describe block of
`packages/core/src/a-lane-that-runs-with-the-detector-present.unit.test.ts` (before cutover the
change IS written, so the fixture can overwrite; after it the copy, the count, the new item
still arriving, the version not advanced, a rollback carrying it over, and no fetch at all),
shown red before the change. ADR-0048, `lifecycle.ts`, the cutover and operator runbooks, and
0128's Status block now say it.

**2026-09-10, later still again: THE TWO HALVES DID NOT FIT, and finding that out
found a shipped bug.** Building slice 4 began by connecting the pass to the store, and
they would not connect — which is how both of these surfaced.

**1. The evidence never crossed the seam.** `confirmEach` yielded the derived
`ConfirmedRow`. The store records the `TargetAnswer`, deliberately (evidence, never the
word). So the answer was computed inside `confirmOne`, used to derive the row, and
dropped: there was no way to run the pass and record what it found. Two slices, built a
day apart, each correct on its own. `ConfirmedFinding` now carries `answer`, `row` and
`consulted` together.

`consulted` is the half that is easy to miss. Where `needsTargetRead` waives a status,
the answer is `NOT_CONSULTED` — a placeholder `rowFor` ignores, not something the target
said. A recorder that stored it would write *we looked and it is not there* about an item
nobody asked about.

**2. And the read side was already wrong, in a way nothing would have caught.**
`rowsFor` read every NULL answer as `unreachable`, so after a pass that completed
perfectly, all seven waived statuses still said **`unchecked`** — *we did not check*.
False twice: nothing needed checking, and the ledger already knew they were never placed.
On the one document somebody deletes their originals from, that turns a fact we hold into
an admission we do not, and pads the "could not tell" pile with rows never in doubt.

The fix is a condition rather than a different constant, because the other half stays
true: a `copied` row with no stored answer genuinely has not been looked at yet, and
`unchecked` is exactly right for it. Six mutations, all caught — including the shipped
bug restored verbatim.

**Worth keeping as a shape.** Both defects lived in the *gap between* two slices that were
each internally consistent and separately guarded. Neither guard could see them, because
neither slice was wrong. What found them was trying to use the two together.

**2026-09-11: BOTH EDITIONS SERVE THE CONFIRMATION SURFACE — and the screen is
unblocked.**

The appliance now answers all three, at its own flat URLs, from the SAME reads
managed uses:

| | managed | appliance |
|---|---|---|
| start a pass | `POST /api/migrations/:id/confirm` | `POST /confirm` |
| D10's list | `GET .../confirmed-list` | `GET /confirmed-list` |
| the full export | `GET .../confirmed-list/export` | `GET /confirmed-list/export` |

**The route-parity guard's managed-only exception is GONE**, and with it the
rule that hung on it: *no screen may offer the button*. A screen may now, because
pressing it does the same thing on either edition.

**Two more things moved into one place, and neither was optional.** Building the
appliance's half is what showed that the managed API had the whole read inline —
the keyset walk, the pass state, the CSV streaming — and the worker had the
whole pass wiring inline: the recorder, the run log, the flush in a `finally`.
Copying either into `apps/selfhost` would have been the third and fourth copies
of things this plan has just spent a day consolidating. So
`confirmed-list-read.ts` and `run-confirmation-pass.ts` are shared, both editions
call them, and what is left at each edge is HTTP and an opener.

**TWO CONTRACT CORRECTIONS, both to routes THIS PLAN shipped days ago.**

 - `ConfirmedListResponse` was a bare body. Every other per-mapping operating
   queue — `/failures`, `/moves`, `/deletions`, `/verify` — is `ByMapping<T>`,
   and the managed router's own header says why: *"with a single key, so the
   UI's `Object.entries()` works unchanged"*. It is now `ByMapping`.
 - `POST /confirm` answered `{started, jobRunId}`. Now `ConfirmStartResponse`,
   also `ByMapping`, and without the job id: the run row is the worker's, opened
   when the job runs, so nothing at the route can hand one back without
   inventing it. The screen reads `lastPass` on the list, which is what that
   field is for.

Both were invisible while only managed served them, because managed's URL
already names the mapping. The appliance serves every mapping in its config
directory from one flat URL, so building its half is what asked the question.
**That is the shape recorded for the fifth time in this plan**, and it is worth
naming plainly now that it has happened five times: *a thing built before its
second caller looks finished and is not*. The remedy is cheap — build one real
caller before calling it done — and every one of these five cost more than that
would have.

**A guard the appliance never had.** `operating-routes.unit.test.ts` pins what
MANAGED answers, which is how the exception could sit there for a month saying
something untrue about the appliance: nothing read the appliance.
`a-button-only-one-edition-answers.unit.test.ts` is the other half — the three
URLs asserted where they are actually served, plus that this edition calls the
shared reads and never assembles the headline itself.

**Corrected 2026-09-13: the managed E2E HAS covered this week's work.** This
paragraph said it had not been dispatched for any of it, and that sentence was
carried forward twice without anybody reading the workflow. `E2E (managed)`
has run GREEN on `main` three times since: run #179 at `909e775` (12
September, the one fan-out), #180 at `065224e` (12 September, both editions
serving the confirmation surface) and #181 at `1f022aa` (13 September,
08:27Z), the last of which carries every 0117 slice merged to date. Slice 9's
screen is not in any of them and will not be until it merges. *(2026-12-23:
those runs carried the code and pressed none of it: the managed smoke never
asked for a read-back. Its section on the endings does (0179 T10), on a
migration of its own, until the pass says it is done with nothing missing.)*

The screen was built on 2026-09-13 — see the entry at the end of this section.

**2026-09-11: ONE FAN-OUT, BOTH EDITIONS — the owner took option (b).**

> ✅ *"(b) Extract one fan-out both editions feed, build the readers on it
> once."*

`fanOutTargets` (`target-fan-out.ts`) is now the only collect-and-release loop
over the five domains' targets. The editions differ in ONE function — an
`OpenTarget` — and everything else is shared:

| | was | is |
|---|---|---|
| managed | `buildTargetReindexers`'s own loop | `managedOpener` → `fanOutTargets` |
| appliance | `verifyMapping`'s own inline `collect` | `applianceOpener` → `fanOutTargets` |
| confirmation | would have been a third loop | `buildConfirmationReaders`, which now takes an opener and serves either edition |

**What the loop is, and why it was worth one home.** Open a domain; keep it only
if its target can enumerate itself; release the ones not kept, immediately;
release everything on the way out of a throw; release the rest even when one
release fails. Five rules, written twice, each copy updated by hand — and
`build-reindexers.ts` records what happens when one of them is not: the task
domain reached a source, a writer, a ledger row, a tick, the report and both
gates, and never one of these loops. `tasks 0/4` on a target the tasks were
sitting on.

**The list is gone, which is the actual fix.** The old defect needed a
hand-written list of domains to go stale against. The fan-out is driven by
`DISCOVERY_DOMAINS`, and the two spellings meet in exactly one total `Record`,
so a sixth domain is a compile error rather than a domain nothing looks at.
`a-domain-the-fan-outs-forgot.unit.test.ts` was rewritten around that: it used
to count `collect('…')` calls per list, and now asserts that there is one list
and it is the enum — plus that neither edition carries its own copy of the loop.

**Three things changed behaviour, and all three are improvements rather than
side effects:**

 - `buildConfirmationReaders` opens only the domains it was ASKED for. It used
   to build all five and discard the rest — a connection and a full account walk
   per domain nobody wanted.
 - `asCountableTarget` is gone. "Can this target enumerate itself" was answered
   twice inside `orchestration.ts` — once for reindexers and once for the
   discovery pass's counting — and is now `asReindexer`, once.
 - The confirmation readers are edition-agnostic. The appliance's remaining work
   is an opener it already has (`applianceOpener`) plus its routes; it is no
   longer blocked on anything structural.

**One divergence found and deliberately NOT unified.** `verifyMapping`'s mail
gate is `config.domains?.mail?.enabled ?? isTopLevelMailSource(...)`;
`enabledSyncDomains`' is `?? (!hasDomainConfig && isTopLevelMailSource(...))`.
They have differed since before this extraction, and folding them together would
change which mappings verify mail — a behaviour change wearing a refactor's
clothes. Preserved verbatim, called out in the code, and left for somebody who
means to change it.

10 mutations on the extracted loop, all caught: a target that cannot be used
left open, a throwing `keep` stranding what was already open, the same stranding
the one it was working on, a domain with no connection aborting the whole
fan-out, `close()` stopping at the first failure, `close()` swallowing it,
`wanted` ignored, the domain order taken from insertion rather than the enum,
the managed builder keying by the ledger name instead of the gate's, and the
managed opener asking the deps layer for the wrong name on one domain.

**Left: the appliance's routes and the pass wiring** (`POST /confirm` and the
two `confirmed-list` reads on `apps/selfhost`), and then the screen. No screen
offers Confirm or the list on either edition until the first of those lands.

**2026-09-11, after #921 merged: THE APPLIANCE BLOCKER WAS DIAGNOSED WRONG,
and the wrong version is in a merged guard, this plan and three PR bodies.**

What slices 7 and 8 said: *"`buildTargetReindexers` takes a pg `Pool`; the
appliance may run on PGlite, where there is none. Until that builder is
driver-agnostic the appliance cannot serve this path."* The type claim is true.
The conclusion does not follow, because **the appliance never calls that
builder.**

Read out of the tree on 2026-09-11. There are TWO fan-outs over the same five
domains, one per edition, and they were never the same code:

| | managed | appliance |
|---|---|---|
| deps from | `build-deps-from-mapping.ts` — connection ROWS, `Pool` | `build-deps.ts` — the `MappingConfig` file, injected `ledgerDb` |
| five reindexers assembled by | `buildTargetReindexers` (`build-reindexers.ts`) | `verifyMapping`'s own `collect` (`orchestration.ts:881`) |
| callers | `apps/worker` only | `apps/selfhost` only |

`buildDeps`/`buildDomainDeps` already take an injected ledger handle and
already run on PGlite — `ledger-injection.unit.test.ts` exists precisely
because they once did not, and that is the bug this plan mistook for the
current one. So the `Pool` was never in the appliance's way.

**What IS in the way:** `buildConfirmationReaders` was written over the managed
fan-out only, so the appliance has no confirmation-reader assembler at all.

Two consequences, and the second is the awkward one:

 - The appliance's half is **smaller and lower-risk** than stated. Not a
   refactor of a builder every migration path uses — an assembler over the
   config-built deps, the same shape as `verifyMapping`'s `collect`, reusing
   `readerOverTarget` unchanged.
 - Doing it the obvious way adds a **THIRD copy of the five-domain fan-out**.
   That is the duplication `build-confirmation-readers.ts`'s own header refuses
   in writing — *"Building a second assembler beside it is how this repository
   ends up with two copies of a fan-out and one of them silently stops being
   the product"* — and the one `build-reindexers.ts` records the price of:
   `tasks 0/4` on a target the tasks were sitting on, because one copy of the
   list was never updated. There are already two. A third is how that happens
   again, and this time on the document somebody deletes their originals from.

So the appliance's half is now a fork rather than a task, and it is the owner's:
**(a)** assemble beside `verifyMapping`'s, and accept a third copy; **(b)**
extract ONE fan-out both editions feed — managed handing it row-built deps, the
appliance config-built deps — and build the confirmation readers on that once.
(b) is more work and removes the duplication that has already cost this project
a domain. Raised, not taken.

**How this got written three times without being checked.** The `Pool` is in
`buildTargetReindexers`' signature, it is visibly managed-shaped, and the
appliance visibly runs PGlite — so the inference LOOKED like reading. What it
never did was ask what the appliance actually calls, which is one grep. The
slices around it were each proved by breaking; this sentence was proved by
nothing, because it was prose rather than code, and prose in this repository is
where the unchecked claims live.

**2026-09-11: T2 SLICE 8 — D10's list, server side.**
`GET /api/migrations/:id/confirmed-list` and `.../confirmed-list/export`, both
behind `authenticate`. D10 asked for four things and the shape is all four:
a headline count, every row that is NOT verified, the total stated, and a full
export.

**The total is the account, the rows are the screen.** §7c names both failures
at once — *"a list of a hundred thousand verified files is unusable"*, and a
list quietly trimmed *"tells somebody their library is smaller than it is"*. So
`verified` and `total` count every row while `rows` carries only what a person
can act on, bounded, with `truncated` saying so when the bound bit. That is not
the rare case: **before any pass has run, not one row is verified**, so the
un-confirmed account is the worst case rather than an edge one.

**The shaper is an accumulator, because the read is paged.** `confirmedListOf`
takes one row at a time and `confirmedList` is the whole-array convenience over
it. Handing each page to an array shaper and adding up the answers would put
three counters and a cap back in the caller — re-derived per edition, which is
exactly the "assembled by whoever writes the template" `countsAsVerified`
exists to prevent.

**The export is a different document on purpose**, and its formatting is
product rather than plumbing. Every row, verified ones included, because
somebody reconciling against the account they are about to empty has to find
one file and see the word beside it. A UTF-8 BOM, because without one Excel
reads the file in the local codepage and every `ë` and `é` arrives as mojibake
— most Dutch names, not an edge case. And a field that would begin `=`, `+`,
`-` or `@` is prefixed with an apostrophe: subjects and file names are written
by whoever sent them, and a spreadsheet executes a cell starting with one of
those. The apostrophe is visible, and that is the trade, taken deliberately.

**`rowsFor` gained an order it did not have.** It had no `ORDER BY` at all,
which was survivable with one consumer and is not with two: unordered,
PostgreSQL may hand the same rows back in a different sequence to the page and
to the export, and a person reconciling one against the other would watch rows
move between two documents that are supposed to be the same account. It also
gained the keyset `itemsToConfirm` already carries, for the same reason — this
reads the rows a pass walks, and D7(a) authorised every item of a family file
account.

**One test defect worth recording, because it is a shape.** The paging guard
looped `for(;;)` until a short page. Mutating the cursor away — the exact bug
slice 7 found in `itemsToConfirm` — made it return the same full page for ever,
so the test HUNG instead of failing. A guard that never finishes tells CI
nothing and costs a runner; the loop is now bounded and the bound is itself an
assertion.

**§17's exception, stated rather than assumed.** These rows carry `naturalKey`
— a Message-ID, a file path — where the operating contract's rule is that
`naturalKeyHash` is the handle for every action. It is the same exception
`ItemMove.from`/`to` and `ItemDeletion.collection` already hold, for a reason
that applies twice over here: a list that cannot say WHICH item is missing is
not one anybody can act on. The privacy answer is structural — these live under
`migrations/` behind `authenticate`, so a 0122 view-link holder never reaches
them; that surface is a different router that grants counts and states and no
keys at all.

**Still not on the appliance, and now the LIST carries that exception too.**
Nothing in these two reads needs the reindexer, so the appliance could serve
them — but the list is the Confirm button's other half, and a page showing
`0 verified` beside a button that does nothing reads as an account where
nothing arrived. They land with the appliance's half of the route, and until
then **no screen offers either**.

13 mutations, all caught: 10 on the list and the export (counting only what is
shown, silent truncation, an ignored limit, a second definition of "verified",
an export that drops verified rows, the formula guard, RFC 4180 quoting, the
BOM, CRLF, and `null` written into a cell) and 3 on the store (lost ordering,
an ignored cursor, an ignored batch).

**2026-09-10, night: T2 SLICE 7 — a pass somebody can start.**
`POST /api/migrations/:id/confirm` enqueues `run-confirmation`, which builds a
reader per domain over the mapping's real target and runs the pass. Same
start-and-poll pair as `verify/start`, and here the async shape is not taste:
D7(a) re-reads every item's bytes, so a synchronous version would hold connector
credentials and minutes of network work in an HTTP thread (ADR-0026's gap).

**Whose limit it spends, finally answered.** D9 needs a key that names the
PROVIDER. It comes off the target CONNECTION's stored config — the same
`host` / `url` the Connections door wrote and `mailTargetConfigFromConnection`
reads — so two mappings pointing at one server share one bucket. Where no host
can be read the key falls back to the target connection's id: still shared
across every pass against that account, never a bucket shared with an unrelated
server. It **narrows, it never switches off** — falling back to nothing is the
failure slice 6's shape was corrected to avoid, one layer up.

**The two spellings get a guard.** `email|calendar|contact|file|task` here,
`mail|calendar|contacts|files|tasks` in the verification gate, and
`build-reindexers.ts` already records what that gap cost once: `tasks 0/4` on a
target the tasks were sitting on, because a lookup answered `undefined` and
every layer above read it as an honest no. The map is a total `Record` (a sixth
domain is a compile error) and its five values are checked against the slots
`buildTargetReindexers` actually fills, read from that function's own source
rather than re-listed.

**The tenant scope, which a long pass cannot hold.** `withTenant` is a
transaction. A pass over a family-sized account runs for many minutes, and one
transaction held that long blocks vacuum and is what an idle-in-transaction
timeout kills. So reads take a scope per page and writes batch into one per five
hundred — with the flush in a `finally`, because rule 3 says what was confirmed
before a failure stays confirmed.

**Two bugs the build found before CI did.** `itemsToConfirm` had no `after`
argument, and the worker passed one anyway — an extra property on a spread,
which TypeScript does not flag — so every page would have restarted from the
beginning, for ever, on a job with no natural end. And the first draft handed
`PgRateBudget` a handle taken out of a `withTenant` callback, which has
committed by the time anything uses it.

**Not on the appliance, so the route-parity guard carries the exception in
full — and no screen may offer the button until it can, because a Confirm that
works for managed customers and silently does nothing on the appliance is the
exact hazard that guard exists to prevent. That lands with the list (D10).**

> **The reason given here was WRONG, and was corrected on 2026-09-11 — see the
> entry for that date.** What this paragraph said, and what three PR bodies and
> the parity guard repeated, was that `buildTargetReindexers` takes a pg `Pool`
> and the appliance may run on PGlite. True of the type, and not the obstacle:
> the appliance never calls that builder.

Guards: `a-vocabulary-with-two-spellings.unit.test.ts` and the store's own
resume-point test. **Eight mutations, all caught.**

**2026-09-10, evening: T2 SLICE 6 — the bytes are the tenant's (D9).**
`buildTargetWriterFromCredentials` takes neither a throttle limiter nor a meter,
so nothing that reads a TARGET has ever been budgeted. That was fine while
everything only wrote to one, an item at a time, behind a pass already gated on
the source. D7(a) reads a whole account off the target, so this is the first
thing that has to carry the target's side of the tenant's allowance — which is
the gap D9 names rather than a tidy-up.

**The split is 0090's, unchanged: the connector spends, the pass gates.**
`confirmation-reader.ts` spends what a body read cost and waits for a rate
token; `confirmation-run.ts` reads the meter and stops. One instance, two roles,
because only the loop can stop taking new work.

**Stopping matters more here than in a sync**, and that is the rule this slice
exists for. A confirmation that kept going on an exhausted budget would not
merely be slow: the reader's refusal becomes `unreachable`, so every remaining
item would be RECORDED as `unchecked` — *we asked and could not tell* about
items nobody asked about. A NULL answer is the honest state for an item nobody
looked at, and it is what the next pass finds work in.

**One decision that could have gone the other way, so it is pinned:** a domain
that costs nothing — calendar, contacts, tasks, which have no `contentHashFor`
at all (§7d) — stops too. Continuing it would be free, but a report that says
PAUSED beside a domain that quietly finished is a report somebody has to reason
about, on the document they delete their originals from.

**An unmeasured item counts ZERO rather than a guess.** `TargetEntry.sizeBytes`
is what lets a report say a measured number, and its own rule is to leave it
undefined rather than estimate. The meter therefore under-reads, which errs
toward finishing the pass rather than toward stopping a migration that had
budget left — the right direction when the wrong one costs somebody a
twenty-four hour lockout of their live account.

**Visible, per D9**, means the run row: the pause and its numbers ride in
`finishRun`'s stats, and the run still closes `succeeded`, because 0090 T4's
rule is that a scheduled stop is not a failure.

**And the shape was wrong once, which is the fourth time this plan has recorded
it.** `TargetBudget` was `{ meter, rate? }` first — the meter carrying the
`(tenant, provider)` key, the way `DownloadMeter` does. Starting slice 7 found
what that costs: **a target with no published byte ceiling then gets no RATE
limiting either**, because there is no meter to hang the key on. That is every
target this product writes to — a ceiling is a number somebody published, and
the only one we know is Gmail's IMAP download limit, which belongs to a SOURCE.
So the shape switched off the half of D9 that actually bites, on every
deployment, while looking wired. The key is now the carrier and both budgets
hang off it. Same lesson as #915 and #916, one layer up: the consumer found it,
nothing else could have.

Guard: `a-budget-the-confirmation-shares.unit.test.ts`, against a real database
— whether the un-asked rows keep their NULL answer is a fact about the `item`
table. **Ten mutations, all caught.** Two of them are only there because
something was missed: B5 (a domain that spends nothing runs on past the pause,
which nothing else noticed) and B10 (the key hanging off the meter, above).

**Not the route yet.** D9 said the budget lands *with* the route that starts a
pass, and the route is the next slice; the budget is here first because its
consumer — `runConfirmationPass` — already exists and is wired to it in this
same commit, which is the thing the last three seams did not have.

**2026-09-10, evening: T2 SLICE 5 — a real target, asked one item at a time.**
`readerOverTarget` is the bridge slice 2 said would be needed and would not be
`TargetReindexer` itself: that interface streams a whole account, this asks about
one item and has to survive one of them failing.

**One enumeration, then lookups.** `listEntries` is metadata-only and pages, so
walking it once and indexing by natural key beats N requests. The index holds
short strings, not bodies — the cost D7(a) authorised is the BODY fetch behind
`hashOnTarget`, one item at a time. The index is a SNAPSHOT, which is true rather
than merely convenient (nothing writes to the target during a pass) and is
written down instead of left to be discovered.

**The one rule that is not bookkeeping: a target we could not list is not an
empty target.** If `listEntries` throws, every item must read `unchecked`, never
`missing`. An unlistable target read as an empty one puts *we placed it and it is
gone* on every row of somebody's account at once — a whole library reported lost
by one failed request. Slice 2 encoded this for a single item; this is the same
rule one level up, where the blast radius is the account. The failure is captured
and re-thrown per item, which is exactly what `answerFor` turns into
`unreachable`.

**And the build does not throw**, deliberately: failing there would take the
whole pass down over one unlistable domain, when the honest outcome is that
domain's rows unchecked and the others untouched.

**`KEY_OF` is a total `Record`** over the five domains, because there is no
single hashing function — mail normalises a Message-ID, files take a path, the
DAV domains take a UID. A sixth domain is a compile error here rather than a
domain whose every item silently fails to match and reads as `missing`.

**§7d's ceiling now bites somewhere concrete.** `hashOnTarget` exists only when
the reindexer implements `contentHashFor`, and CalDAV/CardDAV deliberately do
not — so calendar, contacts and tasks come out `present`, never `verified`, and
the reason is one line of this file rather than a note in a survey.

Guard: `a-target-we-could-not-list.unit.test.ts`, driven THROUGH the real pass
rather than by poking the reader — the lesson of the last two slices is that a
piece built alone fits its own tests and not its consumer. **Seven mutations, all
caught**, the first being the whole account reading as `missing`. The seventh was
missed on the first run and is worth the line: `hashOnTarget`'s refusal cannot be
reached through the pass at all (`answerFor` asks `isPresent` first, which
refuses), so no test driven through the pass could ever prove it. An unreachable
safety net is the kind that rots, so that one branch is asserted directly — the
only place in this guard where the reader is poked without a reason given.

**2026-09-10, evening: THE DOOR IS OPEN — T5's sentence exists, and T1 slice 3
is built.** The lane has been a state nothing could enter since slice 1. The
condition on opening it was never technical: ADR-0014's amendment gave entering
a price, so somebody entering had to be TOLD their bill does not stop at
cutover, and that sentence was the owner's (D8, taken today, option (a)).

**The pricing page was publishing something the lane makes false**, which is the
part worth noticing: *"Finishing lowers your bill, automatically… the tier falls
on its own"* is true of every other ending and not of this one. So the fix was to
amend that paragraph in the same breath rather than add a note further down — a
correction three paragraphs later is not a correction — and the guard asserts the
two stay within three paragraphs of each other.

**Said twice, on purpose.** On the pricing page beside the promise it qualifies,
and in `lane.why` on the screen that offers the switch, because most people never
read a pricing page twice and the act happens on the screen. The door itself is
two presses: the first opens the sentence, the second acts. A single button with
the explanation beside it lets a fast reader enter without meeting it.

**The old guard was replaced, not deleted** — it said so itself: *"when the door
is built, widen the enum, and replace this test with one that asserts the customer
is told."* Six mutations, all caught: the enum narrowing again; the screen's
sentence reworded past saying it; the English `lane.why` deleted while the Dutch
survives; the pricing exception dropped; the exception drifting away from the
promise; the switch offered on an `active` migration, which would be offering
something already happening.

**D9 and D10 were taken the same day and are recorded in §6.** Neither was built
when this was written; **D9's budget was built the same evening** (slice 6
above), one slice ahead of the route rather than with it. D10's shape still
belongs with the list.

**2026-09-10, later again: T2 SLICE 4 — the job runs, and a second seam did not
fit either.** `runConfirmationPass` drives it: ledger rows in, `confirmEach` over
them, findings recorded, run row closed. It performs no provider I/O itself — the
`ConfirmationReader` is handed in, which is what lets it be tested against a real
database with a fake target, and leaves the adapter over the real connectors to
be built per domain.

**Three rules, each a way the list could lie.** The run row ALWAYS closes (0120):
a person who pressed a button is owed an answer, and "still going" three days
later is not one. Only a CONSULTED finding is recorded, so a waived status keeps
its NULL — #915's rule, and this is its first real caller. And what was confirmed
before a failure STAYS confirmed: fifty thousand answers already written are
fifty thousand real answers.

**The seam again, and this one had no consumer at all.** `confirmEach` yielded
`{ naturalKeyHash, …finding }`. The recorder writes against the LEDGER's id, and
`naturalKeyHash` is not it — so the only consumer that was ever going to exist
could not use it, and its only callers were its own tests. It is now generic:
the caller's row travels through and comes back beside the finding. That is the
second time in two slices a helper and its consumer did not fit, and both times
the helper was built first and looked complete.

**A property that was nearly asserted backwards.** The first draft of the guard
tested "a pass that dies" by making the TARGET throw. It does not die:
`answerFor` catches everything the reader throws and calls it `unreachable`
(slice 2's first rule, and why `unchecked` exists). A flaky provider produces
honest rows, not a failed job — and a later change that made a throwing target
fail the run would turn one bad afternoon into a job somebody has to start again
from nothing. What actually kills a pass is the LEDGER going away, and that is
what the guard now makes fail.

**The items stream in keyset pages**, ordered by `id` — not `LIMIT/OFFSET`,
which re-walks what it skipped and gets slower the further it gets, and not one
big `SELECT`, which exhausts memory on exactly the family file account D7(a)
authorised. Ordered by `id` rather than anything recognisable because the order
only has to be STABLE: `natural_key` is not unique across collections, and a page
boundary on a non-unique column silently drops or repeats rows.

Guard: `a-job-the-person-starts.unit.test.ts` on PGlite — real database, fake
target, which is the right way round. **Eight mutations, all caught**: a waived
item recorded anyway; the run row left running; a domain with no reader silently
counted; the pass arriving on a schedule rather than a press; the tally never
reaching the row; the stream stopping after one page; the stream repeating rows
(caught as a hang — that mutation never terminates); the stream ignoring its
domain.

**Still missing: the route and the list.** Nothing calls this yet, and there is
no adapter from a real target to `ConfirmationReader`. Both are the next slice.

**2026-09-10, later still: T2 SLICE 3 — the findings land, and what lands is
EVIDENCE.** Migration 0045 gives the pass somewhere to write: `item.confirmed_answer`
(five values, the ones `TargetAnswer` can distinguish), `confirmed_at`, and
`confirmed_by_run`. `ConfirmationStore` writes them and reads them back as rows.

**The column holds what the target SAID, never the word a person reads.** That is
the slice's one contestable decision and this plan argued it against itself: slice 1
shipped seven row states and slice 2 found an eighth (`unchecked`). Had slice 1's
derived words been persisted, every row written before that fix would still say
`missing` — *we placed it and it is gone* — about items that were merely unreachable,
on the one document somebody deletes their originals from. Evidence does not go stale;
an interpretation does, and this one has already been corrected once. So `rowFor`
derives the claim on every read, and a NULL answer reads as `{ unreachable: true }`
— *we did not look* — rather than as an absence.

**`confirm` is a seventh run kind, not a seventh table.** D7(a) made this *"a job the
person starts and we report on"*, which `run`/`run_event` already is: a row per
execution, `trigger: 'manual'` for one a person pressed, a status that always closes
(0120), an event log. Widening the vocabulary meant checking what moves with it —
this plan's own lesson — and there were three places: the CHECK constraint, the
drizzle enum, and `toRunReport`, which maps every kind but `incremental` to
`type: 'full'`. That inheritance is right here (D7(a) IS a full scan) and is now
asserted rather than left to luck.

**And one place that deliberately does NOT move: `BILLABLE_RUN_KINDS`.** The pass
re-reads the whole target, so the reflex is to meter it. `verify` is unmetered for the
same reason, and a meter running while somebody decides whether their data is safe to
delete would change the answer they give. The guard fails if `confirm` is ever added
to it.

Guard: `an-answer-a-later-word-would-have-frozen.unit.test.ts` on PGlite, **eight
mutations, all caught** — `unreachable` collapsing into absence; a NULL answer read as
"not on the target"; the store writing the derived word; the CHECK accepting any
string; an unknown stored value coercing rather than throwing; `confirm` becoming
billable; the answer written without its timestamp; the run table refusing the kind.

**Still missing after this: nothing starts a confirmation run.** No route, no job. That
is deliberate — the place and the vocabulary are reviewable before anything can offer
somebody a button whose output they will delete on the strength of.

**2026-09-10, later: T2 SLICE 2 — and the discipline paid twice.** `confirmation-pass.ts`
turns ledger rows into `ConfirmedRow`s, every one through `rowFor`, and building it found
what slice 1's vocabulary could not say. §7e records both findings; the short version is
that `TargetAnswer` could say *there* and *not there* and had no way to say *we could not
tell*, so a timeout had nowhere to go but `missing` — the loudest row on the page somebody
deletes their originals from, produced by a network blip. D7(a)'s cost half is
`needsTargetRead`: seven of the ten statuses are decided without a request, and the guard
asserts *why that is safe* rather than assuming it.

**2026-09-10: T2 SLICE 1 — the vocabulary before the machinery.** T1 slice 2 is merged,
so the lane runs and deletes nothing; T2 is the list somebody deletes on the strength of,
and its first slice is `packages/shared/src/confirmed-list.ts`: **what a row is allowed to
claim**, with no I/O in it at all.

Built first, deliberately. The failure mode here is not a pass that crashes — it is a pass
that **succeeds and says the wrong word**, which no integration test catches because the
machinery worked perfectly. So the words exist, and are guarded, before anything can
produce them.

- **Two claim kinds, and the word must not travel.** `byte-hash` for files and mail (our
  SHA-256 both sides, §7d); `fingerprint` for calendar, contacts and tasks (a DAV server
  re-serialises, so the comparison is real and the word "hash" is not). The claim never
  exceeds the domain's ceiling: two strings agreeing does not make them bytes.
- **Seven row states**, and the split between `present`, `differs` and `never-placed` is
  the point: "we did not check", "we checked and it is wrong" and "it was never put there"
  are three different things, and a list that renders any two the same way is a list
  somebody deletes the wrong folder on.
- **§7c's `adopted` paragraph was wrong and is corrected below** — two different rows wear
  that status, and one of them is *expected* to differ from the ledger. This is the finding
  of the slice.

Guard: `a-list-somebody-deletes-on-the-strength-of.unit.test.ts`, eleven mutations, all
caught — including the naive adopted comparison, a never-placed row confirmed because the
re-read happened to match, tasks inheriting the file answer, and an uncomparable re-read
scored as a pass.

**2026-09-10: T1 SLICE 2 BUILT — the lane runs, and the deletion detectors are absent from
it.** D4's rule now has code under it rather than a predicate waiting for one.

**Four run gates, one predicate.** `status === 'active'` appeared four times in code that
cannot see itself: the appliance's startup scan, the status re-read before every firing, the
`POST /mappings/{id}/run` route, and the managed tick's `WHERE m.status = 'active'` in SQL.
All four now ask `runsPasses`, and the SQL reads `PASS_RUNNING_STATES` as a parameter. Widen
three of four and you get a migration that copies on a tick and refuses the button — or one
that copies for self-host customers and stands still for managed ones, which is the edition
split hard rule 5 forbids in the half where nobody is watching.

**The pass carries its phase, and the detectors are not built for it.**
`sourceIsAuthorityOnExistence` is a REQUIRED field on every domain's deps
(`!isAfterCutover(status)`, read from the mapping's own row — never from a config file and
never from a caller's opinion). When it is false, all three deletion producers are
unreachable: the reported hrefs are not collected, the bin closure is stripped from the deps
before the loop ever sees it, and `detectPathKeyedMoves` is not called.

**§7b's survey said "three sites" and named two detectors. There are three**, and the one it
missed is the one the mail domain depends on entirely:

| producer | what it is | domain |
|---|---|---|
| `removed` from `listSince` | the source announcing its own removals | calendar, contacts, OneDrive files |
| **`listDiscardedKeys`** | the owner's BIN — positive evidence a person deleted something | **mail's only evidence**, and files |
| `detectPathKeyedMoves` | absence-counting, and move correlation with it | files |

§7d is amended below. The guard tests each producer separately, and each scenario runs twice
— once before cutover, where the signal MUST be seen — so "nothing was detected" can never be
an accident of the fixture.

**One consequence, said out loud rather than discovered.** Moves go with the third producer,
because they are the same correlation: a move is a disappearance matched to an arrival, and
the disappearance is the deletion signal. So **after cutover, a file the person moves at the
source is copied to its new place and the old copy stays** — the target holds two. A
duplicate is the safe side of this trade; the alternative is `applyRelocation` removing a
copy from somebody's new home because they reorganised the old one, which is the operation D4
forbids wearing a different name. This belongs in T5's words beside the deletion sentence.
*(Since 2026-12-31 only where the old account is read over WebDAV. Google Drive, OneDrive,
Dropbox and Box give a file a number that it keeps, so there the copy stays where it is and
nothing is copied once more: 0058 T22. The old copy is still never removed.)*

**A bug this found in its own first run, worth keeping.** `withSides` originally dropped the
bin closure with a conditional spread — `...deps` followed by
`...(deps.listDiscardedKeys && authority ? {…} : {})`. That does not work: a conditional
spread can OVERRIDE a key, it cannot DELETE one the earlier spread already put there. The
false branch contributed nothing, the closure survived, and the bin scan ran after cutover
exactly as before. The guard caught it on its first run, which is precisely why it asserts
per producer rather than on a total.

**Slice 3 (the door) stays parked**, and its shape is unchanged: nothing can enter the lane
until the customer is told their bill does not stop at cutover (ADR-0014, amended
2026-09-10), and that sentence is T5's and is the owner's. The `PATCH` route still admits
four of the five states, pinned by a test that says it is meant to be edited once, by
whoever builds that door.

**2026-09-10: T1 SLICE 1 MERGED, and it was short by two vocabularies.** The lane exists
in the database, in billing and in `isAfterCutover` (#904). Re-reading before building slice 2
found two more lists that decide something about a lifecycle, and the first of them is the
one that shouts:

- **`MAPPING_LIFECYCLES`** (`packages/shared/src/operating-contract.ts`) — what BOTH status
  readers narrow through, and they **throw** rather than coerce (hard rule 9). A `continuous`
  row admitted by the widened CHECK constraint made `mappingStatus` in the appliance and
  `scope` in the managed API raise, so every page and every pass of that migration failed.
- **`STATE_TABLE.lifecycle`** (`apps/web/src/components/StateChip.tsx`) — the word and the
  colour on every screen. Blue, not the green `active` wears: both run, only one ends.

**Neither was findable by the compiler.** Nothing assigns the literal, so `tsc` had nothing
to say; the fifth was found by reading. Widening the union then made the compiler name the
sixth and four exhaustive `Record<MappingLifecycle, …>` maps besides — which is the shape of
this defect worth remembering: *one list moves, and the places that must move with it are
only partly findable by machine.*

Slice 1's guard now pins all six, plus one more thing it did not before: **the door is
deliberately still shut.** `PATCH /api/migrations/:id` admits four of the five states, and
the guard fails if `continuous` is quietly added to that `z.enum` — because entering the
lane is the act ADR-0014's amendment attached a price to, and T5's sentence has to exist
first. That test is meant to be edited once, by whoever builds the door.

**2026-09-09, later still: T1 and T2 SURVEYED — and each turned out to contain a question
that is not a programmer's to answer.** §7 is the survey: every attachment point read out of
the tree, with file and line, so building these is execution rather than invention. Two
findings worth the top of this page:

- **T1 touches two lifecycle vocabularies, not one.** `mailbox_mapping.status` has four
  values; `PATH_STATES` — the BILLING one — has five, and is documented as *"ADR-0014's
  five"*. A continuous lane needs a value in both, and the second is an amendment to a
  published ADR rather than a new constant. **D6** asks the question underneath it: does a
  path that never ends hold one of the tier's slots?
- **T2 needs a confirmation pass, and §7d says exactly what it can and cannot claim.** For
  files and mail the ledger holds our own SHA-256 and the target can be re-hashed the same
  way, so the comparison is available — easier than feared. For **calendar and contacts
  there is no byte-hash claim at all**, permanently and by design: a DAV server
  re-serialises what it stores. T2's list holds two kinds of row and must say which is
  which. **D7** is then a cost question — how much gets re-read — plus that labelling,
  which is not negotiable.

**Nothing is blocked on me.** D6 and D7 each fit in a sentence and each unblocks a build.
T1's logic (§7b — where the detector must be absent, and the test that tells absent from
gated) needs neither of them and is buildable now.

**2026-09-09, later: D4 TAKEN — after cutover we do not delete in the target because
something changed at the source.** The owner's words, which are better than the drafted
question because they are about the outcome rather than the machinery:

> *"indeed, after cutover the source is no longer the authority on what exists, so we will
> not delete in target based on changes in the source."*

**How it must be built, which §4D already settled and this record keeps attached to the
rule: the detector does not RUN.** Not run-and-filter, not gated per item, not suppressed
downstream — a gate strong enough to tell our deletion from the person's needs T4's
tombstones anyway, and a gate is a thing that can be wrong once. Absence cannot.

**T1 and T2 are now fully unblocked**, and the rule is written into their definition of
done as a break-toward-the-safe-side test, per this plan's own extra rule: a test showing
the lane *refusing* to mirror a post-cutover deletion is the one that matters.

**One consequence to say out loud rather than discover:** somebody deletes a file at the
old provider after cutover, and the copy in their new home stays. That is correct, and it
is the opposite of what the product did before cutover — so it belongs in T5's words, along
with the still-open choice of whether we simply stop noticing or say that we have.

**Amended 2026-10-05: an apply pressed by hand is held to it too.** D4 was built as a
detector that does not run; the entries recorded before the cutover stayed in the queues,
and pressing Apply on one still removed the copy in the target. Asked *"should pressing
Apply on a deletion or move that was queued before cutover be refused?"*, the owner chose
**"Refuse after cutover (Recommended)"**. So after cutover the apply is refused
(`after_cutover`) and not offered, until a rollback makes the source the authority again
(ADR-0047). See the Status block, fix 6.

**2026-09-09: D1 TAKEN — the continuous lane yes, the drain not yet.** The owner's words:

> *"0117 D1 — yes to T1 + T2, not yet to the drain. I guess this is only something for after
> the cutover?"*

Yes, and not by coincidence: T1 has no pre-cutover meaning at all (before cutover, "keeps
copying" is simply the migration), and T2 is the artefact you hand somebody once they have
moved. **T1 and T2 are unblocked. T3, T4 and the drain half of T5 are deferred**, and D2/D3
go with them — neither needs an answer while T3 does not exist.

**But D1's answer promotes D4 from a detail to a precondition, and widens it.** §3c's
protection is that after cutover the product *stops looking*: only `active` mappings run
passes. T1 is precisely a mapping that keeps running after cutover, so **T1 reopens the
window the lifecycle currently closes by stopping** — and §3b showed the conflict does not
need a drain to bite: under T2 the person deletes in the source's own app, acting on our
verified list, and a live mirror propagates that deletion onto the target and destroys the
copy we just told them was safe.

So D4 is no longer "deletion detection off *in the drain phase*". It is **off after
cutover, full stop**, and it now blocks T1 and T2 rather than T3. It is a one-line rule and
it is the one thing standing between "most of the value at almost none of the risk" and a
product that eats a library one pass at a time while reporting success. **D4 is the live
item; no T1 code should be written before it is answered.**

Previous status (2026-09-04): drafted for the owner's decision, nothing built. The owner asked:

> *"would a sync-to-target-and-delete-in-source be an interesting feature after cutover for
> file platforms? some keep for instance Google and photos on android are automatically
> stored in cloud. one might want a sync to target platform indefinitely, in combination
> with removal from the source?"*

and then, before this was drafted, named the thing that makes it hard:

> *"reason on the conflicting aspects the trashbin as the justification for delete in the
> target: they dont go well with a 'delete in source because the target now holds it'."*

That second remark is the whole plan. It is right, it goes deeper than it first appears, and
§3 is the answer. **No task here is authorised.** D1 is the only decision that matters; if
the owner says no to it, this document is a record of why and nothing more is wasted.

**2026-09-13, night: A FAILURE THAT COULD NOT SAY ITS NAME — the repair path
had a hole exactly where it was needed most.**

Chasing the two contact failures on the live mapping, the ledger was asked to
name them and could not: `natural_key` was `''` on both rows after five
attempts. The 2026-09-12 correction was supposed to have healed that — *"an
existing migration heals row by row as the source is re-walked"*.

It heals on `recordUpdate`. **A row only reaches `recordUpdate` by
succeeding.** `recordFailure`'s update branch wrote `status`, `attempt_count`,
`last_error` and `updated_at`, and nothing else — so the asymmetry was:

> every healing row heals, and the rows that most need a name are the only
> ones that never can.

The two contacts made that concrete rather than theoretical. Nextcloud's
CardDAV refuses them with a `TypeError` out of sabre/vobject — and a TypeError
is DETERMINISTIC, so all five attempts failed identically and the healing path
was never once taken. Naming them meant reading Apache's access log for the
`.vcf` filename, for rows whose entire purpose is to be acted on from the
Failures screen.

So `recordFailure` now repairs `natural_key` and `collection` under exactly
the rules `recordUpdate` uses: a caller with nothing to say leaves the row
alone, and `''` counts as nothing to say rather than as a value, so a
round-tripped unrepaired row cannot undo the repair. Still deliberately NOT
`content_hash`, `source_version` or `target_version` — a failed attempt wrote
nothing, and the existing comment explains why claiming otherwise would make
§20's checksum sampling compare against content the target does not hold.

What is worth keeping: **the repair has to reach every path a row can take, or
it reaches only the rows that did not need it.** The 2026-09-12 fix was
correct and incomplete in a way no test caught, because the test that covers
the failure path seeded the row WITH an identifier first — so the update
branch never had anything to repair and passed without proving it. The new
tests seed a blank row the way an older worker actually wrote one.

**2026-09-13, evening: A COUNTER THAT NEVER MOVED — the first real pass met its
own screen.**

Rob ran the screen built this morning against the live Google→Nextcloud
mapping: 7,468 items, a pass that took about twenty-seven minutes. Twice he
reloaded and sent a screenshot — 2,000, then 3,000, then 3,500, then 5,000 —
and then said the thing that named the defect:

> *"I just don't see some indicator that it's still running/in progress."*

He was right, and the roundness was the clue. `BATCH = 500` governs both halves
of `run-confirmation-pass.ts` — one read page, one flush of findings — so the
derived headline can only ever land on a multiple of 500 while a pass runs.
Every figure he saw was a real, current count. **Nothing was stuck; nothing on
the page said so.**

Two causes, and the second is the one that mattered:

1. **The run row never learned anything.** `runConfirmationPass` wrote
   `itemsProcessed` at `finishRun` and nowhere else, so for twenty-seven
   minutes the row read `0`. That row is precisely where
   `operating-contract.ts` sends a screen watching a pass — *"which reads one
   row"* — and `Confirmed.tsx`'s own docblock already said *"the pass's own
   progress is a run row, which is cheap"*. The design was right and the
   number was never written.

2. **The watch could not find its own pass.** `toRunReport` collapsed seven
   run kinds into `type: 'full' | 'delta'` and dropped `kind`, which
   `openapi.yaml` has published since the endpoint shipped. So the screen
   asked *"is ANY run open"* — true for ever on a mapping in the continuous
   lane — and the only thing that could end the watch was a timer. That timer
   was five minutes. **Against a twenty-seven-minute pass it expired with the
   account a fifth checked**, which is why Rob was reloading by hand: the
   watch had been dead for twenty minutes.

So: `RunStore.noteProgress` merges counters onto an OPEN run (`||` on jsonb,
scoped to `status = 'running'`, so a flush racing a finish cannot contradict
the outcome already served); `PROGRESS_EVERY = 100` notes on a cadence chosen
against the measurement — a write every twenty seconds or so at the observed
rate, one UPDATE per hundred target round trips; `toRunReport` serves `kind`;
and the watch ends on the CONFIRM run's own status, with the cap demoted to a
safety net at one hour.

Three things are worth keeping beyond the fix.

**A progress note can never end the pass it reports on.** The call is wrapped
in `.catch` inside the loop, because everything in that loop is inside the try
that closes the run as `failed` and rethrows. Rule 3 says what was confirmed
before a failure stays confirmed; a pass dying of its own progress report would
discard every answer bought and not yet flushed, over a number on a screen.

**CHECKED and VERIFIED are different numbers, and the screen now shows both.**
`itemsProcessed` counts items the pass has WALKED; the headline counts only
what the target confirmed by hash. They differ on purpose, and labelling the
progress figure "verified" would have inflated the claim on the one page
somebody deletes their originals from.

**The watch needed the id of the run that came before it.** The press and the
worker opening its row are not simultaneous, so a poll landing in that gap
finds the pass that finished last week and would read its `success` as this
one's. `start` reads `/runs` BEFORE pressing and excludes that id — and only
when it is already CLOSED, since an open one is the pass this press will join.
An id rather than a timestamp: the browser's clock and the server's never have
to agree.

The reload case fell out of the same change. A pass belongs to the server, not
to the tab, so the watch now starts from `lastPass.state === 'running'` on
mount as well as from the button — somebody who presses it, shuts the laptop
and comes back is owed the sight of it working.

**2026-09-13: THE SCREEN — T2's last slice, and what building it found.**

`apps/web/src/pages/Confirmed.tsx`, at `confirmed` and
`mappings/:mappingId/confirmed` — the two mount points Verify and the queues
use, for the same reason. `queuePathFor` grew `confirmed-list` and `confirm`
rather than a fourth path helper: both servers already take exactly this
split, and the union is about URL shape, which is what that function decides.

Four things on it are decisions rather than layout, and all four come out of
this workplan's own rules:

1. **Nothing polls the list.** `GET .../confirmed-list` walks every item,
   because the headline is derived at read time and not stored. So the button
   starts a pass, a watch polls the cheap `/runs` route, and the expensive
   read happens exactly once when no run is open. The watch was **bounded at
   sixty polls**, because it asked "is any run open" and a mapping in T1's
   continuous lane keeps opening sync runs, so quiet may never arrive.
   *(Superseded the same evening: `RunReport` now carries `kind`, so the watch
   ends on the CONFIRM run's own status and the cap is a safety net at an
   hour. Five minutes had expired mid-pass on a real account — see the
   slice-10 entry.)*
2. **The states are words, not a scale.** `unchecked`, `missing` and
   `never-placed` each carry their own word and their own sentence, and
   `byte-hash` / `fingerprint` are named rather than ranked. §7e's whole
   argument is that these are different questions; rendering any two alike is
   how somebody empties the wrong folder.
3. **A blank identifier says it was never RECORDED.** This is the correction
   of 2026-09-12 reaching the screen. Rows written before that date carry
   `natural_key = ''` and cannot be backfilled, so the cell says *name not
   recorded* with the reason in a hover, and fills itself in when a later pass
   re-walks that item — *on the SUCCESS path only, until 2026-09-13; a row
   that kept failing took `recordFailure`'s update branch, which repaired
   nothing. See the entry below.* On the owner's live migration that is 1,229 contact
   rows and 160 file rows today; a blank cell there would read as *this item
   has no name* on the one page where that is a frightening thing to read.
4. **A failed pass does not date the page.** `lastPass.state === 'failed'`
   renders "the check stopped at …" with the reason, never "checked at …" —
   dating the document by the moment it stopped being trustworthy is the worst
   kind of almost-honest.

Thirteen tests, four of them proved by mutation: a blank identifier rendered
blank, an unbounded watch, a failed pass dated as checked, and a headline
stating `verified` where the total belongs. Each was caught by exactly one
test. The paging guard's lesson from slice 8 is honoured in the cap test
itself: it ADVANCES a bounded number of timers and asserts, rather than
looping until the watch stops — a guard of the second shape would hang on the
bug it exists to catch.

| Task | Status | Notes |
|---|---|---|
| T0 The owner's decision | ✅ **D1 and D4 taken 2026-09-09** | D1: the continuous lane yes, the drain not yet. D4: after cutover we do not delete in the target on the strength of a source change — and the detector does not run, per §4D. D2/D3/D5 park with T3. What is left of T0 is **the words** (T5), not a decision. |
| T1 The continuous lane | ✅ **Slices 1–3 built 2026-09-10.** The lane exists in every vocabulary, runs with the deletion detectors absent, and can now be ENTERED: `PATCH /api/migrations/:id` admits `continuous`, offered on the Finish page from `cutover` or `done`, behind two presses and the sentence D8 settled. **2026-09-20:** the route is `PUT`, and the screen's press sent `PATCH` — no handler answered it, so for ten days the lane could be entered from a curl and never from the Finish page. Fixed with [ADR-0049](../adr/0049-a-door-that-asked-nobody.md) (0101 T7); the verb is pinned by a web test, and the door now asks the lifecycle. | A mapping that keeps copying after cutover, **deleting nothing**. Its first design constraint is D4's rule: the deletion detector does not run in this phase at all. Proof obligation is the refusal, not the copy. |
| T2 The confirmed list | ✅ **Merged** as #908, #912, #914, #916 and #918 to #921 (slices 1–8), #935 (slice 9) and #937 (slice 10), the last on 2026-09-13 (corrected 2026-11-01; *was:* 🔨). **Slices 1–8 built 2026-09-10/11**: what a row may claim, the machinery, migration 0045 + the store, the job that runs it, `readerOverTarget` — a real target asked one item at a time — D9's budget, shared with the migration and stopping the pass rather than painting the rest `unchecked`, and D10's list itself: headline, every non-verified row, the total stated, and a full CSV export, both served behind `authenticate` and never to a 0122 view link. Four seams did not fit when connected and all four are recorded in §7e. **Slice 9, the SCREEN, built 2026-09-13**: `apps/web/src/pages/Confirmed.tsx` at the two mount points the queues use, a tile on the mapping hub, and the words in both languages. Nothing polls the walk — the button starts a pass, a bounded watch reads the cheap `/runs` route, and the expensive read happens once when it lands. **Slice 10, 2026-09-13 evening**: the first live pass (7,468 items, 27 minutes) found the run row it was sent to poll had never been written mid-pass and the watch could not tell its own run from a sync run — `noteProgress`, `RunReport.kind`, and a watch that ends on the confirm run rather than a five-minute timer. **T2 is done.** **2026-12-23:** a read-back goes in parts, so it finishes on an account of any size (Status). **2026-12-31:** it finds a copy where it stands, as the check does (Status). | "These N items are in your new home, verified by hash." No deletion by us — §3b's trap is closed by D4. **Since 2027-01-01** the type of an item stands on one line there. In a narrow window it was broken in two, for a cell that may break anywhere gets no width of its own |
| T3 The drain | ⏸️ **Deferred by D1 (2026-09-09)** | Removal at the source. Revisit once T1 has run against real accounts for a while — the owner's own condition, and the plan's recommendation. D2 (which platform) and D3 (the window) are parked with it. |
| T4 The attributed tombstone | ⏸️ **Deferred with T3** | A deletion we caused is not a deletion we observed. §3's second wall — needed only once something of ours deletes. |
| T5 The words | ✅ **Done but for D5**, which defers with T3: the lane's half merged with #917 (2026-09-10), T2's with #935 (2026-09-13) (corrected 2026-11-01; *was:* 🔨). **The lane's half done 2026-09-10** (D8): the pricing page's "finishing lowers your bill" paragraph gained the exception beside it, and `lane.*` says it again where the switch is — including that deletions at the source stop being mirrored. The drain's consent (D5) defers with T3. **T2's half landed 2026-09-13 with the screen**: each row state carries its own word and its own sentence, `byte-hash` and `fingerprint` are named rather than scored, and the headline says what "verified" covers. **Left: nothing but D5, which defers with T3.** | A person must be told that a mapping keeps copying after cutover, that deletions at the source are no longer mirrored and why, and what "verified" covers. |

## Why this exists

Every task in this repository so far has been **additive**. A bad copy costs bytes and an
apology; a missed item is found by verification and copied next pass; even `applyDeletion`
removes only *our own copy on the target*, which is by construction not the last one.

This plan is different, and it is worth being blunt about the difference in the first
paragraph rather than the fifteenth: **it is the only feature this product has ever
considered where a bug destroys the customer's originals.** Everything below — the phases,
the evidence rules, the gates — exists because of that one sentence.

### What the owner actually spotted

The insight is not "delete the source too". It is that **for the platforms in question the
source is not a store, it is a tap.**

Android's photo backup keeps uploading. Desktop Drive clients keep syncing. So a one-time
migration out of Google Photos is stale the morning after: the person's phone refills the
account they just left. Under the current product they have two options, and both are bad —
turn the backup off and lose the convenience that made them use it, or keep paying Google to
hold a growing copy of everything while also paying for their new home.

A continuous lane makes Google a **conveyor belt** rather than a home. That is the thing
that makes leaving actually stick, and no amount of one-time migration achieves it.

## 1. The blocker on the motivating example, first

**Google Photos cannot be drained.** Not "not yet" — there is no API.

- There is no deletion method for a person's own media items in Google's Photos Library
  API. An application may modify only items it created itself.
- Since **31 March 2025** the Library API does not read a person's library at all for
  general access, which is why [0116](./0116-the-data-they-give-the-person-not-us.md) exists
  and why the only route to those bytes is a Takeout the person downloads.

So for the example the owner gave — photos, on Android, auto-uploaded — neither half of the
drain is available. Not the read, not the delete.

> **Owed before T3 is planned in detail** (0105's never-guess rule): re-read Google's Photos
> Library API reference and confirm both statements against the published page, with the
> date. They are stated here from this repository's own prior research (0112, 0116) and
> should not be re-used a third time without being re-checked.

What *is* available for Photos is T2, and it is not a consolation prize: after an archive
import, tell the person **exactly which items are confirmed present in their new home, by
content hash**, and let them delete in Google's own app, which is the only place they can.
That turns the frightening part of leaving — *am I sure it is all there?* — into a list.

The genuine drain candidates are the file stores whose APIs do delete: **Drive, Dropbox,
OneDrive/SharePoint, Box**. All four are already sources this product reads.

## 2. This inverts the deepest rule here, and that is a decision, not a detail

Hard rule 2. And the retraction of `bidirectional` and `asymmetric` on 2026-08-03 (owner
decision, 0026 T3 rows 7–8), whose stated reason was:

> writing changes back to the source would mean modifying the system being migrated away
> from.

Deleting from the source is the strongest possible form of writing back. The refusal in
`CreateMappingSchema`'s `mode` enum still says so today, in the message a person gets.

This plan does not argue that rule was wrong. It argues that **the rule is about a
migration, and a drain is not a migration** — it begins where the migration ended, the
target is already the home, and the person has asked for the source to be emptied rather
than preserved. That is a coherent position and it may still be the wrong one to take. It is
D1, and it belongs to the owner alone.

## 3. The conflict the owner named, which is worse than it looks

Today a file in the **source's bin** is positive evidence of deletion (`trashed`, the middle
`DeletionEvidence` class), and `ports.ts` permits it to gate a destructive action: we mirror
that deletion onto the target. OneDrive is stronger still — its delta stream reports
deletions outright, which is `reported`, the top class.

Now add a drain. We delete an item at the source because the target holds it. On Drive,
Dropbox, OneDrive and Box, "delete" means **move to that platform's own bin**.

### 3a. The loop

1. The drain removes an item from the source. It lands in the source's bin.
2. The next pass reads the source's bin and finds it. That is `trashed` evidence — or, on
   OneDrive, `reported`.
3. The deletion detector concludes the person deleted it, and applies that to the target.
4. **The item now exists nowhere.**

Every step behaves exactly as designed. Nothing errors. The product eats the customer's
library one pass at a time, and the run report says it is mirroring faithfully.

A hard delete instead of a bin delete does not escape it: the item is simply absent, becomes
`inferred` after `DELETION_CONFIRMATIONS` complete scans, and although gate 3 bars
*applying* an inferred deletion, it is still **reported to the customer as a deletion at
source** — which is a lie, because we did it.

### 3b. And it is not about who does the deleting

Consider T2, where this product deletes nothing and the person deletes in Google's own app,
acting on our list of what is safe. Their deletion is genuinely theirs. The bin evidence is
genuinely theirs. And a live mirror would still propagate it to the target and destroy the
copy we just told them was safe.

So the conflict is not caused by the drain, and building the drain carefully does not avoid
it. The real finding is one layer down:

> **A deletion at the source means something different before cutover and after it.**
>
> Before: *I no longer want this.* Mirror it.
> After: *I no longer need this **here**.* Mirroring it is the opposite of what was meant.
>
> The bin cannot tell those apart, because they look identical in it.

### 3c. Today this is safe by accident, and the accident is the design

It is worth stating plainly that **this is not a live defect**: only mappings with status
`active` run passes (selfhost tick, `apps/selfhost/src/index.ts`), and a mapping in
`cutover` or `done` runs nothing at all. So a customer tidying their old Drive after moving
is not mirrored, because nothing is watching.

That accident is exactly the rule §3b asks for, enforced by the crudest possible means:
after cutover, we stop looking. Which yields the design constraint that governs everything
below:

> **A drain must not run in the phase where deletion-mirroring runs.** It cannot be a flag
> on an `active` mapping, because that reintroduces the window the lifecycle currently
> closes by stopping.

## 4. The scenarios, and which of them are coherent

Five shapes were considered. Two work, one works with new machinery, two do not.

### ✅ A. Phase separation — mirror, then drain, never both

The mapping's lifecycle already distinguishes the two meanings. Make it explicit rather than
incidental: a **drain is a lifecycle phase**, entered only from `done`, in which

- new items are still copied from source to target (that is the conveyor);
- **deletion detection is off entirely** — not overridden per item, not gated, *off*, because
  after cutover the source is no longer the authority on what exists;
- removal at the source is what the phase is for.

The conflict dissolves rather than being managed, because the two behaviours belong to
different phases and running both at once is incoherent regardless of any bin.

**What it costs, stated honestly:** an item the person deletes at the source during the drain
window, before it has been copied, simply never arrives on the target. That is correct — but
it is also the one case where "we did what you meant" depends on timing, and the walkthrough
must say so.

### ✅ B. Attributed tombstones — a deletion we caused is not one we observed (T4)

Needed even under A, as the second wall and for the receipt. The ledger already holds a row
per copied item carrying the source's own ref. A drain stamps that row: *removed from source
at T, because the target confirmed the bytes at hash H.* The deletion detector asks the
ledger before treating any absence or bin entry as evidence.

This product already attributes actions it took (`system:auto-apply` audit rows, ADR-0031).
This is the same idea one layer down, and it is what lets the customer be shown a list of
what we removed — which they are owed regardless.

### ✅ C. The rolling window — drain only what arrived after cutover

The narrowest useful version, and it fits the motivating case exactly. What refills the
source is **new** items from the phone. Items that predate cutover are the person's history,
migrated once, and there is no ongoing reason to touch them.

Draining only post-cutover arrivals means **we never delete anything the person owned before
they hired us**. That is a very large reduction in blast radius for a very small reduction in
value, and it is the default this plan recommends.

### ❌ D. Drain with mirroring left on, made safe by better gates

The shape that looks reasonable and is not. Any gate strong enough to tell our own deletion
from the person's needs B anyway — at which point A is simpler and does not depend on the
gate being right every time. And per §3b, mirroring after cutover is wrong even with no
drain, so this preserves a defect in order to work around it.

### ❌ E. "Free up space" by expiry rather than deletion

Attractive because it sounds gentler, and empty: no file platform here exposes a retention
policy a third party can set. It collapses into T2 — telling the person what is safe — with
extra words.

## 5. If T3 is built, the evidence rule is already written down

ADR-0030's relocation rule is: *the old copy is removed only after the target itself confirms
the bytes exist under the new key.* A drain is that same rule with the old copy in a
different **account** rather than a different path. So the bar is not new; it is re-read
across an account boundary:

- **Confirm by re-reading the target**, comparing content hash — never "we wrote it and got a
  200". The gate is the target's answer, not our memory of our own request.
- **Delete to the source's own bin** wherever it has one, so the customer keeps their own
  30-day undo. This is *not* a weakening: it means our worst case is recoverable by them.
- **A settling period.** Nothing that arrived this pass is drained this pass.
- **A rolling window** (§4C): post-cutover arrivals only, by default.
- **Per-pass cap and the mass breaker** (`MASS_DELETION_FRACTION`), because a correlation
  failure in bulk is exactly what the per-item argument satisfies.
- **Attributed, audited, and in the digest** — what was removed, when, and the hash that
  justified it.
- **Armed separately**, after `done`, never inherited from the migration and never implied by
  `allowApplyDeletions`, which is a different capability against a different account.

Note what quota does **not** do: a Drive deletion moves to Trash and the storage is not freed
until the bin is emptied or 30 days pass. So "frees your Google storage" is not true on the
day it runs, and the words must not say it is.

## 6. The owner's decisions

**D1 — is this a product this company sells at all?** It inverts the retraction of
2026-08-03. Everything else here is downstream.
*Recommendation: **the continuous lane yes, the drain not yet.*** T1+T2 deliver most of the
value at almost none of the risk, and T2 is the only thing that can ever exist for Photos.
Revisit T3 once T1 has run against real accounts for a while.

> ✅ **TAKEN 2026-09-09, as recommended.** *"yes to T1 + T2, not yet to the drain."* The
> owner also asked whether this is only for after the cutover: **yes**, and definitionally
> so — T1 before cutover is just the migration, and T2 is what you hand somebody once they
> have moved. Revisit trigger unchanged: T3 comes back after T1 has run against real
> accounts for a while.

**D2 — if the drain is built, on which platforms?** Drive, Dropbox, OneDrive, Box are
possible; Photos is not.
*Recommendation: **one platform first**, whichever the first customer actually asks for.*

**D3 — the window.** Everything, or post-cutover arrivals only (§4C)?
*Recommendation: **post-cutover arrivals only**, with "everything" as an explicit later
decision that needs its own consent.*

**D4 — where mirroring stops.** Make §3b explicit — deletion detection off in the drain
phase — or leave the lifecycle's incidental protection to carry it?
*Recommendation: **make it explicit**, whatever is decided about D1. It is a one-line rule in
a place somebody will otherwise "fix" by making the drain phase run passes.*

> 🔨 **NOW THE LIVE DECISION, and wider than drafted (2026-09-09).** D1 deferred the drain,
> which looks like it defers D4 too. It does the opposite. The protection in §3c is that
> after cutover **nothing runs**; T1 is a mapping that keeps running after cutover, and T2
> hands someone a list they will act on inside the source's own app. Either one restores
> the §3a loop without a drain existing anywhere — §3b said as much and it was easy to read
> as a remark about the drain. It is not.
>
> So the question is no longer *"off in the drain phase?"* but **"off after cutover, in
> every phase that keeps running?"** — and the answer gates T1's first line of code rather
> than T3's.
>
> *Recommendation, unchanged in substance and now urgent: **make it explicit.** Deletion
> detection does not run after cutover. Not gated per item, not overridden, off — the same
> words §4A already uses for the drain phase, for the same reason: after cutover the source
> is no longer the authority on what exists.*
>
> ✅ **TAKEN 2026-09-09, as recommended.** *"indeed, after cutover the source is no longer
> the authority on what exists, so we will not delete in target based on changes in the
> source."*
>
> The owner stated it as an outcome; §4D fixes the mechanism, and the two are kept together
> deliberately, because the outcome is reachable by a gate and the gate is the thing this
> plan rejected. **The detector does not run.** A phase in which the code is absent cannot
> be wrong on a Tuesday; a filter can.
>
> Scope, in one line for whoever implements it: **off after cutover, in every phase that
> keeps running** — T1's continuous lane today, the drain if it is ever built.
>
> Consequence, for T5's words rather than for the code: a post-cutover deletion at the
> source leaves the target copy in place. Correct, and the opposite of pre-cutover
> behaviour, so it has to be said. Whether we also *report* the divergence ("N items you
> removed at the old provider are still in your new home") is open and belongs with T5.

**D5 — the consent.** Deleting a customer's data on a schedule is not the same permission as
copying it.
*Recommendation: **a separate, named, re-confirmable consent**, with the first drain
run reported before it becomes routine.*

---

The two below were not in the original draft. They surfaced on 2026-09-09 while surveying
where T1 and T2 actually attach (§7), and both are the same kind of thing: a question that
sits inside an authorised task, that a programmer would otherwise answer by accident.

**D6 — does a mapping in the continuous lane hold a billing slot?** 🔨 **OPEN — blocks T1's
schema, not its logic.**

ADR-0014's occupancy axis is *paths at once*, and `holdsASlot` is `active || paused`
(`packages/ledger/src/path-lifecycle-store.ts`), whose own module comment calls it *"the one
rule the tier calculator, the honesty surface and any future invoice all have to agree
on"*. Every state in that vocabulary belongs to a migration, which is a thing that ends.
**The continuous lane is a path that does not end**, so whichever way this goes, a pricing
axis built for a finite job acquires an infinite one.

And it is not only a code change. `PATH_STATES` is documented as *"ADR-0014's five, in the
order a path travels them"* — `ready, active, paused, cutover, done`. A sixth is an
**amendment to a published ADR**, and ADR-0014 has been amended for pricing before
(2026-08-20, metered → tiers). So the answer here decides a document, not just a constant.

- **(a) It holds a slot, like any other path.** The tier stands as it is; a customer running
  a belt keeps paying the tier that belt occupies. The machine genuinely is working for
  them, month after month.
- **(b) It holds no slot.** After cutover the lane is free. Generous, and it makes leaving
  stickier — but an unmetered resource is a resource somebody eventually leaves running by
  the hundred, and this one costs real bytes every pass.
- **(c) Its own line, priced separately** — the honest shape if the answer is "yes but not
  at migration rates", and the most work.

*Recommendation: **(a)**, on the grounds that it needs no new machinery and no new words on
the invoice, and that the occupancy really is occupancy. But it carries an obligation that
is not the code's: **the customer has to be told before they enter the lane that their bill
does not stop at cutover.** Somebody who believes the price ends when the migration ends and
finds a tier still charging is a complaint, and a fair one. That sentence belongs to T5.*

> ✅ **TAKEN 2026-09-10, as recommended.** *"a. yes it holds a slot"*.
>
> Built the same day: ledger migration 0044 widens BOTH vocabularies together —
> `mailbox_mapping.status` and `path_lifecycle.state` — because widening one leaves a lane
> that runs while billing believes those paths ended. `holdsASlot` returns true for
> `continuous`, and ADR-0014 is amended, since `PATH_STATES` is documented there as "ADR-0014's
> five" and this makes it six. The capacity sentence gains its third clause: a paused path is
> reserved capacity, a finished path is released capacity, **a continuous path is occupied
> capacity that is never released.**
>
> **The obligation travels with the decision and is not discharged yet.** T1 must not ship a
> door into the lane until T5 has the sentence that says the bill does not stop at cutover.
> The guard holds ADR-0014 to carrying that sentence, so it cannot quietly go missing.

**D7 — how much does T2 re-read, and what does the list say for calendar and contacts?**
🔨 **OPEN — blocks T2's first line.**

§5's rule is that our memory of our own write is not the gate; §7d establishes that the
target-side comparison T2 needs **is** available and algorithm-safe for files and mail (both
sides are our SHA-256). So this is a cost question after all, plus one thing that is not:

- **(a) Confirm every item** by re-reading it from the target. What a list somebody deletes
  on actually deserves. For a family-sized file account it is a full download **from the
  target** — hundreds of gigabytes and hours, per list.
- **(b) Confirm presence for every item from the listing** — which is cheap, since the
  target's listing already carries name, size and often a hash — and re-read a bounded
  sample. Much faster, and a strictly weaker claim.
- **(c) Presence and size only**, said in exactly those words.

*Recommendation: **(a) for files and mail, offered as a job the person starts and we report
on, rather than something that must finish before the list appears.*** The cost is real but
it is once per migration, at the moment somebody is deciding whether to delete their
originals — the one moment in this product where paying for certainty is obviously right.
(b) is the fallback if (a) turns out to be intolerable in practice, and it must then be
labelled as a sample rather than a confirmation.

> ✅ **TAKEN 2026-09-10, as recommended.** *"approved: (a) — confirm every item by re-reading
> it from the target, for files and mail, offered as a job the person starts and we report on
> rather than a wait before the list appears."*
>
> Note for whoever builds T2: the owner approved this recommendation **as corrected**. An
> earlier draft of D7 recommended (b) and carried a research debt against Drive, Dropbox and
> OneDrive; that draft asked the wrong side of the migration and is withdrawn — see the
> provenance note in §7d. Nothing about (b) is authorised.

**And the part that is not a cost question:** for **calendar and contacts** there is no
byte-hash claim available at all (§7d), by design and permanently. Whatever (a)/(b)/(c)
decides, T2's list has to carry two kinds of row and say which is which — the fingerprint
claim is real but weaker, and presenting it as the same thing would be the most dangerous
sentence in the product.

*One thing D7 does not get to decide either way: **whatever "verified" turns out to mean, the
list says so on its face.** A person deleting their originals on the strength of a list is
owed the definition next to the number, not in a footnote. That is the T2 half of T5's
words, and it is not optional in any branch.*

### D8 — T5's sentence, and what the lane costs (TAKEN 2026-09-10)

The question put to the owner: the lane holds a slot (D6), but `pricing.md`
publishes *"Finishing lowers your bill, automatically… the tier falls on its own"*
— which the lane makes **false as published**. So this was never "add a
sentence"; it was "decide what the lane costs, then correct a live promise".

Three shapes were offered: **(a)** the full slot D6 already decided; (b) a
reduced belt rate; (c) free while a real migration also runs.

> ✅ **(a), as recommended.** *"1: a"*

The recommendation's reasoning, kept because it is the reason the other two were
not taken: the machine really is working every month, (a) was already coded, and
(b)/(c) buy a kinder sentence by spending the page's two-numbers-decide-your-tier
simplicity, which is its main asset.

**Built the same day**, and the shape of the telling matters as much as the
words: the exception sits BESIDE the promise it qualifies, not in a footnote,
and it is repeated on the screen that offers the switch — because most people
never read a pricing page twice, and the act happens on the screen.

### D9 — does a confirmation pass share the migration's budget? (TAKEN 2026-09-10)

D7(a) re-reads every item's BYTES off the target. 0090 already built byte-aware
daily budgets and refuse-before-the-lockout. So: one budget or two?

> ✅ **(a) it shares the tenant's budget.** *"2: a"*

The limit belongs to the PROVIDER, not to us, so splitting it into two budgets
is pretending we have twice the allowance we do. The cost is real and is
accepted: a large confirmation will slow a migration running at the same time.
That slowdown must be **visible** rather than avoided — a person who pressed
"confirm everything" and finds their copying crawling deserves to see why.

**Not yet built.** This lands with the route that starts a pass (T2's next
slice); until something can start one, there is nothing to budget.

### D10 — what the confirmed list shows, and who may see it (TAKEN 2026-09-10)

Two halves, both put to the owner because both are about what a person is owed
rather than what is cheap.

**How much.** A list of a hundred thousand verified files is unusable; §7c warns
that silently omitting rows "tells somebody their library is smaller than it is".

> ✅ **(a): a headline count, every row that is NOT verified, the total stated,
> and a full export.** *"3: a, the recommended"*

Nothing is omitted from the account — the total says how many there are — and
what is on screen is the part somebody can act on.

**Who.** Does 0122's view-link holder — somebody with no account — see it?

> ✅ **(a): no.** *"view-link holder: a"*

The view link carries counts and states; a per-item list is CONTENT, and that is
the rule the link was built on (0122 §2). Same shape as 0122 T8, which is
deferred for the same reason: it is a question about authority, not about API.

**Built 2026-09-11 (T2 slice 8), server side.** `GET .../confirmed-list` answers
the headline, the non-verified rows (bounded, and saying so) and the total;
`GET .../confirmed-list/export` answers the whole account as CSV. The second
half of the decision is kept STRUCTURALLY rather than by a check: both live
under `migrations/` behind `authenticate`, and the view link is a different
router that grants counts and states and never a natural key. **Left: the
appliance's half and the screen** — and the screen must not ship first, for the
reason the route-parity guard already carries.

**Corrected 2026-09-12 — the list could not say WHICH item, and had never been
able to.** D10's whole argument for carrying `naturalKey` at all is that *"a
list that cannot say which item is missing is not a list anybody can act on"*.
The column it reads, `item.natural_key`, was written in exactly two places in
the repository — `PgLedger.recordIfAbsent` and `PgLedger.recordFailure` — and
both hardcoded `''`, under the comment *"Will be set by caller if needed"*. No
caller ever could: `LedgerRecord` had no such field. So every row in every
domain, since migration 0001, carried a blank there, and the list and its CSV
export rendered it faithfully.

Found from the other end — two contact failures on the owner's live Google →
Nextcloud migration could not be identified on the Failures page — which is the
same column and the same cause.

`naturalKey` is now carried on `LedgerRecord`, supplied by all five domains and
by the three DAV writers that can win the `recordIfAbsent` race, and written at
both ledger sites. **Existing rows cannot be backfilled by a migration** — the
plain text is not recoverable from its own sha256 — so `recordUpdate` treats a
stored `''` as "nothing recorded" and takes what a later pass hands it: an
existing migration repairs itself row by row as its source is re-walked.

## 7. T1 and T2, as they have to be built HERE (added 2026-09-09)

D1 and D4 authorised these two and settled what they must not do. Neither says where they
attach to this codebase, and both turn out to contain a question that is not a
programmer's to answer. This section is the survey — every claim below was read out of the
tree on 2026-09-09, with the file and line, so the build is execution rather than
invention — and the two questions are raised as **D6** and **D7** in §6.

### 7a. T1 — where the phase attaches

**A fifth lifecycle value.** `mailbox_mapping.status` is `active | paused | cutover | done`
(managed migration 0001's CHECK, `packages/ledger/src/schema-pg.ts`). The continuous lane
is a phase, per §4A, so it is a fifth value — `continuous` — entered from `cutover` or
`done` and left to `done`. Not a flag on `active`: §3c already rejected that, because a
flag reopens the window the lifecycle closes by stopping.

**Three places decide today whether a mapping runs, and all three say `active`:**

| where | what it does now | what T1 needs |
|---|---|---|
| `apps/selfhost/src/index.ts:842` | `if (status === 'active') scheduleMapping(m)` | schedules `continuous` too |
| `apps/selfhost/src/index.ts:2686` | the manual trigger answers **409** `mapping is '<status>', not 'active'`, hinting *"A mapping in cutover or done no longer syncs"* | the hint stops being true for one value, and must say so |
| `packages/shared/src/lifecycle.ts` | `isAfterCutover(status)` = `cutover \|\| done` (#899) | `continuous` joins it — it IS after cutover, and that membership is what makes the detector absent |

That last row is the load-bearing one. D4's rule is expressed as "after cutover"; if
`continuous` is not *in* `isAfterCutover`, the lane runs with the detector present and §3a's
loop is back with no drain anywhere. **Adding the status and adding it to `isAfterCutover`
are one commit, never two.**

**Two vocabularies, not one, and it is easy to miss.** `mailbox_mapping.status` is
`active, paused, cutover, done`; `PATH_STATES`
(`packages/ledger/src/path-lifecycle-store.ts`) is `ready, active, paused, cutover, done` —
five, with a `ready` the mapping has no equivalent of. 0109 T1 built the per-path store
precisely so a path can end on its own, and its module comment records that the routes
still read the mapping's column. **T1's new value has to land in both**, or the lane runs
while the billing ledger believes those paths ended at cutover. Which is D6.

### 7b. T1 — what "absent, not gated" means in this code

Deletions reach the target through three sites, all read on 2026-09-09:

- **`detectPathKeyedMoves`** (`packages/core/src/domain-sync.ts:1929`) — absence and move
  correlation for path-keyed domains. This is where `deletions` come from for files.
- **the reported stream** (`domain-sync.ts:1700`) — a source that announces its own
  deletions, which is OneDrive's delta.
- **`applyDeletion` / `autoApplyRelocations`** (`packages/orchestration/src/orchestration.ts:528`,
  `:1078`) — the application, gated on `allowApplyDeletions`.

§4D rejects the third as the place to stop, and it is right to: `allowApplyDeletions` is a
gate, and a gate can be wrong once. **Absence means the first two are not called.** The pass
for a mapping in `isAfterCutover` is assembled without them, so there is no code path — not
even a disabled one — that can produce a deletion.

**The test that tells absent from gated**, which is the definition-of-done rule D4 added:

> Set `allowApplyDeletions: **true**` on a `continuous` mapping — the switch that normally
> enables everything above. Delete an item at the source. Run a pass. Assert the target copy
> is untouched **and that the pass reports `deletions: 0`**.

A gated implementation passes the first half and fails the second: it reports "1 detected, 0
applied". Only absence reports nothing detected. Turning the switch **on** is what makes the
test mean something — a test that leaves it off proves only that the default is off.

### 7c. T2 — the ledger cannot make this claim yet, and that is the whole task

T2 hands somebody a list they will delete on the strength of. §5's rule for the drain
applies with full force to the list as well, because the consequence is identical:

> Confirm by re-reading the target, comparing content hash — never "we wrote it and got a
> 200". The gate is the target's answer, not our memory of our own request.

What the ledger holds per item (`item`, `packages/ledger/src/schema-pg.ts`):
`contentHash` — **the source's hash at copy time**; `targetRef` and `targetVersion` — our
memory of our own write; `status`, `lastSyncedAt`. There is no target-side confirmation
anywhere in the row. `verification.ts` re-reads the target, but it is **sampled** (5% by
default, `checksumSamplePercentage`) and answers per domain, not per item. A sample cannot
tell one person which of their files is safe.

So T2 is not a query over existing data. It is a **confirmation pass** that re-reads the
target per item, plus somewhere to record what it found, plus the list.

Two item states need naming before the list can be honest:

- **`adopted`** — *"Already on the target under our natural key; nothing was written"*
  (migration 0017).

  > **Corrected 2026-09-10 (T2 slice 1), and the correction changes the design.** This
  > paragraph used to end *"We never wrote these and never hashed them."* Read out of
  > `domain-sync.ts`, that is wrong on both halves, and **two different rows wear the
  > status**:
  >
  > - **adopted at first sight** (`:1426`, `status: result.adopted ? 'adopted' : …`) — the
  >   target already held an item under our natural key, so nothing was written; but the
  >   source item HAD been fetched and hashed, and `contentHash: ch` on that row is our
  >   SHA-256 of the SOURCE's bytes.
  > - **adopted by conflict** (`:1399`, `recordUpdate({ ...rewriteOf!, status: 'adopted' })`)
  >   — we wrote this item once, the customer has since edited our copy, and hard rule 2
  >   leaves it alone. The row keeps the `contentHash` of what **we** wrote, and the target
  >   has deliberately moved away from it.
  >
  > The ledger cannot tell the two apart after the fact: same status, same columns. So the
  > naive comparison — `item.contentHash` against a re-read — answers a different question
  > for each, and for the second it is **expected to differ**. A list that ran it would
  > report a customer's own edited file as changed, in the one document where alarm is most
  > expensive.
  >
  > Hence the row state `yours`: on the target, and the bytes are the customer's. True of
  > both shapes, it is what the person needs before deleting, and it claims nothing it
  > cannot support. An adopted row is therefore **never `verified`**.
- **`skipped`** and **`left_behind`** — never placed. They must not appear as confirmed, and
  a list that silently omits them tells somebody their library is smaller than it is.

**How much of the library that re-read touches is D7**, and it is a cost question, not a
correctness one — which is exactly why it is not settled here.

### 7e. What building the pass found that writing the words did not (2026-09-10)

Slice 1 built the vocabulary first on the grounds that the dangerous failure is a pass which
succeeds and says the wrong word. Slice 2 proved the point from the other side: the machinery
found two things the words were missing, and both are about the same reader.

**1. There was no way to say "we could not tell".** `TargetAnswer` had two arms — on the
target, and not on it — so a timeout, a 500 or a dropped connection had nowhere to go but
`{ onTarget: false }`, which `rowFor` reads as **`missing`**: *we placed it and it is gone.*
That is the loudest row on the list, on the document somebody deletes their originals from,
produced by a network blip. `ports.ts` already states the rule for the write side —
*"treating an outage as absence is how a removal gets authorised by a broken network"* — and
this is the same rule on the reading side, where the consequence is worse: on the write side
the product acts, and here a person does.

So `{ unreachable: true }` and the row state **`unchecked`**, honoured **before** the status
switch. That ordering is deliberate and guarded: `skipped` would answer `never-placed` from
the ledger alone and be right, and the list would then quietly mix rows we checked with rows
we did not.

**2. D7's cost half needed a boundary, and the boundary needed a reason.**
`needsTargetRead(status)` waives seven of the ten statuses: nothing was placed, the bytes are
the customer's, or we removed our own copy. Reading the target for those would spend a
request per item to learn nothing, on the one pass whose cost was a decision.

What makes that safe is not obvious and is therefore asserted: **wherever the waiver applies,
`rowFor` produces the same row for every answer the target could have given.** The guard
sweeps it. A mutation that made `needsTargetRead` demand a read for `skipped` slipped through
the first version of that test — because `unreachable` alone made every status look
answer-dependent — and a second mutation showed the pass's own `try/catch` swallowing a
throwing test sentinel, so the "we did not read the target" assertion passed while the read
happened. Both are fixed and both are recorded here, because the harness found them and
review would not have.

**3. Slice 8's seam, and it is the same shape a fourth time.** `rowsFor` was built in
slice 3 with one consumer in mind and no `ORDER BY` at all. That was survivable then and
stopped being so the moment D10's list and D10's export both read it: unordered, PostgreSQL
may return the same rows in a different sequence to each, and the person this document is
FOR is reconciling one against the other. It also had no keyset, so the only way to serve a
family file account was to load it whole into the process answering the request — the exact
cost `itemsToConfirm` was keyset-paged to avoid, on the same rows.

**A shape now recorded four times: a helper built before its consumer looks complete and
does not fit.** Each time the helper was internally consistent and separately guarded, and
each time what found the gap was trying to use it. It is worth saying plainly because the
remedy is cheap — build one real caller before calling a helper done — and the failures are
not: none of these four would have been found by review of either side alone.

**One test defect from the same slice, kept because it is also a shape.** The paging guard
looped until a short page. The mutation that removes the cursor — slice 7's shipped bug,
restored — makes every page full, so the guard HUNG rather than failing. A test that cannot
finish reports nothing and holds a runner, which is worse than the bug it was watching for;
the loop is bounded now and the bound is the assertion.

**One thing this does NOT change: the `fingerprint` ceiling is currently unreachable.**
`claimCeilingFor` says calendar, contacts and tasks may claim `fingerprint`, and no target
implements a canonical-fingerprint read-back — `contentHashFor` is deliberately absent for
CalDAV and CardDAV (§7d). So those rows come out `present`, never `verified`, and the
headline count is files and mail. That is correct rather than a gap: the ceiling is a ceiling,
and nothing may claim up to it that cannot reach it.

### 7d. What `item.content_hash` actually holds, and the one domain pair T2 cannot serve

Worth reading out of the tree rather than assumed, because T2's whole claim rests on it.
Traced 2026-09-09, and it took two wrong answers to get right — both recorded below, since
the wrong ones are the ones a reader would arrive at independently.

> **Amended 2026-09-10 (T1 slice 2).** The paragraph below is about the CONTENT HASH and
> stands. What §7b said about DETECTION does not: it named two detectors and there are
> three. The owner's bin (`listDiscardedKeys`) is the third, and it is the mail domain's
> only deletion evidence — so "the first two are not called" was one short of the rule.
> All three are now absent after cutover, each with its own test.

**The ledger column is written from ONE place per domain**, the `contentHash` function each
sync path injects into `runDomainSync` (`packages/core/src/domain-sync.ts:499`, applied at
`:1296` with the comment *"the target stores what we wrote, and §20 checksum sampling
compares against it"*):

| domain | injected at | what it is |
|---|---|---|
| files | `dav-sync.ts:392` | `fileContentHash` — **SHA-256** of the bytes actually fetched (`hash.ts:171`) |
| mail | `reconcile.ts:184` | `contentHash` — **SHA-256** of the RFC822 bytes (`hash.ts:136`) |
| calendar | `dav-sync.ts:110`, `:199` | `calendarContentHash` — a **canonical fingerprint**, not a hash of bytes |
| contacts | `dav-sync.ts:256` | `contactContentHash` — likewise |

So for **files and mail the column is our own SHA-256**, and it is the same SHA-256 that
`contentHashFor` computes off the target (`jmap-file-target.ts:828`,
`imapflow-dav-target.ts:739`). **T2's comparison is available and algorithm-safe.** That is
the useful finding, and it makes T2 easier rather than harder.

**For calendar and contacts there is no byte-hash claim to be made at all.** `hash.ts:143`
says why, and it is not a gap to be closed: *"CalDAV servers re-serialize what they store —
refolding lines, reordering properties, adding their own PRODID/VERSION/X- properties — so a
byte hash computed on the source can never equal one computed back off the target."*
`jmap-contact-target.ts:782` implements no `contentHashFor` for the same reason, deliberately
and with a note. **T2's list therefore holds two different kinds of claim**, and has to say
per row which one it is — "verified" cannot mean both.

> **Two corrections, kept rather than tidied away.** The first draft of this section asked
> what Drive, Dropbox and OneDrive publish; wrong side of the migration — those are sources,
> and `TARGET_TYPES` (`packages/shared/src/credential-fields.ts`) is
> `jmap, imap, caldav, carddav, webdav, soverin, nextcloud`. The second claimed the ledger
> column held five algorithms, one per source, and that T2 would be comparing MD5 to
> SHA-256. Also wrong: those provider hashes are set on the connectors' LISTING items, and
> the sync re-hashes the bytes it fetched before storing anything. Both errors read
> plausibly from a grep and are what a reader will conclude without following the injection
> through `runDomainSync`, which is why they are written down here instead of deleted.

**One loose end, traced rather than left open.** Four connectors populate
`FileItem.contentHash` from the provider's own algorithm — `google-drive-source.ts:802`
(MD5), `box-file-source.ts:384` (SHA-1), `dropbox-file-source.ts:408` (its block hash),
`graph-drive-source.ts:348` (quickXorHash, under the comment *"Use quickXorHash as content
hash for change detection"*). **Nothing reads it.** Change detection is
`classifyKnownItem` (`domain-sync.ts:295`), and it decides on topology and then
`sourceVersion` — `if (known.sourceVersion === sourceVersion) return 'skip'` — never on a
hash. The only consumer of a source item's `contentHash` anywhere is
`archive-file-source.ts`, which uses its own SHA-256 as an item identity.

Two consequences, neither T2's business, both worth someone's attention:

1. Those four connectors carry a field with no reader. Harmless, but `graph-drive-source.ts`
   states a purpose for it that is not what happens.
2. `google-drive-source.ts:799` justifies excluding Google-native files with *"with no
   checksum there is nothing to compare and every pass would look like a change"* — a
   mechanism this codebase does not use. **The exclusion is still right**, for the better
   reason 0116 gives: a native file has no bytes to download at all, only an export in a
   different format. The comment should say that, because the wrong reason is the kind that
   survives for years and misleads whoever next changes the listing.

Both are one-line comment fixes on a source connector, so they want their own change rather
than riding a workplan — flagged here, not done here.

## Not in this plan

- Mail, calendars and contacts. The argument here is about stores that keep being refilled by
  a device; a mailbox is not one, and the retracted modes stay retracted for them.
- Deleting the customer's account at the source. That is theirs to close, and the erasure
  timeline already says what outlives us.
- Anything that would let a drain run without a completed, verified migration behind it.

## Definition of done, per task

The repo's rules apply unchanged, plus one that is specific to this plan: **every task here
must be provable by breaking it toward the safe side.** A test that shows the drain deleting
what it should is worth much less than one that shows it refusing to delete what it must not
— an item the target never confirmed, an item outside the window, an item the person edited
on the target, an item whose absence we ourselves caused.

**Added by D4 (2026-09-09), binding on T1 and T2:** a post-cutover deletion at the source
must leave the target copy in place, and the test must distinguish *absent* from *gated* —
it has to fail if the detector runs and its output is filtered, not only if the filter is
removed. Wiring the detector into a phase that keeps running is the regression this rule
exists to catch, and it is one someone will otherwise introduce while fixing something
else.

## Sources

- Workplan [0116](./0116-the-data-they-give-the-person-not-us.md) — why Photos and iCloud
  Drive have no live route, and the content hash the confirmed list would be built on.
- Workplan [0112](./0112-google-photos-through-takeout.md) — Takeout, and the Photos API's
  closure.
- ADR-0030 and its amendments — the relocation rule this plan re-reads across accounts.
- ADR-0031 — the unattended-apply gates, and attribution as data.
- `packages/core/src/apply-deletion.ts` — the seven gates, and `MASS_DELETION_FRACTION`.
- `packages/shared/src/ports.ts` — `DeletionEvidence`, and which classes may gate a
  destructive action.
- 0026 T3 rows 7–8 (owner decision 2026-08-03) — the retraction this plan would qualify.
