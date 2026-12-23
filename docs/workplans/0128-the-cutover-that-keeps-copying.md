# Workplan 0128 — The cutover that keeps copying

> **In one line:** The cutover (`run-cutover`, `cutover-gate.ts`): a final sync over every data type via `run-delta-sync`, passes during the grace period, a cutover per data type (`path_lifecycle`), ending or keeping each data type in the continuous lane, and per-data-type stop and resume on both editions.

## Status — 2026-12-23 (update this block at the end of every session)

**2026-12-23: *End* is two presses too (T3).** *Keep migrating* asked twice and *End*, which a member
cannot take back, did not. The first press says what stops and that it cannot be undone, and that
*Keep migrating* is still there afterwards, for new items only; the second ends it. *End* and *Keep*
are also refused for a migration of only the last 90 days (0170 D8). For mail the second press waits,
as the first does, for the tick that delivery goes to the new system: with the question open, the
tick could be taken off again.

**2026-10-05, built 2026-10-11: D1 (a) narrowed — after cutover, a change at the old system
no longer overwrites the copy on the new one.** D1 (a) and T2 below said that after cutover
*"new and changed items are copied"*. The owner, asked whether a change at the old system after
cutover should still be written over the copy on the new system (a leaver can blank a contact
or an event, or empty a file, and calendars and contacts keep no history), chose **"Stop
overwriting"**. So after cutover only new items are copied: a change to one already copied is
counted (`changedAfterCutover`, core), not fetched and not written, and its source version is
left where it was, so a rollback (ADR-0047) carries it over. The grace period and the
continuous lane both follow it, since both run under the after-cutover rules. Recorded in
workplan 0117's Status block (fix 7) and ADR-0048; guard:
`packages/core/src/a-lane-that-runs-with-the-detector-present.unit.test.ts`.

**2026-09-27, evening: the owner answered D9 and D10, both (a), as built.** D9: a rollback of
the whole migration leaves a data type that was kept on its own in the lane (*"D9: keep
copying"*). D10: the whole migration's *Keep copying* leaves a data type that was ended on its
own ended (*"D10: a"*). The owner first asked what D10 is; the explanation given was that
ending mail on its own is a choice about that data type, usually because its source is going
away, and one press on the whole migration should not undo it and start copying from a
mailbox that is closing. A data type that ended has its own *Keep copying*. Nothing in the
code changes for either.

**2026-09-27: T5's seventh slice, third part (7c): a grace period that ended while nobody
chose is said, on the Finish page and in the digest (D7).** Copying stopped then (T2); the
owner is now told. With it, slice 7 is built, and so are T3 and T5.
- **When it ended** is one rule (`cutoverGraceEndedAt`, shared): in its grace period, once its
  hours from the start have passed; closed, when it was closed. The ledger reads it for each
  cutover ledger (`readGraceEnds`): a data type's own, or the whole migration's where it has
  none, and a data type with its own ledger is answered by that one alone.
- **The Finish page** says it on each data type still in its cutover whose grace period ended
  (`graceEndedAt` on its ending choice): *The grace period of … ended on …, and nobody chose, so
  it no longer copies. End it, or keep it copying.* A data type ended or kept has chosen, and
  says nothing.
- **The digest** names those data types per migration, in the reader's language, and that is
  reason enough to send on its own (`graceEnded`, `readGraceEndedWithoutAChoice`). Both editions'
  collectors ask it, and so does the attention screen, whose line links the migration's Finish
  page. A read that fails is a blind spot, never a quiet line.
- The cutover store's `gracePeriodEndsAt` is filled at last: it was never set, so nothing that
  read it ever knew.
- English and Dutch.

Evidence:
- the rule on its own (4): a minute before its hours and from the moment they are; closed, and
  closed early with no close recorded; one not copying; and every other state;
- the ledger on PGlite as `app_user` (5): a data type's own ledger over the whole migration's,
  and never the whole migration's where it has its own; none ended or begun; the end carried on
  each data type in its cutover and named for the digest; none named once chosen; and a ledger
  closed while its data type stays in its cutover;
- the digest (3): carried, and reason enough to send; left out when there is none; and named in
  each language;
- each collector: the appliance's (2), managed's (2) and the attention screen's (1), each with a
  failed read as a blind spot;
- the payloads: managed's detail (1) and the appliance's `/status` after a restart (1);
- the page's line (1), the attention screen's link to the Finish page (1), and the web's schema
  keeping the end (1).

**2026-09-27: T5's seventh slice, second part (7b): the Finish page ends or keeps each data
type.** The checklist's last step lists the migration's data types, each with its own *End* and
*Keep copying* (D3, D8), where one button for the whole migration stood. The grace period's end,
on this page and in the digest (D7), is 7c.
- **The page is offered what the door accepts** (`pathEndingChoices`, ledger): each data type's
  phase as the reader believes it, and the presses `decidePathEnding` accepts now. Managed serves
  it on the migration's detail (`endingChoices`), the appliance on `/status` (each mapping's
  `endings`), and the page reads either (`fetchMappingDataTypes`).
- **Step 4 for mail only.** Moving delivery is asked only while mail is before its own cutover,
  and only mail's End and Keep wait for its tick, since either press is its cutover. Without
  mail, or with mail past its cutover, there is no step 4, and the last step is the fourth.
- **Keep copying is two presses**, the first with the lane's sentence (the tier on managed,
  none on the appliance), as the lane's switch was. **End** over the data type's own open
  failures is refused in the door's words, and only that refusal offers *End … anyway, leaving
  them behind*; any other failure is shown as one, with no force.
- **Past the cutover** (`done`, `continuous`), *Each data type* takes the place of the lane's
  switch and of its End: a data type ended can be kept copying again, and one kept can be ended.
  A data type its owner stopped offers End only, and says how it is kept.
- **Found on the way, fixed:** managed's Finish answer told the operator to resume by setting
  the status back to `active`, which its own update door refuses (ADR-0049). Both editions now
  point at Keep copying per data type; the appliance keeps its hand edit, named as the way back
  before the cutover.
- The web's calls for the whole migration's Finish and lane switch lost their last caller, and
  are gone with the lane's verb pin; ADR-0049's operative rule on that switch is amended. The
  server doors stay, for a caller of the API.
- English and Dutch.

Evidence:
- the choices on their own (6): before and in the cutover; ended, kept, and the other way round;
  stopped by its owner; a paused migration offering nothing; no row, and rows not believed; and
  one that never ran;
- the page (35 and 6): mail waiting for step 4 while the calendars do not; no step 4 without
  mail, or with mail past its cutover, and the last step numbered fourth; Keep in two presses;
  a stopped data type; the force only after the door's refusal said what it costs, and a plain
  failure or a refusal force cannot satisfy offering none; a migration never started, one done
  and one in the lane, each offering what its data types allow; the appliance's words without a
  tier; and the per-mapping page reading its own payload;
- the web's press on both editions, its refusal told from a failure, and the choices read from
  either payload and kept by managed's detail schema (8);
- the payloads: managed's detail (1), the appliance's `/status` (1) and its builder (1); and
  each edition's Finish answer pointing at Keep copying (2);
- 38 mutations, all killed: the choices offered while paused, read off rows not believed,
  offering every press or one that changes nothing, or never saying a stop; each payload
  without them, and each Finish answer back to its old hint; the web's press always End, forcing
  Keep or never forcing, recognising no refusal or any 409 as one, dropping the force's mark,
  reading no choices, another migration's, or an offer it has no button for; and the page's
  mail never waiting, every data type waiting, mail waiting past its cutover, Keep in one press,
  the force always offered, not forced or offered for a plain failure, the appliance told of a
  tier, a stop not said, End never or Keep always offered, step 4 always or for any data type,
  the last step always fifth, the list missing past the cutover or shown before it, either
  edition's choices unread, and the last step without its rows.
- A guard moved with D3: the lane's door in `a-sixth-state-added-to-only-one-list` pinned the
  switch to a migration past its cutover. It now pins what must not move: Keep only where the
  door accepts it, and the price said before the press.

**2026-09-26: T5's seventh slice, first part (7a): End and Keep one data type, on both
editions.** Where a migration ends, each data type is ended or kept copying on its own (D3, D8),
through one door both editions press. The Finish page that offers it is 7b; the grace period's
end, on that page and in the digest (D7), is 7c.
- **The door** (`endOrKeepPath`, ledger). *End* makes the data type `done`: its passes stop, its
  slot is let go, and what is copied stays. *Keep copying* puts it in the lane (`continuous`),
  holding a slot. From before its cutover either press is its cutover too, on step 4's
  attestation: End is one move, as Finish is, and Keep is recorded as the cutover and then the
  lane (D3). A data type ended can be kept later, the one exit `done` has, and one kept can be
  ended.
- **The migration follows.** Its status is its paths' roll-up, written in the same transaction
  (`writeTheRollUp`, taken out of the cutover of one data type): with every data type ended it is
  `done`, and with one kept and the rest ended, `continuous`. Each move is recorded as the path's
  (`path.phase`), and as the migration's (`mapping.status`) when the roll-up moved it.
