# Workplan 0179 — What the end-to-end gates do not try yet

> **In one line:** A read of the three E2E workflows and the managed UI smoke as they stand on `main` at `4283d37`: what a person does with Ownpace that no gate tries end to end, in what order to add it, and what each costs on the one self-hosted runner.

## Status — 2026-12-31 (update this block at the end of every session)

**2026-12-31: the managed gate adds a data type to a migration, stops one, and lets it go on (T11).** Each is
one press on the migration's page (0125 T6, 0128 T4) and decides what the next pass copies, and nothing had
pressed one on a running stack. Two accounts of the run's own, named after a mail address: the old one holds
an event, and a task in a list whose name holds a space, an `&` and an accent. A migration of the calendar
alone leaves the task; the tasks are added, and the next pass brings it. The tasks stop, and the pass after
that copies a new event and not a new task; the calendar, the last one that copies, cannot be stopped too.
The tasks go on, what came in meanwhile is copied, and the check finds all four.
- **Its first run met Nextcloud's own example event** (E2E (managed) 52860658900), which a new account holds
  and which was copied as anybody's would be. The step takes it out of both accounts first.
- **Held off the stack** by 23 cases and 20 breaks (`a-door-and-a-grant-the-gate-walks.unit.test.ts`).

**2026-12-30: the managed gate tidies an old account, and its owner answers what is asked (T11, G9).**
People go on tidying an old account while Ownpace copies it. The appliance's gate has applied a move
since T6 and a deletion before that. On the managed service a removal is a job of the worker's, and
`run-apply-relocation` had never run on a stack; the gate asked for a deletion alone, on evidence it had
written into the ledger itself. Now two accounts of the run's own hold five letters, two folders deep. Two
move to another folder and two are thrown away. The next pass copies the two to their new place and
removes nothing, and the owner is asked about all four: where each went, and that the bin holds the others.
They have one of each removed and keep the other, the worker puts the two in the new account's bin, the pass
after that brings nothing back and asks nothing again, and the check finds all five that are there.
- **Its accounts have a mail address for a name**, the old one's address is typed by hand and leads to a
  folder, and the copies go to a folder named after an account, as the app names one. Each of these three
  hid files until that day (0058 T9 and T10), and writing this step is how they came to light.
- **Its first run on the stack found a fourth mistake** (E2E (managed) 52856742371). Every step passed but
  the last: the check still counted the two copies that had been removed, said that two files were missing,
  and refused the switch. It counts what belongs in the new account now, and nothing else
  (`a-copy-the-owner-had-removed.unit.test.ts`).
- **Held off the stack** by 32 cases and 22 breaks (`a-door-and-a-grant-the-gate-walks.unit.test.ts`).

**2026-12-26: the managed gate lets somebody in who asked with an address alone.** Every grant the
gate pressed typed a name for the organisation, and so did the route's tests. On 2026-12-26 an
operator could let nobody in whose request held an address alone (0093's Status): the card sent
that address back as a typed name, and the name rule of the day before refuses an address. The
gate now presses it three ways, as deployed. Another address typed as the name is refused, and
leaves the request open with nothing made. No name, as the card sends it, is granted, and the
organisation is called after the address. And the asker's own address sent back, as a card of the
release before sends it, is granted the same way. The take-back sweeps the organisations called
after an address too, and counts them (`gate-net-zero`, eight cases more). Its first run is the one
on the change's own branch, named in the pull request.

**2026-12-25: the self-hosted run picks its ports where nothing hands one out by itself, for
alpha.46.** E2E (self-hosted) #816 was red on its first attempt, on alpha.46's commit, before any
test: the appliance could not listen, `EADDRINUSE` on its own port, inside its own container. The run
picked each port by binding port 0 and reading back what the kernel chose, a number from the range
every outgoing connection gets its port from. The appliance listens on that number inside its
container too (`compose.yml` publishes `PORT:PORT`), and it has connections of its own open before it
listens. When one of them had been handed that number, the listen failed. Once in a few thousand
runs; this was the first seen, and the second attempt was green.
`scripts/free-ports.mjs` picks from below that range, where the kernel hands out nothing by itself on
the machine or in a container, and tries each number before it gives it out; `e2e.yml` runs it.
Tested with the range a machine may be set to, against a real socket, and by reading the workflow's
own step. Seven breaks, each failing a case.

**2026-12-24: the older features too, back to the day this plan was written (T11, G15).** The gates
were first read at `4283d37`, on 2026-11-27. From there to alpha.41 are 228 commits, and 152 of them
changed code. 41 came with an integration test, a browser case or a part of a gate; 39 were the
releases' own and dependency updates; 72 had none of those tests. Each of the 72 was read, and asked
where it could be proved wrong:

| What it changed | Commits | Where it is tried |
|---|---|---|
| A feature, or something somebody could meet | 23 | In a test of its own now (below) |
| The same, and a gate asks it already | 2 | A file at the top of the source: the appliance's owner flows (T6). A PGlite database carried over to PostgreSQL 19: its own gate (0181 T9) |
| What a stack starts with: a port, a name lookup, a secret | 3 | The gates start on it |
| The images, and what is in them | 11 | Their own checks when they are built, the gates, and the image scan |
| The checks themselves, and their lists | 15 | They are the checks |
| Scripts for the machine the service runs on | 10 | Against stand-ins (`docs/testing.md`, the appendix) |
| Words, documents, and the same answer sooner | 5 | Unit tests |
| Something that such a test would not see | 3 | Unit tests; why is below |

The 23, merged in #2507:

- **On PostgreSQL**, as the roles the service runs under: the API as the service starts it, a process
  of its own on an empty database, with its limit on a caller's requests and on a body (0178 T6,
  0130, 0182); an invitation and a role change in the audit log, and neither without its row (0137
  T4); that the log only grows and a finished receipt is written by nobody, over each of the
  service's logins (0006 §AF); a pass whose migration was deleted while it waited, on the real queue
  (0171); a check and a removal that fail on our side, in our words and with a reference (0182 T6);
  the operator's two commands, the support page's numbers and the website's days (0183, 0184); and
  the Microsoft 365 tenant that each door keeps (0178). On the appliance: an answer over 100 kB
  (0006 §W), and ending the service (0085 T9).
- **At a real mail server**: mails with an empty Message-ID, each copied once under an id of its own
  (0006 §X), and the TLS version that a *Test* names (0185 T2).
- **In a browser**: a new screen's heading, which takes focus, and help that opens under a finger
  (0145 T3, T7); what a new account starts with (0153); the sheet beside a person's link (0163);
  addresses applied to a second list from a page over plain http (0006 §X); support's first screen,
  on a phone and on a desktop (0183, 0184); and the appliance's page headings, counted on every
  screen (0159).

