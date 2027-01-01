# Workplan 0181 — An appliance's database carried from PostgreSQL 18 to 19

> **In one line:** PGlite 0.6 is PostgreSQL 19, and it cannot open the PostgreSQL 18 directory every PGlite appliance holds today: how that data is carried over at the appliance's first start, how that is proved on Linux and Windows, the way back, and the owner's six decisions.

## Status — 2026-12-08 (update this block at the end of every session)

**2026-12-08, later: T9 merged for alpha.32.** #2366 merged at 11:04:25 UTC as `133ea22e`. After
#2368 and #2369 brought the stored credentials' format 2 to `main` (workplan 0186), the branch
took `main` in (`fc973223`) and the runs went once more, each green on its first attempt: Windows
payload run 48037399012 (#109), E2E (self-hosted) on Postgres, run 48037398480 (#717), and on
PGlite, run 48039199145 (#718), whose carry-over gate ran. #2363, the appliance screens' policy
(workplan 0158 T3), came in after those runs (`f72eb864`). On `main` at `133ea22e`, which holds
both, the scheduled PGlite night, run 48058105830 (#719), ran the new leg and passed. T8 waits,
per D4.

**2026-12-08: T9 proved on the stack, on `157a32a7`; not merged.** Every run below on the
branch's head `157a32a7`, green on its first attempt:
- **Windows payload run 47950962704 (#107)**, 00:08 to 00:09 UTC: `build` and both smoke legs
  passed. The leg from the release before took the plain path. The new leg upgraded
  `v0.2.0-alpha.27`'s published zip: carried over from PostgreSQL 18.7 to 19.0, *1089 rows in 34
  tables and 73 migrations, every row checked equal*, the 18 directory kept, and alpha.27 read it
  back on the way back. The run before it, 47947721673 (#106) on `f63c914d`, failed both smoke
  legs at a PowerShell ParserError, fixed in `157a32a7` (below).
- **E2E (self-hosted) on Postgres, run 47950993099 (#700)**, 00:08 to 00:17 UTC: passed; the
  carry-over leg's two steps skipped there, as on every Postgres run.
- **E2E (self-hosted) on PGlite, run 47952434960 (#701)**, 00:17 to 00:29 UTC: passed. *Run
  Carry-Over Gate (0181 T9)* took 2 min 41 s: carried over from 18.7 to 19.0, every row of the
  item table equal (123 rows), `pglite.postgresql-18-20261208T002741Z` kept with every row of
  every table as alpha.27 left it, two starts of this build with one carry-over and the kept
  directory named at each, the pass after, and the way back opened by PostgreSQL 18.7 with every
  item row as the release left it. The only table this build's start wrote to was
  `migration_discovery`.
- **CI on `157a32a7`:** 33 checks, 26 passed, 6 skipped, 1 neutral (Trivy).

What is left of T9: the merge, after alpha.31's tag.

**2026-12-07: T9 built, for alpha.32, not merged.** On
`claude/ownpace-public-readiness-y7orc6-a32-pg18-upgrade-leg`, from `main` at `856e04f6`, to
merge after alpha.31's tag. A second leg of each upgrade gate, in CI only, from `v0.2.0-alpha.27`,
the last release on PostgreSQL 18, as it was published. *In CI only* is read as the owner's
answer says it: in the two gates that run on GitHub's runners and the self-hosted one, beside the
ones that start from the release before; not in the drill a person runs before a release
(`scripts/upgrade-drill.sh` already takes any tag), and not in the Release preflight.
- **Linux, `e2e.yml`.** Two steps after the upgrade gate, on the PGlite night and a PGlite
  dispatch only (a Postgres appliance has no PGlite directory): `scripts/previous-release.mjs
  --last-on-postgresql-18` names the release, and `scripts/release-image-by-digest.sh`, now the
  first leg's check too, pulls it by digest once both signature checks hold. Then the same test,
  `selfhost-upgrade.e2e.test.ts`, with `UPGRADE_LEG=postgresql-18`: its mapping copies only when the
  gate asks, so a read after a start is what the start left. It requires `PG_VERSION` 18 before and
  19 after, each read by its own engine; every row of the item table equal, by count and the md5
  of every row as text; one `pglite.postgresql-18-<UTC stamp>` kept beside it, holding every row of
  every table and the migrations as the release left them, read by alpha.27's engine; a restart,
  whose log says it carried over once, every row checked equal, and named the kept directory at
  each start; the pass of the first leg; then the way back as the quickstart gives it, its two
  renames in its helper container, alpha.27 started on the kept directory and its engine reading
  the ledger, the migrations and every item row it left.
- **Windows, `windows-payload.yml`.** The same gap: its upgrade phase starts from the newest
  release before the build. Its `smoke` job is now a matrix of two legs; the second pins
  `v0.2.0-alpha.27`'s published zip, held to the digest the release lists, and refuses the plain
  path. Phase 5's checks are unchanged: carried over, every item by digest, the kept directory,
  the way back. **Not added there: the restart** on the carried-over directory. The steps' limits
  already fill the 60 minutes `release.yml` waits for the run (build 6, smoke 40, release 10,
  four to spare), so a further start does not fit without moving that wait; the Linux leg tries it.
- **Where it ends.** Both legs run while D4 keeps the carry-over: while `release-line.json`'s
  oldest supported ledger release is alpha.27 or older. When the owner moves it past alpha.27,
  `previous-release.mjs` refuses to name the release and
  `scripts/a-carry-over-no-gate-tried.unit.test.ts` fails until both legs are gone, with T8.
- **Proved off the stack.** The new and changed cases failed first (29 of them, for the missing
  functions and steps), then passed; lint, typecheck, the unit suite, actionlint (the same 14
  findings as on `main`, none on a changed line), zizmor 1.33.1 (no findings, as on `main`),
  shellcheck on the new script, and the docs checks. **Not yet proved on the stack:** neither
  workflow runs on a pull request, so the PGlite E2E and the Windows payload are to be dispatched
  on the branch, and their runs named here (they are, 2026-12-08, above).
- **The first Windows run, and its fix.** Windows payload run 47947721673, dispatched on
  `f63c914d` on 2026-12-07: `build` passed, and both smoke legs failed in about 25 s at *Upgrade, 2
  of 2*, before a line ran, with a PowerShell ParserError on the line this change added: in
  `"…stayed $versionBefore: nothing…"`, PowerShell reads `$versionBefore:` as a scope-qualified
  name. Written `${versionBefore}:` now. No other PowerShell string in the workflows or
  `scripts/windows/` has that shape, and `scripts/a-colon-powershell-read-as-a-scope.unit.test.ts`
  now refuses one, unless the prefix is a real scope or drive; it failed on `f63c914d`'s file
  first, with that one line. The next dispatch, on `157a32a7`, passed (2026-12-08, above).

**2026-12-06: T9 decided for alpha.32, and the merged rows brought up to date.** The owner answered a numbered list on 2026-12-06 with *"1 yes, 2 yes, 3 now, 4 yes, 5 yes, 6 later, 7 yes, 8 yes"*.
Item 7, *"7 yes"*: a second upgrade leg, from the last PostgreSQL 18 release, in alpha.32, in CI
only (T9, the gap of 2026-12-02). Not built yet. Read from GitHub the same day: the plan merged as
#2281 (`bc6237ef`, 2026-12-01 16:56 UTC); T1 and T4 as #2290 (`3f027f48`, 23:01 UTC), in alpha.27;
T5 as #2296 (`a660a820`, 2026-12-02 12:45 UTC); T2, T3, T6 and T7 as #2293 (`db6d626a`, 13:48
UTC); and the drill's carry-over as #2314 (`b292fc63`, 2026-12-03 06:37 UTC), all three in
alpha.28. Each alpha is the earliest tag that contains the merge commit.

**2026-12-03: released in `v0.2.0-alpha.28`.** The move (#2293), T5's upgrade in place on Windows
(#2296) and the drill that reads the carry-over (#2314) are in alpha.28, tagged on `a9e97bf1` at
15:04:51 UTC (0146). Before the tag the owner ran `scripts/upgrade-drill.sh v0.2.0-alpha.27` on the
box from a clean clone at C, and it passed as a carry-over, not as mechanics only: PostgreSQL 18 to
19 with every row checked equal, the mapping kept, healthy after a restart, and the PostgreSQL 18
directory kept beside the new one. The Windows run of C (47055086654) upgraded alpha.27's payload
in place, green. What is left of the plan is the servers' own move to 19 (§6, *Two majors at
once*), a plan of its own when the owner names it.

**2026-12-02, T5 built in #2296, for alpha.28, to merge before #2293.** D6 (b) is not owed: asked
whether a Windows appliance with data still runs, the owner answered *"no one runs it yet"*. So
T5's phase of `windows-payload.yml`'s `smoke` is the Windows proof (D6 (a)).
- **What it does.** It finds the newest published release before the build through the releases
  API. It holds that release's zip to the digest GitHub lists for it, which shows the zip is the
  one the release carries, not where it came from. It writes 1,000 items with that release's own
  `node.exe` and PGlite. Then the build starts on the same data root and reads them back, each
  engine held to its directory's `PG_VERSION`. The summary says which path ran, by `PG_VERSION`.
- **Where it passed.** The plain path passed on #2296's branch. The carry-over, its kept directory
  and the way back passed on a trial merge with #2293's branch. The runs are named in #2296.
- **The review's fixes.** #2296's review found that the guard held the phase by strings in the
  raw text, so five changes to it went through green. The guard now reads the steps as they run,
  checks their order, and fails each of those changes.
- **A gap, recorded rather than built (the same review).** Once alpha.28 is published, the Windows
  phase upgrades from a PostgreSQL 19 release, so its carry-over and its way back no longer run
  while D4 keeps the carry-over shipping. A second leg from the last PostgreSQL 18 release is a
  follow-up, to be added with T4's second leg on Linux, which §7.1 already plans, for as long as
  D4 keeps the carry-over. The risk is small for now: the owner said no one runs a Windows
  appliance yet.

**2026-12-02, PostgreSQL 19's release notes read against our SQL, and D6 (b) answered.** The
source is PostgreSQL 19's release notes (19.0, 2026-11-19), read from the project's public
repository: every item of *Migration to Version 19*, and every item of *Changes* that touches
what the appliance runs on PGlite: the ledger chain's 73 migrations, drizzle's queries, the raw
SQL of `packages/ledger` and `apps/selfhost`, pgcrypto, the carry-over's dump and COPY, sequences,
JSON, collation and text search, regular expressions, number and time formatting, `search_path`,
security-definer functions, default privileges, and what is removed or renamed. By
`select version()`, PGlite 0.6.1 is PostgreSQL 19.0 and the old engine, PGlite 0.5.17, is 18.7;
the carry-over's dump tool writes *Dumped by pg_dump version 19.0*. **No item changes our SQL, so
#2293 changes nothing for them.** The items that touch what we run, and why:
- **`standard_conforming_strings` is always on.** A dump an older `pg_dump` wrote with it off does
  not load into 19. The carry-over dumps with 19's own `pg_dump`, from an 18 engine where it is
  on, and its dump sets it on; the baseline sets it on (`0001_baseline.sql:39`), and the
  `ESCAPE '\'` of our LIKEs (`ledger.ts:1028`, `operator-log.ts:57`) already took it as on.
  Nothing sets `escape_string_warning`, which is gone.
- **TOAST compresses with lz4 by default, no longer pglz.** What the carry-over writes into 19 is
  compressed with lz4, and only 19 reads it: the way back is the kept 18 directory, which the
  carry-over never writes. Nothing in our SQL names a compression.
- **`max_locks_per_transaction` doubles to 128, and JIT is off by default.** Our SQL sets
  neither: 128 holds what 64 held before, and the WebAssembly build has no JIT
  (`pg_jit_available()` is false on both engines).
- **`json_array()` over no rows answers `[]`, not NULL.** No SQL of ours calls it; drizzle 0.45.4
  writes `json_agg` and `json_build_array`.
- **Full text search, `pg_trgm` and `fuzzystrmatch` follow the database's locale provider;
  Unicode 17; new stemmers.** We use none of them, both engines' provider is libc (collation `C`,
  ctype `C.UTF-8`), and `normalize` is only JavaScript's.
- **`COPY FROM … WHERE` refuses system columns.** The carry-over's `COPY … FROM` has no WHERE
  (`pglite-carry-over.ts:241, 266`).
- **Not used at all:** MD5 and RADIUS authentication; the password expiry warning (`app_user` has
  no `VALID UNTIL`); a line break in a role's name; inet and cidr; `postgres_fdw`; MULE_INTERNAL;
  `io_workers`; parallel vacuum; the renamed wait events and statistics columns; logical
  replication, its sequences included; extended statistics; VACUUM FULL and CLUSTER, now REPACK;
  the C interfaces for extensions; psql.

The notes have no item on pgcrypto, regular expressions, `to_char`, `search_path`,
security-definer functions or default privileges; every other item of *Changes* adds, speeds up,
or changes something we do not use.

**D6 (b) is not needed.** Asked on 2026-12-02 whether a Windows appliance with data still runs,
the owner answered: *"no one runs it yet"*. So there is no Windows ledger to carry over by hand,
and T5's phase on GitHub's Windows runner is the Windows proof (§7.2). T5 no longer waits for
D6 (b): it is being built now, as its own pull request, merged before #2293 (§7.1).

Owed before it merges: T5 merged first, and its phase passing on #2293's branch (§7.1); both
E2E lanes on #2293's new head.

**2026-12-02, the second review's fixes reviewed at `e974273a`, and what that found fixed in
#2293.** The review confirmed the forget-me, age-rule, flush and finishing-rename fixes, and the
lock's and the swap's rules by removing each. Two important points and four smaller, all fixed:
- **A relative link inside a linked directory** (`home/ownpace` a link to `mnt/data/ownpace`,
  and in it `pglite` a link to `../pglite-big`) was read from the link's name: `home/pglite-big`,
  where there is no database, so the start made a new, empty one and served from it. The kernel
  reads that `..` from where the link really is, `mnt/data`. The target is now resolved against
  the real directory the link is in, in the ledger and in the packaged start's write check alike,
  and the `[pglite] ready` line names the directory opened and the name it was given.
- **The way back's listing** handed its `*` to the host's shell: bash passed it on unexpanded and
  the container's `ls` said no such file, and zsh refused to run it. It runs in the container's
  shell now, and a test reads every `docker` command in the quickstart, the Windows runbook and
  the ending-the-service guide for an unquoted glob.
- **Smaller:** a lock from another start of the machine is watched for two refreshes before it is
  taken, as every lock taken by its age is (another kernel that shares the directory, its clock
  well off, keeps it); a note that names a process id namespace this process cannot read is
  judged by its age, never by a process under its id here; the order test makes the directory
  change during the copy and sees the carry-over stop before it opens either engine; and the
  records say a paused holder keeps its lock only within one process id namespace on Linux.

Owed before it merges: PostgreSQL 19's release notes, read against our SQL (not read yet), and
both E2E lanes on the new head.

**2026-12-02, the fixes reviewed again at `62438c59`, and what that found fixed in #2293.**
Both E2E lanes passed on `62438c59` (PGlite 46795717036, Postgres 46796892120). Nothing
blocking; four important points and five smaller, all fixed:
- **`forget-me` after the data root is gone** (`down -v`, a host run with
  `SELFHOST_PGLITE_DIR=/data/state/pglite`): it took the lock first, the lock's file could not be
  made, and it withdrew nothing. Where the data root is not there, or the lock cannot be made in
  it for that reason, nothing can write there: it withdraws what its environment holds and ends
  WITHOUT THE DATA, as before.
- **A database named by a link.** Between the swap's two renames the link names nothing, and
  the start, following it, put the work area, the kept prefix and the lock beside the link, and
  took the next start for a new install. The link itself is read now (its target, against its own
  directory, a link to a link in turn), so the layout is the same while it dangles, and the next
  start finishes the move; the start's write check makes nothing through such a link. The case
  showed one thing more: PGlite cannot open a directory through a link at all (it mounts the name
  by what `lstat` says of it, and its first read fails with ENOENT), so a database named by a link
  never opened. The appliance opens the directory the link names.
- **The lock's age rule had no test that failed without it:** the test's note carried no boot
  id, and the uptime rule took it on any machine up for less than a day. The note now carries
  this boot and namespace.
- **A paused holder kept its lock for a minute only** (SIGSTOP, Ctrl+Z, a debugger, a frozen
  virtual machine), and after a resume from suspend or a clock set forward any lock looked old for
  up to a refresh. On Linux the note now names when its holder started (`/proc/self/stat`, field
  22): a process that runs under its id and started then is the holder, whatever the lock's age;
  one started at another time took the id since. Everywhere, a lock old by the wall clock is taken
  over only once it stays untouched for two refreshes on the taker's own clock; one touched while
  it is watched is looked at again, until the start has waited as long as it waits.
- **Smaller:** a lock from another boot touched more than two refreshes after now (a clock set
  back at the start) is taken over (once it stays untouched, from the third review on), one
  touched a moment after now still waited for; the swap flushes the data root before its first
  rename too; a refused rename at the finish gives the Windows hint and the warning not to start
  the release before; the way back names the kept directory first and moves one directory per
  command, so a mistyped name can be run again; and
  `a-carry-over-on-the-disk-in-order.unit.test.ts` watches the calls a crash would expose (the
  copy's check, the flush before the mark, the data root around each rename, the renames tried
  again on Windows), each of which, removed, fails it.

Owed before it merges: PostgreSQL 19's release notes, read against our SQL (not read yet), and
both E2E lanes again on the new head.

**2026-12-02, #2293 reviewed independently at `3b7ab756`, and every finding fixed in it.** The
data path held: the swap's order, the chunks, the row check, and every released schema from rc.1
to alpha.27 carried over and passed; both E2E lanes passed on that head (the PGlite lane's gate
carried over and kept the 18 directory). One blocking finding, one important and ten smaller,
none of them larger than it looked, so none is left for later:
- **The lock (blocking).** On the same machine it was judged only by whether the process it
  names runs, never by its age: a lock left by `Stop-Process -Force` or a reboot, whose process
  id another process had since, refused every start. It is now judged by its touch too:
  untouched for 60 s it is taken over, for two refreshes (20 s) it is waited for rather than
  refused, and one left before the machine last started is taken over at once (Linux: another
  boot id; elsewhere: untouched for longer than the machine has run). That is read from the
  touch, not from `since`: a clock set forward after the holder started (a machine without a
  clock of its own, a virtual machine resumed) would make a live holder's `since` look older
  than the start. The note records the boot id and the process id namespace, so a container
  that shares the hostname is judged by its age alone, as one from another host. The holder
  touches it from a worker thread, so a long statement no longer stops the touches. The refusal
  says the file may be deleted when nothing else runs on the database.
- **The flush (important).** PGlite never asks for one. The carry-over's process now flushes every
  file and directory of the new cluster, then writes `verified.json` through a flushed file and a
  rename and flushes its directory and the work area; the start flushes the data root after each
  rename (directories on POSIX; on Windows the files, and NTFS journals the rename). A mark cut
  short reads as not checked, and nothing is moved on it.
- **The work area** now holds one `attempt-<when>-<random>` directory per carry-over, so the
  process of a start stopped mid-way never writes where the next one does; a leftover the system
  will not let go of is said and tried again at the next start.
- **Never removed unasked:** a checked database with no kept 18 directory beside it is refused and
  named, not removed with the work area; an 18 database the release before made between the
  swap's two renames, beside a kept one and a checked one, is refused, not carried over in the
  checked one's place. A kept directory is found in any case of its name on Windows and macOS.
- **Smaller:** a data directory that is a link is followed first; the copy is checked against the
  directory before and after (path, size, last write); the process's failure is said without
  values (`errorWithoutValues`, 0168) and with its SQLSTATE; each sequence's `last_value` and
  `is_called` are carried and compared (`pg_sequences` says NULL for one not called); the check
  compares every column's type, length, NOT NULL, identity, generated, default and collation, and
  every role's connection limit, replication, expiry and settings, which are carried too, as are
  memberships with their INHERIT and SET options, the current user's included; on Windows a
  rename is tried again for some six seconds while another program holds a file, with a Windows
  hint, and the second rename's refusal warns not to start the release before until the move is
  finished; the refusals give their commands where the operator runs them, for the image in the
  quickstart's helper container; `forget-me` takes the lock before it looks, reads a kept
  directory or a work area beside a missing database as a move to finish, and beside an 18
  directory withdraws what its environment holds and ends NOT DONE with the way on.
- **The docs** give the way back's commands, the helper container's on Docker and PowerShell's
  on Windows, and `forget-me`'s new endings.

Owed before it merges, from the list below: PostgreSQL 19's release notes, read against our SQL
(not read yet), and both E2E lanes again on the new head.

**2026-12-02, T2, T3, T6 and T7 built for alpha.28, in #2293; not merged.** One pull request,
as §7.1 says, from `main` at alpha.27's C (`3f027f48`), merged after alpha.27's tag. **T2** is
`packages/ledger/src/pglite-ready.ts` (§3.1, §3.3), `pglite-carry-over.ts` and its process
`pglite-carry-over-child.ts` (§3.2, T1's chunked way), `pglite-lock.ts` (step 1's lock) and
`pglite-directory.ts`. The appliance's start and `forget-me` use them. Built as planned, with
four things settled in the building:
- **The work area** is `<dir>.carry-over/`. It holds the read copy, the new cluster and the
  `verified.json` mark, so the database directory itself never holds a mark.
- **The lock** is a file beside the database, `<dir>.lock`, made by exclusive create. Its holder
  touches it every 10 s. It is stale when its process is gone (this host) or after 60 s untouched
  (another host, a container say). A stale lock is taken over only while it is still the one
  judged: two starts can judge one crashed holder's lock at once, so the file moved aside is read
  again, and a lock the other start made meanwhile is put back.
- **The check** compares rights by what they allow (`aclexplode`, with the owner's default where
  none is written). A CHECK printed differently is parsed again by the new engine and printed
  again: T1's `mailbox_mapping_test_marker_check` passes, a different grouping does not.
- **The tests' PostgreSQL 18** is the same old engine, through a `PgliteEngine` option of the
  driver (T6, D5 (c)).

**T3**: PGlite 0.6.1 (#2262's change), the driver's header, ADR-0028's rule, Dependabot's
comment. **T7**: the quickstart's *Backup* and *Upgrades*, the Windows runbook, `docs/release.md`,
`upgrade-drill.sh`'s header, the changelog. Three guards CI runs asked for more, all done in the
same pull request: the carry-over's process answers on stdout, not through `console`; its SQL with
names and key values in it (COPY takes no parameter) is listed in `sql-a-value-is-put-into` with
what makes each place safe, its chunk size checked a whole number first; and the SBOM check names
the old engine, installed under its alias, by the package it is.

Owed before it merges:
- **PostgreSQL 19's release notes, read against our SQL. Not read yet**; the reading is owed
  before #2293 merges, and anything it changes is done in #2293.
- E2E (self-hosted) on PGlite, whose T4 gate upgrades alpha.27's appliance in place;
- E2E on Postgres; CI green on the head; an independent review.

T5 waits for the owner's answer to D6 (b); T8 for D4.

**2026-12-01, T1 measured and T4 built, in alpha.27.** The owner asked the same day for this
plan's first two tasks in alpha.27: *"Can you add these to 27?"*, and *"I waive the waiting and
nights"*. Both are in #2290. **T1** (§4.1) measured the carry-over on the appliance's own schema,
the ledger chain's 73 migrations, with a ledger of a million items. The chunked way (§3.2 step 4)
carried it in 73 s with at most 1.0 GB, every one of the 34 tables equal row for row. One whole
dump of the same ledger does not fit in the dump tool at all, so the chunked way is T2's. PGlite
lets a second process open a directory another holds open, and its `postmaster.pid` cannot tell
an open directory from a crashed one (§3.2 step 1), so T2 holds a lock of the appliance's own.
PostgreSQL 19's release notes are still to be read; T2 reads them against our SQL before it
merges. **T4**: 0179 T5's upgrade gate now runs on the PGlite night and on PGlite dispatches too,
and reads the directory with each image's own engine. The move itself (T2, T3), T5, T6 and T7
stay alpha.28's. T5 waits for the owner's answer to D6 (b).

**2026-12-01, planned; nothing is built.** Written from `main` at `7d83b00a`, for alpha.27,
on the owner's words of that day: *"Also take into alpha 27 other work we had to do."* The
Dependabot pull request #2262 (`@electric-sql/pglite` 0.5.17 to 0.6.1) stays open and untouched
until T3; #2252 keeps PGlite out of Dependabot's npm group for this reason. The owner decided D1
to D6 (§7.2) the same day, all as advised: *"0181: all advised"*. **What that sets, in one
line:** this plan in alpha.27; the two gates first
(T4, T5), then the move and its carry-over together in the first alpha after alpha.27 (D1 (b));
carried over by itself at the first start (D2 (a)); the old directory kept beside the new one
(D3 (a)), for as long as a supported release runs PostgreSQL 18 (D4 (a)); live's deploy
rehearsals kept on PostgreSQL 18 (D5 (c)); Windows proved on GitHub's Windows runner, and once by
hand if the owner still runs a Windows appliance with data (D6 (a) and (b)), which is asked again
before T5.

| Task | Owner | State | Note |
|---|---|---|---|
| T0 This plan | planner | ✅ Written; **merged 2026-12-01 at 16:56 UTC** as #2281 (`bc6237ef`), in alpha.27 | This file. What it measured is in §4. |
| T1 The carry-over measured on the appliance's own schema, and PostgreSQL 19's notes read | builder | ✅ Measured 2026-12-01; **merged 2026-12-01 at 23:01 UTC** as #2290 (`3f027f48`), in alpha.27 | S. §4.1: the chunked way, 73 s and 1.0 GB at a million items; the whole dump does not fit. The release notes went to T2, which read them 2026-12-02. |
| T2 The carry-over in the appliance | builder | ✅ **Merged 2026-12-02 at 13:48 UTC** as #2293 (`db6d626a`), in alpha.28 | M to L. §3. Read against our SQL 2026-12-02: PostgreSQL 19's release notes (19.0, 2026-11-19), read from the project's public repository. No item changes our SQL, so nothing to fix; the items that touch it, and why, are in the Status block. |
| T3 PGlite 0.6.1 itself | builder | ✅ **Merged with T2** as #2293 (`db6d626a`), 2026-12-02, in alpha.28 | S. Takes #2262's change. |
| T4 The upgrade gate on PGlite | builder | ✅ Built 2026-12-01; **merged 2026-12-01 at 23:01 UTC** as #2290 (`3f027f48`), in alpha.27 | M. 0179 T5's gate on both nights; on PGlite it reads the directory with each image's own engine, the appliance stopped. Its runs are named in #2290. |
| T5 Windows: an in-place upgrade from the previous release | builder | ✅ **Merged 2026-12-02 at 12:45 UTC** as #2296 (`a660a820`), in alpha.28 | M. A phase of `windows-payload.yml`'s `smoke`, two steps after Phase 2. The plain path passed on its branch. The carry-over and the way back passed on a trial merge with #2293. Its runs are named in #2296. After alpha.28 is published it upgrades from a PostgreSQL 19 release. A second leg from the last 18 release is a follow-up, with T4's (§7.1), while D4 keeps the carry-over. |
| T6 The tests' engine | builder | ✅ **Merged with T2** as #2293 (`db6d626a`), 2026-12-02, in alpha.28: the rehearsals of live's SQL on PostgreSQL 18, the rest on 19 (D5 (c)) | S. |
| T7 Docs and the release notes | builder | ✅ **Merged with T2** as #2293 (`db6d626a`), 2026-12-02, in alpha.28; the drill reads the carry-over since #2314 (`b292fc63`, 2026-12-03, alpha.28) | S. |
| T8 The old engine and the carry-over removed | builder | 🕓 Per D4 | S. |
| T9 A second upgrade leg, from the last PostgreSQL 18 release | builder | ✅ **Merged 2026-12-08 at 11:04 UTC** as #2366 (`133ea22e`), for alpha.32, in CI only: proved on `157a32a7` (Windows payload 47950962704, E2E (self-hosted) 47950993099 on Postgres and 47952434960 on PGlite) and again on `fc973223` (48037399012, 48037398480 and 48039199145), all green (Status) | The gap #2296's review recorded (Status, 2026-12-02): since alpha.28 was published, the upgrade gates start from a PostgreSQL 19 release, so the carry-over and its way back run in none of them. A second leg starts from the last PostgreSQL 18 release, alpha.27, for as long as D4 keeps the carry-over shipping (§7.1). The owner, 2026-12-06: *"7 yes"* (Status). Built 2026-12-07: `e2e.yml`'s PGlite night (carried over, every row, restarted, the way back) and a second leg of `windows-payload.yml`'s smoke (no restart there: its time is full); both end with T8, held by `a-carry-over-no-gate-tried.unit.test.ts`. **Since 2027-01-01** it reads the item rows by the columns that alpha.27 had. Alpha.58 was the first release since to add some, and with them every row as text was another one, so the PGlite night was red on 1 January (E2E (self-hosted) #900) with every value in place. |

## 1. In short

- **Every PGlite appliance holds a PostgreSQL 18 directory.** The appliance has run PGlite's 0.5
  line since before its first release (`v0.1.0-rc.1` pins `^0.5.4`), and that line is
  PostgreSQL 18: read in the builds of 0.5.0 and 0.5.4 (18.3), 0.5.9 (18.6) and 0.5.17 (18.7).
  `scripts/release-line.json` names `v0.1.0-rc.1` as the oldest release an appliance's ledger
  upgrades from, so every directory a supported release made is an 18 one.
- **PGlite 0.6 is PostgreSQL 19, and it cannot open one.** 0.6.0's one change is *"PostgreSQL
  19.0"*; 0.6.1 is five fixes on top (§6). PostgreSQL's majors do not share an on-disk format,
  and PGlite has no `pg_upgrade`. Taken as Dependabot offers it, an appliance on PGlite would
  stop at its first start after the upgrade, with a message that does not say why (§2).
- **So the move needs a carry-over:** the old engine reads the 18 directory, the new one writes a
  19 directory from it, and the appliance checks the two agree before it swaps them. This plan
  tried that on the two packages from npm: both engines run in one Node process, PostgreSQL 19's
  `pg_dump` reads the 18 engine, and 300,000 rows moved in 12 seconds with every row equal (§4).
- **The way back is the old directory, kept.** Nothing touches it before the swap; after the
  swap the previous release can open it again once it is moved back (§5).
- **Nothing forces the move today.** 0.5.17 carries PostgreSQL 18.7, the newest 18 that Docker
  Hub's `postgres` image carries on 2026-12-01 (its newest 19 is 19.0). It becomes pressing if a
  PostgreSQL 18 fix arrives that no 0.5 release carries: npm shows no tag for a 0.5 line, and
  nothing read for this plan says whether one will come.
- **Advice:** gates first, then the move, in the first alpha after alpha.27 (§7).

## 2. What changes on disk

- **Today.** `SELFHOST_PGLITE_DIR` is a PostgreSQL 18 cluster (`PG_VERSION` reads `18`): at
  `/data/state/pglite` in the `appdata` volume (`compose.pglite.yml`), at
  `C:\ProgramData\OpenMigrate\pglite` on Windows (`install-task.ps1`'s data root), or inside the
  payload when started by hand. 18.3 to 18.7 share one format, so every 0.5 release opens every
  other's directory.
- **PGlite 0.6.1 on an 18 directory.** In this plan's test it stopped within a quarter of a
  second with *"PGlite failed to initialize properly"*, which names neither version, and changed
  no file in the directory (every file's checksum, before and after). PGlite 0.5.17 on a 19
  directory stopped the same way, again changing nothing. So a failed open is harmless, and the
  new build must read `PG_VERSION` itself, before PGlite does, to say what is wrong.
- **After the move.** The same path holds a PostgreSQL 19 cluster (`PG_VERSION` reads `19`),
  written by the carry-over. Beside it, in the same data root: the 18 directory, kept and renamed
  with the date (D3), and, while a carry-over runs, its work directory. The sizes stay alike:
  44 MB became 44 MB at 20,000 rows, and 257 MB became 222 MB at 300,000 (a cluster written fresh
  is compact).
- **Untouched.** The appliance on the bundled Postgres server (the default `compose.yml`) keeps
  its PostgreSQL 18.7 image; live and the OTA stack run PostgreSQL 18 servers; neither runs PGlite.

## 3. Carrying an appliance's data from 18 to 19

### 3.1 When and where

Before anything opens the database, the appliance reads `PG_VERSION`. Two entry points open it
today, and both get this check: `start()` in `apps/selfhost/src/index.ts` (the container and the
Windows payload's `start.mjs`) and `apps/selfhost/src/forget-me.ts`.

| `PG_VERSION` | What happens |
|---|---|
| absent, no work directory | A new install: PGlite 0.6 makes a 19 cluster, as today. |
| `19` | Opened as today. |
| `18` | Carried over first (§3.2), then opened. |
| anything else | Refused: one message naming the version found and the directory. |

`forget-me` does not carry over: on an 18 directory it asks the operator to start the appliance
once first, so the one carry-over happens where its logs are read.

### 3.2 The steps

The carry-over runs in a Node process of its own, which the appliance starts and waits for: it
loads both engines, which this plan measured at about 0.56 GB together where one takes 0.43 to
0.48 GB, and the memory goes back when it ends. The old engine is PGlite 0.5.17 under an npm alias
of its own, pinned exactly, imported by nothing but the carry-over, and excluded from Dependabot.
The dump tool is `@electric-sql/pglite-tools` 0.5.1, the release that pairs with 0.6.1: its
PostgreSQL 19 `pg_dump` reads the 18 engine (§4), as a server's upgrade uses the newer `pg_dump`.

1. **Refuse early, change nothing.** Free space in the data root must be at least twice the
   directory's size plus a margin (a copy to read and the new cluster); the directory must not be
   held open. PGlite cannot say whether it is (T1, §4.1): its `postmaster.pid` names the process
   `-42`, whichever wrote it, and stays after a crash; and PGlite opens a directory another
   process holds open, without a word, both then writing to it. So the appliance holds a lock of
   its own on the data root from its start to its clean stop, and the carry-over refuses while
   another process holds it. A crashed directory needs no more than step 2: the old engine,
   opening the copy, replays its journal, as at any start after a crash.
2. **Read a copy, never the original.** The 18 directory is copied to the work area and the old
   engine opens the copy: opening can replay the journal of a directory not closed cleanly, which
   writes. The original stays as it was, byte for byte, until the swap.
3. **Make the 19 cluster** in the work directory with the new engine, `pgcrypto` loaded as the
   driver loads it. Make the roles the old cluster has beyond PostgreSQL's own: `pg_dump` leaves
   roles out, and the appliance's chain makes `app_user`, which every grant and policy names.
4. **Move the schema, then the rows, then the rest.** The schema's first half
   (`pg_dump --schema-only --section=pre-data`), then each table's rows in bounded chunks through
   PGlite's `/dev/blob` (`COPY … TO` on the old engine, `COPY … FROM` on the new), then indexes,
   constraints and policies (`--section=post-data`), then each sequence's position. T1 chose this
   way on the appliance's own schema (§4.1): 73 s and 1.0 GB at most for a million items. One
   whole dump restored by `exec` is simpler, but its peak grows with the ledger, and at a million
   items the dump tool cannot even make it: it is more SQL than Node holds in one string.
5. **Check before the swap.** For every table, the row count and a checksum of its rows in key
   order are equal on both engines; so are where each sequence stands (its last value and
   whether it was called), every column (type, length, NOT NULL, identity, generated, default,
   collation), the roles with all their attributes and settings, the memberships with their
   options, the extensions, the policies, and the migration ledger. Rights and constraints are
   compared by what they allow, not as printed: T1 found two differences of form (§4.1). Then
   the new cluster is flushed to the disk, PGlite never asking for that, and a marker file in
   the attempt's directory says it was verified, written through a flushed file and a rename.
   Any difference stops here, with the original untouched.
6. **Swap.** Rename the 18 directory to its kept name, then the new cluster to the
   directory's name, flushing the data root after each. Both renames stay inside the data root,
   on one volume; on Windows nothing of ours holds a handle by then, since the child process has
   ended, and a rename another program holds up is tried again for some seconds.
7. **Start as usual.** This build's migrations run on the carried-over database, as after any
   upgrade, and the downgrade guard and every other rule of the quickstart's *Upgrades* hold.

### 3.3 Interrupted, and started again

At each start the appliance reads what is there and goes on from it; a carry-over is never half
resumed, only finished or begun again.

| The directory | A verified attempt | The kept directory | At the next start |
|---|---|---|---|
| `18` | present | present | Refused: a stop between the two renames, and since then the release before made a new database in the directory. The operator says which to keep. |
| `18` | otherwise | | The work area is removed and the carry-over begins again in an attempt of its own, with a kept name of its own date. |
| absent | present | present | The second rename is done (a stop between the two renames), then the start goes on. |
| absent | none | present | Refused: the kept directory is named and the operator is told how to put it back. A state the steps above never leave. |
| absent | present | absent | Refused: the checked database is named and kept, never removed unasked. |
| `19` | | | The leftover work area is removed, with a log line, and the start goes on. |

A verified attempt is one whose mark reads whole and whose new cluster is there: a mark cut
short reads as not verified. Each attempt has a directory of its own in the work area, so a
start that follows a stopped one never writes where that one's process may still write.

### 3.4 What the operator sees

- **On the way:** log lines that say the directory was made by PostgreSQL 18 and is being
  carried over to 19, a line per large table, and at the end the rows and tables carried, the
  time taken, and the kept directory's path and size. Once the database is open, one warning on
  the appliance's log page (0129), which lists errors and warnings, says the same in one sentence.
- **When it cannot:** the appliance does not start. One message says what failed, that nothing in
  the directory was changed, and the two ways on: start it again (a carry-over begins anew each
  time), or go back to the release it came from (§5). The exit is non-zero: Docker restarts the
  container and each start tries again; on Windows the task stops and its lines are in the data
  root's `logs` folder.
- **At every later start,** while the kept directory is there: one line with its path, its size,
  and how to remove it.

## 4. What was measured for this plan

On a Linux build machine, Node 22, the two packages from npm, one run each, on a synthetic table
(a uuid key, `jsonb`, `bytea`, text, a `bigserial`, an index, row security and one policy). Not
the appliance's own schema: that is T1.

| What | Result |
|---|---|
| A fresh engine, ready | 18.7: 2.2 to 2.4 s, 0.43 to 0.45 GB. 19.0: 2.0 to 2.2 s, 0.45 to 0.48 GB (three runs each). |
| PGlite 0.6.1 opening an 18 directory | Stopped in 0.23 s, *"PGlite failed to initialize properly"*; no file changed. |
| PGlite 0.5.17 opening a 19 directory | Stopped in 0.13 s, the same words; no file changed. |
| PostgreSQL 18's `pg_dump` (pglite-tools 0.4.17) on 20,000 rows | 0.26 s, 5.3 MB, one `INSERT` per row; no roles. |
| PostgreSQL 19's `pg_dump` (pglite-tools 0.5.1) on the 18 engine | Works: 0.7 s, the same SQL as 18's own but for its comments. |
| Both engines in one process, 20,000 rows (44 MB) | One dump restored by `exec`: 5.6 s, 0.56 GB at most; every row equal (count, and a checksum of every value). |
| 300,000 rows (257 MB), one dump | 19 s (3.3 to dump 93 MB, 15.9 to restore), 1.07 GB at most; every row equal; the 19 directory 222 MB. |
| 300,000 rows, schema dump and rows in 50,000-row chunks | 11.9 s, 0.83 GB at most; every row equal. |

The chunked way is faster and its memory does not grow with the ledger, so it is the plan's way
unless T1 finds otherwise on the real schema. Row security, the policy and the sequence's next
value came through the whole dump; the chunked run's table had no policy, so T1 checks them there.

### 4.1 T1: the appliance's own schema, and a million items (2026-12-01)

Measured as above, one run each: PGlite 0.5.17 (PostgreSQL 18.7) and 0.6.1 (19.0) under npm
aliases of their own in one Node 22 process, and `@electric-sql/pglite-tools` 0.5.1. The 18
directory was made as the appliance makes it: the ledger chain's 73 migrations applied the
runner's way, one transaction per file, recorded in `schema_migrations`. Then a ledger of
1,000,000 items in five data types and four states, with `item`'s unique key, 13 indexes and row
security. Beside it went 2,000 runs, 100,000 run events and a few rows more: 1,103,128 rows in 34
tables, a 2.08 GB directory, 1.1 GB of it the journal of the bulk insert.

| What | Result |
|---|---|
| The copy of the 18 directory | 1 to 5 s. |
| Both engines open | 2.7 to 3.1 s, 0.88 to 1.0 GB. |
| The chunked way: the schema's first half, the rows in 50,000-row chunks in key order, then the second half | 0.5 s; 40.9 s for 1,103,128 rows; 25.1 s for indexes, constraints and policies. |
| The chunked way, in all | 72.5 s, the copy included, and 1.0 GB at most, the check included. The 19 directory is 1.88 GB. |
| The check (§3.2 step 5) | 24 s. All 34 tables equal, by row count and a checksum of every row in key order. The role, both extensions, 117 policies, 90 indexes, the trigger, row security on all 34 tables, 38 functions, the default privileges and the 73 migrations are equal too. |
| Two differences of form, none of meaning | 19's deparser prints `mailbox_mapping_test_marker_check` with one pair of brackets fewer. `deployment_key`, whose one grant is its owner's default, comes back with no grant written: the same rights. |
| One whole dump of the same ledger | Fails inside the dump tool: `pgDump` decodes the dump into one string, and it is longer than Node allows a string to be (about 537 million characters). |
| An open directory | `postmaster.pid` names the process `-42` and the time it opened. A second process opened the directory while the first held it, and both wrote to it. |
| A crashed directory | After a SIGKILL the file stays. The next open replays the journal and removes it at its clean close. PGlite 0.6.1 stopped on that 18 directory in 0.28 s, and no file changed. |

So the chunked way is T2's. Its memory stays the same at any ledger size, and its time grows
with the rows: about 70 s for a million, once per appliance. The whole dump fails at a million
items. PostgreSQL 19's release notes were not read for T1; T2 read them against our SQL on
2026-12-02, and no item changes it (the Status block).

## 5. The way back

- **Before the swap:** nothing in the directory has changed. The appliance refuses to start and
  says so; the release it came from opens the directory as before.
- **After the swap:** the previous release cannot open the 19 directory (it stops at once, with
  PGlite's own words, changing nothing). To go back: stop the appliance, move the 19 directory
  aside, rename the kept directory back, start the previous release. What is lost is what the
  ledger recorded after the carry-over, and the older release's next pass may copy those items
  again. So the docs advise going forward (a fix in a new release) unless the 19 database is
  unusable.
- **The operator's backup** (the quickstart asks for one before every upgrade) is the second way
  back. A backup of an 18 directory restores into a 19 build, which carries it over at its next
  start; a backup of a 19 directory does not restore into an older build, as today a database
  newer than the build is refused.

## 6. What else the 0.6 line brings or breaks

- **The package.** 0.6.0 is PostgreSQL 19.0, nothing else. 0.6.1 fixes: `idb://` keeping a
  truncated file, quoting a mixed-case key in `live.*`, faster `loadDataDir` and `clone()`,
  `clone()` sharing a directory, and `syncToFs()` waiting for a sync already queued. We use none
  of `idb://`, `live.*` or `clone()`; the appliance's Node file system (`dist/fs/nodefs.js`) is the
  same code in both versions (only its bundle's chunk names differ), and the README is unchanged. The unit tier's pristine cluster uses
  `loadDataDir`, which gets faster.
- **Extensions.** `pgcrypto`, the one the driver loads, keeps its import path. 0.6 adds two
  contrib modules of PostgreSQL 19 (`pg_plan_advice`, `pg_stash_advice`) we do not load.
- **Size.** `pglite.wasm` 9.1 to 9.5 MB, `pglite.data` 6.2 to 6.3 MB, the package 26.4 to 27.0 MB
  unpacked. Keeping the old engine and the dump tool for the carry-over adds about 28 MB unpacked
  to the image and the payload, and about 9 MB to the Windows zip, which is 47.9 MB for alpha.26.
- **Our code on 19.** CI passed on #2262's head (`8ac87d4e`, run 46646193555 of 2026-12-01): the
  four unit shards, the integration tests on both architectures, the UI tests and the lint, so
  our migrations and queries run on PostgreSQL 19 in memory. Not run on 0.6 yet: E2E
  (self-hosted) on PGlite, the Windows payload, and any upgrade.
- **PostgreSQL 19's own release notes** were not read for this plan. T2 read them against our
  SQL on 2026-12-02 (19.0, 2026-11-19): no item changes it; the items that touch it, and why, are
  in the Status block.
- **The tests that stand in for live's PostgreSQL 18.** 101 test files of the API and 21 of the
  worker run on PGlite, and so do the rehearsals of live's deploy scripts
  (`one-copy-before-each-update`, `a-deploy-from-a-named-tag`,
  `a-deploy-the-owner-waited-hours-to-prove`, `a-rehearsal-that-cleans-up`). Moved to 0.6, they
  run on 19 while live, the OTA stack and the integration tests run 18: D5.
- **Two majors at once.** Until a plan of its own moves the servers, the appliance on PGlite runs
  19 and everything else 18. Migrations already run on both engines (ADR-0028); CI's unit tier
  then tries them on 19 and the integration tier on 18.
- **Words that stop being true.** `pglite-driver.ts` says PGlite means *"no major-version upgrade
  to perform on somebody's laptop"*; `scripts/upgrade-drill.sh`, run by hand before a release,
  exists for exactly this (*"a format change between releases would break every appliance upgrade
  in the field"*) and would stop at the first release on 0.6 without a carry-over. T3 and T7
  correct both.

## 7. Order, sizes and the owner's decisions

### 7.1 The tasks in order

Sizes: S is under a day, M one to three days, L more. Run time is per run, on the one runner.

| # | What | Size | Adds to a run | Why here |
|---|---|---|---|---|
| T1 | The carry-over on the appliance's own schema and on a ledger of a million rows: time, peak memory, both ways of §3.2; how an open directory is told from a crashed one; PostgreSQL 19's incompatibilities read against our SQL (read with T2 instead, 2026-12-02) | S | nothing | T2 builds what T1 measured, not what this plan guessed. |
| T4 | 0179 T5's upgrade gate on the PGlite night and on PGlite dispatches, from the previous release | M | about 3 min | It holds today's PGlite upgrades too, before anything moves; on the move's branch it is the carry-over's proof with real data. |
| T5 | `windows-payload.yml`: the previous release's zip (its published asset, its sums checked) started on a data root, rows written through its own engine, stopped; this payload started on the same data root; then the way back | M | a few minutes, on GitHub's Windows runner | Windows has no other upgrade proof since the by-hand run of 2026-08-13. |
| T2 | The carry-over (§3), tests first: an 18 directory made by the old engine in the test, carried over with every row equal; each step failing in turn leaves the original untouched and the appliance refusing with its message; a stop between the two renames finished at the next start; too little space refused before anything is written; a `17` or `20` directory refused | M to L | about the carry-over's time, once per appliance | The move itself. |
| T3 | PGlite 0.6.1, as #2262 has it; the driver's header corrected; ADR-0028 gets an operative rule (a PGlite release that moves PostgreSQL's major carries a directory over at start); `dependabot.yml`'s comment, and the alias excluded | S | nothing | One pull request with T2: either alone breaks an appliance or carries nothing. |
| T6 | The tests' engine, as D5 answers | S | nothing | With T3. |
| T7 | The quickstart's *Upgrades* and *Backup*, the Windows runbook, `docs/release.md` (the drill now carries over), `upgrade-drill.sh`'s header, the CHANGELOG, and a line for appliance operators in the release notes: back up first | S | nothing | With T2. |
| T8 | The old engine and the carry-over removed, with their gate leg | S | less | When D4 says. |

**Advice: T1 now; T4 and T5 next, each its own pull request, merged before the move; then T2, T3,
T6 and T7 as one pull request that merges only when T4's gate and T5's phase pass on its branch.**
T4 and T5 come first because they hold the upgrade an appliance does today, so they earn their
place even if the move waited; and on the move's branch the previous release is still on 0.5, so
they are the carry-over's proof with real data. Once the first release on 0.6 is out, the
previous release is on 19 too: T4 then keeps a second leg, from the last release on PostgreSQL 18,
for as long as D4 keeps the carry-over.

### 7.2 Decisions for the owner

- **D1. Which alpha.** (a) alpha.27, held until T1 to T7 pass; (b) this plan in alpha.27, the
  move in the first alpha after it, as that alpha's one change that is one-way for appliances;
  (c) wait for PGlite's next 0.6 releases, or PostgreSQL 19.1, before building. **Advice: (b).**
  The move is one-way for every PGlite appliance, needs two gates that do not exist yet, and
  nothing forces it today; alpha.27's other fixes should not wait for it.
- **D2. How the data is carried over.** (a) By the appliance itself at its first start, the old
  directory kept; (b) by a command the operator runs, the appliance refusing an 18 directory until
  then; (c) not at all: the appliance refuses an 18 directory, and the operator starts empty and
  rebuilds the ledger from the targets with a reindex, losing its decisions, failures and history.
  **Advice: (a)**, as the schema's migrations run today: the quickstart promises an in-place
  upgrade, and an operator who misses a step in (b) gets an appliance that will not start.
- **D3. The old directory afterwards.** (a) Kept beside the new one, named with the date, until
  the operator removes it, and named in the log at every start; (b) removed by the appliance some
  days later; (c) not kept, the operator's backup being the way back. **Advice: (a).** It is the
  way back that needs no backup, and it costs one copy of the directory's size.
- **D4. How long the carry-over stays.** (a) While `scripts/release-line.json`'s oldest supported
  ledger release runs PostgreSQL 18, which every release from `v0.1.0-rc.1` to the last on 0.5
  does: it goes when the owner moves that line past them, and a guard holds the two together;
  (b) a fixed number of releases; (c) for good. **Advice: (a)**, as it ties the promise to the
  one place that already says which upgrades are supported.
- **D5. The tests that stand in for live's PostgreSQL 18.** (a) All move to 19 with the
  appliance, 18 staying covered by the integration tests, the managed chain's upgrade proof on
  Postgres 18 and E2E (managed); (b) all stay on the 18 engine while live runs 18; (c) the
  rehearsals of live's deploy scripts stay on 18 and the rest moves. **Advice: (c).** Those
  rehearsals are the only tries of live's copy and deploy SQL before a hold, and the 18 engine is
  in the repository anyway until T8, when live's own move decides again; the API and worker tests
  gain nothing from staying behind.
- **D6. Windows.** (a) T5's phase on GitHub's Windows runner, with rows written by the previous
  payload's own engine, as the gate; (b) also once by hand, on the owner's own Windows appliance
  with real data, before the release, as on 2026-08-13. **Advice: (a), and (b) if the owner still
  runs a Windows appliance with data:** the runner has no sources, so only (b) carries a real
  ledger across on Windows.

**Decided.** The owner, 2026-12-01: all six as advised, *"0181: all advised"*. So the move is
alpha.28's, the first alpha after alpha.27. D6 (b) is done if the owner still runs a Windows
appliance with data, which is asked before T5.

**D6 (b) answered.** Asked on 2026-12-02 whether a Windows appliance with data still runs, the
owner answered: *"no one runs it yet"*. So D6 (b) is not needed: there is no Windows ledger to
carry over by hand, and T5's phase on GitHub's Windows runner is the Windows proof. T5 no longer
waits for it, and is being built as its own pull request, merged before the move.

## 8. How it is proved, and done means

- **Off the stack (T2):** the unit cases of §7.1, each failing before the carry-over exists.
- **E2E (self-hosted, PGlite) with T4's gate, on the move's branch:** the previous release's
  appliance (PGlite 0.5, PostgreSQL 18) copies the seeded sources, then this build (0.6, 19)
  starts on the same volume: carried over, the ledger's counts equal before and after, every
  migration applied, and a pass after it that creates nothing.
- **Windows (T5), on the move's branch:** carried over, healthy, the rows equal, the kept
  directory there; then the previous payload starts on the kept directory moved back.
- **By hand before the release:** `scripts/upgrade-drill.sh` from the previous release. D6 (b)
  is not needed: no one runs a Windows appliance with data yet (the owner, 2026-12-02).
- **Done means:** all of the above green on the move's last head, with E2E (self-hosted, Postgres)
  and CI; merged after the owner's answers; released in the alpha D1 names, its notes telling
  appliance operators to back up first; this plan's Status block saying so.

## 9. Out of scope

- **Moving live, the OTA stack and the bundled appliance's server to PostgreSQL 19.** A plan of
  its own, one-way for live, when PostgreSQL 19 has a few releases behind it.
- **PGlite in a browser.** Nothing here runs one.
- **Related:** ADR-0028 (PGlite in the appliance), workplans 0015 (the Windows appliance), 0016
  (PGlite's adoption), 0025 T5 (the upgrade drill) and 0179 T5 (the upgrade gate); #2252 and
  `dependabot.yml`, which keep PGlite out of the npm group; #2262.