- **What holds it back.** Its own failures still waiting on a decision refuse End unless forced,
  as they refuse Finish, and a forced End is recorded as forced in both records, as Finish's is.
  They do not hold Keep back: the lane goes on retrying them (D3). A data type its owner stopped
  is not kept (resume it first), but it can be ended, which clears the stop. Refused while the
  migration is paused or never started, and for a data type it does not carry.
- **A status written alone.** The appliance's operator resumes a finished migration by setting
  its status back by hand, and the rows stay `done`. The door brings every row to the status
  first, as the whole migration's doors do, so ending one data type then does not end the rest
  with it.
- **The doors.** Managed: `POST /api/migrations/{id}/domains/{domain}/end` and `…/keep`, which
  raise the month's peak when a data type kept after its cutover takes a slot. The appliance:
  `POST /mappings/{id}/domains/{domain}/end` and `…/keep`; with the last data type ended it stops
  scheduling the migration and says so once, as its Finish does, and a data type kept brings the
  schedule back. Both count that data type's own open failures only, take `?force=true` for End,
  and answer a refusal in words. The openapi spec and the operator runbook have them.
- **Two questions for the owner** (D9 and D10, §4): a rollback of the whole migration after a
  data type was kept on its own, and the whole migration's *Keep copying* after one was ended on
  its own. Until they are answered, 5a's rule stands, and both leave that data type where it is.

Evidence:
- the door on PGlite as `app_user` (10): calendars ended while files are kept (their cutover
  first) and then ended, the migration ending with the last; a data type kept after the finish
  taking its slot again; each after the whole migration's cutover; asked again, nothing written;
  its own failures holding End back, a forced End recorded as forced in both records, and a force
  over nothing not; Keep over failures; a stopped data type refused Keep and ended, which clears
  its stop and no other; the refusals, which write nothing: paused (a data type that ended too),
  never ran, not carried, gone; and a migration resumed by hand, where ending one data type ends
  that one only, and one that never ran is brought to the status through the start, which stamps
  its first run;
- managed's routes over a real in-process ledger, both chains (5): the roll-up and who pressed
  it; the data type's own failures counted, only its own, and only those awaiting a decision; the
  peak raised by a Keep after the cutover, and not by an End; the refusals in words, a data type
  not named, and a migration that is gone;
- the appliance on its own PGlite (1): each data type ended or kept on its own, the first End
  leaving the schedule and saying nothing, the last one ended unscheduling the migration and
  saying so once, a repeat saying nothing, a Keep after the finish scheduling it again, a failure
  of the calendars refusing End until forced (one still retried, and one of the files, not
  counted), and every move the operator's;
- 53 mutations, all killed: the door without the status's refusal or its own phase's, a data
  type it does not carry let through, the rows always or never believed, or its own row never
  read; End or Keep writing again what already was; failures not holding End, or force not heard;
  a stopped data type kept, its stop not cleared, or every stop cleared; Keep from before the
  cutover skipping it, or every Keep through one; the forced mark left off either record, or put
  on every End; the rows not brought to the status, or brought to `active` without the start's
  stamp (the one that first survived, which now has its case); each record's `via` and `from`;
  the roll-up not written, not said, or moved to its own status; a Keep never or always taking a
  slot; each edition's door counting no failures, every data type's, or one still being retried,
  not hearing force, not forceable or always forceable, taking any word for a data type, and
  recording someone else; managed's answering a gone migration 409, and raising no peak or one for
  every press; and the appliance's not unscheduling, saying nothing, finishing at every End, not
  scheduling a Keep, and answering End only.

**2026-09-26: T5's sixth slice, second part (6b): the shares carried by hand, announced once per
data type, at its cutover.** Slice 6 is built. The announcement the platform cannot make (0104
T3) goes the way the one-go press went in 6a (D8):
- **One wave per data type.** A press announces the shares carried by hand of each data type
  that is cut over, and leaves the others, counted (`waitingForCutover`), for the press at their
  own cutover. With none of them cut over it is refused, naming the data types that wait. Each
  person hears only of their own items, in the wave of their data type.
- **Once per data type.** Every press is remembered in the audit log with the share subjects it
  announced (`subjects`). A data type announced before is left out of the next press, counted
  (`alreadyAnnounced`), and mailed again only on purpose (`confirmResend`); a press after every
  wave is refused. A press made before the waves, for the whole migration, announced every data
  type. The ledger reads it (`latestAuditEventAt`'s `subject`).
- **One press for both editions** (`announceByHandShares`, core), where each edition had its own
  copy; each brings its gate, its mail channel and its sender.
- A press with nothing carried by hand announces nothing and answers 200, as the one-go press
  does since 6a, where a migration not yet done used to be refused whole.
- ADR-0032's amendment, the openapi spec (and apply-all's `waitingForCutover`, which 6a left out
  of it), and Template 6's note.

Evidence:
- the press (10): the calendars' wave while the files run and the files' at theirs, each person
  with their own items; a press after both waves refused, and mailed again only on purpose; a
  press from before the waves; a data type announced before left out; refused with nothing cut
  over and without a mail channel; nothing carried by hand; a mail that did not go; and the
  refusals' words;
- the memory on PGlite as `app_user` (1): each data type read from the presses that listed it,
  an empty wave answering for none, another migration's presses not this one's, and a press for
  the whole migration answering for all;
- the doors, with a mail channel whose transport the test holds: managed's on Postgres 16 (2) and
  the appliance's on its own PGlite (1), from nothing cut over, through the calendars' wave and the
  files', to a resend on purpose. 6a's door tests keep their gate and lose their announcement,
  which these replace.

**2026-09-26: T5's sixth slice, first part (6a): each share waits for its own data type's
cutover.** A calendar shared with a colleague is applied once the calendars are cut over, while
the files keep running and their shares wait for their own cutover (D8).
- **The rule** (`shareMayBeApplied`, shared): `share_grant.subject` names the data type (a
  `calendar` share is calendars, a `drive_item` files, a `mailbox` right mail), and the share may
  be applied once that data type is at or past its cutover: `cutover`, `done` or `continuous`. A
  share the gate cannot place waits for the whole migration. Both editions read it from each data
  type's phase, as every gate does (`readShareGate`, ledger).
- **Found on the way, fixed:** the gate allowed `done` only, where ADR-0032 §5 says done or
  cutover.
- **Each press asks per row** (`share-queue.ts`, core). The one-go press applies the shares of the
  data types that are cut over and leaves the rest open, counted (`waitingForCutover`), for the
  press at their own cutover: one wave per data type. With none of them cut over it is refused,
  naming the data types that wait. A folder press is all or nothing. The refusal names the data
  type (`notCutOverReason`).
- **The announcement of the shares carried by hand** (0104 T3) is one wave for the whole
  migration, so it waits for every data type, at the migration's cutover and no longer only once
  it is done. One wave per data type, with its once-only guard kept per data type, is 6b.
- ADR-0032's operative rule is amended, with an amendment section.

Evidence:
- the rule on its own (4): which data type a share belongs to, its own phase over the
  migration's, each phase at or past a cutover, and one it cannot place;
- the reader on PGlite as `app_user` (4): calendars cut over on their own, every data type past
  its cutover, a status written alone (rows not believed), and a migration that is gone;
- each press (5): a row of each data type, the one-go press leaving the files open and applying
  them at their own cutover, refused whole when nothing is cut over, a folder of files, and the
  refusal's words; the three earlier gate tests now expect the row's own data type;
- the doors: managed's on Postgres 16 (2) and the appliance's on its own PGlite (1), with
  calendars cut over while files run: the calendar share passes the gate, the file share and the
  one-go press leave the files waiting, and the announcement opens at the whole migration's
  cutover;