**Three were left to their unit tests.** A target that gives only weak versions, and a character
written as a number in its answers (0006 §X): nobody has seen that the Nextcloud or the Stalwart of
the suites gives one (D4 of 0149). The cost estimate that refuses an amount no account has (0178):
no database and no server has a part in it. And patterns that take time in proportion to their text
(0163). Within the 23, what only a provider can show stays with stand-ins: a wait of zero seconds,
the next page of Microsoft's lists, and the lowest TLS version at a named provider (the appendix).

**Rules were taken out one at a time, to see a test fail.** Of the 103 behind the hosted service's
tests on PostgreSQL, 102 were noticed. The one that was not is a question a pass asks before it opens
its run: without it, the refused insert ends the pass the same way. In the browser 46 were noticed,
and three are held by unit tests alone. On the appliance's ending all six were.

**2026-12-24: ending the service on the appliance, by its page, to its end (T12, G16).** The page
could not be followed on the appliance as the quickstart installs it, and no gate had tried: what
0085 T9 corrects, and why, is in that plan's Status of the same day. The gate reads the four commands
from `docs/selfhost-ending-the-service.md` and gives them in the page's order on the appliance the
other gates drove: on PGlite first a dry run beside the running appliance, which must refuse and say
how to stop it; the appliance stopped; the dry run; the run, which must end in *Done*; the data
deleted; and the run again, which must end *WITHOUT THE DATA*, exit 2, and never *Done*.

- **Where it stands.** Last, and after the diagnostics: it deletes the container and the database
  that they read the log and the ledger from. It runs only when every gate before it passed.
- **What keeps it safe.** The data is deleted only after *Done*. It does nothing unless its step says
  that the appliance is one to delete, so `pnpm test:e2e` by hand deletes nobody's. The run has no
  Google token; should one ever be set, the gate stops after the dry run that names it.
- **What was tried before its first night.** Its logic, against a stand-in, one break at a time
  (`test/e2e/ending-gate-lib.unit.test.ts`). And the gate itself, on both databases, with the
  compose program and the packed appliance, under a stand-in for Docker's engine that starts each
  container's program in namespaces of its own, with PostgreSQL 16 for the image's: 3 seconds on
  PostgreSQL, 72 on PGlite, of which 70 are the refusal's wait on the other container's lock. With
  the command taken out of the appliance, the gate was red at the dry run and deleted nothing.
- **On the real stack** the same day, each green: on PostgreSQL in E2E (self-hosted) run 51564930101,
  on PGlite in run 51568431740, and on PostgreSQL again at alpha.43's commit, run 51577345859.

**2026-12-24: the owner's rule, and what had landed without it (T11, G15).** The owner: *"Make sure
you add features into the E2e and/or integration tests."* It holds for every feature from now on.
`AGENTS.md`'s definition of done, the pull request's checklist and `CONTRIBUTING.md` ask for it, and
`docs/testing.md`, *A feature is tested where it runs*, says which test fits what.