- 24 mutations, all killed (managed's doors on Postgres 16): the rule without `cutover` or
  `continuous`, asking the status, or taking files for mail; the reader letting a gone migration
  through, or reading the status alone; each press ungated, asking the files' phase for every row,
  the one-go press refused while something is cut over, never refused, or counting nothing
  waiting; the refusal's order, number and fallback; and each door, on both editions, opening the
  row, the one-go press or the folder, or the announcement back to `done` only.

**2026-09-26: fix: the final sync passes over a data type its owner stopped.** The pass moved
past a stopped data type (T4) and reported nothing for it, and the final sync read that as a data
type it had not finished: the preparation of a whole migration with any data type stopped failed
with *reported nothing*, before the gate that skips a stopped one (D6) was even asked. The pass
now says which data types it moved past and why (`passedOver`, `run-delta-sync`), and the final
sync names each as passed over, not unfinished, and goes on to the gate. What the pass never
reached is still behind.

Evidence: the report with a stopped data type, and with one that no longer runs beside what a
halt left unreached (2); the preparation going on to the gate past a stopped one, which failed
before the fix (1); and the pass recording what it moved past, read as text (1).

**2026-09-26: T5's fifth slice, third part (5c): the managed preparation of one data type.**
Slice 5 is built. `POST /api/migrations/:id/cutover` takes a `domain`, and the preparation it
enqueues (`run-cutover`) runs over that data type alone:
- **its own ledger** (`bindCutoverLedger`), or the whole migration's where it has none of its own
  yet, so one that failed or was rolled back is taken back to `PREPARING` on its own row;
- **its own final sync**, `run-delta-sync` asked for that data type alone, and **its own gate**
  (`runCutoverGate` with the data type, as the CLI's `--kind` runs it);
- **the same two refusals** as the CLI, at the door (409 `whole_under_way` beside
  `cut_over_by_data_type`) and in the job, and a data type the migration does not carry is refused
  at the door (409 `not_a_path`). The 202 names the data type. Approval and execution stay the
  CLI's, with `--kind`.
- ADR-0048's 5b amendment, ADR-0014's consequence 4 and the cutover runbook say so, and the
  openapi spec documents `domain` and the two new codes.

Evidence:
- the door on Postgres 16 (5): no ledger, 202 naming the data type and enqueuing it; beside a
  failed whole-migration ledger, 202 from it, reset first; the whole migration's under way, 409
  with the ledger untouched; a data type not carried, 409; a word that is not a data type, 400;
  the door's existing 11 unchanged;
- the preparation: refused while the whole migration's is under way, with no failure recorded,
  and prepared beside another data type's own cutover (2); the job's payload (1); and the job's
  and the door's wiring, read as text (2).
- 13 mutations, all killed (the door's own on Postgres 16): the door without the data type in
  its schema, without the carried check, asking the whole migration's begin rule or ledger, or
  leaving the data type off its 202 or the job's payload; the job on the whole migration's ledger,
  final sync or gate, asking the whole migration's begin rule, not passing the data type on, or
  saying it syncs every data type.

**2026-09-26: T5's fifth slice, second part (5b): a data type cut over on its own, from the
operator's CLI.** `--kind` on every cutover command. The managed preparation and its door taking
a data type are 5c.
- **The same steps, over one data type.** `enterCutover`, `closeCutover` and `performRollback`
  run unchanged over the data type's own ledger (`bindCutoverLedger`) and its own path
  (`pathLifecyclePort`, ledger). That port moves the path alone, writes the migration's status as
  its paths' roll-up, and records both (`path.phase`, and `mapping.status` when the roll-up
  moved). Mail cut over beside running calendars is an `active` migration with mail's path in
  `cutover`, copying through its own grace window (slice 4); with every data type cut over, the
  migration is in `cutover`.
- **Only mail has DNS.** A cutover of any other data type checks no record, enters its grace
  period at execute, and says nothing of an MX record when rolled back. `--domain` is needed for
  mail and for the whole migration only.
- **Kept apart** (`cutoverBeginRefusal`, core): a data type's own cutover does not begin while
  the whole migration's is under way, and the whole migration's does not begin once a data type
  has its own. Refused in words in the CLI, in the managed preparation (a refusal, not a failed
  cutover) and at its door (409 `cut_over_by_data_type`), and in the store under them, where a
  data type leaves the whole migration's ledger only by beginning its own.
- **The gate** verifies the one data type a `--kind` cutover is of (`gateScope`), and only one
  the migration carries.
- ADR-0048, ADR-0047 and ADR-0014's consequence 4 amended; the cutover runbook documents `--kind`.

Evidence:
- the two rules on their own (6);
- on PGlite as `app_user`, the core's own steps over mail's ledger and path: mail cut over alone,
  copying through its own window while calendars run, and closed; calendars after it, and the
  migration with them; a rollback of mail alone; and the store's refusals both ways (6);
- the CLI with `--kind` (6): the two refusals in words before any ledger is read, no DNS checked
  for calendars with the data check still run, calendars entering their grace period at once,
  mail still waiting for its MX record, and a rollback of calendars without a word of mail;
- managed: the preparation refusing the whole migration and recording no failure (1); its door on
  Postgres 16, 409 before anything is enqueued (1), and pinned in the route's source (1); the
  gate's scope (1); and the CLI's wiring, read as text (1);
- slice 4's two fork tests moved onto the begin rule;
- 25 mutations, all killed (the door's own on Postgres 16, where its 409 is asked):
  - the two rules: a data type never refused, the whole migration never refused, a data type's
    own ledger not exempt, FAILED counted as under way, and leaving the whole migration's ledger
    by any move or while it is under way;
  - the store's floor under each rule, and the bound ledger dropping the data type on a start
    or a move;
  - the path port: no roll-up, no record, and the status read instead of the path's phase;
  - the CLI: DNS checked, or the MX record waited for, for every data type; no begin check; mail
    not counted as mail; the MX and target-mail lines said for every data type;
  - the preparation's and the door's begin checks, the gate's scope, and the CLI's wiring.

**2026-09-26: T5's fifth slice, first half (5a): a press on the whole migration moves only the
paths in the phase it leaves.** Nothing can give a data type a phase of its own yet (5b); the doors
are ready for it first, and every answer they give today is the one they gave.
- **The rule** (`pathFollows`, ledger): where the migration's path rows add up to the status it
  leaves, a path moves when it is in that phase. Pausing, resuming or starting the rest leaves a
  data type cut over on its own where it is, since moving it back before its cutover would bring
  its deletion detectors back (0117 D4). Finishing ends every path, and a start also starts one
  that never ran. Where the rows do not add up (a status written alone), every path moves, as
  before, since the reader believes the status for every data type then.
- **Every door asks it**, through the one mover (`movePathsWithMapping`), which now takes the
  status the migration leaves as well as the one it takes: managed's create, update, start and
  finish, and the ledger's own door (the operator CLI's cutover and rollback, and each appliance
  door that changes a migration's status).

Evidence:
- the rule on its own (4);
- at managed's doors, with mail cut over on its own beside running calendars: a pause and a
  resume leave mail where it is and its cutover's end untouched; a finish ends both, and one from
  the lane leaves a path that had already ended with the date it ended; keeping it copying takes
  the path in its cutover and leaves one that ended; the CLI's own door cuts over the rest and
  leaves mail's cutover as it was; and rows that do not add up move as before (6);
- 12 mutations, all killed: the rows never believed or always believed; a start taking every
  path or skipping one that never ran; a finish sparing other phases or stamping one that had
  already ended; a row conjured for a path that never ran; rows not believed moving nothing; and
  each door, managed's update, start and finish and the ledger's own, forgetting the status it
  leaves.

**2026-09-26: T5's fourth slice: a cutover ledger per data type.** Nothing writes one yet: the
cutover of one data type is slice 5. What one means is settled first, and until then every
migration has only the whole migration's row, so every answer is the one it was.
- **The ledger** (ledger migration 0067): `cutover_state` and `cutover_event` gain a `domain`,
  checked against the same five data types as every other domain column, and the key becomes
  (tenant, migration, data type), with NULLs equal. A row with no data type is the whole
  migration's: every row written before, and the ledger of each data type that has none of its
  own. The old key is dropped by its real name, `cutover_state_tenant_id_mapping_id_key`; the
  Drizzle schema, which called it `uk_cutover_state_mapping`, names the new one as the database
  does.
- **The store** takes an optional data type on every method, last, so no caller changes. Without
  one it is the whole migration's ledger, as before, whatever rows the data types have. With one,
  a read is the data type's own ledger, or the whole migration's where it has none; its trail is
  its own events after the whole migration's it inherited; and a write is always to its own row,
  starting from the ledger it read.
- **The grace window per data type** (`readCutoverWindows`, ledger): a data type in `cutover`
  asks its own row's window, or the whole migration's, in its own phase or the one believed
  (`phasesOfThePaths` takes a window per data type). The managed tick still asks whether any row
  of the migration still copies, and so does the reader's `anyRuns`: a pass it starts moves past
  each data type whose own window is closed.
- ADR-0048's window rule is amended, the domain-CHECK guard counts eleven CHECKs, and T4's row
  below says it is built.

Evidence:
- on PGlite as `app_user` (8): the key under its real name, the CHECK on both tables, the store
  for the whole migration and for one data type (read, start, move, trail), the window, and the
  phases every gate reads;
- the rule in shared, with a window per data type in its own phase and in the one believed (1);
- the tick's own query and the pass's step before each data type, with a window per data type,
  both ways round and closed (1);
- on Postgres 16, the migration applied by the runner, and a data type's ledger beside the whole
  migration's, the upsert finding the whole migration's row (1); the cutover's integration files
  pass on it (9 files, 69 tests);
- 28 mutations, all killed:
  - the migration's key still per migration, its NULLs distinct, the old key dropped by the
    ORM's name, and either CHECK dropped;
  - the store: the whole migration reading any row, no inheritance, the inherited row read first,
    a write to the row it read, the metadata saying whose row it is, the old upsert target, and
    the data type dropped on a save, a read, an event, a start and a transition's event;
  - the bound store dropping the data type on a read, a transition and a trail;
  - the window: a data type's own ignored, no fallback to the whole migration's, and *any* read
    as the whole migration's;
  - the reader running by the whole migration's window, or giving it to every data type, and the
    shared rule asking one window of every data type.

**2026-09-26: the lane's doors, three defects.** Found while building T4, fixed at the
migration's level ahead of slice 7, which makes the same doors per data type:
- **The appliance had no lane door**, so the Finish page's *Keep copying* was answered 404
  there, against D4 (a). It now serves `PUT /mappings/{id}` with `{"status": "continuous"}`, the
  request both editions' page sends. It asks managed's rule (`updateTransition`), writes through
  the ledger's own door (paths and audit record), enters the lane only (every other move has its
  own door on the appliance), and schedules the passes the lane runs. On the appliance the lane
  says nothing of a tier: it bills nothing.
- **The lane had no End.** *"Still copying. End it whenever you like."* stood over nothing to
  press. The Finish page now offers *End copying* there, through Finish's own door on both
  editions, with its refusal over open failures and the force that passes it.
- **Pause was offered in the lane**, and refused every time: no update brings a migration back
  before its cutover. The migration page offers it on an active migration only.
- A *Keep copying* that fails now says why, in the server's words, after *Could not switch it
  on.*

Evidence: the appliance end to end (1: refused before the cutover, a pause refused as another
door's, its refusals after the cutover, the lane entered from a finished migration with its
passes scheduled, each move recorded, the paths moved, and the lane ended by Finish); the Finish page
(6: the End, its refusal and force, none before the cutover, a failed Keep's reason, and the
lane's words on each edition); Pause on each state (2).

**2026-09-25: T4, the last of three parts (T5 slice 3c): Stop and Resume on the migration's
page, on both editions.** T4 is built.
- **One answer for the page and the door**, as `kindChoices` is for adding a data type: the door
  now decides from facts (`readPathStopFacts`) by one rule (`decidePathStop`), and the page is
  offered what that rule accepts (`pathStopChoices`): `stopped`, the press the door accepts now
  (`stop`, `resume` or none), and `held` where the page must say why there is none: the last data
  type still copying (D5, only where the migration carries more than one), or a stopped one on a
  migration that does not run. Managed serves it on the detail as `stopChoices`, the appliance on
  `/status` as each mapping's `stops`.
- **The panel of the data types a migration copies** gains a Stop or a Resume beside each, on
  both editions (the appliance's lists its stops alone: it adds no data type), says what a stop
  does before the press, and shows a refusal the page did not foresee in the door's own words.
- **Whose stop it is** travels as `stoppedByOwner` on the strip's rows: the strip, the Finish
  step that names a stopped data type, and the completion report say *stopped by you* (or *by
  its owner*) with Resume as the way back, and *switched off* only for one the mapping file
  turned off. It stays off a progress link: the state `stopped` crosses, but the way back is on a
  page its reader cannot open.
- **Words:** EN and NL (*stoppen*, *hervatten*, *door u gestopt*), with a glossary row that
  keeps them apart from *pauzeren* and *uitschakelen*.

Evidence:
- the rule on its own and the choices against it (8), and the facts on PGlite as `app_user`: the
  order a person ticks, a data type with no row, another organisation's migration, a stop the door
  wrote, and whose stop a `stopped` row is (3);
- the door's 3b tests (15 on PGlite, 1 on Postgres 16) unchanged and passing on the refactored door;
- managed's detail and the appliance's `/status` end to end, each after a real stop (2), the
  status builder (1), the completion report (1), the progress link leaving it out (1);
- the page: the panel (9), the press on each edition and the detail schema keeping the fields
  (4), the migration page on both editions (2), the Finish step (1);
- 34 mutations, all killed:
  - the rule's refusals and D5's two counts;
  - the facts' order and scope;
  - the door's locks, on Postgres, and the row it gives a data type with none;
  - the choices' offers and when they say why;
  - whose stop it is, on the store's rows, the report's and the status builder's;
  - both editions' payloads;
  - the panel's button, press, re-read, notes and visibility;
  - the strip, the Finish step, the detail schema, the press's path and the appliance page's source;
  - a progress link saying whose stop it was.

**2026-09-25: T4, the second of three parts (T5 slice 3b): the doors to stop and resume a data
type, on both editions.** The screens are 3c; until then the doors are the API's and the
appliance's own.
- **One door both editions press** (`stopOrResumePath`, ledger), in the caller's transaction:
  - only while the migration runs (`active` or `continuous`), only a data type it carries, and
    only one before its cutover or kept in the lane;
  - never the last data type still copying (D5): the refusal points at ending the migration;
  - the stop kept beside the phase, `ended_at` by `holdsASlot` (a stop in the lane releases its
    slot, a resume there takes it back), and `stopped` on the progress strip even with nothing
    copied yet;
  - an audit record, `path.status`: the path audit record 2a left for the first door that moves
    a path on its own. Refusals write nothing, not even the row a data type without one gets.
- **The stop decides what the progress strip says**, not the word a pass writes: a pass already
  copying a data type when it is stopped finishes it and writes `completed`, and the strip still
  says `stopped` for as long as the stop is on the path (D6's reason for keeping it there).
- **Managed:** `POST /api/migrations/:id/domains/:domain/stop` and `…/resume`. A resume in the
  lane raises the month's peak in the same transaction, as every door that takes slots does.
- **The appliance** (D4): `POST /mappings/:id/domains/:domain/stop` and `…/resume`, the stop in its
  own database. The start-up that switches on every data type its file names no longer undoes an
  owner's stop on the progress strip: only the resume door clears it.
- **D6:** the check that everything arrived skips a stopped data type and says *stopped by you*:
  the managed Finish check, the cutover gate and the appliance's verify alike. The managed
  Finish check now asks the gate's own configuration (`verificationConfigFor`) rather than a
  copy of it.
- **Found on the way:** adding a data type (0125 T6) wrote no audit record; it now writes
  `path.added`. The pricing page says what a stop holds (D2 (c)) in both languages, and the Dutch
  page gains the paragraph on keeping copying that only the English one had.

Evidence:
- the door on PGlite as `app_user` (15): a stop and a resume, what each holds before the cutover
  and in the lane, D5 (a data type with no row counts as copying, one past its cutover does
  not), every refusal writing nothing, the strip over a pass's word, and the appliance's
  start-up; and on Postgres 16 as the serving role, on a pool that migrated first (1);
- the managed doors (6), the appliance end to end (1: a draft refused, a stop kept across a
  restart, the pass and the verify skipping it, a resume, both recorded), D6 in core, the gate
  and the Finish check (3), `stoppedDomains` (2), and the add door's record on Postgres;
- 26 mutations, all killed.

**2026-09-24, night: T4, the first of three parts (T5 slice 3a): the stop is kept and obeyed.**
Readers before writers again: nothing can stop a data type yet (the doors are 3b, the screens
3c), so no pass behaves differently today.
- **The stop is kept beside the phase**, not in it: `path_lifecycle.stopped_at` (ledger
  migration 0066), NULL while the data type runs. A stopped data type keeps its phase, and a
  cutover, a rollback or a move into the lane moves its phase as they move every other; the stop
  stays until its owner resumes it. Both editions keep it in their own database (D4).
- **Every gate obeys it.** The reader carries it on each data type's phase, whichever phase is
  believed: a status set by hand does not start a data type its owner stopped. `pathRunsNow` is
  false for it, so the managed pass and the appliance's pass move past it and say *"you stopped
  this data type"*, not that it ended. A kept data type in the lane that its owner stopped does
  not keep a migration past its grace period running, in the reader or the tick.
- **What a stop holds (D2 (c))**, in `holdsASlot(state, stopped)`: its slot while the migration is
  before its cutover, none in the lane, where `ended_at` says when it stopped costing anything.
  The count the tier is read off (`slotsHeld`) now counts only the data types a migration carries
  (`scope_selection.included`), the item 2a left out, and the operator's usage view counts the
  same (managed migration 0029), keyed by state and stop. ADR-0014 is amended.
- **A running migration whose every data type is stopped** still starts passes, which move past
  each one. Its owner cannot make one: the last data type still copying cannot be stopped (D5,
  in 3b's door).

Evidence:
- the rules (3 new): a stop runs no pass in any phase and leaves who decides what exists to the
  phase; it is kept where the rows agree and where the status is believed; it adds up as its
  state;
- the slot rule and the count on PGlite as `app_user` (5 new): `holdsASlot` for every state and
  both answers of a stop, and the count equal to it path by path; a data type the migration no
  longer carries holds nothing; a stop survives a cutover, a move into the lane (releasing its
  slot) and a rollback (keeping it); `ended_at` stamped for a stop in the lane;
- the reader (2 new) and the three gates on the same rows, with stopped rows in the matrix (810
  combinations) and a stopped kept data type past the grace period (1 new);
- the pass's decision (3 new) and the appliance's pass (1 new): moved past, and said as a stop;
- the operator's usage view and screen: carried data types only, a stop in the lane counted under
  its own key and not as a slot, and the screen still agreeing with the tier calculator.

**2026-09-24, night: T5's second slice, second half (2b): the reader reads the rows, and every
gate asks whether any data type runs.** Until a data type can be cut over on its own (slice 5),
that is the same answer as before, so no pass behaves differently today.
- **The reader** (`readPathPhases`) reads the migration's included path rows. Where they add up
  to its status (`rollUpPhases`, §3's roll-up), each data type's phase is its own row's, and a
  data type with no row has the migration's. Where they do not, as after a status set back by
  hand on the appliance, the status is believed for every data type (decided in 2a). A
  switched-off data type's row is not a path, and is not read.
- **One gate for all of them: `anyRuns`.** Nothing runs while the migration is held (`paused`).
  Otherwise the migration runs by its own status, with its cutover's window, or, where its rows
  add up to that status, because one of its paths runs. The one case only a row can answer is a
  data type kept in the lane while another is past its cutover's grace period.
- **Who asks it:** the managed pass's stop check (`haltFrom`), and the appliance's three gates
  (its pass's first check, its schedule at start-up, its run-now door), through one wrapper.
  The managed tick chooses in one SQL statement, so it asks the one case the status cannot see
  in SQL (`A_PATH_KEPT_AFTER_A_CUTOVER_WHERE`, ledger), beside the rules it already had.
- **The grace window** is asked when the migration or one of its paths is in `cutover`: one
  window per migration, until the cutover ledger is kept per data type (slice 4).
- **Found on the way, in CI: an appliance on Postgres could not read a row as its serving role on
  the connection that ran its migrations.** The baseline is a `pg_dump`, whose preamble turns
  `row_security` off for the session, and a pool hands that session to the next caller. The
  appliance's start-up gate now reads through `withTenant`, which drops to the serving role, and
  was refused there. The same connection could already fail slice 1's per-pass read and 2a's
  start-up rows, which say so and carry on. `runMigrations` now ends with `RESET ALL`, on every
  driver; a test migrates and serves on a one-connection pool on Postgres 16.

Evidence:
- the roll-up and the phase per data type (6 new, 11 in all); the reader on PGlite as `app_user`
  (5 new, 14 in all): rows that agree, a data type with none, a path in its cutover under a
  running migration, rows that do not add up in either direction, a held migration with a data
  type kept in the lane, and a switched-off data type;
- the tick's own query, the pass's stop check and the reader on the same rows, over every
  status, both sides of the grace period and every pair of rows two data types can have (490
  combinations), with a switched-off data type kept in the lane, and a third data type beside a
  kept one in each of its states: one answer everywhere (6 tests);
- the appliance on PGlite: a migration past its grace period with calendars kept is scheduled at
  start-up and runs on Sync now, and is refused once its rows no longer add up; the pass's
  decision goes on while any data type runs;
- the lane guard now pins the appliance's three gates to the one wrapper, the wrapper to the
  reader, and the tick to the kept-lane rule; the source-authority guard pins the appliance's
  per-pass gate to the wrapper, and holds every phase a data type runs in after its cutover to
  its detectors being absent;
- 19 mutations, all killed: in the reader, the roll-up, the phase per data type, the tick's SQL,
  the pass's stop check, the appliance's wrapper and its per-pass gate.

**2026-09-24, night: T5's second slice, first half (2a): path rows everyone can trust.** Slice 2
is split in two. 2a writes the rows and changes no gate; 2b, now that slice 1 is in, has the
reader read them. Nothing reads these rows for a gate yet, so no pass behaves differently.
- **Ledger migration 0065** gives every migration that has started its path rows, from its own
  status. `active` and `continuous` always get them. `paused` gets them only once it has run a
  pass, since one that never ran is a draft, and a draft's paths are `ready`: free, and absent.
  `cutover` and `done` get them released, `ended_at` at the migration's last change.
  `first_activated_at` is the first pass, or the creation. A row that exists is left alone.
  Until now, only migrations started through the managed API's doors since 2026-08-30 had rows.
- **The appliance** writes its scope rows from its configuration at every start-up, `included`
  as the file has it: a switched-off data type names itself, but is not a path. Then it gives
  its paths their rows by the same rule (`pathsFromTheMapping`, one migration at a time). Its
  Start and Finish go through the ledger's own door (`applyMappingStatusChange`): the status,
  its paths and an audit record in one transaction. Until now they wrote a raw UPDATE that
  moved no path and left no record.
- **Not in 2a, and why:**
  - *`slotsHeld` limited to selected data types*: nothing deselects a path. A stop is kept beside
    the phase (D6), and the one writer of `included = false` is the appliance, which has no bill.
  - *A path audit record*: while every path moves with its migration, the migration's own record
    says it, and a row per path would repeat it. It comes with slice 3, where a path first moves
    on its own.
- **For 2b, decided here so it is not forgotten:** the appliance's Finish tells its operator to
  set the status back by hand to resume, which leaves the path rows behind. So when the rows'
  roll-up disagrees with the migration's status, the reader believes the status. That is
  today's answer, and it never gives back a deletion detector a cutover took away.

Evidence:
- the migration on a database migrated to 0064 and filled, then taken to the end of the chain;
  and `pathsFromTheMapping` on the same rows, migration by migration: the same rows, over a draft,
  a paused migration that ran, one running with no pass yet, a cutover, a finished one, one in the
  lane, a switched-off data type and a row that already existed (3); `recordScope` (1);
- the appliance on PGlite (3): the scope rows at start-up and none for a draft; Start and Finish
  moving the paths with a record of each; an older migration's rows at the next start-up;
- every appliance, ledger, orchestration and guard test (293 files, 3,707 tests).

**2026-09-24, night: T5's first slice built. A pass asks each data type its own phase.** Nothing
changes yet: until a data type can have a phase of its own, every one has the migration's. The
readers go in first, so that no gate can meet a cut-over data type it does not understand.
- **The rules** are in shared (`path-phase.ts`: `PathPhase`, `pathRunsNow`,
  `pathSourceAuthority`). `phasesOfTheMigration` is today's answer for every data type.
- **The one reader** is in the ledger (`readPathPhases`). It reads the migration's row and its
  cutover's grace window. It is the function that will learn to read path rows in slice 2.
- **The managed pass** asks before each data type (`passStepBefore`):
  - stop, when the migration no longer runs or its grant was withdrawn;
  - move on past a data type that no longer runs while the others do, so files are not
    stopped with mail;
  - run it otherwise.
- **Both managed builders** take the deletion answer from their own data type's phase, through
  the reader.
- **The appliance's pass** reads every data type's phase once, and asks that one reading both
  questions: whether each data type still runs, moving on past one that does not, as the managed
  pass does; and whether its source still decides what exists.
- **The standalone worker** keeps running the configuration it is handed, with the migration's
  phase. It has never refused a pass for the migration's state, and gains no refusal.
- **Left for slice 2, on purpose:** the managed tick and the appliance's own gates (its pass's
  first check, its schedule at start-up and its run-now door) still ask whether the migration
  runs. Until a data type can be cut over on its own, that is the same question as whether any of
  its data types runs, so they learn the second with the rows. §3's *one snapshot per pass* is
  refined to *one answer per data type per pass*: the managed pass's stop check reads again
  before each data type, as it always has, to see a Pause or a withdrawn grant.

Evidence:
- the rules (5), the reader on PGlite as `app_user` (9), the pass's decision and its loop (6),
  and the appliance's pass (4): each data type its own answer, moving on past one that no longer
  runs, and the standalone worker's run unchanged;
- the guard on the builders now requires each answer to come from a data type's phase, and pins
  that every builder and the appliance ask the one reader, the appliance both questions of one
  reading;
- the unit suites of every package touched, and the integration tests of the stop check, a
  cutover without mail and a withdrawn grant, on Postgres 16;
- 22 mutations, all killed.

**2026-09-24, evening: the owner answered the five questions for T3 and T4, and split the
cutover.** *"1a 2a 3a 4a 5a. But for 5a: this is only after cutover and we need to split up
cutover, since someone might want to keep syncing some kinds, like keeps files running, while
email cutover/stops."* D3 to D7 record the five answers (§4), each the recommended one. D8 is the
split: a cutover happens **per data type**, so mail can be cut over and stop after its grace
period while files keep running as an ordinary sync, and are cut over on their own day. That is
the grain workplan 0109 T1c extracted and left for the owner; it continues here as T5, and T3's
ending is decided per data type with it (§3). T5 is designed before any code (§3), because MX
switching, the grace period and rollback are the product's most safety-critical machinery: a
path's phase in `path_lifecycle`, a cutover ledger per data type, the migration's status as a
roll-up, and seven slices with the readers first, so no gate can meet a data type it does not
yet understand. T4 is the third slice and T3 the last.

**2026-09-23: opened from the owner's answers.** Two things came out of one conversation about
the cutover.

1. **The cutover's final sync copies mail only.** This was found on 2026-09-22 while checking the
   owner's Google → Nextcloud migration. The owner acknowledged the advice: the final sync runs
   the pass the scheduler runs, over every data type the migration has, and the gate verifies
   those same data types (T1).
2. **The owner's question:** *"reason on if the sync can first stay operational, and one will
   decide after the successful cutover to 1) end the migration or 2) keep syncing (for example if
   someone moves MX before he/she ends contacts). At step 2 (Keep syncing) one might need to be
   able to deactivate kinds, like mail, to explicit keep sync for files and contacts. That is like
   similar to when one keeps android and contacts in Google, while wanting all contact reasonable
   fresh in the target elsewhere."* It can, and §2 says why it is safe. This plan answers in three
   parts (T2–T4), two of which wait on the owner (§4).

**2026-09-24, T1 built.** The preparation's final sync is `run-delta-sync` itself: the job
triggers it and waits, on the migration's own queue, so a scheduled pass already running
finishes first and the two never overlap. The pass now reports what each data type did, and
where it stopped early (`final-sync.ts`). The job logs a count per data type. When the pass did
not finish a data type, because it stopped at its deadline or at the day's download budget, or
the migration was paused before it, the job names it and stops short of ready
(`FinalSyncNotFinished`, recorded once like a gate verdict). So is a pass that failed outright:
it has already been retried by its own task, and retrying the whole preparation would run it
three times more against the source's daily quota. The target is behind the source then, and
verifying it would call a stale copy current. Both gates, the job's and the operator's `verify`,
are now one function (`cutover-gate.ts`). It verifies the data types the migration selected and
no others, so a data type it does not have reads SKIPPED as not part of it, and it no longer
builds the mail source and target, which it never used. That build is what refused a migration
without mail. A Microsoft → Nextcloud migration of calendars, contacts and files is now prepared
and verified like any other (`a-cutover-without-mail.integration.test.ts`, run against Postgres
16). Guards: `a-final-sync-of-every-data-type` (16) and that integration test (4); the
preparation's integration tests read the new report; 23 mutations, all killed.

**2026-09-24: the owner decided both.** *"D1 a (recommended), D2 c (recommended)"*. D1 (a): passes
keep running through the grace period, bounded by it, and slotless. D2 (c): a stopped data type
keeps its slot while the migration is `active` and releases it in the continuous lane. T3 and T4
are unblocked.

**2026-09-24, T2 built.** From execute until the grace period ends, a migration that was `active`
keeps being copied, under the after-cutover rules: new and changed items are copied (changed
ones no longer, since 2026-10-05: see the Status block's first entry), no deletion
is mirrored, and no slot is held (what it copies joins the data meter, as every first copy does).
Then no pass runs, and the owner's ending stays theirs. The
window is read from the cutover's ledger row: in `GRACE_PERIOD`, `grace_period_hours` after
`grace_period_started_at`; while execute waits for the MX record, as long after the row entered
CUTOVER_IN_PROGRESS, so an execute that never finished cannot copy forever. The rule is said once
in SQL (`CUTOVER_STILL_COPIES_WHERE`, ledger) and once in TypeScript (`cutoverStillCopiesAt`,
shared), and `runsPassesNow` joins `runsPasses`. Every gate that read the status alone now asks
it, on both editions: the managed tick's query, the pass's re-read between data types, and the
appliance's startup scan, per-pass re-read and Sync now. **One decision taken in the build:** a
migration the operator had paused stays stopped. ADR-0048 moves a paused migration to `cutover`
at execute too, and D1 (a) alone would have restarted its copying. So execute records, while it
can still see the status, whether the migration copies through the grace period
(`cutover_state.copies_through_grace`, ledger migration 0064): true for `active` only. The
`--yes` confirmation and `status` say which it is, for this mapping. ADR-0048 is amended. The
Finish page's note for `cutover` said *"Still syncing until you finish it"*, which had been false
since ADR-0048; it now says what happens. Guards: `a-grace-period-that-copies` in the worker (46),
on PGlite: the SQL and the TypeScript hold one answer over every cutover state, both answers of
execute and both sides of the end; the real execute over the real store; the tick's own query and
the pass's own re-read. The same name in the appliance (1) boots it on both sides of the end: the
startup scan, Sync now, and the pass's re-read. The execute step and the CLI's sentences are
extended. 34 mutations, all killed; the one that first survived, the store's insert branch, now has
its test.

| Task | Status | Notes |
|---|---|---|
| T1 The final sync covers every data type | ✅ **Built 2026-09-24** | §3. The pass the scheduler runs, not a mail reconcile of its own; the gate verifies the same data types, and a migration without mail no longer fails on email. |
| T2 Passes keep running through the grace period | ✅ **Built 2026-09-24** (D1 (a)) | §3. From execute until the grace period ends, a migration that was `active` keeps being copied under the after-cutover rules, which is what the grace period's own definition promises. A paused one stays stopped. |
| T3 The ending is a choice: end, or keep copying which data types | ✅ **Built 2026-09-27** (D3, D5, D7; T5 slice 7): its doors per data type (7a), the Finish page's (7b), and a grace period's end said (7c) | §3. Where a migration ends, *End the migration* and *Keep copying* stand side by side, and keeping asks which data types continue. Keep enters the lane in one press on step 4's attestation (D3); the grace period's end is said on the Finish page and in the digest (D7). With D8 the ending is chosen per data type, at that data type's cutover. |
| T4 A data type can be stopped and resumed | ✅ **Built 2026-09-25** (D2 (c), D4, D5, D6; T5 slice 3) | §3. The managed half of 0125 T7, with the same word: the copies stay, they no longer follow the source, and resuming continues where it stopped. A stopped data type keeps its slot while `active` and releases it in the continuous lane. The appliance gets the same (D4); the last data type still copying cannot be stopped (D5); a stopped one is not verified (D6). |
| T5 A cutover per data type | ✅ **Built 2026-09-27** (D8): all seven slices; D9 and D10 decided 2026-09-27, both as built (a) | §3. Mail can be cut over, and stop after its grace period, while files keep running as an ordinary sync until their own cutover. 0109 T1c's grain, extracted there for this decision. Seven slices, readers first; T4 is the third and T3 the last. |

## 1. What happens today

The cutover is the operator's procedure for moving a mail domain (`run-cutover` in
`apps/worker/src/jobs/run-cutover.ts`, and `apps/worker/src/cli/cutover-commands.ts`):

1. **prepare**: a final sync, then the verification gate, stopping at `READY_FOR_CUTOVER`;
2. **approve**;
3. **execute**: the mapping becomes `cutover`, and the cutover ledger moves to
   `CUTOVER_IN_PROGRESS` and then `GRACE_PERIOD`, 72 hours by default
   (`gracePeriodDurationHours`);
4. the MX record is switched by hand;
5. **complete**.

It runs from the command line or the API (`POST /api/migrations/:id/cutover`). The web app has
no button for it: `mappingApi.triggerCutover` has no caller. The web app's own ending is the
Finish checklist (ADR-0026). Its final pass is the ordinary pass (`requestFinalPass` →
`run-delta-sync`), which already covers every data type.

Three facts decide the rest.

- **The final sync is mail only** *(until 2026-09-24, when T1 was built)*. `prepareCutover`'s `runFinalSync` builds
  `buildDepsFromMapping` and runs `runShadowPass`, the mail reconcile. On a migration with more
  than mail, calendars, contacts, files and tasks that changed since the last scheduled pass are
  not in it. On a migration without mail, building the mail target refuses
  (`refuseDomainTheTargetCannotCarry('mail', kind)`), so preparation fails at its first step,
  with a sentence about email nobody selected. The gate builds `buildDepsFromMapping` first as
  well, and fails the same way.
- **Nothing is copied after execute** *(until 2026-09-24, when T2 was built)*. `runsPasses` is `active | continuous`, so a mapping in
  `cutover` is never scheduled, and a manual pass answers 409. Yet `cutover-state.ts` defines the
  grace period as *"Both systems active, monitoring for discrepancies"*. For those 72 hours, mail
  that still reaches the old server while the MX change propagates is copied only if the owner
  later enters the continuous lane, and never if they finish. So is anything edited in the old
  account in that time.
- **Keeping on copying is all or nothing.** The continuous lane (0117 T1) is entered from
  `cutover` or `done`, and it runs every data type the migration has. Contacts cannot keep flowing
  while mail stops. After the MX move the old mailbox receives next to nothing. Once its account
  is closed, every mail pass fails, while the contacts the owner wanted kept fresh are still in
  Google.

## 2. Why the sync can keep running after the cutover

0117 did the hard part. After cutover the source is no longer the authority on what exists
(0117 D4). In every state `isAfterCutover` names, the deletion detectors are absent rather than
gated, and `cutover` is one of those states. A pass in that mode copies what is new and what
changed at the source, and never mirrors a deletion. The continuous lane runs exactly that way
today. So T2 adds no new kind of pass: it changes **when** the existing one runs.

**What it costs.** `cutover` holds no slot (`holdsASlot`, ADR-0014). A grace period with passes
running is short and bounded: a courtesy, not a lane. When it ends, passes stop as they do today
unless the owner chose to keep copying. The continuous lane holds a slot (0117 D6, D8). So T2
does not change what anybody pays.

## 3. The tasks

### T1 — the final sync covers every data type (decided)

The final sync runs the pass the scheduler runs, which is the per-data-type loop in
`run-delta-sync` over `enabledDomains`, rather than a mail reconcile of its own. The gate verifies
the same data types, and builds only what the migration has. A test drives a cutover preparation
of a calendar, contacts and files migration through the real preparation step: before the change
it fails on email, and after it the final sync reports a count per data type.

### T2 — passes keep running through the grace period (decided: D1 (a); built 2026-09-24)

From execute until the grace period ends, the migration keeps being scheduled, under the
after-cutover rules. That is what the grace period's own definition promises, and it is exactly
the window in which mail still reaches the old server. When the grace period ends and the owner
has chosen nothing, passes stop as they do today. Nothing is ended for them, and T3's choice
stays open.

For the build: the rule depends on the time, which `runsPasses` cannot read from a status word
alone. The appliance's tick and the managed poller's query (`PASS_RUNNING_STATES`) both need the
grace period's end. The ledger row holds it as `grace_period_started_at` plus
`grace_period_hours`; `gracePeriodEndsAt` on the status was never filled. One rule says it for
both: `runsPassesNow`, with `CUTOVER_STILL_COPIES_WHERE` as its SQL, held in step by one test.

Built with one more rule, because ADR-0048 moves a paused migration to `cutover` at execute too:
only a migration that was `active` at execute copies through the grace period. The operator who
paused one did not ask for it to start again.

### T3 — the ending is a choice (decided with T4)

Wherever a migration ends, which means the Finish checklist's last step, and the end of the grace
period, the owner gets two answers side by side:

- **End the migration**: `done`. Passes stop, the slot is released, and what is copied stays.
- **Keep copying**: the continuous lane, under the after-cutover rules. It holds a slot, and the
  offer carries D8's sentence as it does now. Keeping asks **which data types** continue, with
  all of them ticked, so mail can be left out while contacts and calendars keep flowing.

Today the lane is a second step after finishing, and it takes every data type at once.

**Decided 2026-09-24 (D3, D7, D8).** *Keep copying* enters the lane in one press, on the
attestation step 4 already asks for, and open failures do not block it (D3). When a grace period
ends and nobody chose, copying stops, and the Finish page and the digest say so (D7). And the
ending is chosen **per data type** (D8): the Finish checklist lists the migration's data types,
each with its own *End* and *Keep copying*, and asks step 4 (moving delivery) for mail only. A data
type still running is simply not ended yet. T5 is what makes a data type's ending its own.

### T4 — stop and resume a data type (decided: D2 (c))

On a running migration (`active` or `continuous`), each data type can be **stopped** and
**resumed** from the migration page, beside the add panel (0125 T6). Stopped means what 0125 T7
makes it mean on the appliance, with the same word. The copies stay, the record stays, they no
longer follow the source, and resuming continues where it stopped. This is the part of the
owner's example that T3 alone does not cover. Mail can be stopped later, on the day the old
mailbox closes, without touching the rest.

It revisits 0125 T6's *adding only*. That decision refused removal because nothing decided what
the copies of a removed data type then are. 0125 T7 decides it now: they are stopped, the
product says so, and they can be resumed. A stop is not the removal T6 refused; it is a pause for one data type.

The word already exists (0125 T7, built 2026-09-23): `migration_status.state = 'stopped'`
(migration 0057), which the progress strip, the Finish checklist and the completion report
render in both editions. T4 is the managed writer, and one difference from the appliance: a
data type the owner stops on purpose is stopped even with nothing copied yet.

**Decided 2026-09-24 (D4, D5, D6).** The appliance gets the same, with the stop kept in its own
database rather than in its configuration file (D4). The last data type still copying cannot be
stopped: the refusal points at *End the migration* (D5). A stopped data type is not verified by
the Finish checklist, which says *stopped by you* (D6). The stop is kept per path, beside the
path's phase (T5), and not in `migration_status`, which is pass state that every pass rewrites.

### T5 — a cutover per data type (decided: D8)

**What changes.** Today a migration has one lifecycle (`mailbox_mapping.status`) and one cutover
ledger (`cutover_state`, one row per migration), and every gate reads them. After T5 each data
type, a *path* in ADR-0014's word, has its own phase and its own cutover: mail can be cut over,
copy through its grace period and stop, while files keep running as an ordinary sync until
their own cutover.

**The model.**
- **A path's phase lives in `path_lifecycle.state`**, one row per migration and data type. It is
  already there, in both editions, with ADR-0014's words (active, paused, cutover, done,
  continuous) and row security, and migration 0035 kept it in the shared chain so that a cutover
  per data type would never be a paid feature. Today it records billing only. After T5 it is the
  truth every gate reads: whether that data type's passes run, whether its source still decides
  what exists (the deletion detectors), whether its shares may be announced, and its slot.
- **Each data type has its own cutover ledger.** `cutover_state` and `cutover_event` gain a
  `domain`, and the unique key becomes (tenant, migration, data type). The state machine is
  unchanged. The grace window and `copies_through_grace` are per row. Mail keeps the DNS check
  and the wait for the MX record; the other data types have neither.
- **The migration's status becomes a roll-up**, written with every path change by one shared
  function, so the lists, the digest and the dashboard keep working: `paused` while the owner
  holds the whole migration, `active` while any data type is before its cutover, `cutover` once
  every data type is at or past its cutover and one is in it, `continuous` once every data type
  has ended or is kept, with one kept, and `done` when every data type has ended.
- **What stays per migration:** creating and starting it, the whole-migration Pause (a hold on
  everything that still runs, not a stop), a grant's withdrawal, the schedule, the run and its
  queue, the connections.

**The safety rules, before any code.**
- **Readers before writers.** Every gate must read a data type's phase before any data type can
  have a phase of its own. Otherwise mail that was cut over would meet a gate still reading the
  migration as `active`, and the deletion detectors would come back for it.
- **One answer per data type per pass.** A data type's phase is read once for its turn in a pass
  and holds for the whole of it, so a data type cannot change its answer halfway through its own
  copy. The appliance reads every data type's phase once, when its pass starts. The managed pass
  reads each one when its turn comes, because its stop check has always read the migration again
  before each data type, to see a Pause or a withdrawn grant. The builder's reading is the later
  one, so the deletion answer follows the phase as it is when the copy starts (slice 1).
- **No row is not `ready`.** For billing, a missing path row means `ready`, and holds nothing.
  For a gate that would be wrong: every migration activated before 2026-08-30, and every
  appliance migration, has no rows. A gate falls back to the migration's own status, and the rows
  are backfilled from it.
- **Rows that do not add up to the status are not believed.** Something that writes the status
  alone leaves the rows behind: the appliance's operator, told to set it back by hand to resume.
  Then the status is every data type's phase, which is the answer every gate gave before the rows
  existed, and never gives back a deletion detector a cutover took away.
- **Shares per data type.** `share_grant.subject` already says which data type a share belongs to
  (`drive_item`, `calendar`, `mailbox`), so each share waits for its own data type's cutover, and
  each data type's shares are announced once, then (D8).

**Taken from earlier answers, so not asked again.** Every data type gets the grace period, 72
hours by default: D1 (a) is about what "both systems active" promises, and that holds for files
as much as for mail. *Complete* closes a data type's ledger and leaves the data type in `cutover`
until its owner chooses (ADR-0048, D7). The whole-migration Pause stays, and is offered only while
something still runs before its cutover (it fixes the Pause offered on a `continuous` migration,
which is always refused). A data type can be added while any data type is still before its
cutover; once every one is past it, a new data type is a new migration, as today.

**Found while mapping it, to fix on the way.**
- The unique key's real name is `cutover_state_tenant_id_mapping_id_key`
  (`0001_baseline.sql`); the Drizzle schema calls it `uk_cutover_state_mapping`, so a migration
  that dropped it by that name would silently drop nothing. *Dropped by its real name in slice
  4.*
- The share gate allows `done` only, where ADR-0032 says *done or cutover*. *Fixed in slice 6.*
- `slotsHeld` counts path rows without asking whether the data type is still selected. Nothing
  deselects one today, but a stop must not strand a slot.
- The appliance writes no path rows and no scope rows, and its Start and Finish write the status
  with raw SQL, with no audit record.
- The CLI's `--domain` is the mail domain, so the data type's flag is `--kind`.

**The order, one pull request each.**
1. **The readers**, with no change in behaviour: every data type's phase, today each equal to the
   migration's status, read by one reader (`readPathPhases`) and threaded through the managed
   pass and its stop check (which moves past a data type that no longer runs rather than stopping
   the whole pass), the dependency builders' source authority, and the appliance's pass, which
   moves past one the same way. *Built 2026-09-24.*
2. **Path rows everyone can trust:** a backfill from the migration's status, the appliance writing
   its scope and path rows and moving its status through the ledger's own door with an audit
   record, a path audit record, and `slotsHeld` limited to selected data types. Then the reader
   reads the rows, and the managed tick and the appliance's own gates (its pass's first check,
   its schedule at start-up, its run-now door) ask whether any data type runs, rather than
   whether the migration does. Until slice 5 the two are the same answer. *Built 2026-09-24, in
   two halves (2a, 2b), without the path audit record and the `slotsHeld` limit, which wait for
   slice 3 (see the Status block).*
3. **T4**, stop and resume a data type, on that record (D2 (c), D4, D5, D6). In three parts:
   the stop kept and obeyed, with its slot rule (3a, *built 2026-09-24*); the doors on both
   editions, with the path audit record, D5's refusal and D6's verification (3b, *built
   2026-09-25*); the screens (3c, *built 2026-09-25*).
4. **The cutover ledger per data type:** the `domain` column, the key replaced by its real name,
   the store and the grace window per data type, old rows read as the whole migration. *Built
   2026-09-26.*
5. **The cutover per data type**, in three parts. First (5a) a press on the whole migration moves
   only the paths in the phase it leaves, so a data type cut over on its own is never moved back
   with the rest (*built 2026-09-26*). Then (5b) `--kind` on the CLI: the cutover and rollback
   transitions per path, its gate covering that data type only, and DNS and MX for mail only
   (*built 2026-09-26*). Then (5c) `POST /api/migrations/:id/cutover` taking the data type, with
   the managed preparation's final sync and gate covering that data type only (*built
   2026-09-26*). A data type's own
   cutover is refused while the whole migration's is under way, and a cutover of the whole
   migration once a data type has its own (both built with 5b). The first keeps the tick's question (does any ledger
   row still copy) the same as each data type's (slice 4); the second keeps a rollback of the
   whole migration from moving back a data type cut over on its own (5a).
6. **Shares per data type**, announced once at each data type's cutover, in two parts. First (6a)
   each share waits for its own data type's cutover, in every press, and the gate opens at the
   cutover as ADR-0032 says (*built 2026-09-26*). Then (6b) the announcement of the shares carried
   by hand, one wave per data type, with its once-only guard kept per data type (*built
   2026-09-26*).
7. **T3 on the Finish page**, per data type, in three parts. First (7a) the doors: *End* and
   *Keep copying* for one data type, on both editions, through one door in the ledger, with the
   migration's status as its paths' roll-up (*built 2026-09-26*). Then (7b) the Finish page: the
   two buttons beside each data type, step 4 for mail only, and the lane per data type (*built
   2026-09-27*). Then (7c)
   the grace period's end, on the Finish page and in the digest (D7) (*built 2026-09-27*). With a
   data type ended or
   kept on its own, a press on the whole migration meets paths in phases 5a does not move (only
   the phase the migration leaves): whether a rollback of the whole migration takes a kept data
   type out of the lane (`rollbackTransition` would), and whether a *Keep copying* of the whole
   migration brings back one that ended, are D9 and D10 (§4).

ADR-0048, ADR-0047, ADR-0049, ADR-0032, ADR-0014's consequence 4 and 0117 D4 are amended with the
slice that changes each of their rules.

## 4. Decisions for the owner

**D1 — keep copying through the grace period (T2)?** **Decided 2026-09-24: (a)**, *"D1 a
(recommended)"*.

- **(a) Yes, bounded by the grace period, and slotless.** *Recommended.* It catches the mail
  that arrives during the MX change, keeps what "both systems active" promises, and changes no
  price.
- **(b) Yes, until the owner chooses, however long that takes.** A free continuous lane for
  anyone who never chooses.
- **(c) No.** Keep today's stop at execute, and rely on T3's choice being made quickly.

**D2 — does a stopped data type keep its slot (T4)?** **Decided 2026-09-24: (c)**, *"D2 c
(recommended)"*. Pausing keeps its slot on purpose: it is
reserved capacity, and the pricing page says so. The case that motivates a stop is different.
The mail of an account that no longer exists will never be resumed, and billing a slot for it for as long
as contacts keep flowing would charge for nothing.

- **(a) It releases its slot.** Simple, and fair to the dead mailbox. The side effect is that
  stopping every data type becomes a pause that costs nothing.
- **(b) It keeps its slot, like a pause.** Simple, but the dead mailbox is billed for as long as
  the contacts flow.
- **(c) It keeps its slot while the migration is `active`, and releases it in the continuous
  lane.** *Recommended.* Before cutover, a stop is usually short, for example a data type that
  keeps failing while the rest finishes. That is what a pause is for, and a pause keeps its slot.
  After cutover, a stop is usually for good. The tier reads the month's peak (0109 T2), so
  stopping and resuming within a month cannot lower a bill. It needs one sentence on the pricing
  page, beside D8's.

**D3 — Keep copying at the Finish checklist's last step (T3)?** **Decided 2026-09-24: (a)**,
*"1a"*. Step 5 usually finds the migration still running. *Keep copying* stands beside *End* and
enters the continuous lane in one press, on the attestation step 4 already asked for
(*"Delivery now goes to the new system"*), as *End* does, recorded as a cutover and then the
lane. Open failures block *End* unless it is forced; they do not block *Keep*, which goes on
retrying them. (b) was to keep the lane a second press after finishing.

**D4 — the appliance (T3, T4)?** **Decided 2026-09-24: (a)**, *"2a"*. The appliance gets the same
choice, data types included, with a stopped data type kept in its own database. Its *Keep
copying* button fails today: it calls a route the appliance does not serve, and is answered 404.
(b) was managed only, with the appliance's button hidden until then.

**D5 — stopping the last data type still copying (T4)?** **Decided 2026-09-24: (a)**, *"3a"*.
Refused, with a pointer to *End the migration*. (b) was to allow a migration with everything
stopped, which under D2 (c) would go on holding its slots while `active`, for nothing.

**D6 — verifying a stopped data type (T4)?** **Decided 2026-09-24: (a)**, *"4a"*. The Finish
checklist's check that everything arrived skips it and says *stopped by you*. (b) was to go on
checking it against a source it no longer follows, where it falls behind and shows as missing.

**D7 — the grace period ends and nobody chose (T3)?** **Decided 2026-09-24: (a)**, *"5a"*, with
the owner's note that it applies after a cutover only. Copying stops then (T2), and the owner is
told on the Finish page and in the organisation's *what needs attention* digest (0030). (b) was
the Finish page only. *Built 2026-09-27 (T5 slice 7c).*

**D8 — one cutover per migration, or one per data type?** **Decided 2026-09-24: per data type**,
the owner's own addition: *"we need to split up cutover, since someone might want to keep
syncing some kinds, like keeps files running, while email cutover/stops."* It answers the
question 0109 T1c extracted and left for the owner. That question was about workplan 0104's rule
that a cutover announces **once**: shares held back during the migration are created on the
target at the cutover, and the platform's own mail goes out in one wave, never per file. Per data
type, the rule holds for each of them: a data type's shares are announced once, at that data
type's cutover. Mail carries no shares. So the moment is the one the owner chooses for each data
type, and never a trickle.

**D9 — a rollback of the whole migration, after a data type was kept on its own (T3, T5)?**
**Decided 2026-09-27: (a)**, *"D9: keep copying"*. Asked 2026-09-26. After the whole migration's cutover, files are kept copying in the
lane (`continuous`) while mail is still in its cutover; then the operator rolls the whole
migration back (the CLI's `rollback`), which takes it back before its cutover.

- **(a) The kept data type stays in the lane.** *Recommended.* It is 5a's rule, as built: a press
  on the whole migration moves only the paths in the phase it leaves, here `cutover`. The owner
  kept files on purpose, and the rollback is about the cutover that went wrong, mail's.
- **(b) It is taken out of the lane too**, back to `active`, as `rollbackTransition` does for a
  whole migration in the lane. One press undoes everything after the cutover, including a choice
  the owner made separately.

**D10 — the whole migration's *Keep copying*, after a data type was ended on its own (T3, T5)?**
**Decided 2026-09-27: (a)**, *"D10: a"*. Asked 2026-09-26, and explained again that day with (a)
recommended. After the whole migration's cutover, mail is ended (`done`) while
calendars and files are still in their cutover; then the owner presses the whole migration's
*Keep copying*.

- **(a) The ended data type stays ended.** *Recommended.* It is 5a's rule, as built: keeping
  takes the paths in their cutover and leaves one that ended. Mail ended because the old mailbox
  closes, and the whole press must not bring it back. It is kept on its own, with its own *Keep
  copying*.
- **(b) It is brought back into the lane**, with the rest: the whole press means every data type.

## Not in this plan

- Two-way sync, or writing back to the old account.
- Removing anything at the source: that is 0117 T3, the drain, deferred by 0117 D1.
- A button for the operator's cutover procedure in the web app. The Finish checklist is the web
  app's ending (ADR-0026), and T3 changes its last step, not its order.