What had landed was read commit by commit: the 46 of alpha.42, and the nine of alpha.43's first batch
(#2506) that change what runs. Twenty of them had code and neither an integration test nor a gate.
Four of those are scripts that run on the machine itself; the others are asked now, all in #2506:

- **On the managed smoke, seven parts.** Four are alpha.42's: how the app's files are sent (0145),
  the connections PostgreSQL takes (0138), that Microsoft is asked which account and none is named
  (0108 T8 (e)), and a migration that goes on at once after the same password on a new link (0153 T5
  (b)). They have run on the real stack, on `main` with nothing else beside them: E2E (managed) run
  51537944905 (#733) on `c0b1c1ad`, green. Three are the batch's own: the operator's times (0143
  T2d), the count of a person's own mailbox without a folder's name (ADR-0035), and a task copied
  again that reads *Not checked* until the next read-back (0117 T2). **Their first run, 51549117994
  (#734) on `3c7bef6c`, was red by one step, and the step was wrong.** It changed a task in the
  source after *Keep copying* and waited for the copy to follow. What is kept is past its switch, and
  from there on a change on the old side overwrites nothing (ADR-0048; the owner, 2026-10-05: *"Stop
  overwriting"*): the product did as decided. The step's stand-in answered what the step believed, so
  it could not have noticed; it follows the rule now. The gate asks both sides of it: before *Keep
  copying* the change reaches the copy, whose answer then no longer counts, and after it the tick's
  pass meets a second change, says so in the run's history, and leaves the copy as it was. **The
  second run, 51554282706 (#735) on `dfaf335f`, was red by the first of the two, and the step was
  wrong again.** The copy was written again and the count of verified copies fell from three to two,
  as it should; but the step looked for its task by a name with capitals, which this product keeps
  in lower case, and took a task that the list does not name for a verified one. The task has a name
  in lower case now, the step reads the export, which names every item, and one it does not find is
  said to be that. The half after *Keep copying* held on the stack: the pass met the change, and the
  copy stayed as it was. **The third, 51557840653 (#736) on `47aa3b26`, was green with all seven
  parts**, and #2506 was merged on it at 09:50 UTC.
- **On PostgreSQL**, as the roles the service runs under: a migration that stops, told by mail once,
  in the digest every morning, on *Needs you* and on the list until it got through (0030); one data
  type that keeps failing and slows no other (0143); a grant that lands while a hold is on (0153); a
  check whose job was killed (0143); an account saved as it reads (0108); the operator's times, on a
  database whose clock is not UTC (0143); a person's own account, which the organisation's pages do
  not name (ADR-0035); and on the appliance a finished migration's open shares (0006 §AI).
- **Against Nextcloud and Stalwart**: a destination that is full, by each of four ways in (0110); a
  mail in two folders of which one copy is thrown away (0164); one's own *Test* with a password the
  server refuses (0174); a mailbox counted without its Trash and Spam (0162); and a folder the pass
  may not open (0055).
- **In a browser**: two of one provider's windows open at once (0108 T8 (e)); an invitation after the
  sign-in ended, and one left open while somebody else signed in (0093, 0099); the count without
  folder names, on a phone (ADR-0035); and the page of known limitations, from the home page and
  from the app (0144 T2).

Every rule these tests hold was taken out once, to see its test fail. For the five against Nextcloud
and Stalwart that was done with small stand-ins for the two, and CI runs them at the real ones. In
the smoke's parts the rules were 52, and two of them went unnoticed at first. For one the guard had
no case. The other's fault showed again at the step after it, so the run was red for a reason that
hid its own; a step that needs an earlier one is left out now when that one failed, and one cause
gives one reason.

What it costs a night cannot be measured for the first four: the smoke took 4 min 5 s in #733, and 4
min 14 s and 4 min 1 s in the two runs before it. With all seven it took 4 min 46 s, in #736.

**What no test reaches** is said by name in the appendix of `docs/testing.md`.

**Found beside it, and left as it is.** `pg` 8.23.1 warns when a connection is given a second query
before its first has answered: *"deprecated and will be removed in pg@9.0"*. `Promise.all` inside one
transaction does that, in the API in five places of `routes/migrations/index.ts` and in
`routes/person-progress.ts`. Their answers are right today. Before `pg` 9 they ask one after another.
*(Later the same day they do, for alpha.44: 0138's Status.)*

**2026-12-23: the upgrade gate passes over a release whose image has no signature (T5).** The
appliance's image of `v0.2.0-alpha.41` was published without one (0146 T2), so
`release-image-by-digest.sh` refused it, and the gate would have been red on every commit after
that tag. `scripts/previous-release.mjs` names such a release in `PUBLISHED_UNSIGNED`, with the
reason, passes it over and says so; the gate starts from alpha.40. The list is written by hand: a
gate that walked round a missing signature by itself would hide the next one. Its guard asks for
an entry to go once two releases have followed it. No gate starts from alpha.41, then; its
migrations are in the chain that runs from alpha.40. (The entry went on 2026-12-24, with alpha.43's
fold: the gate starts from alpha.42, whose image is signed, and the list is empty.)

**2026-12-23: T9 and T10 built, and green on the real stack.** Merged in #2498, with 0134 T5's drill
of the app's database (#2496). Both are new sections of `smoke-managed.sh`, as D1 (a) says.

- **T9, signing in as a browser does (G13).** Since alpha.40 a browser signs in by a cookie no
  script can read (0158 T2). The smoke signed every request by header, which the API reads first,
  and never asked `/api/session`, so a stack on which nobody could sign in with a browser would
  have passed. D4 (b) left the browser out because T2 and T3 cover *"the server side of the same
  flows"*; for the sign-in that stopped being true with the cookie. The section *signing in by the
  cookie, as a browser does* hands the token over through the web's own address, holds the cookie
  to its attributes, reads and changes something with it alone, has another site's change refused
  by either of its two signs, and signs out. A real browser still waits (T7).
- **T10, the endings and the read-back (G14).** *End* and *Keep copying* for one data type and
  *Read everything back* had no caller in the managed gate; T6 ends and keeps on the appliance
  only. The section *one data type ended, one kept, and everything read back* presses all three
  on two migrations of its own and then waits for the scheduled tick: what was kept runs again,
  what ended does not, and the data type beside it does.
- **Proved off the stack.** `scripts/a-sign-in-the-gate-never-made.unit.test.ts` runs T9's section
  with the real `curl` against the API's own session routes, 23 cases;
  `scripts/an-ending-nobody-pressed-on-a-real-stack.unit.test.ts` runs T10's against a stand-in
  that keeps state, 33 cases; 31 single breaks of the two sections each turn one of them red. Both
  sections also passed against this build's API, worker and tick on a local PostgreSQL 16, a small
  DAV server standing in for Nextcloud, and so did the run after one killed halfway.
- **Proved on the real stack**, its nginx and its Nextcloud, by E2E (managed) dispatched twice that
  evening: run 51433328715 (#726) on this change alone, `cbd54800`, and run 51439580615 (#727) on
  #2498, `3d0d5456`. Both were green.
- **What they add to a night.** The ten scheduled runs of 2026-12-14 to 2026-12-23 took 5 to 7.5
  of the job's 60 minutes, their smoke 3 min 11 s to 3 min 24 s. In both runs above the smoke took
  4 min 33 s, some 80 s more, most of it T10's: two first passes and a read-back, then up to a
  minute for the tick. The whole run took 8 minutes.

**2026-12-01: T5's upgrade gate on the PGlite night too (0181 T4).** The gate ran on the Postgres
night and a Postgres dispatch only, as D2 (a) advised until it held. #2290 runs it on both nights
and every dispatch, for 0181 T4 (the appliance's move to PostgreSQL 19 needs it on PGlite), in
alpha.27. On PGlite the gate stops the appliance and reads its directory with each image's own
engine; the rest is T5's, unchanged.

**2026-11-29: T6's first nights on `main`.** The scheduled E2E (self-hosted, Postgres), run
46222340949 on `baaf3557` (alpha.22's C and its waiver), 03:53:05 to 04:02:42 UTC, passed: the
owner's flows took 76 s, and the upgrade gate after them 163 s. The scheduled PGlite night ran on
`baaf3557` too, run 46246591711 (09:16:35 to 09:22:30 UTC), and passed: the owner's flows took 74 s;
the upgrade gate is the Postgres night's.

**2026-11-28, T6 merged.** #2224 merged as `7eb28f3a`, after CI on its last head and the two E2E
runs below on `16555e00`. Its first nights on `main` are those of 2026-11-28 and 2026-11-29.

**2026-11-28, later: T6's first E2E passed on both backends, and G6 stays as built (the
maintainer's *"G6: a"*).** E2E (self-hosted, Postgres) 46153849618 and E2E (self-hosted, PGlite)
46154752493, both on `16555e00`, passed. On Postgres the gate took 74.3 s: G9's retry 13.4 s and
its move 6.2 s, G7's stop and resume 16.9 s and its end and keep 14.4 s, G8 6.2 s, and G6 under a
second. On PGlite its step took about 75 s. The upgrade gate after it passed on Postgres. Asked on
2026-11-28 whether G6 should stay as built (the appliance moves one person, ADR-0050, and refuses
to add one), also go to the managed smoke, or wait for a product change, the maintainer answered
*"G6: a"*. So G6 stays as built: `/people` lists the one person, both writes are refused with
their reason, and the gate's three migrations, added as files, complete their first passes.
Adding a person and a migration is tried on the managed stack already: the managed smoke's
section on a person's link (0122, 0153 T5) makes a person and adds a migration to them.

**2026-11-28, T6 built, waiting for its first E2E (self-hosted, Postgres and PGlite).** The
maintainer took T6 into alpha.22 on 2026-11-28 (*"T6: yes in this alpha"*), against this plan's
advice to take it after: T5's first run found a gap that left files failed until someone
retried them by hand, and the retry route had no E2E caller. On
`claude/ownpace-public-readiness-y7orc6-a22-e2e-appliance-flows`, as its own pull request.
`test/e2e/selfhost-owner-flows.e2e.test.ts`, a step of `e2e.yml` after the archive gates and
before the upgrade gate, both backends; its flows are `test/e2e/owner-flows-lib.ts`. Three
mappings of its own (`fixtures/selfhost-owner-flows-{retry,paths,sharing}.mapping.json`), each
reading a folder of its own on e2e-source and writing the folder of the same name on e2e-target;
every status read through `statusAfterAPass`; names carry the run's token; each flow brings its
data types back to copying from the phase `/status` says an earlier run left. What each tries:
**G9** a file blocked by a folder on the target fails until it waits on a decision, a pass with the
folder gone leaves it parked, `/failures/:h/retry` gets it copied with the source's bytes, and a
renamed file's move applied leaves it at its new place and not at the old one; **G7** files stopped
while the calendar copies, a file made then not copied by a pass that completed, resumed and copied,
then the calendar ended and files kept, a file copied and an event not; **G8** a share made on the
source listed by the rescan, refused before its data type's cutover, applied after it with a
confirmed address, once on the target, and still once after a second pass, rescan and one-go
press; **G6** `/people` lists one implicit person holding every mapping, and adding a person or a
migration answers 409 `one_person_here` with its reason. **G6 is narrower than the brief asked:**
the appliance refuses both writes by design (ADR-0050; `apps/selfhost/src/index.ts`, the
`ONE_PERSON_HERE` refusal), so a person and a migration cannot be added through its routes; a
migration is added by its file, as the gate's three are, and their first passes complete. Which
way G6 should go is the maintainer's decision, asked in the pull request. Proved off the stack:
`test/e2e/owner-flows-lib.unit.test.ts`, 17 cases against a fake appliance and Nextcloud
(`owner-flows-fake.ts`); all 17 failed on the flows before they were written; on the flows, the
seven where the fake does what the routes say pass (a second run on the stack the first left
included), and each of ten single breaks of a route or a rule turns its flow red for the reason
it names. **Not proved yet, and not measured:** the flows on the real stack, and their run time,
which each flow prints; that is the dispatched E2E. The plan's estimate is 1 to 3 minutes.

**2026-11-27, the product gap T5 found, fixed (the maintainer's *"a"*).** On
`claude/ownpace-public-readiness-y7orc6-a22-prefix-root-files`, as its own pull request. The
WebDAV writer (`packages/engines/src/webdav-target-writer.ts`) now makes the destination folder
(`targetFolderPrefix`, its whole chain) before any write at the top of the source: from
`ensureDirectory('')` and from `upsertFile` when a file has no parent of its own, once per writer
however many files go side by side, and before the pieces of a large file are joined. Tests first,
against a fake that answers as Sabre does (404 for a PROPFIND or PUT under a missing folder, 409 for
a MKCOL or MOVE whose parent is missing, 405 for a MKCOL of one that is there):
`a-file-at-the-top-under-a-new-folder.unit.test.ts`, 4 of its 6 first cases failed before the fix,
the first with the E2E's own *File with name /From Google/Drive could not be located*; all 7 pass
after, with the engines suite (479). The Cirrux Drive writer has no such gap (it prefixes the path
before it makes the parent, so a top-level file's parent is the folder itself); the JMAP file
writer does not apply the prefix to files at all, the gap 0144 already names. The upgrade gate
keeps making its own folder: the release it upgrades from keeps the gap. Waits for the E2E
(self-hosted, Postgres and PGlite) and the managed E2E.

**2026-11-27, T5 merged.** #2220 merged as `8858cd67`, after E2E (self-hosted, Postgres)
46000058137 on `7c9e10f2` passed: the upgrade gate took about two minutes, and all four of its
tests passed, so alpha.21's appliance, with the seeded sources copied, upgraded in place to this
build with its migrations applied, its ledger's counts kept, and a pass after the upgrade that
completed and changed none of them. E2E (self-hosted, PGlite) 46001198346 on the same commit
passed too, the gate's steps skipped there, as on every PGlite run. Both signature checks of the
release's digest held in both Postgres runs. The product gap the first run found, a root-level
file under a destination folder that does not exist yet written before that folder, waits for
the maintainer's decision; it is not this plan's to fix.

**2026-11-27, T5's first E2E, and its fix.** E2E (self-hosted, Postgres) 45992857614 ran #2220 at
`41275b5e`: two of the gate's four tests passed (the migrations, the ledger kept), and two failed,
both on files. The released appliance PUT every root-level file into the gate's target folder,
`upgrade-gate`, which did not exist, and Nextcloud answered 404 to all 28; the pass after the
upgrade then copied them. The writer makes a destination folder only on the way to a subfolder, so
a root-level file under a folder not yet there is written before the folder: a product gap, in
alpha.21 and on `main`, which the maintainer decides on separately. The gate now makes its folder
(MKCOL, 201 or 405) before the released appliance's first pass and takes it back at the end; its
unit test failed for the missing step first. Waiting for the E2E again.

**2026-11-27, T2 to T4 merged, and T5 built.** #2217 merged as `dc1ac95a`, after its second
managed E2E, run 45987424991 on `79ddb717`, passed: `SMOKE PASS`, T2's spent-gift check read
`1/1/1`, and the section's take-back at its start removed the gift run 45976766670 had left. T3 and
T4 passed as before. **T5, the upgrade gate (D2 (a)), is built on
`claude/ownpace-public-readiness-y7orc6-a22-e2e-upgrade-gate` and waits for its first self-hosted
Postgres E2E.** A last step group of `e2e.yml`, on the Postgres night and a Postgres dispatch only:
`scripts/previous-release.mjs` names the release (the newest `CHANGELOG.md` release whose tag is
published and is not this commit; today `0.2.0-alpha.21`), the step reads its index digest and
verifies it with both `cosign verify` calls `release-verify.mjs` makes, and
`test/e2e/selfhost-upgrade.e2e.test.ts` starts that appliance by digest in a project of its own,
lets it copy the seeded sources, starts this build on the same volumes, and checks the migrations,
the ledger's counts before and after, and a pass after the upgrade. Proved off the stack: 9 cases
for the release's resolution, 10 for the gate's arithmetic. Not yet measured: its run time, which
the step prints. **A correction to §2 and Table B (G5):** they said only the schema upgrade was
tested. There is also `scripts/upgrade-drill.sh` (workplan 0025 T5), run by hand before a release
(`docs/release.md`, its checklist): the released image on PGlite, swapped in place to the
checkout's build, healthy after a restart. It copies no data and runs no pass, so G5 stood, but the
plan should have named it.

**2026-11-27, the first managed E2E of T2 to T4, and its fix.** E2E (managed) 45976766670 ran
the branch at `5a3bf08a`. On the real stack T3 and T4 passed whole: Start on the waiting migration
answered `awaiting_grant` with `startsWhenGranted`, the grant started it and its pass completed
(it met `adopted=3`), the page spoke *je*, the stop held the migration, the second stop was
refused in *je*, and the take-back ran. In T2 the check, the 410 for a code nobody made, the 201
and the spent code's two refusals passed; one check failed, `organisation/owner-invitation/
spent-gift = 1/1/0`. The cause: on the real stack the owner is signed in through the identity
provider, a fresh subject each run, so the gift's giver is `APPLY_SUBJECT`, and the section asked
by `APPLY_SUB`, the seed's subject. So its take-back deleted no gift either, and one spent gift of
that run stayed in demo organisation B. Fixed: the section asks by `APPLY_SUBJECT`, and its
take-back removes a gift of demo organisation B that points at a request this gate made, or whose
giver is this run's subject, or that points at no request and whose giver is a member of no
organisation, which is that run's leftover. The harness now signs the owner in as a subject that
is not the seed's: on the section as it ran, three cases fail; on the fix, all 22 pass. Waiting
for the managed E2E again.

**2026-11-27, later: T2 to T4 built, waiting for their managed E2E.** Two new sections of
`deploy/compose/smoke-managed.sh`, as D1 (a) says, on
`claude/ownpace-public-readiness-y7orc6-a22-e2e-managed-flows`: *a recommendation's code, at its
own door* (T2) and *a person's grant that starts their migration, and their stop* (T3, and T4's
voice). Proved here: `scripts/a-door-and-a-grant-the-gate-walks.unit.test.ts` runs both sections
as the script has them against a fake API, database and DAV server, 20 cases; three mutations of
the sections (the `startsWhenGranted` check, the *je* check, the removal of a copy) each turn it
red. **Not proved yet:** that the sections pass against the real acceptance stack; that is the
managed E2E, which the maintainer dispatches. Not covered: the first sign-in of the person a
code let in (G1's last step); the sections stop at their invitation in the database.

**2026-11-27, the maintainer's answers, and T1 done.** The maintainer answered on 2026-11-27:
*"D1: a / D2: a / D3: a / D4: b / E2E: as advised"*. So the advice stands for all four
decisions (§3.2) and for the order in §3.1. T1 is done in this plan's pull request, docs only:
§2.3's finding is in `docs/testing.md` (the `e2e-managed.yml` entry), in
`docs/managed-bring-up.md` (beside *Nextcloud's pin moves one way*), and a line in
`.github/pull_request_template.md`. Every claim about the code cites a file and a line as read on
`main` at `4283d37`; after `main` was merged in at `e083778` (#2212, #2214), the archive gates'
lines and §4.2 were read again there.

| Task | Owner | State | Note |
|---|---|---|---|
| T0 The read and this plan | builder | ✅ Written | This file. |
| T1 §2.3 written down | builder | ✅ Done | In this plan's pull request: `docs/testing.md`, `docs/managed-bring-up.md`, the pull request template. |
| T2 The recommendation door, on the managed smoke | builder | ✅ Merged, #2217 (`dc1ac95a`) | Run 45987424991 passed, after 45976766670's one failure was fixed. |
| T3 A grant that copies, and *Stop copying*, on the managed smoke | builder | ✅ Merged, #2217 (`dc1ac95a`) | Runs 45976766670 and 45987424991 passed. |
| T4 The voice chosen for a person, on the managed smoke | builder | ✅ Merged, #2217 (`dc1ac95a`) | Inside T3's section; both runs passed. |
| T5 The appliance upgraded from the previous release | builder | ✅ Merged as #2220 (`8858cd67`), E2E 46000058137 and 46001198346 passed | D2 (a): the last steps of `e2e.yml`, Postgres only until #2290 runs them on PGlite too (0181 T4); `selfhost-upgrade.e2e.test.ts`. |
| T6 The owner's appliance flows | builder | ✅ Merged as #2224 (`7eb28f3a`), E2E 46153849618 and 46154752493 passed (the gate about 75 s) | The maintainer's yes of 2026-11-28. G9, G7, G8 as asked; G6 as built, the maintainer's *"G6: a"* (Status of 2026-11-28). |
| T7 A real browser against the real managed API | — | 🕓 After alpha.22 | D4 (b). *(2026-12-23: the sign-in's server side, by the cookie, is T9's; the browser itself still waits.)* |
| T8 Soverin | — | 🕓 Later | D3 (a): stand-ins first, a real account later. |
| T9 Signing in by the cookie, as a browser does, on the managed smoke | builder | ✅ Merged in #2498, E2E (managed) 51433328715 and 51439580615 passed | G13. A section of its own, through the web's address. |
| T10 *End*, *Keep copying* and *Read everything back*, on the managed smoke | builder | ✅ Merged in #2498, the same two runs passed | G14. Two migrations of its own, and the next tick. |
| T11 What landed with its unit tests alone, back to 2026-11-27, and the rule for what comes | builder | 🔨 What came since alpha.41: ✅ merged 2026-12-24 in #2506, E2E (managed) 51557840653 passed. The older features: ✅ merged the same day in #2507 (Status) | G15. The managed smoke, PostgreSQL, Nextcloud and Stalwart, and a browser (Status, 2026-12-24). |
| T12 Ending the service on the appliance, by its page | builder | ✅ **Merged 2026-12-24** in #2507; green on the real stack the same day, on both databases (Status) | G16. The last gate of `e2e.yml`, on both databases, after the diagnostics; `selfhost-ending.e2e.test.ts`. The page and the command are 0085 T9's. |

## 1. In short

- **The self-hosted gates** (`e2e.yml`) try a migration's machinery well: five data types
  copied, a restart with no duplicates, verification, deleting by hand on three data types,
  finish, backup and restore, and three archive routes, on Postgres and on PGlite. They do not
  try **an upgrade from the previous release**, or what an owner does on the appliance's screens
  beyond five checks: **adding people and migrations, the sharing queue, ending a data type,
  stopping and resuming one, retrying a failure, applying a move**.
- **The managed gate** (`e2e-managed.yml`, `smoke-managed.sh`) is broad: sign-in, invitations,
  access requests, verify and apply, sharing, the cutover door, closing an organisation, the
  books, a person's progress link, and the passwords a person types on a grant link. It does not
  try **alpha.21's recommendation door** (`/code`), **a person's grant that then copies**, **a
  person's *Stop copying***, or **the *je* or *u* chosen for a person**. And no gate drives **a
  real browser against the real managed API**: the managed UI smoke answers from fixtures.
- **One process lesson, not written down for migrations:** a branch's managed E2E applies its
  migrations to the long-lived acceptance stack, and every other branch then refuses to start
  until that migration is on `main` (§2.3). The docs say this for Nextcloud's pin, not for
  migrations.
- **Advice:** first write the migration lesson down (S, docs only); then the recommendation door
  and a grant that copies on the managed smoke (M each); then the appliance upgrade from the
  previous release (M); then the appliance's owner flows (M). A real browser against the real
  managed API is worth it but large (L); real providers need real accounts (§4.3).

## 2. What the gates try today, and how they are run

### 2.1 Four gates

- **E2E (self-hosted)**, `.github/workflows/e2e.yml`: nightly, Postgres at 23:30 UTC and PGlite
  at 01:30 UTC (`:89-91`), and on dispatch; a fresh stack every run (`:268-271`, `down -v`).
  Table A (§6) lists its gates.
- **E2E (managed)**, `.github/workflows/e2e-managed.yml`: nightly at 03:30 UTC (`:91`) and on
  dispatch, against **a long-lived stack** it does not tear down; it says itself that it
  "does not prove bring-up from scratch" (`:52-54`). It runs `deploy/compose/smoke-managed.sh`
  (`:760-788`), whose sections are listed in Table A.
- **E2E (live target)**, `.github/workflows/e2e-live-target.yml`: nightly at 04:30 UTC (`:55`),
  a soft lane against a target nobody here hosts; unarmed it stands down green (`:12-15`).
  Red means investigate and it blocks nothing (`:10-11`).
- **The managed UI smoke**, `test/ui/managed-ui.ui.test.ts`, run by `ci.yml`'s `ui-tests` job on
  every pull request (`ci.yml:1017-1029`): a real Chromium over the built bundle, but the API is
  **an in-process server answering from fixtures** (`ci.yml:1026-1028`). It checks that the
  bundle asks only for endpoints the API serves (`managed-ui.ui.test.ts:952`), not that those
  endpoints answer what the fixtures say.

The real Microsoft 365 source is read by hand only, never in CI (`docs/testing.md:42-43`;
`test/e2e/o365-scenario.e2e.test.ts:49` and on are `skipIf`).

### 2.2 What a release needs from them

A tag needs the newest two scheduled managed runs on `main` and the four self-hosted runs of
those nights green on the tagged commit (`docs/testing.md:468-474`). So every gate added to
these workflows becomes part of what a release waits for, and a flaky one delays a release by a
night each time it fails.

### 2.3 Finding: a branch's managed migration locks the acceptance stack until it merges

The managed gate brings the **branch's** stack up on the long-lived acceptance stack
(`e2e-managed.yml:525-550`, `bootstrap-managed.sh --from data --with-demo`). The API applies both
migration chains at start (`apps/api/src/index.ts:418-423`), and the runner refuses to start on a
database whose highest applied migration is newer than the build's highest
(`packages/ledger/src/migrate.ts:190-212`, the downgrade guard). So once a branch carrying
managed migration `0069` has run its managed E2E, `main`'s nightly and every other branch's
managed E2E carry `0068` as their highest and their API refuses to start, until `0069` is on
`main` and they take it in. The same holds for the shared chain (`packages/ledger/migrations`),
which the API applies too. Seen on 2026-11-26: run 580 of E2E (managed) merged `main` in first
"so that this branch's managed build carries its migration 0066".

**What the docs say:** `docs/managed-bring-up.md:4556-4568` says exactly this for **Nextcloud's
pin** (dispatch such a branch's E2E when it is ready to merge, and merge before the next 03:30
nightly). Nothing in `docs/testing.md`, `docs/managed-bring-up.md` or `e2e-managed.yml` says it
for a **migration** (searched for *branch* and *migration* together; the only hits are the
Nextcloud paragraphs). So a pull request with a migration of either chain should run its managed
E2E last, and merge soon after it; T1 writes that down.

## 3. Order and decisions

### 3.1 The order, with advice

Sizes: S is under a day, M one to three days, L more. Run time is per run, on the one runner.

| # | What | Size | Adds to a run | Why here |
|---|---|---|---|---|
| T1 | Write §2.3 down: `docs/testing.md`'s `e2e-managed.yml` entry and the Nextcloud paragraph of `docs/managed-bring-up.md` say it for both migration chains; a line in the pull request checklist | S | nothing | It already cost runs, and it costs nothing to say. |
| T2 | Managed: the recommendation door, end to end (G1 in Table B) | M | about 30 s | alpha.21's newest door has no HTTP-level test at all, and it creates an organisation. |
| T3 | Managed: a person's grant that then copies, and their *Stop copying* (G2, G3) | M | 1 to 2 min | The smoke proves a password is stored, not that a migration then runs, nor that a stop holds it. |
| T4 | Managed: the *je* or *u* chosen for a person, on the server's own pages (G4) | S | seconds | One field on the link the smoke already makes. |
| T5 | Self-hosted: the appliance upgraded from the previous release with its data (G5) | M | 3 to 5 min | Every self-hoster does it; CI tests only the schema upgrade (`ci.yml:938-941`), and `scripts/upgrade-drill.sh` runs by hand, with no data. |
| T6 | Self-hosted: the owner's appliance flows (G6 to G9) | M | 1 to 3 min | Real routes with no E2E caller. |
| T7 | A real browser against the real managed API, on a person's link (G10) | L | 2 to 4 min | Where the fixtures and the API can drift apart. |
| T8 | Soverin, personal and Suite (0175, alpha.22) (G11) | M, or L with an account | — | Only with a decision on D3. |

**Advice: T1 now; T2 and T3 together in alpha.22 (one pull request touching only the smoke);
T4 with them if cheap; T5 next; T6 and T7 after alpha.22.** T2 and T3 come first because they
are alpha.21's own promises to a person who has no account and no one to ask, and a regression
there reaches them before the owner notices. T5 comes before T6 because an upgrade that breaks
breaks every appliance at once, while each T6 flow breaks for one owner who can see it.

### 3.2 Decisions for the maintainer

**Answered by the maintainer on 2026-11-27:** *"D1: a / D2: a / D3: a / D4: b / E2E: as
advised"*. Each answer is the advice below.

- **D1. Where the managed additions go.** (a) New sections of `smoke-managed.sh`, as every
  managed check so far; (b) a separate script the workflow runs after it. **Advice: (a)**, as
  the smoke already holds the demo organisations, the token minting and the balance step that
  takes back what a run added (`smoke-managed.sh:6572`); (b) only if the smoke's 7,700 lines
  become the problem, which is a decision of its own.
- **D2. The upgrade gate's shape (T5).** (a) A step in `e2e.yml` that starts the previous
  release's appliance image, runs one pass, then this build's on the same volume; (b) a
  workflow of its own, on dispatch and before a tag. **Advice: (a)** on the Postgres night only,
  so it costs one night of two; PGlite next once it holds.
- **D3. Soverin (T8).** (a) Prove only what a stand-in can (a Stalwart answering as personal, a
  Stalwart with a Nextcloud as Suite) in the self-hosted stack; (b) add a real Soverin account to
  the live-target lane; (c) leave it to by-hand testing. **Advice: (a) now, (b) when an account
  exists for it.** No account is named here.
- **D4. The real browser against the real API (T7).** (a) Playwright from the managed gate's
  host against the acceptance stack, one walk of a person's link; (b) wait. **Advice: (b) for
  alpha.22**, as T2 and T3 cover the server side of the same flows at a fraction of the run time.
  *(2026-12-23: not the sign-in's, since alpha.40's cookie. T9 covers that, still without a
  browser.)*

## 4. Costs and limits

### 4.1 Run time on the one runner

Measured from the runs on 2026-11-26 and 2026-11-27: E2E (self-hosted) takes about five minutes
(run 539, 05:14 to 05:19 UTC), E2E (managed) about six (run 587, 03:17 to 03:23 UTC). The
schedule spaces them two hours apart (`e2e-managed.yml:75-79`) and the concurrency groups queue
rather than cancel (`e2e.yml:109-111`, `e2e-managed.yml:93-99`). Everything in §3.1 together
adds under ten minutes to a night, well inside the spacing. The cost that matters is **daytime
dispatches**: a branch's E2E set is one self-hosted run per backend plus one managed run, about
sixteen minutes, and on 2026-11-26 there were eight managed dispatches in one evening. Each
minute added to a gate is a minute on every one of them.

### 4.2 Flakiness risks

- **A status read across the schedule's minute (found and fixed 2026-11-27).** The fixtures
  schedule a pass every minute, so a gate that asks for one pass and reads the status once can
  read `in_progress` from a scheduled pass that started in between. Fixed on `main` by #2212
  (`f284fd80`): `statusAfterAPass` (`test/e2e/apply-deletion-lib.ts:313`) asks again while a pass
  runs, and the three archive gates read through it (`selfhost-archive-zip-import.e2e.test.ts:191`,
  `selfhost-archive-in-target-import.e2e.test.ts:247`, `selfhost-archive-import.e2e.test.ts:163`).
  **Every new appliance gate in T5 and T6 reads status through it**, or it brings the race back.
- **The voice check of the same day was a unit test, not an E2E gate**
  (`apps/api/src/routes/a-page-in-the-voice-chosen-for-them.unit.test.ts`: a random link token
  holding `-Uw` read as a word), fixed on `main` by #2191 (`11e1df10`). It is no risk to the
  gates, and T4 need not wait on it.
- **The long-lived stack.** A managed check that leaves rows or files behind changes the next
  run's starting point. Each managed addition takes back what it added, as the balance section
  does, and is written to pass on a stack where a previous run of it failed halfway.
- **Shared state across organisations.** The smoke has twice been taught to wait only for its own
  organisations' jobs (#2181, #2201). A new section that counts jobs or rows counts its own.

### 4.3 What needs a real provider account

Said without naming one: a real **Google** account (the consent screen and the warning a
person's link tells before it comes; `docs/workplans/0176-a-persons-own-pages-in-steps-on-one-link.md:1501`), a real **Microsoft 365**
tenant (only by hand, read-only, `docs/testing.md:42-43`), a real **Dropbox**, **Apple**
(app-specific password), **Cirrux**, **Infomaniak** and **Soverin** login (0174's own list of
what nothing proves, `CHANGELOG.md` alpha.21, *Grant links for every account*: "Not proven
against a real Apple, Cirrux, Infomaniak or Soverin login"). A stand-in can prove the protocol
and our side of the door; only a real account proves the provider's screens and limits. The
live-target lane is where such an account would go (D3 (b)), with its credentials in the
machine's persisted file, never in GitHub (`e2e-live-target.yml:33-37`).

## 5. Done means

For each of T2 to T8 the maintainer chooses: a test that fails on the code before the flow
works (or on a mutation of it), green on both backends where it is the appliance's, its run
time stated in the pull request, and a line in `docs/testing.md`.

## 6. The long tables

### Table A — what the gates try today

| Flow | Gate | Edition | Backend | Asserted at |
|---|---|---|---|---|
| The operating UI boots; queue screens in the reader's words; deep links; Verify does not start a run; no managed navigation | UI smoke (appliance) | self-hosted | Postgres, PGlite | `test/e2e/selfhost-ui.e2e.test.ts:172`, `:186`, `:234`, `:246`, `:280` |
| First pass copies mail, calendar, tasks, contacts, files | restart-resume | self-hosted | both | `test/e2e/selfhost-restart-resume.e2e.test.ts:363` |
| Items made on the source after the first copy are picked up | restart-resume | self-hosted | both | `selfhost-restart-resume.e2e.test.ts:527` |
| A restart resumes with no duplicates | restart-resume | self-hosted | both | `selfhost-restart-resume.e2e.test.ts:622` |
| One item that cannot migrate is isolated, and accepted | restart-resume | self-hosted | both | `selfhost-restart-resume.e2e.test.ts:714` |
| An event moved on the source is reported and kept | restart-resume | self-hosted | both | `selfhost-restart-resume.e2e.test.ts:806` |
| Verification against the real targets; byte-identical files; reminders | verification | self-hosted | both | `test/e2e/selfhost-verification.e2e.test.ts:178`, `:318`, `:396` |
| A new address through the file, on card, event and mail | address changes | self-hosted | both | `test/e2e/selfhost-address-changes.e2e.test.ts:156`, `:171`, `:185` |
| Deleting by hand, checked on the real target; a second press refused | apply-deletion | self-hosted | both | `test/e2e/selfhost-apply-deletion-mail.e2e.test.ts:85`, `-file…:78`, `-calendar…:78` |
| Backup and restore of the appliance | drill | self-hosted | both | `test/e2e/selfhost-backup-restore.e2e.test.ts:258`, `:373` |
| Finish refused over an open decision, then accepted, idempotent | finish | self-hosted | both | `test/e2e/selfhost-finish.e2e.test.ts:94`, `:112`, `:158` |
| A Takeout imported (folder, zip, in the target) and a second import writes nothing | archive | self-hosted | both | `test/e2e/selfhost-archive-import.e2e.test.ts:114`, `-zip-import…:135`, `-in-target-import…:176` |
| Ending the service by its page: a dry run, *Done*, the data deleted, and *WITHOUT THE DATA* after it; on PGlite refused while the appliance runs (T12, 2026-12-24) | ending | self-hosted | both | `test/e2e/selfhost-ending.e2e.test.ts`; its steps are in `ending-gate-lib.ts` |
| Stack healthy; app through the pooler, migrations direct | managed workflow | managed | Postgres | `.github/workflows/e2e-managed.yml:645-730` |
| Identity provider's database dumped and restored | managed workflow | managed | Postgres | `e2e-managed.yml:744-747` |
| Signing in; an invitation answered three ways; an access request and its mail | smoke | managed | Postgres | `deploy/compose/smoke-managed.sh:1293`, `:3747`, `:3891` |
| Verify to a terminal state; apply (delete by hand) applied or refused | smoke | managed | Postgres | `smoke-managed.sh:2614`, `:3093`, `:3212` |
| Closing an organisation and reopening it | smoke | managed | Postgres | `smoke-managed.sh:3821` |
| Readiness, shared addresses, permissions, billing reports | smoke | managed | Postgres | `smoke-managed.sh:4083` |
| The export archive; the Nextcloud door; the sharing queue | smoke | managed | Postgres | `smoke-managed.sh:4443`, `:5956`, `:6425-6531` |
| A person's progress link: issued, opened, refused as a grant, revoked | smoke | managed | Postgres | `smoke-managed.sh:6738-6890` |
| A person's own passwords on their grant link: five wrong, locked, right, never logged | smoke | managed | Postgres | `smoke-managed.sh:6949`, `:7153` |
| Signing in by the cookie: the token handed over, the cookie's attributes, another site's change refused, the sign-out (T9, 2026-12-23) | smoke | managed | Postgres | `smoke-managed.sh`, *signing in by the cookie, as a browser does* |
| One data type ended and one kept, what the next tick then runs, and everything read back (T10, 2026-12-23) | smoke | managed | Postgres | `smoke-managed.sh`, *one data type ended, one kept, and everything read back* |
| How the app's files are sent; the connections PostgreSQL takes; which account Microsoft is asked for; the operator's times (T11, 2026-12-24) | smoke | managed | Postgres | `smoke-managed.sh`; its guard `scripts/a-setting-only-its-file-was-asked-for.unit.test.ts` |
| A person's mailbox counted without a folder's name; the same password on a new link after a stop; a task copied again, *Not checked* until the next read-back; a change on the old side that overwrites nothing of what is kept (T11, 2026-12-24) | smoke | managed | Postgres | `smoke-managed.sh`, inside the sections of 0174 T8, T3 and T10 |
| The app's database dumped, restored beside itself, both migration chains run on it, its rows compared (0134 T5, 2026-12-23) | managed workflow | managed | Postgres | `deploy/compose/restore-drill.sh` |
| The status page; the cutover door; jobs across organisations; one sandbox invoice | smoke | managed | Postgres | `smoke-managed.sh:7364`, `:7456`, `:7636`, `:7682` |
| Every job on pg-boss completed; no runner started | smoke | managed | Postgres | `smoke-managed.sh:7700` |
| The managed screens, a person's link walked, the door of a code, the card printed | UI smoke (fixtures) | managed UI | none (fixtures) | `test/ui/managed-ui.ui.test.ts:2228`, `:2592`, `:2695`; fixtures `ci.yml:1026` |
| A mail through a real provider arrives; a canary never does | live target | managed | — (unarmed: stands down) | `.github/workflows/e2e-live-target.yml:19-31` |

### Table B — what no gate tries

| # | The flow a person does | What breaks for whom if it regresses | Evidence no gate covers it | Size |
|---|---|---|---|---|
| G1 | Someone given a recommendation types its code at `/code`, answers, and is let in: request granted, organisation, invitation, code spent; then signs in | The person holding the card cannot get in, or is let in twice; the giver's place is lost | `smoke-managed.sh` has no `gift`, `redeem` or `/code` (searched); `POST /redeem` (`apps/api/src/routes/gifts.ts:322`) is held by unit tests on PGlite (`packages/managed/src/gift-under-rls.unit.test.ts:317`) and the fixture UI smoke (`managed-ui.ui.test.ts:2592`), never over HTTP on a real stack | M |
| G2 | A person grants on their link, and their migration then copies | A family member grants and nothing ever moves; nobody is told | The smoke's 0174 section keeps both migrations drafts: "a grant starts nothing … and no pass writes into a demo account" (`smoke-managed.sh:6937-6939`) | M |
| G3 | A person presses *Stop copying* on their progress page, or removes a destination's password | The copy goes on after the person said stop | No call to `/api/view/:link/withdraw` (`apps/api/src/routes/view.ts:254-255`) in the smoke (searched `withdraw`) | S |
| G4 | A member chooses *je*, *u* or English for a person; the person's pages and the server's own pages speak that way | A person is spoken to in the wrong register or language | The smoke makes links with `purpose` and `expiryDays` only (`smoke-managed.sh:6787-6788`, `:7096`); no `voice` anywhere in it | S |
| G5 | A self-hoster upgrades the appliance from the previous release, keeping their data | Every appliance stops, or loses its ledger, at the upgrade | `e2e.yml` starts from fresh volumes (`:268-271`); only the schema upgrade is tested in CI (`ci.yml:938-941`); `scripts/upgrade-drill.sh` runs by hand before a release, on PGlite, with no data and no pass (correction of 2026-11-27) | M |
| G6 | An owner adds a person and a migration on the appliance's screens | A new self-hoster cannot start | `/people` and `/people/:id/migrations` (`apps/selfhost/src/index.ts:1923-1935`) have no caller in `test/e2e/` (searched) | M |
| G7 | An owner ends or keeps one data type, or stops and resumes it | A data type keeps copying after its cutover, or will not stop | `/mappings/:id/domains/:d/(end\|keep)` and `(stop\|resume)` (`index.ts:3755`, `:3668`) have no E2E caller | M |
| G8 | An owner answers the sharing queue on the appliance | Shares are not recreated, or recreated twice | `/mappings/:id/sharing/…` (`index.ts:2591-2815`) has no E2E caller on the appliance; the managed smoke tries the managed one (`smoke-managed.sh:6425-6531`) | M |
| G9 | An owner retries a failed item, or applies a move | A fixed item stays failed; a moved file stays in two places | `/failures/:h/retry` and `/moves/:h/apply` (`index.ts:3583`, `:3398`) have no E2E caller; the gates press `accept` and `keep` only | S |
| G10 | A person opens their link in a browser and grants, against the real API | A screen that the fixtures pass breaks against a real answer | The managed UI smoke has no services (`ci.yml:1026-1028`); the managed gate has no browser | L |
| G11 | An owner tests a Soverin account; personal or Suite is found, files only with Suite (0175, alpha.22) | The wrong data types are offered or copied | Not built yet; no gate names Soverin (searched) | M (stand-in), L (real) |
| G12 | The managed stack brought up from nothing | A new deployment fails on a step only a first bring-up runs | `e2e-managed.yml:52-54` says so itself | L |
| G13 | A person signs in with a browser, by the cookie alpha.40 brought, and signs out | Nobody can sign in, or a browser that signed out still is, on a green gate | Until T9 `smoke-managed.sh` had no `/api/session`: every request carried `Authorization: Bearer`, which the API reads first | S |
| G14 | An owner on managed ends or keeps one data type, or reads everything back | What was ended goes on copying, or what was kept stops; a copy that is gone is not named | Until T10 the smoke called none of `…/domains/:domain/end`, `…/keep` and `…/confirm`; G7's appliance half is T6 | M |
| G15 | Anything alpha.42 and alpha.43's first batch brought with its unit tests alone: a migration that stops and who is told, a destination that is full, a mail in two folders, two sign-in windows at once, an invitation left open. And 23 older features and fixes, from 2026-11-27 on: the API's own start and its limits, the audit log, the operator's commands, a screen's heading under a keyboard | It works beside the code, and not on the database, the server, the browser or the stack it runs on | Nothing asked for it: until T11 the definition of done wanted the gates green, and no test of the feature in one of them | M |
| G16 | An owner ends the service on the appliance as `docs/selfhost-ending-the-service.md` says | The data is deleted while the access to the accounts still works, and nothing here can withdraw it afterwards; or the page cannot be followed at all, as until 2026-12-24 | Until T12 neither `test/e2e/` nor `.github/workflows/` named `forget-me` (searched); its unit tests gave it a database and a revoker of their own | S |
