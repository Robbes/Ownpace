# Workplan 0141 — Proof before strangers

> **In one line:** Live-account proofs lifting the experimental tag via a Live proofs table (Microsoft 365, Dropbox, Apple, Google Tasks, Soverin), the organiser canary, shared mailboxes, Microsoft-aware detectors, a managed browser walk, the O365 lane, nightly-gate readiness.

## Status — 2026-12-31 (update this block at the end of every session)

**2026-12-31: Google's mail and tasks are proven on the owner's word (T5).** The owner read the site's
page of known limitations and said: *"Cirrux is al wel helemaal getest. Net als Google. Dus die zijn niet
meer experimenteel."* So the Google account's mail and its tasks lose the tag, in the app and on the site.
The counts T1 asks for were not taken, so *Live proofs* has a third table that says so: the day, the
words, and that they are about accounts of the owner's own. A new row there needs new words of theirs, and
its name in the guard's list. **What stays tagged at Google** is photos through a Takeout export: the
export's card is one for Google's and Apple's, and the owner is asked whether they brought over photos
that way.

**2026-12-30: Dropbox is proven, and the first row stands under *Recorded proofs* (T3, its Dropbox
half).** The owner's Drive test of 2026-11-24 began at a real Dropbox (0160 T2b): four files found, two
copied, two refused with their reasons, and nothing created by the passes after it. It was written down
there as a proof of the new account, and not of the old one. The owner has used it a lot since: *"Dropbox
is tests a lot. So yes, take my word"*. It ran on the OTA stack and not on live, against a Cirrux Drive and
not the Nextcloud §3 names; neither changes what it says of the source. The app and the site no longer tag
it (0055's Status). Box waits, as before.

**2026-12-23: the live-target lane is skipped until it is armed (T13 (c)).** Nothing has armed it
since it was built, and every night it took the machine, found no setting there, said so in its
log and ended green: 118 runs of 118. Its job runs now only when the repository variable
`LIVE_TARGET_ARMED` is `true`. Unarmed, the job is skipped and the run ends `skipped`, which
`scripts/release-nights.mjs` refuses as a night. Armed with nothing configured on the machine, it
is red. A variable, and not the first job §3 sketched, because that job would have to ask the
machine and be a second one on the self-hosted runner. Step H of `docs/soverin-supervised-run.md`
names the variable beside the settings. Guard: `scripts/a-lane-that-stood-down-is-not-green.unit.test.ts`.
(a) stays withdrawn and (b) proposed.

**2026-12-23: a waiver of T14's nights waives the wait, not the proof (T14).** The Release workflow
still asks for one green run of each of the two gates on the commit, dispatched or scheduled: T14
says it, and 0146's Status of the same day says why and how each run counts.

**2026-11-20, last: the O365 lane is withdrawn, and its workflow deleted (T13 (a)).** On the
branch `claude/ownpace-public-readiness-y7orc6-o365-lane-withdrawn`, from `main` at `bf9ede75`;
merged as #1980 on 2026-11-21 at about 02:13 UTC (`a4e9f331`). The owner asked it with the CI checks proposal (#1978, its D2): *"why do we still have an
O365 workflow? Perhaps we need to delete that file."* Advised there to delete it (its D7), the
owner answered *"D7: yes"*.
- **Why.** The lane never ran a test. Its four runs: the two of 2026-09-06 were cancelled before
  a runner took them, 41273625023 waited for a runner label no runner carried, and 41418432093
  stopped at its secrets, which were never set. Every alpha since alpha.4 was tagged without it,
  under the owner's waiver for alpha.4 to alpha.11, and Release does not read it. Kept and wired, it
  would put a real SMB's credentials on the self-hosted runner, which holds live during the alpha.
- **What changes.**
  - `e2e-o365.yml` is deleted. The harness stays and runs by hand. `docs/test-tenant.md` says how
    and lists the fourteen variables the suite reads.
  - `test/e2e/o365-scenario.unit.test.ts` held the workflow's variables to the suite; it now holds
    that table to the suite, both ways, with no exception.
  - `connector-coverage` keeps the Graph sources `owed`, with `graph-mail`'s reason updated.
    `a-token-the-job-never-asked-for` and `a-gate-on-a-version-nothing-ships` drop the lane from
    their named lists.
  - The architecture's §22, `docs/testing.md` and `ci.yml`'s header no longer name it.
- **What it leaves.** (a) is withdrawn, not owed, so no alpha needs a waiver of the lane from now
  on. (b)'s last step, a green run that moves `graph-*` to `driven`, needs a lane that names the
  test, so it cannot happen while there is none; (b) is otherwise unchanged, as is (c). In Settings,
  the owner checks that no `O365_*` secret is left; none was set at the run of 2026-11-02.
- **Proved here**, on Node 22.23.5 (CI runs 26):
  - Every guard and the harness's unit test pass: `vitest run --project unit scripts test/e2e`, 304
    files, 7,422 tests passed and 33 skipped, none of the skips added here.
  - The converted case fails on each of three breaks of `docs/test-tenant.md`. The soak switch
    misspelled `SOAKE_TEST_24H` fails both directions; `SOAK_DURATION_MS` dropped fails one; the
    heading renamed fails the vacuity check. The file was put back `cmp`-equal.
  - ESLint passes on the six changed TypeScript files, `pnpm typecheck` exits 0, and the docs
    checks `docs-hygiene` runs pass.

**2026-11-20: alpha.12 is tagged without the O365 lane, and live runs it (T13 (a), T14).** Docs
only. `v0.2.0-alpha.12` was tagged on 2026-11-20 at 11:28:26 UTC without a run of `e2e-o365.yml`
(0146, Status of that day). Release does not read the lane. No waiver of the lane for alpha.12 is
recorded: the waivers above name alpha.4 to alpha.11. alpha.12 carries the same `@azure/msal-node`
7.2.2 as alpha.11: its lockfile changes no Microsoft library. Read from GitHub on 2026-11-20: the
lane's newest run is still 41418432093 (2026-11-02). It stays owed for a later alpha, with its
secrets, as `docs/test-tenant.md` lists them, and a green run. **T14:** alpha.12's counted nights
were waived on 2026-11-19 (#1958, 0146), so it is tagged with them waived, as alpha.3 to alpha.11
were. Live runs alpha.12 since the owner's deploy of the same day, which took at 17:22:57 UTC
(0132's Status, 2026-11-20).

**2026-11-18: alpha.11 is tagged without the O365 lane, under the owner's waiver, and live runs it
(T13 (a), T14).** Docs only. `v0.2.0-alpha.11` was tagged on 2026-11-18 at 06:52:17 UTC without a
run of `e2e-o365.yml` (0146, Status of that day), under the waiver the entry below records, the
owner's *"Waive O365"*. Release does not read the lane. It stays owed for a later alpha: the
secrets, as `docs/test-tenant.md` lists them, and a green run. **T14:** alpha.11's counted nights
were waived on 2026-11-17 (#1926, 0146), so it is tagged with them waived, as alpha.3 to alpha.10
were. Live runs alpha.11 since 2026-11-18 (0132's Status), and with it `@azure/msal-node` 7.2.2
(#1920), which the lane has not signed in with.

**2026-11-17: the O365 lane is waived for alpha.11, before its tag (T13 (a), T14).** Docs only.
Asked on 2026-11-16 whether to waive the lane for alpha.11, the owner answered on 2026-11-17:
*"Waive O365"*. So alpha.11 is tagged under the owner's waiver of the lane, recorded before its
fold this time, not after the fact as for alpha.10. alpha.11 carries `@azure/msal-node` 7.2.2 (#1920),
the library the lane signs in with, so a run would have read something new: by upstream's notes its
7.2.2 sanitises authorization code response payloads the same way across its Node clients and keeps
raw exception data from bypassing its PII filter. No tester brings a Microsoft 365 source yet. The
lane stays owed for a later alpha, with its secrets, as `docs/test-tenant.md` lists them, and a
green run; its newest run is still 41418432093 (2026-11-02).

**2026-11-16: the O365 lane is waived for alpha.10 (T13 (a), T14).** Docs only. `v0.2.0-alpha.10`
was tagged on 2026-11-15 without a run of `e2e-o365.yml`, and no waiver of the lane for it was
recorded (the entry below). Asked whether to record the lane as waived for alpha.10, as it was for
alpha.4 to alpha.9, the owner answered on 2026-11-16: *"2: yes"*. So alpha.10 is tagged under the
owner's waiver of the lane, after the fact, as alpha.6 and alpha.7 were. alpha.10 carries the same
`@azure/msal-node` 7.2.1 as alpha.9, so the entry of 2026-11-14 below weighs nothing new. The lane
stays owed for a later alpha, with its secrets, as `docs/test-tenant.md` lists them, and a green run;
its newest run is still 41418432093 (2026-11-02). Live runs alpha.10 since 2026-11-16 (0132's
Status).

**2026-11-15, later: alpha.10 is tagged without the O365 lane (T13 (a), T14).** Docs only.
`v0.2.0-alpha.10` was tagged on 2026-11-15 at 21:26 UTC without a run of `e2e-o365.yml` (0146,
Status of that day, after the fold). Release does not read the lane. No waiver of the lane for
alpha.10 is recorded: the waivers above name alpha.4 to alpha.9. Read from GitHub on 2026-11-15:
the workflow still has four runs, the newest 41418432093 (2026-11-02, failure at its secrets
check). The lane stays owed: the secrets, as `docs/test-tenant.md` lists them, and a green run.
**T14:** alpha.10's counted nights were waived on 2026-11-15 (#1917, 0146), so it is tagged with
them waived, as alpha.3 to alpha.9 were.

**2026-11-15: alpha.9 is tagged without the O365 lane, under the owner's waiver (T13 (a), T14).**
Docs only. `v0.2.0-alpha.9` was tagged on 2026-11-15 at 07:41 UTC without a run of
`e2e-o365.yml` (0146, Status of that day, later), under the waiver the entry below records. Read
from GitHub on 2026-11-15: the workflow still has four runs, the newest 41418432093 (2026-11-02,
failure at its secrets check). Release does not read the lane. It stays owed for a later alpha: the
secrets, as `docs/test-tenant.md` lists them, and a green run. **T14:** alpha.9's counted nights
were waived on 2026-11-14 (0146), so it is tagged with them waived, as alpha.3 to alpha.8 were.

**2026-11-14, last: the O365 lane is waived for alpha.9 (T13 (a), T14).** Docs only, before
alpha.9's fold (0146, Status of the same day). alpha.9 is to be tagged without a run of
`e2e-o365.yml`; Release does not read the lane, so the waiver is a record, with no input to set.
**T14:** alpha.9's counted nights are waived too (0146), as alpha.3 to alpha.8's were.
- **What the waiver does not weigh.** alpha.9 carries `@azure/msal-node` 7.2.1, from 7.2.0, in
  Dependabot's npm group (#1893, merged on 2026-11-14 after alpha.8's tag): the library the product
  signs Microsoft 365 sources in with (`packages/connectors/src/token-provider.ts`), for which this
  lane is the proof 0119 names (§3 item 6). E2E (managed) run 43615313143 and E2E (self-hosted)
  runs 43616994637 on Postgres and 43618491945 on PGlite were green on #1893's head, and none of
  them signs in to Microsoft 365. Microsoft 365 stays labelled experimental, and no invitation is
  recorded (0131).
- **The lane itself stays owed for a later alpha:** its secrets, `O365_CLIENT_ID` and
  `O365_TENANT_ID`, as `docs/test-tenant.md` lists them, and a green run.

**2026-11-14, later: alpha.8 is tagged without the O365 lane, under the owner's waiver (T13 (a),
T14).** Docs only. `v0.2.0-alpha.8` was tagged on 2026-11-14 at 10:02 UTC without a run of
`e2e-o365.yml` (0146, Status of that day, later), under the waiver the entry below records. Read
from GitHub on 2026-11-14: the workflow still has four runs, the newest 41418432093 (2026-11-02,
failure at its secrets check). Release does not read the lane. It stays owed for a later alpha: the
secrets, as `docs/test-tenant.md` lists them, and a green run. **T14:** the owner waived alpha.8's
counted nights on 2026-11-13 (0146), so it is tagged with them waived, as alpha.3 to alpha.7 were.

**2026-11-14, records: the owner waived the O365 lane for alpha.6, alpha.7 and alpha.8 (T13 (a)).**
Docs only, with alpha.8's fold (0146, Status of the same day); alpha.4's waiver was recorded before
its tag (#1795), alpha.5's after it (#1831). On 2026-11-12 at 13:11 UTC the owner was asked, beside
two other questions: *"One record for the release: the O365 lane. Its secrets still aren't set, so
it can't run. It doesn't block the release. Shall I record it as waived for alpha.8, and for
alpha.6 and alpha.7, which are still unanswered?"* At 14:06 UTC they answered: *"Postgres yes,
MinIO yes, O365 waived."* Postgres and MinIO were the two other questions, the Postgres package fix
and MinIO's newest build for alpha.8 (0119). The answer is three words, the reply the question
offered, and it is read as covering the three releases the question names.
- **alpha.6 and alpha.7: waived after the fact.** They were tagged on 2026-11-07 and 2026-11-09
  without a run of `e2e-o365.yml`, and the entries below say no waiver was on record then. Each
  carries a note now.
- **alpha.8** is to be tagged without a run of the lane, the waiver given before its fold.
  Release does not read the lane, so the waiver is a record, with no input to set.
- **What the waiver did not weigh.** alpha.8 is the first tag to carry `@azure/msal-node` 7.2.0
  (from 7.1.2, with `@azure/msal-common` 16.16.0 from 16.15.0; Dependabot's #1853, merged on
  2026-11-09 at 12:47 UTC, after alpha.7's tag). It is the library the product signs Microsoft
  365 sources in with (`packages/connectors/src/token-provider.ts`), and this lane is the proof
  0119 names for that library (§3 item 6). The owner's waiver came three days after that merge,
  and the question did not mention it. What ran on the move: E2E (managed) run 42616559484 and
  E2E (self-hosted) on Postgres run 42619055546, green on #1853's head (0119's Status of
  2026-11-09), neither of which signs in to Microsoft 365. Microsoft 365 stays labelled
  experimental, and no invitation is recorded (0131).
- **The lane itself stays owed for a later alpha:** its secrets, `O365_CLIENT_ID` and
  `O365_TENANT_ID`, as `docs/test-tenant.md` lists them, and a green run. Read from GitHub on
  2026-11-13: the workflow has four runs and none is green; the newest is still run
  41418432093 on `main` (2026-11-02, 09:10 to 09:11 UTC), which failed at its secrets check.
  Whether the secrets are set today cannot be read with the token used. (b), the scenario
  that drives the product's own code, is still proposed: the lane's harness signs in with the
  same library and imports none of the product's connectors
  (`scripts/a-proof-that-was-written-down.unit.test.ts`), so a green run of it as it stands
  would not be T13's proof either. T13's row says so; its marker stays the owner's.

**2026-11-09, records: alpha.7 is tagged without the O365 lane, and with its nights waived (T13
(a), T14).** Docs only. `v0.2.0-alpha.7` was tagged on 2026-11-09 at 11:04 UTC without a run of
`e2e-o365.yml` (0146, Status of that day, later): the lane has had no run since 41418432093, which
stopped at its secrets check on 2026-11-02 (read from GitHub). Release does not read the lane. No
waiver of it is recorded for alpha.7, and the question asked on 2026-11-07, whether it is recorded
as waived for alpha.6, has no answer recorded. *(Waived for both on 2026-11-12: the entry of
2026-11-14.)* It is owed for a later alpha, as before: the
secrets, as `docs/test-tenant.md` lists them, and a green run. **T14:** the owner waived alpha.7's
counted nights on 2026-11-09, after the first night's E2E (self-hosted) on Postgres passed on C
(0146, Status of that day), so it is tagged with them waived, as alpha.3 to alpha.6 were, not with
both run as the entry below planned.

**2026-11-08, records: open question 1 answered, and the invitation's tag (T2, T14).** Docs only,
on the branch `claude/ownpace-public-readiness-y7orc6-a7-records`, merged as #1843 (`d227b15f`). The
owner, at about 01:50 UTC: *"Tag with first invitation is 7 or even later. I did not decide yet"*,
and *"Build the recommended for alpha 7."*
- **Open question 1**, with 0131's open question 3: (a), with one exception, 0131's
  recommendation; this plan had recommended (b). A tester who names a source does not wait for
  its sitting: the experimental label answers it. The exception is Microsoft 365 calendars, whose
  fetch of an event as iCalendar is unconfirmed (0059 T5): a tester who names them waits for T2,
  the owner's Microsoft 365 sitting, which starts with the calendar (§3). So T2 is the one sitting
  a tester waits for, and §4 orders the sittings so; T3's Dropbox half, T4, T5 and T7 lift the
  label when they run, and hold nobody back. The rows say so.
- **T14.** The first invitation waits for `v0.2.0-alpha.7` or a later tag, its date not decided:
  not alpha.6, tagged with its nights waived as alpha.3 to alpha.5 were. alpha.7 is planned with
  its two counted nights run, not waived (0146, Status).

**2026-11-07, later, records: alpha.6 is tagged without the O365 lane (T13 (a)).** Docs only.
`v0.2.0-alpha.6` was tagged on 2026-11-07 at 11:19 UTC without a run of `e2e-o365.yml` (0146,
Status of that day): its secrets are still not set. Release does not read the lane. Whether it
is recorded as waived for alpha.6, as for alpha.4 and alpha.5, was asked of the owner the same
day and is the owner's to say. *(Waived on 2026-11-12: the entry of 2026-11-14.)* It is owed
for a later alpha, as before: the secrets, as
`docs/test-tenant.md` lists them, and a green run.

**2026-11-07, records: the O365 lane waived for alpha.5 by the owner (T13 (a)).** Docs only.
alpha.5 was tagged on 2026-11-07 at 02:38 UTC without a run of `e2e-o365.yml` (0146, Status of
that day): its secrets are still not set. Asked whether that is recorded as waived for alpha.5,
as for alpha.4, the owner answered on 2026-11-07: *"Ok, continue, work autonomously"*. It is owed
for a later alpha, as before: the secrets, as `docs/test-tenant.md` lists them, and a green run.
Release does not read the lane, so the waiver is a record, with no input to set. T13's row says
so.

**2026-11-02, latest, records: the O365 lane waived for alpha.4 by the owner (T13 (a)).** Docs
only, on the branch `claude/ownpace-public-readiness-y7orc6-records-2026-11-02-c`. At about
22:10 UTC the owner answered the items left open for alpha.4 in one line, *"Accept all, within
alpha 4"*, which for this lane takes the waiver the entry below offered: alpha.4 is tagged
without a green run of `e2e-o365.yml`. The secrets are still not set, and the lane has no run
since 41418432093 (read from GitHub). It is owed for a later alpha: the secrets, as
`docs/test-tenant.md` lists them, and a green run. Release does not read the lane (neither
`.github/workflows/release.yml` nor any `scripts/release*` names it), so the waiver is a record,
with no input to set. (b), the scenario that drives the product, is unchanged. T13's row says
so; 0119's and 0146's Status entries of the same evening have the owner's other answers.

**2026-11-02, later, records: the O365 lane's secrets are still not set (T13 (a)).** Docs only,
on the branch `claude/ownpace-public-readiness-y7orc6-records-2026-11-02-b`. The owner could not
set them on 2026-11-02, and none is set; no run of `e2e-o365.yml` since 41418432093 (read from
GitHub). For alpha.4 (0146's Status of the same day) the lane needs the secrets, as
`docs/test-tenant.md` lists them, and a green run, or the owner's waiver of the lane for alpha.4.
T13's row says so. *(Waived for alpha.4 at about 22:10 UTC: the entry above.)*

**2026-11-02, records: the runner label is on, and the O365 lane's first run stopped at its
secrets (T13 (a)).** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-records-2026-11-02`. Read from GitHub on 2026-11-02;
times are UTC.
- **The label.** The owner added the label named after the machine to the self-hosted runner at about 07:40, the half of
  T13 (a)'s choice that keeps `runs-on` as it is. Run 41273625023, queued for #1767 since
  2026-11-01 04:34, had ended *cancelled* at 02:00, without a runner.
- **The secrets.** Run 41418432093, dispatched on `main` at `bce0fcfd`, got the runner and ran
  09:10 to 09:11. It failed at its first step after the job's set-up, *Validate required
  secrets*: `O365_CLIENT_ID` and `O365_TENANT_ID` are not set as repository secrets
  (`e2e-o365.yml`:87-92), so the suite never started. Setting them, as `docs/test-tenant.md`
  lists them, is what is left of (a), and it is the owner's. T13's row, (a) in §3 and open
  question 5 say so; (b), the scenario that drives the product, is unchanged.
- 0119's Status entry of the same day (records) records it for 0119 T3 and §3 item 6, and
  0146's for alpha.4's gates.

**2026-11-01, records: T9 (b) merged as #1759, and the nightly gate has run it; the O365 lane
is held by its runner label (T9, T13).** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-records-2026-11-01-later`. Read from GitHub on
2026-11-01; times are UTC.
- **T9 (b) merged.** The entry below, T9's row and §3's *(b), as built* said the gate's fixture
  was on a branch, not merged, and that no E2E (managed) run had carried it. E2E (managed) run
  41249879830 was green on the branch at `4ba8f061` (2026-10-31, 22:49 to 23:28), and #1759 merged
  on 2026-10-31 at 23:44 (`8c0654b3`, after `main` was merged in as `bee7c4c8`). The scheduled E2E
  (managed) of 2026-11-01, run 41298604750 on `bb452f1a` (10:41 to 10:50, *SMOKE PASS*), is the
  first night to carry it: *[seed-dav] event smoke-…-3: HTTP 201 (organised by tenant-b-target's
  own address tenant-b-target@demo.openmigrate.test, on 2027-01-06)*, then *the organiser
  canary's copy is organised by tenant-b-target@demo.openmigrate.test, tenant-b-target's own
  address as its server matches it, and carries SCHEDULE-AGENT=CLIENT on its organiser and
  attendee*, and *nothing addressed to the canary reached the catcher during seed or sync, for
  the third party's meeting (event 1) or the target's own (event 3)*. (a), the owner's sitting,
  is unchanged.
- **T13 (a), the runner label, is still the owner's.** `e2e-o365.yml` asks for
  `[self-hosted, linux, arm64]` and the label named after the machine (:85), and the self-hosted runner does not carry that label,
  so the lane has never run: runs 34019235750 and 34019786577 were cancelled in September, and run
  41273625023, dispatched for #1767, has been queued since 2026-11-01 04:34, while E2E (managed),
  which asks for `[self-hosted, linux, arm64]`, ran on that runner at 10:41. The step is the
  owner's, T13 (a): add that label to the runner, or drop it from `runs-on`, the choice #1137 left
  to the owner; T13's row says so. *(2026-11-02: the owner added the label; the lane now waits
  for its two secrets: the entry above.)*

**2026-10-31, build: T9 (b), the gate's fixture**, on branch
`claude/ownpace-public-readiness-y7orc6-organiser-canary-nightly`, merged as #1759 on 2026-10-31 at 23:44 UTC (`8c0654b3`). The managed gate's
fresh set gains event 3, organised by the demo target account's own address, and the smoke reads
its copy and asks the target's server whether it matches that organiser. It is dated next January,
because Nextcloud invites nobody to an event already past, a condition T9 did not name. Until now
the catcher's silence held for event 1 only because a third party organised it. What was built,
the guard and the mutations are in T9 (b). It waits for its first E2E (managed) run; (a), the
owner's sitting, is unchanged. A review the same evening corrected one claim: event 3 re-proves
the copy, the sync's PUT, and not the take-back, whose DELETE carries `Schedule-Reply: F`, a header
that alone keeps Nextcloud from sending a CANCEL (0103 T5). It also found that no test failed when
the seeder read a failed PROPFIND as an account with no address; two stub runs now do.

**2026-10-31, recorded: the owner's waiver merged as #1741, and used once, for
alpha.3 (T14).** #1741 merged on 2026-10-30 (`7e2fbbbe`): Release's
`waive_nights`, for `v0.2.0-alpha.3` alone, which amends decision 9 (0146)
for that version only, by the owner's answer of 2026-10-30 (§3, *Accepting
fewer nights*). Release run 41066208430 (#16, mode `release`) used it, after a
preflight with it on the same commit (run 41066007586, #15) refused nothing,
and tagged `e1b21aac` as `v0.2.0-alpha.3` on 2026-10-30. The tag's message
carries the owner's words: *Nights waived by Robbes, in their words: "I
approve alpha.3 tag now, we skip the waiting days. No one is in the alpha
yet."*, and 0132's deploy log cites that line (0132 Status, 2026-10-31). On
that commit the dispatched E2E (managed) run 41054735625 and E2E (self-hosted)
run 41056013045 are green. For every other version the rule is unchanged.

**2026-10-23, recorded: T14's reader merged as #1682 (`54e4c3d2`), and read on
`main`.** The Release workflow's first `preflight` (run 1, at `54e4c3d2`)
refused on the nights in three lines, as it should: E2E (managed) #265 ran
`91b49de9` and #262 ran `29693244`, and C reached `main` after #265, so no
counted night had run it. No commit qualifies until the fold, which is C, has
two nights of its own (0146 Status, 2026-10-23).

**2026-10-23, build: T14 read by code, merged as #1682 (`54e4c3d2`)** from
branch `claude/ownpace-public-readiness-y7orc6-release-workflow`. T14
said "No code, so there is no guard". The Release workflow now reads the rule
(`scripts/release-nights.mjs`), and the owner's answers to the Release design
of 2026-10-23 settle three readings T14 left open: both counted nights on C,
a run with any failed attempt does not count, and what the freeze is. They are
written once, in T14 below, and the other texts point there. Read on
2026-10-23 against the live record: E2E (managed) #265 ran `91b49de9` and #262
ran `29693244`, so no commit qualifies under the rule until two nights run one
commit.

**2026-10-21, build: T12 (b), the fixture cases (§4 step 1, *"T12(b) can follow at any time"*)**,
merged as #1646 on 2026-10-21 (`fb7962c5`). The UI smoke (`test/ui/managed-ui.ui.test.ts`) now
answers four links the way the API does: a migration's grant link and progress link, and a
person's. Before this, the shipped bundle had only drawn these pages' refusal: the smoke opened
them on a link no fixture knew, and the unit tests mock their services.

- **What a tester's stranger sees, held in a real browser.** Each link is opened signed out, in
  English and in Dutch, and read as its reader sees it (`innerText`: not what CSS hides or a
  closed fold holds).
  - A grant page must say who asks, who asked, the account it reads and where it goes, and the
    permission in words. It must show the Google button, the line about a chat app's own browser,
    and the privacy policy and terms in the reader's language.
  - A progress page must show each data type's stage and count, its state sentence and its
    read-only line. Its only controls are its withdrawal and *Report this link*: no field, and no
    link into the app.
  - Each page asks the API only for its own link, that link's `/report` and the build stamp, and
    raises no error and no policy violation.
  - These cases open the bundle CI and OTA build, without the Alpha. The Alpha's
    `AlphaGoogleLine` (a line and a tester-guide link above the Google button) is held by its own
    unit tests, not here.
- **On a phone.** Each link is also opened in Dutch at 390 × 844 (mobile, touch), with every fold
  open, and must be no wider than the phone. A phone zooms out to fit a page that is too wide, so
  the window's width is held to 390 as well; the page's width alone is not enough. That is 0145
  T8 (a) for these two pages.
- **Twelve cases**: four links in two languages, and four on a phone. **Proved by breaking.**
  - Removing the grant route fails the six grant cases.
  - Blanking the progress page fails the six progress cases.
  - A page 480 px wide fails the grant phone cases, and so does an unbroken scope inside the
    Technical details fold.
  - English-only legal links fail the Dutch grant cases.
  - A read-only line hidden by CSS fails its page's language cases.
  - An inline style fails every grant case on the policy.
  - §3's third case, the wizard to its confirm step, was already one (0153 T4's walk).
- **Docs.** The owner test runbook's Stage 9 now says that, of the app, the repository opens only
  these two pages at phone width, and only for sideways scrolling. The public site's pages are
  held the same way (`test/ui/site.ui.test.ts`).
- **Still open.** (c), the journey against the real API, comes **after**, in the gate on the OTA
  stack. The walk (a) stays the owner's.

**2026-09-27, late: T14 read, and written where the gate is described (0131 §6, group M6,
step 2)**, on branch `claude/mailbox-sync-errors-c2xsw2-a-count-of-green-nights`, not merged.

- **The count is 0 of 2.** The managed gate's last two scheduled runs, #199 and #200, failed; the
  appliance nightly's last four are green. T14 has the runs and what comes next: the next
  scheduled managed run is the first with #1253's repair of the task deploy.
- **`docs/testing.md`** now states the rule beside the two nightly gates: before live's first
  deploy from a tag, and before each later one, the managed gate's last two scheduled runs are
  green and the newer ran the tagged commit, and the appliance nightly's runs over the same two
  nights are green. It links T14 for the commands that read it.
- No code, so no guard, as §3 says.

**2026-09-27, evening: the owner answered open questions 6 and 7.**

- **N is two nights** (*"two nights"*), counted on scheduled runs only, as recommended; the
  review's number was 5. T14's rule then asks for the managed gate's last two scheduled runs
  to be green, the newest on the commit that is tagged, and for the appliance nightly's runs
  over the same two nights, four since each of its two schedules counts as a run. It takes at
  least two nights from the first green scheduled run. 0132 T6 step 1 reads the same N from
  here.
- **T2's calendar step checks a changed series too** (*"yes, add it, we'll need to test that"*):
  a repeating series with one occurrence moved, one retitled and one cancelled, beside the
  recurring, all-day and attendee events it already checks.
- **The credential model for directory reads is parked** (*"later / park"*). T11's minimum
  stands: a `microsoft` connection is told its grant is delegated, and an `o365` one that could
  not be read is told this deployment does not yet read with the organisation's own
  registration.

**2026-09-27, build: T11's minimum (0131 §6, group M6, step 1)**, merged as #1246. The drift detector,
group discovery and the permission report find a tenant's Microsoft source by every Microsoft
kind: `o365` and every kind whose mail face is Graph (`microsoftSourceKinds()`, beside
`connectionKindsWithFace` in orchestration). They no longer look for `kind = 'o365'` alone. Where
a tenant has both, the `o365` registration is the one asked, because only it can hold application
permissions.

- **The reason.** `directoryAvailability` takes the source's kind. A Microsoft account gets
  `MICROSOFT_ACCOUNT_IS_DELEGATED`, whatever `OAUTH2_*` holds. Its grant is delegated and reads
  the signed-in person's own data. The directory, other people's mailboxes and calendar sharing
  are not read with it, and in an organisation they need an administrator's registration. Note
  them by hand before cutover. The appliance passes no kind, and is unchanged.
- **The report, for a tester.** For an `o365` source that could not be read, the Finish page's
  list says this deployment does not yet read a directory with the organisation's own
  registration. It no longer names this stack's `OAUTH2_*` settings. "No Microsoft source", which
  picks the Google and Nextcloud sentences, is now read from the row, not from a tenant id, which
  an account never stores.
- **Group discovery** gives a Microsoft account that reason, not IMAP's.
- **Proved.** Three guards, each failing on `main`:
  - `scripts/a-microsoft-source-found-by-its-faces.unit.test.ts` refuses a query on
    `kind = 'o365'` and a branch on `kind !== 'o365'` anywhere in `apps/`. On `main` it names
    `permissions.ts` and `managed-drift-detect.ts` (queries) and `managed-group-discovery.ts`
    (the branch).
  - `apps/api/src/routes/a-report-that-knows-the-microsoft-account.unit.test.ts`, through
    `tenantInventoryScans` with a pool that filters by the kinds each query passes. It covers an
    account alone, beside a Google account, and beside a registration; a registration alone; and
    no Microsoft source at all.
  - `apps/worker/src/jobs/a-detector-that-knows-the-microsoft-account.unit.test.ts`: both tasks'
    deciding functions with a `microsoft` source, the drift lookup on PGlite, and the task bodies
    read as text.
- **Docs.** The owner test runbook's stage 8 step 8 now expects the delegated sentence, and
  `o365-application-access.md` says what the three features tell a Microsoft account.
- **Not in this change.** T11's later half, reading with the customer's own registration, waits
  on open question 7 and an ADR. `OAUTH2_*` staying empty on `ownpace-live` belongs with 0132 T0's
  step 5.

**2026-09-27, cross-plan sync after 0149 T1 to T3 merged (0131 §6, group M1, step 5).** T8 (c)
is built: 0149's T1 and T2 merged in #1209 and its T3 in #1210. T8 (c) now says what they do on a
target we do not run, and what is not yet seen: whether that target records a strong version for
what we write. The appliance nightly's apply legs show it for our own Nextcloud and Stalwart, and
the rows (b)'s first run writes for a hosted Nextcloud. T8's row says (c) is built. Text only.

**2026-09-27, build review: the stages' fixes, on the same branch
(`claude/ownpace-public-readiness-y7orc6-the-runbook-stages-for-the-walks`), not merged.** Still
text only: no walk and no sitting has happened. The review read the stages against `origin/main`
and found eleven things. All are fixed:

- **How A and B get in.** 0133 T4 lets in one address, and its step 6 declines the other, so
  Stage 8 cannot follow on from its step 4 for both people. *Before you start* now has each of A
  and B ask at `/request-access`, be granted in the access queue, register, and press *Meedoen* /
  *Join*, each in their own browser's language.
- **Step 6's other account.** Live's Google client stays in Testing (0140 D1), and Google stops an
  account that is not a test user on its own screen, so the product's refusal would never show.
  The step now uses a second Google account that is also a test user (0140 T0), named under
  *Before you start*.
- **Step 7, *Report a problem*.** The menu offers the entry only where the service takes reports
  (`Layout.tsx`). Without a helpdesk the missing entry is the result, and `/report` opened by hand
  shows the sentence that says so. Both answers are quoted in Dutch and English.
  *(2026-09-28: no longer so on live. With no helpdesk, a report goes by mail to the support
  mailbox when the API's mail is set up (0130 T5), and the owner wants the form on for the whole
  alpha. Step 7 now expects the form on live, quotes the mail's answer in Dutch and English, and
  checks the mail and the reply. The missing entry is the result only on a stack with neither a
  Zammad nor the mail, and on live it is a failure.)*
- **B's Microsoft prerequisite.** Microsoft must know live's callback first (0140 T11), or step 2
  fails at Microsoft for a reason that is not the product's.
- **A live proof.** The eight steps have no Verify and no second pass, which points 5 and 6 of
  *What counts as a live proof* need. The stage now says the walk alone is not a proof, and gives
  both runs after step 4, with the labels on the screen (*Voer de verificatie uit*, *Synchroniseer
  nu*, *Verifieer opnieuw*).
- **Stage 9** issues a fresh grant link for each app on each phone, because an accepted link is
  spent, and its table gains the *Language seen* column 0145 T10 names.
- **The runbook's intro** no longer sets live against *"the machines above"*: live runs on the
  same machine as the OTA stack (0132 D7).
- **The Soverin runbook** says *Source or target?* → **Targets**, the button's label.
- **0105's T1 and T3 rows** describe the corrected runbook: one connection, one mapping, the
  verdict from the audit row, the token from the provider.
- **Two stale rows.** T10 (a) is marked merged: #1187 (`d7c4ebde`, `6402cd93`), on `main` since
  2026-09-26. Stage 8's step 3 relies on it. 0145 T1 is marked merged in its plan: #1169.

**No guard**, as before. Each new fact was read at `origin/main` (`eba2d10`): `Layout.tsx`,
`ReportProblem.tsx`, `AppRoutes.tsx`, `Mappings.tsx`, `Verify.tsx`, `Connections.tsx`,
`strings.ts` in both languages, `feature-matrix.md`, 0133 T4, and 0140 D1, T0 and T11.

**Departures from §3.** T12 (a) has step 6 refused for *"any other account"*, and has the stage
follow on from 0133 T4's step 4. The stage uses a second test-user account instead, and brings A
and B in itself, for the reasons above. T12 (a)'s own text is left as it is.

**2026-09-27, build: T12 (a)'s runbook stage and T7 (a)'s corrections, on branch
`claude/ownpace-public-readiness-y7orc6-the-runbook-stages-for-the-walks`, not merged.** This is 0131 §6's R5 step 3, which calls
the stage T12 (a1). It is text only. No walk and no sitting has happened, and nothing here records
one.

- **Stage 8 — two strangers**, in `docs/owner-test-runbook.md`. It has T12 (a)'s eight steps, each
  with what to do and what to expect, on `ownpace-live` after 0133 T4. It says what to record: pass
  or fail, the date, live's release from the build stamp, and the language, never an address. It
  says where: this block, B's consent screens in 0140 T6, and a pass that meets all seven points
  as a *Recorded proofs* row, with its verdict turned proven in the same pull request.
  Stage 9 is 0145 T10's phone half.
- **Stage 10 — Soverin as a target** points at `docs/soverin-supervised-run.md`, which has T7 (a)'s
  corrections. Step H arms the lane with `LIVE_TARGET_API_TOKEN`, and says whose token it is, how
  it is made and how long it lives. It is the tenant owner's, and that person belongs to that one
  organisation, because the lane sends no tenant header and `resolveTenant` takes the only
  membership. It is the web app's `auth_token` (since workplan 0158 T2, the value of the
  `__Host-ownpace-session` cookie), the identity provider's ID token, as `managed-bring-up.md`
  describes. It lives until its `exp`, which the provider sets, and the lane
  never renews it. Step B gains event 4, whose organiser is the Soverin account's own address, and
  step E checks its copy and one update of it.
- **How each fact was checked.** Every label, route and sentence the stages quote was read at
  `origin/main` (`eba2d10`): `strings.ts` in both languages, `AppRoutes.tsx`, `SOURCE_PROOFS` in
  `front-door.ts`, `scope-manifest.ts`, the grant ending in `google-consent.ts`, the link refusal in
  `mapping-link-store.ts`, `permissions.ts` and `directory-availability.ts`, `selectAuthMode` and
  `resolveTenant` in `auth.ts`, `live-target-lane.ts`, `live-target-nightly.ts` and
  `e2e-live-target.yml`.

**Found while checking, and not fixed here.**

1. **The sitting cannot run as T7 settles it.** T7's *"The stack (settled)"* takes the OTA stack's
   demo Nextcloud as the source. On `main` the managed front door offers no CalDAV, CardDAV or
   Nextcloud source: `SOURCE_CARDS` has none, and the create route's `sourceType` refuses one. The
   demo tenants' Nextcloud source is written by `seed-managed.ts`, not through the door. Open
   question 9 asks the owner which source to use. The runbook says so, and describes the seed and
   the mapping without saying where they go.
2. **A token from the provider does not keep the lane armed.** After the token's `exp`, every run is
   red with a 401. Step H says to take the `LIVE_TARGET_*` lines out again then, which leaves the
   control, the sweep and the silence running. Open question 10 asks how the product half stays
   armed. The comments in `scripts/live-target-lane.ts` and `e2e-live-target.yml` still call mint
   mode the mode for today's stack.
3. **A Soverin target gets no *"What the target will do with what we write"* section in the
   permission report.** `tenantTargetConduct` in `permissions.ts` looks for a `caldav`, `nextcloud`
   or `webdav` target, and a `soverin` connection is none of those. For Soverin, the scheduling
   verdict is only in the audit log, and step E.3 reads it there. A code fix, not planned.
4. **Stage 8's step 8 fails for a Microsoft 365 account on `main`**, because T11 is not built. The
   report's calendar section says *"this tenant has no Microsoft 365 source connection, and only
   Graph can enumerate a directory"*. The stage says so.
5. **The runbook's other stale facts**, corrected. The Test no longer shows the scheduling verdict
   (A.3). One Soverin connection and one mapping, not two (A.4, D.1). The list is
   `GET /api/migrations`, not `/api/mappings` (D.2). *Trigger sync* is on the Migrations list (D.3).
   And the labels are the ones on the screen.

**No guard.** T12 (a) and T7 both say *"No code, so there is no guard"*. A test that read these
runbooks would put them on the docs-only path CI skips (`a-doc-a-test-reads-that-ci-skipped`). Each
fact was checked against the code instead.

**Departures from §3.**

- T7 asks for step H's rewrite and step B's event. The runbook's steps A, D, E and G were corrected
  too, because as written they named labels, a route and a second connection that `main` does not
  have.
- Step E.4 adds one update of event 4, for T9's *"T7's sitting repeats this"*. The removal stays in
  T9's own sitting, because step G removes by hand.
- Stage 10 is not named in T7. It is the owner test runbook's pointer to the sitting, as Stages 1
  to 3 point to theirs.

**Open, and whose.** The walk (T12 (a)) and the sitting (T7) are the owner's. So are open
questions 9 and 10. Finding 3, and the two stale comments in finding 2, are code nobody has
planned.

**2026-09-26, build review: T10 (a) fixes on the same branch
(`claude/ownpace-public-readiness-y7orc6-shared-mailboxes-partial`), not merged.** `main` was
merged into the branch first. Both reviews found the same defect: the architecture doc moved
Pattern S to *Partial* in §11.2 #1 and still said, in two other places, that it migrates. §14.1's
closing update now carries a dated 2026-09-25 note: Pattern S is built and copies as an ordinary
mapping, the manifest lists it under *Partial* until one real shared mailbox is copied, and the
column follows `SOURCE_PROOFS.sharedMailbox`, which follows *Live proofs* (T10 (b) moves it back).
The v1.7 change line says the manifest said *Migrates* from 2026-08-04 until 2026-09-25, rather
than describing today's column. The doc keeps version 1.7, as the other edits since 2026-09-23
did. No guard goes with this: a test that read the architecture doc would put it on the path CI
runs tests for, and `a-doc-a-test-reads-that-ci-skipped`'s control holds that it is not.

Not changed, and left for the owner: the confirm screen's label for a discovered shared address,
*"Shared mailbox — the store is copied"* (*"Gedeeld postvak — het postvak wordt gekopieerd"*).
It describes what Pattern S does, not a proof. It shows only for a source that can list groups,
which the *Microsoft 365 account* button's delegated grant cannot. Rewording it is a copy
decision in both languages, outside T10 (a)'s list, and one reviewer offered leaving it as the
first choice. `main`'s #1180 emptied the copy budget's exceptions; this branch never added one.

**2026-09-25, build: T10 (a), shared mailboxes to Partial, on branch
`claude/ownpace-public-readiness-y7orc6-shared-mailboxes-partial`, not merged.** The owner decided
it on 2026-09-25. Asked *"The rest of group R2 is still Proposed in the plans. Which should I build
now, before the first invitation?"*, the owner chose all three: 0144 T3 (a) and (c), the 0140
consent-screen lines (T2 (b), T3 (a), T6 (b), T7 (b)), and this task. That also answers open
question 4: Partial for the alpha, and the consent run (T10 (b)) after.

- **The row.** "Shared mailboxes" moved from *Migrates* to *Partial* in `scope-manifest.ts`, whose
  version is now 2026-09-25. Its line: *"Needs your own app registration; not yet copied from a
  real shared mailbox."* Its fold keeps the Pattern S text, says that an administrator grants the
  application permissions to your own app registration, and says that the *Microsoft 365
  account* button reads the signed-in person's own mailbox only, so it cannot copy a shared one.
- **One authority.** Whether a shared mailbox has been copied is a verdict in 0131 T2's table,
  `SOURCE_PROOFS.sharedMailbox` in `packages/shared/src/front-door.ts`, set to experimental. Its
  Live proofs row, when the consent run records one, has the kind `shared-mailbox`
  (`SHARED_MAILBOX_PROOF_KIND`) and the face `email`.
- **The matrix.** The Shared content bullet for a shared mailbox went from ✅ to ⏳, with the
  reason. The open gaps gained a shared-mailbox row, and the Live proofs intro names the verdict
  and the row a proof writes. `docs/shared-mailboxes.md` gained two limits (none copied yet; the
  Microsoft 365 account button cannot read one), and the architecture doc's §11.2 #1 lists
  Pattern S under *Partial*.

**Guards**, shown failing on the unchanged tree first:

- `packages/shared/src/a-shared-mailbox-promise-with-its-proof.unit.test.ts` holds the row to the
  verdict: under *Migrates* only when proven, under *Partial* while experimental, and while it is
  experimental the line says "not yet copied" and the fold names the Microsoft 365 account's own
  mailbox. It failed 4 of its 11 cases and passes 11 of 11.
- `scripts/a-proof-that-was-written-down.unit.test.ts` holds the verdict to a Live proofs row, as
  it does every other verdict. Until the verdict is proven, no line, bullet or cell of the matrix
  marks a shared mailbox ✅, and the open gaps list one. It failed 5 of its 25 cases (two of them
  by a TypeError, where its walk of every verdict met the missing one) and passes 25 of 25.
- `apps/web/src/components/a-card-that-says-it-is-unproven.unit.test.tsx`'s walk of every verdict
  includes the new one. It failed 1 of 31 and passes 31 of 31.

Each of seven mutations fails a guard: the row back under *Migrates*, the verdict proven with no
row, the bullet back to ✅, the gap row removed, a `shared-mailbox` row while the verdict is
experimental, the line without "not yet copied", and the fold without the Microsoft 365 account
sentence.

**Deviations from §3 T10.**

- The plan's line, *"Needs your own app registration with application permissions; not yet copied
  from a real shared mailbox."*, is 104 characters, and
  `a-promise-compressed-out-of-existence.unit.test.ts` holds a manifest line to 90. So "with
  application permissions" moved to the fold, which still says "application permissions on the
  source", the phrase that guard keeps.
- The plan's guard reads the Live proofs table itself. This one reads the verdict, and the verdict
  is held to the table by the guard that holds every other verdict, so that 0131 T2's table stays
  the single authority. Moving the row back is three edits in one pull request: the verdict, the
  Live proofs row, and the manifest row. Two rules the plan does not name were added on the
  matrix's side: no ✅ for a shared mailbox, and an open-gaps row, both until the verdict is proven.
- The manifest is server prose, rendered verbatim (`ScopeManifestPanel.tsx`, the prose boundary),
  and no row of it has Dutch. This row is English too, and no string was added; the column title
  is already *Gedeeltelijk* in Dutch.
- No *Experimental* tag goes with the verdict: it decides the manifest's column, as T10 asks, and
  no card or face.

Not claimed here: T10 (b), the owner's consent run (0027 T0) and the Pattern S copy it records,
which is what takes the row back to *Migrates*.

**2026-09-24, build review: T1 fixes on the same branch
(`claude/ownpace-public-readiness-y7orc6-a-card-that-says-it-is-unproven`), not merged.** One
correction to the build note below: its eight rows are not all ones 0131 §1 and this plan's §1
call proven. §1 here gives the Google account calendar and contacts only. The eighth row, the
Google account's **file** face, is the builder's addition. Its evidence is the owner's live Google
to Nextcloud migration: the Sharing page's defect of 2026-09-17 was found on its Drive files
(`apps/api/src/routes/permissions.ts`, 0042 T8 and T10), and the `google-drive` row rests on the
same run. Whether that face stays proven, or turns experimental and leaves the frozen table and
the guard's list, is for the owner, beside whether the frozen table is an acceptable reading of T1
at all. Until the owner answers, both stand as built.

**2026-09-24, build: T1, the live-proof record, built with 0131 T2 (a) on branch
`claude/ownpace-public-readiness-y7orc6-a-card-that-says-it-is-unproven`, not merged.** `docs/feature-matrix.md` gains a "Live proofs" section: what counts (the
seven points of §3 T1) and two tables. *Recorded proofs* has T1's fields and no row yet.
*Proven before this record* is a deviation from T1, and names why: 0131 §1 and T6 here call the
Google product cards, the Google account's calendar and contacts, and IMAP proven, and the
repository holds what ran and where, not the counts T1 asks for. Labelling them experimental would
be false, and inventing counts worse. So each of its eight rows says what ran, where the repository
says so, and "not recorded" where the counts were not; the table is frozen at those rows and only
shrinks, and a new proof goes in the first table. 0131 T2's verdicts, `SOURCE_PROOFS` in
`packages/shared/src/front-door.ts`, name their row: a date for the first table, `before the
record` for the second. The open-gaps rows for Microsoft To Do and Google Tasks now carry ⏳, as the
legend asks. The guard, `scripts/a-proof-that-was-written-down.unit.test.ts`, failed 6 of its 17
cases on the unchanged code (the section, both tables, the two ✅ rows, and both verdict rules) and
passes 17 of 17. Eight of its cases feed the row check rows the empty table cannot hold yet, so
the check is not vacuous while nothing is recorded. Each of five mutations fails it: Dropbox
proven with no row, Gmail experimental with its row still there, the Google Tasks gap row back to
✅, a row added to the frozen table, and a recorded row whose second pass created 3.

**2026-09-24: opened from the owner's answers.** The readiness review of 2026-09-23 found that
most of the sources a tester can pick on the managed edition have never completed a pass against a
real account. It also found that the places that could say so automatically have not said it
yet: one workflow has never completed a run, and one lane is green because it stands down. The
owner answered *"Label"* (§2, D1). An unproven source is offered with 0131 T2's "experimental" tag.
It is not hidden, and it is not proven first. This plan says how that tag comes off: one recorded
live run for each source or target, and the tag goes only when that record exists.

The plan also carries the review's other proof items:

- 0103's organiser canary;
- 0027's shared mailboxes;
- the managed detectors that give a Connect-with-Microsoft tester a false reason;
- a browser walk of the managed journey;
- the O365 and live-target lanes;
- a readiness rule for the nightly managed gate.

The owner chose to write it: *"W11 write, W12 write, W13 write, W14 write, W15 explaoin, W16 write,
W17 write, W18 explain, W19 write"*. 0131 T2 and 0131 §5 call this work W11.

Nothing is built. Most tasks are sittings the owner runs. They need real accounts and real
consent screens, and nobody else holds those (D5). A few related items were fixed in #1137, which
merged on 2026-09-24, and each is named where it comes up. Every fact in §1 was re-checked on
2026-09-24, the last time at `main` after #1137 merged. The run histories were read from GitHub's
API the same day.

**2026-09-24, later: the owner chose ownpace-live beside ownpace-managed (0132 D-new), and #1137
merged.** Testers use a second compose project, `ownpace-live`, at the production names, and the
OTA stack stays the nightly gate's target and the demo (0131 D3, 0132 D7). So a proof runs on
live, the way a tester will (D4, T1, T2, T12), and T7 stays on the OTA stack, beside the lane it
arms (0132 T1g). The gate is no longer switched off for the alpha, so T14's count builds through
it, and T12(c)'s trigger, 0132 T8, is superseded. The demo Nextcloud stays on the OTA stack
(0132 T5 is parked there), so open question 3 now asks where proofs on live write to. #1137's
five items are marked fixed where they occur. No run of the managed gate has happened since the
merge: the latest is still #196.

**2026-09-24, cross-plan sync after 0148 and 0149.** Later the same day the owner answered W15
and W18, which T8 (c) and *Not in this plan* called not planned. W15 is 0148, *A guide written for
the person using it*, and W18 is 0149, *Removal fails closed, and reads stay reads*; both places
now point there. The export archive card's row in §1 follows 0148 D3: the card is hidden on
managed, not tagged.

**2026-09-24, cross-plan sync after 0148's answers.** The owner keeps the *Via IMAP* card on
managed: *"dont hide IMAP, i tested that once and will do that again."* (0148 D5). The run the
owner made is not recorded, and neither is the registration it used. The next run is recorded
under T1 as the `oauth2` card's proof, and 0148 T8 (b)'s recipe is checked against it. §1's row
for the card says so.

**Before the first invitation.** This is the minimum, and it is kept small:

- T1, the record;
- T9, the organiser canary;
- T12's walk with two strangers, on `ownpace-live`;
- T14's reading of the nightly gate, before live's first bring-up from a tag;
- T11's true sentence, if a first tester brings a Microsoft 365 account.

**Before a tester who uses that source is granted** (the owner sees the source in the request's
*"What are you moving?"*):

- T2, the Microsoft 365 account;
- T3's Dropbox half;
- T4, Apple;
- T5, Google Tasks;
- T7, Soverin as a target;
- T10's move to Partial, for anyone on a Microsoft card.

*(2026-11-08, open question 1 answered (a), with one exception: of the sittings above, only T2
holds a tester back, one who names Microsoft 365 calendars. The others lift the label when they
run. T10's move is merged, #1187.)*

**After the first invitation**, during or after the alpha: everything else.

| Task | Status | Notes |
|---|---|---|
| T1 The live-proof record: where a proof is written, and what counts | ✅ **done** in #1171, merged 2026-09-25, with 0131 T2 (a); *Proven before this record* is a named deviation (Status). 📋 **Proposed** (D1) | §3. A "Live proofs" table in the feature matrix. 0131 T2's verdicts point at its rows. **Before the first invitation.** |
| T2 The Microsoft 365 account: all five faces, one pass on the owner's own account | ⏳ **Owner** (D1, D4) | §3. It starts with the calendar, because a "no" there means a rebuild (0059 T5). **Before a tester who uses it.** *(2026-11-08, open question 1: before a tester who names Microsoft 365 calendars; it is the one sitting a tester waits for, and the other four faces lift the label when recorded.)* |
| T3 Dropbox and Box | 🔨 **Dropbox recorded 2026-12-30** (0160 T2b's run; Status); Box ⏳ **Owner** (D1, D3) | §3. Dropbox on the owner's own account, **before a tester who uses it** *(2026-11-08, open question 1: it holds no tester back, and lifts the label when it runs)*. Box with the first Box tester, supervised (0140 T8), **after**. **2026-09-26:** the owner's managed migration met a Paper doc, which `files/download` refuses (0150 T1). Where the sitting's account holds one, it records what happens to it: exported, or refused by name and parked, with the rest of the tree copied (0150 T8). |
| T4 The Apple account (iCloud) | ⏳ **Owner** | §3. Part 1 of `apple-supervised-run.md`, then the separate first pass it asks for. **Before a tester who uses it.** *(2026-11-08, open question 1: it holds no tester back, and lifts the label when it runs.)* |
| T5 Google Tasks | ✅ **On the owner's word, 2026-12-31** (Status) — *was:* ⏳ **Owner** | §3. 0126 T8 as written. **Before a tester who ticks Tasks.** *(2026-11-08, open question 1: it holds no tester back, and lifts the label when it runs.)* |
| T6 A second Google account, and Drive's open live items | ⏳ **Owner**, with a tester's agreement | §3. **After.** Whole-domain delegation is 🅿️ **Parked (trigger: a Workspace the owner administers, or a tester who asks for it)**. |
| T7 Soverin as a target | ✅ **done** in #1215, merged 2026-09-27 (the runbook's corrections, (a)); ⏳ **Owner** (the sitting, and its source: open question 9) — *was:* ⏳ **Owner** | §3. 0105 T3's sitting. Its step H needs a correction first. **Before a tester who picks the Soverin card.** *(2026-11-08, open question 1: it holds no tester back, and lifts the label when it runs.)* |
| T8 Nextcloud and JMAP targets beyond our own servers | 📋 **Proposed** (the JMAP legs); ⏳ **Owner** (a hosted Nextcloud); ✅ (c) **Built 2026-09-27**, as 0149 T1 to T3 | §3. **After.** Until then, a tester's contacts and files go to CardDAV or WebDAV rather than JMAP. |
| T9 The organiser canary (0103 T3) | ✅ **(b), the gate's fixture, merged** as #1759 on 2026-10-31 (`8c0654b3`), after E2E (managed) run 41249879830 was green on its branch, and first run by the scheduled E2E (managed) of 2026-11-01 (run 41298604750, green; Status, 2026-11-01): fresh event 3, organised by the demo target's own address and dated next January, its copy and the target's address set read by the smoke, the catcher searched after the sync (the copy's proof) and after the take-back (where `Schedule-Reply: F` alone silences Nextcloud); ⏳ **Owner** ((a), the sitting) — *was:* 🔨 (b) built 2026-10-31 on branch `claude/ownpace-public-readiness-y7orc6-organiser-canary-nightly`, not merged, no E2E (managed) run having carried it; ⏳ **Owner**; the gate's fixture 📋 **Proposed** | §3. **Before the first invitation**, because nearly every tester moves a calendar. |
| T10 Shared mailboxes: Partial until one is copied | ✅ **(a), the move, done** in #1187, merged 2026-09-26 (`d7c4ebde`, `6402cd93`; decided 2026-09-25 by the owner); ⏳ **Owner** (0027 T0's consent run, after) — *was:* 🔨 **Decided 2026-09-25 (owner) and built on branch `claude/ownpace-public-readiness-y7orc6-shared-mailboxes-partial`, not merged** (the move, (a)) | §3. **Before a tester on a Microsoft card.** |
| T11 The detectors and the permission report tell a Connect-with-Microsoft tester the truth | 📋 **Proposed**; the minimum 🔨 built 2026-09-27, merged as #1246; the credential model (open question 7) parked 2026-09-27 | §3. The finding was checked again on 2026-09-24. The true sentence goes in **before the first Microsoft 365 tester**. Per-tenant credentials come **after**, with an ADR. |
| T12 The managed journey in a browser | ✅ **done** in #1215, merged 2026-09-27 (the runbook's Stage 8, (a1)); ✅ **done** in #1646, merged 2026-10-21 (the fixture cases, (b)); ⏳ **Owner** (the walk); 📋 **Proposed** (the real-API journey, (c), after) — *was:* ✅ **done** in #1215, merged 2026-09-27 (the runbook's Stage 8, (a1)); ⏳ **Owner** (the walk); 📋 **Proposed** (fixture cases, and the real-API journey) | §3. The two-stranger walk happens on `ownpace-live` **before the first invitation**. The real-API journey comes **after**, in the gate on the OTA stack; it was parked on 0132 T8, which 0132 D7 superseded. |
| T13 The O365 lane and the live-target lane | ⛔ **(a) Withdrawn 2026-11-20, by owner decision** (*"D7: yes"*; Status, 2026-11-20, last): `e2e-o365.yml` is deleted without having run a test, and the harness runs by hand only (`docs/test-tenant.md`); (b) unchanged; ✅ **(c) merged 2026-12-23** in #2495 (`19a80e59`) (Status, 2026-12-23) — *was:* ⏳ **Owner** (secrets), **for a later alpha; waived for alpha.4** by the owner on 2026-11-02 at about 22:10 UTC (*"Accept all, within alpha 4"*; Status, 2026-11-02, latest), so alpha.4 is tagged without a green run, **and for alpha.5** on 2026-11-07 (*"Ok, continue, work autonomously"*, asked whether alpha.5's tag without it is recorded as waived; Status, 2026-11-07), tagged without a run too, **and for alpha.6, alpha.7 and alpha.8** on 2026-11-12 (*"Postgres yes, MinIO yes, O365 waived."*, the reply offered with the question whether it is recorded as waived for alpha.8, and for alpha.6 and alpha.7; Status, 2026-11-14): alpha.6 and alpha.7 were tagged without a run before that answer, and alpha.8, the first tag with `@azure/msal-node` 7.2.0, is to be; and Release does not read the lane: (a)'s label is done, the owner added the label named after the machine to the self-hosted runner on 2026-11-02 at about 07:40 UTC; the lane's first run on a runner, 41418432093 on `main` (`bce0fcfd`, 09:10 to 09:11 UTC), failed at *Validate required secrets*, `O365_CLIENT_ID` and `O365_TENANT_ID` not set as repository secrets, so the suite cannot run; setting them (`docs/test-tenant.md`) and a green run are the owner's (Status, 2026-11-02); 📋 **Proposed** (code) — *was:* waived for alpha.4 and alpha.5 alone, the question for alpha.6 asked on 2026-11-07 and not answered, and no waiver recorded for alpha.7 (2026-11-09); ⏳ **Owner** (secrets): the owner could not set them on 2026-11-02, so for alpha.4 it was the secrets and a green run, or the owner's waiver of the lane (2026-11-02, later); ⏳ **Owner** (runner label, secrets): `e2e-o365.yml` asks for the label named after the machine, which the self-hosted runner does not carry, so run 41273625023 has been queued since 2026-11-01 04:34 UTC and no run has started (it was cancelled on 2026-11-02 at 02:00 UTC without a runner); the step is the owner's, (a): add that label to the runner, or drop it from `runs-on` (2026-11-01) | §3. **After.** A green run counts only when it ran the product's code against a real account. |
| T14 The nightly managed gate's readiness rule | ✅ **Read by code** in #1682, merged 2026-10-23 (`54e4c3d2`): `scripts/release-nights.mjs`, which the Release workflow runs, first read by it on `main` the same day (Release run 1: no commit qualifies yet); both nights on C, every attempt green, and the freeze, the owner's of 2026-10-23, written in §3; ✅ **The owner's waiver** (2026-10-30, for alpha.3), merged as #1741 on 2026-10-30 (`7e2fbbbe`), and **used once, for `v0.2.0-alpha.3`**: Release run 41066208430 (#16) tagged `e1b21aac` with the nights waived, its message quoting the owner (Status, 2026-10-31). Release's `waive_nights`, for a version in `WAIVER_VERSIONS` only (alpha.3) and from a person's account, the rule's refusals as notes that quote it, the commit given, the tag's message saying so, the tag job bound by what the preflight did, nothing else waived (§3); 📋 **Decided 2026-09-27**: two nights, scheduled runs only; **read 2026-09-27: 0 of 2** (the managed gate's #199 and #200 red, the appliance's last four green), and stated in `docs/testing.md` — *was:* 🔨 the waiver built as a draft on branch `claude/ownpace-public-readiness-y7orc6-release-nights-waiver` (2026-10-30); 🔨 **Read by code** on branch `claude/ownpace-public-readiness-y7orc6-release-workflow`, not merged (2026-10-23); ⏳ **Owner** (names N); 📋 **Proposed** (the rule) | §3. Worked out with 0132 T6 step 1. It is read **before the first invitation**, before live's first bring-up from a tag, and again before each later deploy to live. *(2026-11-08: the first invitation waits for `v0.2.0-alpha.7` or a later tag, the owner's; alpha.7 is planned with its two counted nights run, not waived (Status, 2026-11-08).)* |

## 1. What there is today

### What a tester can pick, and what it rests on

Both doors read one list: `SOURCE_CARDS` and `TARGET_CARDS` in
`apps/web/src/components/front-door-cards.ts` (:60-108). The wizard's types match that list
(`CreateMapping.tsx`:74-75). An account card carries several faces:

- `microsoft`: email, calendar, contact, file, task (`provider-accounts.ts`:111);
- `google`: calendar, contact, task (:84);
- `apple`: email, calendar, contact, task (:129).

The `microsoft` faces are the `graph-*` connectors (`source-face-builders.ts`:137-142).

**Sources.**

| Card | Face | Today | What it rests on |
|---|---|---|---|
| IMAP (`imap`) | mail | proven on a server we run | Driven every night against Stalwart (`scripts/connector-coverage.unit.test.ts`:71, the `imap-oauth2` type). |
| Microsoft 365 account (`microsoft`) | mail (`graph-mail`) | ✅ in the matrix for the same reader under the `graph` card; no run through this card is recorded | 0114's connection Test on the owner's account, 2026-09-06: *"Measured: Email 25 messages · Contacts 0 cards · Files 3.8 GB"* (0114:5-8). That is a measurement, not a pass. |
| ″ | calendar, contacts, files, tasks | experimental | The matrix says *"⏳ wired; a live connection Test, no migration measured"* (`docs/feature-matrix.md`:399). The owner's first Microsoft preflight never finished counting Files. That was fixed on 2026-09-22, *"not yet proven on a live tenant"* (0058:13-14). 0059 T5(a) is open (below). |
| Microsoft 365 via IMAP (`oauth2`), via Graph (`graph`) | mail | ✅ in the matrix; the run behind it is not linked | 0008 T7 is marked ✅ Done (0008:13), but its acceptance, *"documented green run linked in this Status block"* (:114), has not been met. `e2e-o365.yml` has never completed a run (below). These cards need the tester's own Entra app registration. The owner has run the *Via IMAP* card once, a run nobody recorded, and will run it again (0148 D5). |
| Google account (`google`) | calendar, contacts | proven on one account | *"run against the owner's real Google account routinely for weeks"*, and *"NOT … a SECOND account"* (matrix :10-16). The matrix says it of the product cards; the owner's live migration runs on the `google` account kind (`permissions.ts`:280-281). |
| ″ | tasks | experimental | 0126 T8 is ⏳ (0126:71). The matrix's gap row marks it ✅ and *"unmeasured against a live account"* (:408). |
| ″ (whole-domain option) | all | experimental | *"Real-endpoint proof — DWD-minted tokens against live Drive/Gmail/Calendar/Contacts"* is ⛔ (0053:10). Matrix :402. |
| Google Drive, Gmail, Google Calendar, Google Contacts | — | proven on one account | Matrix :29, :78, :181 and the Files table. Drive: owner runbook Stage 1 *"Done 2026-09-16 and 17"* (`owner-test-runbook.md`:52), and 0042 T8, *"what the first live run left open"*. An edit made in Drive reaching the copy is *"proven in tests, not yet seen on a live run"* (0042:82-83). |
| Dropbox | files | experimental | *"(a) Real-endpoint proof — ⏳ … unproven here"* (0055:11). Matrix Files table ⏳, and the open-gaps row :400. |
| Box | files | experimental | The same words in 0056:10. Matrix Files table ⏳, and the open-gaps row :401. |
| Apple account (`apple`) | mail, calendar, contacts, tasks | experimental | *"Still **not measured against a live iCloud account**"* (0115:68-69). Matrix :405. Part 1 of `docs/apple-supervised-run.md` is still open. |
| Export archive (`archive`) | — | cannot work on managed as the wizard offers it | 0131 §1. The owner first chose to hide it on managed (0148 D3), then to keep it, labelled experimental (0148 D10). A proof on managed reads the export from a folder in the migration's own Nextcloud or WebDAV files, which 0148 T9 adds to the wizard (0148 D11). |

**Targets.**

| Card | Face | Today | What it rests on |
|---|---|---|---|
| JMAP | mail | proven on a server we run | Stalwart, every night (`connector-coverage.unit.test.ts`:152). |
| JMAP | contacts, files | integration tests only | 0031 T2 *"Not yet in the nightly e2e"* (0031:9) and T3 (:10). `jmap-contact-target.integration.test.ts` and `jmap-file-target.integration.test.ts` exist. The only e2e fixture that uses `jmap` maps mail (`selfhost-restart-resume.mapping.json`). Calendars are not offered to JMAP (`target-domains.ts`:47). |
| IMAP | mail | proven on a server we run | `imap-dav` is driven against Stalwart on every pull request (`connector-coverage.unit.test.ts`:156-161). |
| CalDAV, CardDAV, WebDAV | — | proven on a server we run | Nextcloud, every night (:153-155). |
| Nextcloud (`nextcloud`) | calendar, contacts, files, tasks | proven on a server we run | The managed gate syncs demo tenant B's mapping, whose target is a `nextcloud` connection carrying calendars, contacts, files and tasks (`apps/api/src/scripts/seed-managed.ts`:151-161), into the demo Nextcloud, and verifies all four (`smoke-managed.sh`:2081, :2107). The smoke's *Nextcloud door* block writes nothing to Nextcloud: a probe, and a paused draft mapping with sentinel Dropbox credentials that it takes back (:4516-4636). 0103's run of 2026-09-22 was the owner's live Google → Nextcloud migration. A Nextcloud somebody else runs has not been a target. |
| Soverin (`soverin`) | mail, calendar, contacts, tasks | experimental as a target | 0105 T1 is *"door prepped"* and T3 is *"runbook ready … the sitting itself waits for the owner"* (0105:9, :11). That Status is dated 2026-08-26. The review found a live Soverin run only as a *source*. |

"Proven on a server we run" is weaker than it sounds. A tester's own Nextcloud, or a hosted JMAP
service (the matrix names La Suite and mosa.cloud, :32), meets the same writers on a server
configured by someone else.

Two lines of the matrix contradict its legend. The legend says ⏳ means *"built, awaiting first
contact with reality"* (:19-20). The gap rows for Microsoft To Do and Google Tasks carry ✅ beside
*"unmeasured against a live tenant"* and *"unmeasured against a live account"* (:407, :408). The
open-gaps table lists Dropbox and Box as *"⏳ built, unproven"* (:400, :401) since #1137, merged
2026-09-24.

0131 T2's table holds source kinds and their faces only. No tag marks an unproven target such as
Soverin; 0131 open question 5 asks whether one should. Until it is answered, the owner's grant is
the only gate in front of a target card (D3).

### Three things that look like evidence and are not

**1. `e2e-o365.yml` has never completed a run, and a green run would not prove the product.**

- GitHub records two runs, both dispatched on 2026-09-06 and both `cancelled`. The review found
  that the second waited 24 hours without a runner. The job asks for
  `runs-on: [self-hosted, linux, arm64]` and the label named after the machine (:85), while the three other nightly jobs on the
  machine ask for `[self-hosted, linux, arm64]` (`e2e.yml`:149, `e2e-managed.yml`:120,
  `e2e-live-target.yml`:64). #1137 left the label to the owner, because the job reads a real
  tenant and the pin may be intended. *(2026-11-02: four runs now. The third, for #1767, was
  cancelled without a runner; the owner then added the label, and the fourth, the first on a
  runner, failed at its secrets check: Status, 2026-11-02.)*
- The soak switch set `SOAKE_TEST_24H`, while the suite reads `SOAK_TEST_24H`
  (`o365-scenario.e2e.test.ts`:155). Fixed in #1137, merged 2026-09-24: `:81` now sets
  `SOAK_TEST_24H`.
- The workflow refuses to run without `O365_CLIENT_ID` and `O365_TENANT_ID` (:87-92). The suite
  underneath it still skips without them (`o365-scenario.e2e.test.ts`:21).

This plan found one more thing. `test/e2e/o365-scenario.ts` imports nothing from the product. Its
imports are `node:crypto` and `@azure/msal-node` (:14-15). It reads Graph through a client of its
own (`class O365GraphClient`, :385), over `/me/…` URLs with its own `$select` (:467). It never calls
`graph-calendar-source.ts`, which fetches each event from `…/events/{id}/$value` with
`Prefer: outlook.body-content-type="icalendar"` (:334, :340). Whether Graph serves that is exactly
what 0059 T5(a) leaves open: *"if it does not, the calendar source has no iCal to parse and the ⏳
becomes a rebuild"* (0059:11).

There is a further consequence, reasoned from Graph's documented behaviour and not run here. Graph
serves `/me` only to a delegated token, so with only the application secret set, the scenario's
reads would fail.

**2. The live-target lane is green because it stands down.**

- GitHub shows 28 runs, all `success`, the latest (#28) on 2026-09-23.
- Unconfigured, the lane *"STANDS DOWN loudly-but-green"* (`e2e-live-target.yml`:12-15). The
  review read the latest log, which showed zero `LIVE_*` lines and a stand-down. This plan read only
  the run list.
- The lane is armed by step H of 0105 T3's sitting (`docs/soverin-supervised-run.md`), which has
  not happened.

Step H, as written, arms the lane in *mint mode*: `LIVE_TARGET_JWT_SECRET=<the stack's own
JWT_SECRET>`. That cannot sign in to the OTA stack:

- `selectAuthMode` returns `managed` whenever `JWT_ISSUER` is set (`apps/api/src/middleware/auth.ts`:820-824);
- the smoke says of that case: *"ON A PROVISIONED STACK THE API WILL NOT ACCEPT WHAT THIS MINTS"*
  (`smoke-managed.sh`:236).

On that stack, the lane needs its other mode, `LIVE_TARGET_API_TOKEN`, which the workflow header
describes as *"a long-lived token from a real issuer"*. Step H names that mode in one sentence
(*"On a stack that verifies only against a real issuer, set `LIVE_TARGET_API_TOKEN=<a long-lived
token>` instead"*), but its block and its explanation are written for mint mode, and it does not
say whose token that is or how it is made. Under 0132 D7 the lane stays with the OTA stack: it
reads that stack's persisted `.env` (0132 T1g), and step H points `LIVE_TARGET_API_URL` at
`http://localhost:3001`, the OTA stack's API while live takes ports of its own (0132 T1b).

**3. The coverage table cannot speak for most of what a tester picks.**

- `connector-coverage.unit.test.ts` marks `microsoft`, `google`, `gmail` and the other three Google
  product types, `dropbox` and `box` as `uncoverable` (:99-123), and the five `graph-*` types as `owed`
  (:83-98).
- Its lists come from what `config.ts` accepts (:57-65). The managed connection kinds `apple`,
  `soverin` and `nextcloud` are not config types (`config.ts` has a `google` and a `microsoft`
  branch, and none for these three), so no verdict speaks for them at all.
- Its one `jmap` target verdict reads *"the mail target every nightly writes into"* (:152) and
  stands for the whole type.

### The detectors read the stack's credentials, and look for the wrong kind

Checked on 2026-09-24:

- Drift detection finds a tenant's Microsoft source with `kind = 'o365'`
  (`managed-drift-detect.ts`:104-106). It then asks `directoryAvailability(process.env,
  graphTenantId)` (:117) and mints the token with the stack's client for the customer's tenant
  (:121-127). The permission report does the same lookup and the same call (`permissions.ts`:259-265).
  Group discovery visits every source, and branches on the kind in code rather than in SQL
  (`managed-group-discovery.ts`:73-85, :104).
- `directoryAvailability` reads only `OAUTH2_CLIENT_ID`, `OAUTH2_CLIENT_SECRET` and
  `OAUTH2_REFRESH_TOKEN` (`directory-availability.ts`:23-27). There is one set for the whole stack
  (`managed.env.example`:59-62), uploaded to the tasks by `set-task-env.sh` (:185-188).
- Only the `oauth2` and `graph` cards are stored as `o365` (`credential-fields.ts`:641-644). A
  Connect-with-Microsoft connection is stored as `microsoft`, so for that tester `graphTenantId` is
  undefined. The answer is then *"this tenant has no Microsoft 365 source connection, and only
  Graph can enumerate a directory"* (`directory-availability.ts`:44-53). Group discovery gives
  every non-`o365` source IMAP's answer (`managed-group-discovery.ts`:104): *"IMAP has no directory
  …"* (`imap-groups.ts`:30-40).
- Who reads these sentences:
  - The two jobs write their blind spots to the worker log (`run-new-mailbox-detection.ts`:99-103,
    `run-group-discovery.ts`:119), so the operator reads the wrong reason.
  - The permission report is read by the tester. The Finish step's `PermissionsHandover` fetches
    `/permissions/report` (`operating-service.ts`:219-223), and the report's calendar section
    carries the sentence (`permissions.ts`:322-350).
- The true answer for a `microsoft` connection would be different anyway. Its grant is delegated:
  `Mail.Read` and the other read scopes over the signed-in person's own data
  (`microsoft-scopes.ts`:52-58). No stack credential
  lets it read a directory. The matrix says as much: *"another user's store still needs
  `oauth2`/`graph` with application permissions"* (:399).
- For a tester on the `oauth2` or `graph` cards with their own registration and secret, the three
  consumers ignore that stored credential and use the stack's. 0026 row 14 says the managed edition
  reads *"from the per-connection encrypted credential store … nothing global to verify"*. That is
  true of the migration. It is not true of these three.

Since #1137, merged 2026-09-24, `managed.yml` passes `GRAPH_FILES_READ_CONSENTED` to the API
(:868), which the report reads. It does not change anything above.

### Shared mailboxes are promised to a card that cannot read them

`scope-manifest.ts`:207-213 lists *"Shared mailboxes — Copied like any other mailbox, with the same
checks."* under `migrates` (:164). It applies to the `microsoft` scope family (:209), and the
`microsoft` card belongs to that family (:40). The folded text adds *"Needs application permissions
on the source"*. The `microsoft` card's grant has no application permissions (above).

So a Connect-with-Microsoft tester's confirm page promises something that card cannot do. And
nobody has copied a real shared mailbox with any card:

- 0027 T0: *"the live proof is the only thing left, and it waits on the owner running the consent
  steps"* (0027:7, Status 2026-08-04);
- 0028 T2 and T3 wait on the same step, and so does 0029 T1.

The acceptance is a live read *"against the tenant the deployment's own `OAUTH2_*` credentials point
at"*, on Tenant A, whose only Global Administrator is the owner (`docs/test-tenant.md`:16-18,
:74-80).

### The organiser canary is open

0103's Status (2026-09-22, :5-13) records the first live update: an attendee was added, the copy
changed, and the catcher heard nothing. It also says: *"**T3's canary, an event the owner
organises, stays open**"*. The gate's canary event has a third-party organiser (0103:20).

### Nothing drives the managed journey in a browser against a real API

- `test/ui/managed-ui.ui.test.ts` says: *"Pixel diffs, wizard flows and money paths are out of
  scope"* (:23-24), and *"No API, no database, no Docker"* (:26). It covers booting and styling,
  the same-origin check, the migrations list, the build stamp, Report a problem, both languages, and
  the operator's screens. The appliance has a real-stack browser test
  (`test/e2e/selfhost-ui.e2e.test.ts`).
- The managed smoke signs in for real (`smoke-managed.sh`:371, :927), and files and grants an
  access request (:3396-3419). It creates its identity-provider users already verified (:427), and
  it drives no browser.
- Grant links are Google only (`grant.ts`:267-274, `/:link/google/authorize`).
  `gate-coverage.unit.test.ts`:89-95 exempts `/api/grant` and gives the reason.
- The API only prepares a cutover (`run-rollback.ts`:27-29). Whether the §20 completeness gate
  passes over real volumes is owner runbook Stage 7 (:327-333), and no outcome is recorded there.

### The nightly managed gate has not been green on schedule since 2026-09-20

This was read from GitHub on 2026-09-24:

| Run | Date | Trigger | Result |
|---|---|---|---|
| #191 | 2026-09-20 | scheduled | success (the last scheduled one) |
| #193 | 2026-09-21 | scheduled | failure |
| #194 | 2026-09-22 | scheduled | failure |
| #195 | 2026-09-23 | scheduled | failure |
| #196 | 2026-09-23, 11:07 UTC | dispatched | success |

The review gives the causes:

- #193 and #194: the tasks run Node 21, whose `node:zlib` has no `crc32`. 65c0926 stopped
  depending on it; the tasks still run Node 21, because `trigger.config.ts` names no runtime
  (0146 T6 carries that);
- #195: the API restarted in the middle of the run (0132 §1).

The cron is 03:30 UTC (`e2e-managed.yml`:86). GitHub started the three scheduled runs between 08:41
and 09:10 UTC.

#1137, merged 2026-09-24, moved the managed gate and the lane to Node 24 (`e2e-managed.yml`:127,
`e2e-live-target.yml`:71). Its description asks for one dispatched run of the gate after the
merge; none had run when this was checked. Under 0132 D7 the gate keeps running nightly on the OTA
stack through the alpha, and live is deployed by hand from a tag whose commit the gate ran green
(0132 T1g, T6 step 1). T14 says how many green runs that takes.

## 2. The owner's decisions (2026-09-24)

Each decision gives the question in plain words, then the answer as given, typos included.

**D1 — the label.** *For sources nobody has run against a real account: prove them first, hide
them, or label them experimental?* — *"Label"*. So no source waits for its proof to be offered. The
proof is what takes the label away (T1).

**D2 — how big the alpha is, and for how long.** *Is the test free or paid, for how many people, for
how long, and in which language?* — *"Free and invite only. 10 to 20 people max. Dutch."* On the
test's posture: *"Free. A few weeks. No obligations both sides."* So at most 20 testers, over a few
weeks, each naming what they want to move. A proof matters for the sources those testers name, and
not for all of them at once.

**D3 — the owner lets each tester in, and supports them.** On roles: *"I am the gate for letting
people in the test."* On a separate tester stack: *"Yes, but its a controlled rest. I Let people in
and support them. Max 10/20 people"* ("rest" is read as "test", as 0131 reads it). So the owner can
hold a request until its source is proven. For a source only a tester can bring, such as Box, the
owner can sit beside that tester's first run.

**D4 — where the proofs run.** *Where do testers run, and under which host names?* — *"This
machine, ci states. The OTA address. It's all controlled by me and invite only."* ("ci states" is
read as "CI stays".) Later the same day the owner put testers on a second stack on the same
machine, `ownpace-live`, at the production names, and kept the OTA stack as the nightly gate's
target and the demo (0132 D7, where the owner's words are quoted; 0131 D3). So a proof runs
through the managed wizard the way a tester will: on `ownpace-live` (0131 §5). A sitting that
needs the OTA stack's demo or its lane, as T7 does, runs there, and the record says which stack.
CI's lanes stay with the OTA stack, on the same machine (0132 T1g).

**D5 — who can run a live proof.** *If the current stack is reused, its demo secrets must be
rotated* — *"Who would need/het credentials? I aupporrthe test. No one will be added to NetBird
network. Devs need to setup own private test/dev environments. GitHub PRs and git is the bridge."*
("het" is read as "get", and "aupporrthe" as "support the".) So only the owner holds the real
accounts, the stack and the consents. A contributor can build a harness in their own environment
and send it as a pull request, and the owner runs it. That is why most tasks below are the owner's.

## 3. What each task does

### T1 — the live-proof record (proposed; before the first invitation)

**What counts as a live proof.** All of the following:

1. **The product's own path.** The managed wizard on `ownpace-live`, or on the OTA stack where a
   sitting needs it (D4), or the appliance with a mapping file. The run uses the product's own
   connector for that kind and face. A harness with a client of
   its own does not count (§1, the O365 scenario).
2. **A real account at the provider**, with data a person made. A fixture does not count. A server
   we run counts only as "proven on a server we run", and the record says so.
3. **A completed pass.** It ends `completed`, not paused, failed or stopped.
4. **Counts for each face:** what the preflight found, what was copied, and what was skipped or
   refused, with the reason.
5. **A verification.** For that face, Verify says PASS. Where Verify does not cover the face, the
   owner compares the counts with the provider's own screen and writes down both numbers.
6. **A second pass that creates nothing.**
7. **Silence.** For calendars and tasks with attendees, the catcher or catch-all stayed silent
   (T9's rule).

These do not count: a connection Test, a preflight on its own, a gate that stood down, and a run
of a harness that imports none of the product's connectors.

**Where it is written.**

- **A new section in `docs/feature-matrix.md`, "Live proofs".** One row per proof:
  - date;
  - kind and face;
  - edition, stack, and the deployed tag or commit (live runs tags, 0146);
  - account class: the owner's own, a second account, or a tester's (supervised, with their
    agreement);
  - target kind;
  - counts: found / copied / skipped / created on the second pass;
  - the verification;
  - the workplan whose Status holds the detail.

  A row holds no address, no name and no tenant id: counts and classes only.
- **The source's workplan Status:** a dated paragraph with the same numbers, and anything the run
  found.
- **0131 T2's table.** The verdict flips to proven in the same pull request, and its "where" names
  the matrix row. The matrix's ⏳ for that face becomes ✅, with "one account" or "two accounts".

A face whose connector is rebuilt goes back to experimental in the pull request that rebuilds it.
T2's calendar is the likely case.

**Guard.** `scripts/a-proof-that-was-written-down.unit.test.ts`:

- every Live proofs row has every field, numeric counts, a second pass of 0, and a verification;
- no row in the open-gaps table carries ✅ beside "unmeasured" or "unproven";
- once 0131 T2's table exists, every proven verdict names a Live proofs row with the same kind and
  face, and no experimental verdict has one.

It fails today: the section does not exist, and the open-gaps rows at :407 and :408 break the
second rule. Fixing those two rows means marking them ⏳, as the legend asks. That goes in the same
pull request.

### T2 — the Microsoft 365 account, all five faces (owner; before a tester who uses it)

**The sitting.** It runs on `ownpace-live` (D4), once Microsoft knows live's callback (0140 T11).
The owner uses *Connect with Microsoft* with their own
account, the one 0114's Test measured, and ticks all five faces. Calendars, contacts, files and
tasks go to a Nextcloud the owner holds, and mail goes to a mail target the owner controls. Live
has no demo servers, so open question 3 asks which. The faces go in this order:

1. **Calendar first, on its own.** Preflight, then one pass over calendars only. If events arrive
   without bodies, or the pass cannot parse them, 0059 T5(a) is answered "no". The face is then
   hidden until it is rebuilt, and the rebuild is its own plan. A tag that says "not yet run" must
   not stand in front of a face known to be broken. Check a recurring event, an all-day event and
   one with attendees (T9's silence). Check also a repeating series in which single occurrences
   were changed in Outlook: one moved to another time, one retitled, one cancelled (the owner,
   2026-09-27). The moved one must arrive at its new time, the retitled one under its new title,
   and the cancelled one not at all. A copy that took only the series' rule would show all three
   as they were, and a tester would notice only by missing a meeting.
2. **Contacts.** Cards from the default folder, which 0114 moved to `/me/contacts`, and photos,
   which have been read since 2026-09-23 (matrix :181).
3. **Files.** The preflight finishes counting (0058 T7/T8). Nested paths arrive nested; 0058 T6(b)
   says *"the first live run settles it"*. Include one name with a space and one with an accent.
4. **Tasks.** A To Do list with a checklist and a repeating task. What To Do drops is 0126 T7's to
   report.
5. **Mail**, through this card.

Each face is recorded by T1's rule. The counts are compared with what Outlook shows.

**With 0140.** 0140 T6 runs one foreign organisation and one personal account through the
registration live uses (0140 T11), and it records the consent side. If its pass completes, it is also a
second-account proof for these faces.

**When.** Before a tester who picks the Microsoft 365 account card is granted. This is the proof
0131 open question 3 singles out. *(2026-11-08, open question 1 answered: before a tester who
names Microsoft 365 calendars is granted. A tester who names only its other faces is granted on
the label, and those faces lift it when they are recorded.)*

No code, so there is no guard.

### T3 — Dropbox and Box (owner)

**Dropbox, before a tester who uses it.** Live needs a real Dropbox app first. 0140 T7(a) asks
whether one exists: the OTA stack's `DROPBOX_OAUTH_CLIENT_ID` may be the gate's placeholder, and
live's starts empty. If there is none, the owner decides whether to register one for live (0140
T7(a) and its open questions 5 and 8). The sitting, on live:

- the owner's own Dropbox account, holding a tree with nested folders;
- the target is a Nextcloud the owner holds (open question 3);
- after the first pass, rename one file and delete another. The deletion arrives in the Deletions
  queue as `trashed`-class evidence (matrix, Files).

Once 0140 T7(b) narrows the consent to read scopes, the first consent is also recorded there. This
proof does not cover Dropbox Business team folders, which 0055 T3(c) left untouched. 0144 T2's
known-limitations page says so. *(2026-12-24: built, and it says so after the Alpha too, because it
stays true.)*

**Box, after.** Box needs a Box Platform app approved in a Box enterprise (0140 T8).

- If the owner has such an account, the sitting has the same shape. The bin read lets a Box
  deletion be applied, not only reported (matrix, Files). Box Notes arrive as their JSON bytes
  (0056 T3(d)).
- If not, the first Box tester's run is the proof. The owner supervises it, as 0140 T8 already
  says, with the tester's agreement, and records counts only (open question 2).

No code, so there is no guard.

### T4 — the Apple account (owner; before a tester who uses it)

The sitting has two parts:

1. **Part 1 of `docs/apple-supervised-run.md`** (1a to 1e): the app-specific password, the
   deliberate first failure, the dash question, the username question, and what Test says.
2. **The first pass.** Part 1 stops at Test on purpose: *"a first real run against a personal Apple
   account is a separate, deliberate sitting with a scratch target"* (1f). That run is the proof,
   on live, into scratch targets as 1f asks: calendars, contacts and Reminders to a scratch
   Nextcloud account, and mail to a scratch mailbox.

Check the two hosts and the home set on the partitioned host (matrix :120-123), and Reminders
arriving as `VTODO`. Record in 0115 and in the matrix row at :405. The guide says the owner has an
Apple account with real data in it.

No code, so there is no guard.

### T5 — Google Tasks (owner; before a tester who ticks Tasks)

0126 T8 as written: reconnect with Tasks ticked, and add Tasks to the migration. Its checks
(0126:71) include:

- the preflight counts completed tasks too;
- subtasks arrive nested;
- a second pass creates nothing;
- an edit in Google reaches Nextcloud;
- Mailpit stays silent.

The same sitting answers 0126 T6's last question: what Nextcloud does with an MKCALENDAR that
carries no component set. 0126 T7, which says what does not carry, is built after, as 0126 says.

No code, so there is no guard.

### T6 — a second Google account, and Drive's open live items (owner; after)

- **A second account.** The first Google tester's pass counts, with their agreement, as "a
  tester's, supervised", counts only. It moves the matrix row at :394 from one account to two. A
  grant link opened by an account other than the owner's is part of T12's walk.
- **Drive, on the owner's own account:**
  - an edit made in Drive reaches the copy on a live run (0042:82-83);
  - a renamed Google document pairs by its Drive id (0042 T10 (a)).
- **Question zero** (`owner-test-runbook.md`:302-309): does Google's CalDAV accept
  `calendar.readonly`? 0144 open question 6 hands its record to this plan. The answer, either way,
  is written in the Live proofs table and in 0045's Status. If the answer is yes, the code narrows
  the scope in its own plan, and 0144 names one product fewer.
- **Whole-domain delegation** stays labelled (0131 T2). It is 🅿️ **Parked (trigger: a Workspace
  the owner administers, or a tester who asks for it)**. It grants access to a whole domain, and the
  first run of it should not be on a stranger's organisation (review).

None of this is a label. The Google product cards are proven on one account.

No code, so there is no guard.

### T7 — Soverin as a target (owner; before a tester who picks the Soverin card)

0105 T3's sitting, `docs/soverin-supervised-run.md` steps A to H. Before it, two things change
and one is settled:

- **Step H's sign-in (a change).** Mint mode cannot sign in to the OTA stack (§1). Step H is
  rewritten for `LIVE_TARGET_API_TOKEN`, which today it names in one sentence only. The rewrite
  says whose token it is, how it is minted, and how long it lives, and it goes into the runbook
  before the sitting.
- **The stack (settled).** The runbook seeds the OTA stack's demo Nextcloud as the source (its *Before the
  sitting*: *"it plays the SOURCE, because we may seed only what we host"*), and step H arms the
  lane in that stack's `.env`. Under 0132 D7 both stay: 0132 T5 is parked for the OTA stack,
  which remains the demo, and the lane stays there (0132 T1g). So this sitting runs on the OTA
  stack, not on live, and its row in T1's table says so.
- **T9's event (a change).** Step B gains one event whose organiser is the Soverin account's own address, so
  the sitting also answers the canary on a target we do not run. Step B's event 1 has a third-party
  organiser (`owner@example-source.invalid`).

The sitting also arms the lane (T13). Record in 0105 and in the matrix's Live proofs.

No code, so there is no guard. The runbook edit is documentation.

### T8 — Nextcloud and JMAP targets beyond our own servers (after)

**(a) JMAP contacts and files in the nightly (proposed).**

- The appliance nightly (`e2e.yml`, Stalwart) gets a leg that maps contacts and files to `jmap`.
  Nothing in 0132 stops that nightly during the alpha.
- The coverage table's `jmap` verdict is split into one verdict per domain.
- **Guard:** a rule in `scripts/connector-coverage.unit.test.ts`. A target verdict names each domain
  it covers, and every domain it calls driven is mapped to that target in an e2e fixture. It fails
  today: the one `jmap` verdict covers the type, and the only e2e fixture that uses `jmap` maps
  mail.

Until this lands, a tester who wants JMAP for contacts or files is pointed at CardDAV or WebDAV
(`target-domains.ts`:47-51).

**(b) A Nextcloud we do not run (owner).** Either the first tester whose target is a hosted
Nextcloud, supervised, with counts only; or the live-target lane armed at a hosted Nextcloud.

**(c) Removal on targets we do not run** (DAV 412 on create, `If-Match` on delete) is W18, now
0149: its T1 to T3, in its alpha minimum. **Built 2026-09-27:** 0149's T1 and T2 merged in #1209,
its T3 in #1210 (0131 §6, group M1).

- A 412 on create is an adoption in all three DAV writers, and a lookup that fails throws instead
  of reading as an absence.
- The DAV DELETE and the rewrite PUT carry `If-Match` with the recorded version, so the target's
  own server refuses to remove or rewrite a copy edited since. That holds on any server that
  honours `If-Match`, ours or not.
- With no recorded version, or a weak one, nothing is removed (`version_unknown`). JMAP contacts
  and files refuse a removal without a version too.

**Not yet seen:** whether a target records a strong version for what we write (0149 D4). The
appliance nightly's three apply legs show it for our own Nextcloud and Stalwart on their first
scheduled run after #1210. For a Nextcloud we do not run, the rows (b)'s first run writes show it.
Until then, a missing or weak version there means nothing is removed: the removal fails closed.

### T9 — the organiser canary (owner, before the first invitation; the gate's fixture built, not merged)

**Why it matters.** A person moving their own domain keeps their address. On the target, the event's
organiser is then the target account's own address. RFC 6638's implicit scheduling acts for the
organiser, so a server that ignored `SCHEDULE-AGENT=CLIENT` would mail every attendee: the most
visible failure a tester could meet. What has been proven so far:

- the writer neutralises at write (0103 T1, ADR-0043);
- T2's gate proved silence for a third-party organiser;
- the update of 2026-09-22 was silent, but its organiser was not confirmed.

**(a) The sitting (owner).**

1. Set up a Nextcloud target the owner holds (open question 3). Where the owner runs it, point its
   SMTP at a catcher, as 0103 T2 arms the demo one; at a provider, the catch-all is the only ear.
2. Set the Nextcloud user's email to the source account's address.
3. In Google, create an event the owner organises, with one attendee at a tag address on the
   `ownpace.eu` catch-all. The address must be deliverable, as `soverin-supervised-run.md` step B
   says.
4. Migrate it. Then add a second attendee in Google. Then delete the event in Google and apply the
   deletion.

**Checks.** The copy carries `SCHEDULE-AGENT=CLIENT`, as T2's gate asserts. The catcher and the
catch-all stay silent after the create, the update and the delete. Record in 0103 T3. T7's sitting
repeats this for a target we do not run.

**(b) The gate re-proves it (proposed, after).** The managed smoke's fixture gains an event whose
organiser is the demo target user's own address, so the nightly proves it every night on the OTA
stack. The demo target user's Nextcloud email is set to that address, or the server has nothing to
match and the case proves nothing. The source's seeding account must not carry it, or the seed
itself would schedule (`seed-demo-dav-content.sh`:470-478). **Guard:** a rule in
`scripts/the-mail-nobody-should-get.unit.test.ts`: the smoke seeds an event whose `ORGANIZER` is the
target account's own address. It fails today, because T2's fixture has only a third-party
organiser (0103:20; `seed-demo-dav-content.sh`:483).

**(b), as built (2026-10-31, on branch
`claude/ownpace-public-readiness-y7orc6-organiser-canary-nightly`; merged as #1759 on 2026-10-31, `8c0654b3`).**

- **The address.** `setup-managed-demo.sh` gives `tenant-b-target` the email
  `tenant-b-target@demo.openmigrate.test` (`occ user:setting … settings email`), at every bring-up
  the nightly runs. The source account gets none.
- **The event.** `seed-demo-dav-content.sh --fresh` seeds event 3 when it is given an organising
  account (`SEED_DAV_ORGANISER_USER`/`_PASSWORD`; the smoke names `tenant-b-target`). Before its
  first write it reads that account's address from the server, in the property Sabre matches an
  `ORGANIZER` against (`calendar-user-address-set`). It refuses when there is none, and when the
  source carries the same address. Event 3 carries no `SCHEDULE-AGENT` and has the same
  tag-addressed attendee as event 1, so the catcher's searches cover both. `--remove` takes it
  back on both accounts, and `CANARY_RE` spares it from the apply half, as it spares event 1.
- **One condition this section did not name: the date.** Nextcloud sends no invitation for an
  event whose last occurrence is past (`IMipPlugin::schedule` at v35.0.2: *"don't send out mails
  for events that already took place"*). Events 1 and 2 are dated January 2026, so an event 3 dated
  like them would be silent by inability too. It is dated 6 January of the year after the run.
- **The check.** The smoke reads event 3's copy off the target and unfolds it. The organiser line
  and every attendee line must carry `SCHEDULE-AGENT=CLIENT`, and the attendee must be this run's
  canary. Then it asks the target's server for its `calendar-user-address-set`, and the copy's
  organiser must be in it. Any of these failing fails the run, before the catcher is searched.
- **What the catcher's two searches prove for event 3.** The one after the sync proves the copy:
  the sync's PUT, on a server that is the organiser's, invited nobody. The one after the take-back
  does not test the copy. The take-back's DELETE carries `Schedule-Reply: F`, and Sabre's
  `beforeUnbind` (sabre/dav 4.7.0, which Nextcloud v35.0.2's own `beforeUnbind` calls) returns on
  that header before it builds a CANCEL, so the silence there is the header's (0103 T5: either
  guard alone silences an honouring server).
- **Guard.** `scripts/the-mail-nobody-should-get.unit.test.ts` has four new text rules:
  - the smoke names the target as organiser, and the seeder reads the server's address set;
  - the bring-up gives the target an address, and the source none;
  - the smoke's check of the copy;
  - `CANARY_RE` spares event 3, and not event 2.

  It also runs the seeder five times against a stub server: event 3's bytes and date, the two
  refusals, and a PROPFIND that fails for the source and for the target, which must refuse with
  "could not read" and never read as an account with no address; each refusal writes nothing
  (the last two added after review, 2026-10-31). And it runs the smoke's check block ten times: folded lines,
  capitals, an unmatched organiser, an unreadable set, a missing copy and the rest.
  `seed-demo-dav-content.unit.test.ts` counts event 3 among what `--remove` deletes. Each piece was
  removed once, and a test went red each time.
- **Not yet seen on a real stack.** No E2E (managed) run has carried it; the first one is its
  proof. An update (step 4's second attendee) is not in the gate: it stays the sitting's, (a).

### T10 — shared mailboxes: Partial until one is copied

**(a) The move (proposed; before a tester on a Microsoft card).** "Shared mailboxes" moves from
`migrates` to `partial`. Its one line (`scope-manifest.ts`:81 asks for one) says: *"Needs your own
app registration with application permissions; not yet copied from a real shared mailbox."* The
folded text says that the *Microsoft 365 account* button reads the signed-in person's own mailbox
only.

**Guard.** `packages/shared/src/a-shared-mailbox-promise-with-its-proof.unit.test.ts`: "Shared
mailboxes" may sit under `migrates` only when T1's Live proofs table has a shared-mailbox row. It
fails today.

**(b) The consent run (owner, after).** 0027 T0's consent runbook and `check-access` on Tenant A,
then one Pattern S copy of a real shared mailbox through the `graph` card, recorded by T1's rule.
The row then moves back. This also gives 0028 T2/T3 and 0029 T1 their live reads.

Their acceptance needs a stack whose `OAUTH2_*` point at Tenant A. On the managed edition that is
T11's open question, so the appliance, whose single-tenant `OAUTH2_*` model fits, is the natural
place for the run. `ownpace-live` keeps `OAUTH2_*` empty (T11).

### T11 — the detectors and the permission report tell a Connect-with-Microsoft tester the truth

**Why not just switch them off.** Switching off is not the smaller change:

- both jobs are scheduled in code (`cron: '0 7 * * *'` in `managed-drift-detect.ts`:71,
  `'30 6 * * *'` in `managed-group-discovery.ts`:66), and no setting stops them;
- the report is part of the Finish step.

**The minimum (proposed; before the first Microsoft 365 tester).**

- `directoryAvailability` takes the source's kind. For `microsoft` it has a reason of its own. The
  account's grant is delegated and reads the signed-in person's own data. The directory, other
  people's mailboxes and calendar sharing need an administrator's registration with application
  permissions. Note them by hand before cutover.
- Drift detection and the report find the Microsoft source by every Microsoft kind, not by
  `kind = 'o365'` alone: `o365`, plus what `connectionKindsWithFace('email', 'graph-mail')`
  returns, the way `permissions.ts` already asks for Drive (:286-294, after the defect its comment
  describes). The helper alone is not enough: `o365` is in neither of the tables it reads, so
  today it answers `microsoft` only (`source-face-builders.ts`:239-245).
- Group discovery's branch (`managed-group-discovery.ts`:104) gives a `microsoft` source that
  reason, not IMAP's.
- On `ownpace-live`, `OAUTH2_*` stays empty. That check belongs with 0132 T0's step 5. For an `o365`
  source, the report's sentence (*"… is not set, so no application …"*) is written for an operator.
  The tester's version says that this deployment does not yet read the directory with the
  customer's own registration.

**Guards.** Each fails today:

- `apps/api/src/routes/a-report-that-knows-the-microsoft-account.unit.test.ts`: a tenant whose only
  source is `microsoft` gets a calendar section that does not say *"has no Microsoft 365 source
  connection"*, and that names the delegated grant.
- `apps/worker/src/jobs/a-detector-that-knows-the-microsoft-account.unit.test.ts`: drift detection
  and group discovery give a `microsoft` source the delegated reason, and neither IMAP's nor "no
  Microsoft 365 source".
- `scripts/a-microsoft-source-found-by-its-faces.unit.test.ts`: no SQL in `apps/` finds a tenant's
  Microsoft source by `kind = 'o365'` alone, and no job branches on `kind !== 'o365'` alone. It
  fails today on three files: two queries (`managed-drift-detect.ts`:106, `permissions.ts`:261) and
  one branch (`managed-group-discovery.ts`:104).

**After (proposed; a decision first).** Per-tenant credentials, with two possible models:

- an `o365` connection that holds a client secret and no refresh token is read with that
  connection's stored credential, decrypted as the migration decrypts it, and not with the stack's;
- or the deployment's multi-tenant app, with an administrator's consent in each tenant. That is
  0140 T4's ADR.

Open question 7 asks which. Either way it needs an ADR, because 0026 row 14's sentence has to
become true.

### T12 — the managed journey in a browser

**(a) The walk with two strangers (owner; before the first invitation).** A new stage in
`docs/owner-test-runbook.md`, *"Stage 8 — two strangers"*, with an expected outcome for each step.
It is walked on `ownpace-live` after 0133 T4 (the mail half, walked there too) and with 0131 T1
and T2 in place. The two accounts are fresh, and neither is on the owner's domains. A uses a Dutch
browser and B an English one. It follows on from 0133 T4's step 4 (joined as owner):

1. The dashboard is in the browser's language, and the page's `lang` follows the switch (fixed in
   #1137, merged 2026-09-24). The alpha note shows (0131 T1).
2. **A** adds a Google account. It is a test user first (0140 T0). **B** adds a personal Microsoft
   account. That is also 0140 T6's personal-account consent, and 0140 T6 records what happens.
3. The wizard reaches its confirm step. Experimental cards and faces carry the tag (0131 T2). The
   scope manifest shows what applies to that source, and nothing about shared mailboxes under
   Migrates (T10).
4. Start. The progress strip moves, and the first pass completes into a target account the owner
   provides for the walk.
5. Issue a view link, and open it signed out in a private window. It shows progress and nothing
   else.
6. On A's migration page, a grant link is issued for a Google source that names A's Google
   account (`docs/grant-links.md`, *Issuing one*).
   - Opened while signed in to Google with any other account, it is refused, and nothing is
     stored (`grant.ts`:29-34).
   - Opened as A, it is accepted.
   - Opened again, it cannot be used a second time.
7. *Report a problem* reaches the owner (0130): by mail to `support@ownpace.eu` on live, which
   has no Zammad (0130 T5), with its screenshot and the report reference the page gave, and a
   Reply from Proton's client reaches the tester (0131, the row for 0130); as a ticket on a stack
   with a Zammad. Only a stack with neither leaves a tester the address in the alpha conditions
   (0131 T5).
8. The Finish step's permission handover says only true things (T11).

For each step, record pass or fail, the date, live's tag and the language seen. Never an
address. The phone half of this walk is 0145's.

**(b) Fixture-backed browser cases (proposed).** Three cases in `test/ui/managed-ui.ui.test.ts`:
the wizard to its confirm step, a grant link's page, and a view link's page. They run on every pull
request (`ci.yml` `ui-tests`, :550-605). They catch a screen that does not render, and they prove
nothing about the API. Each is proved by breaking: remove the route or the component, and watch the
case fail.

**(c) The real-API journey (proposed, after).** The managed counterpart of
`selfhost-ui.e2e.test.ts` in the gate. It uses the smoke's real sign-in and runs request → grant →
wizard → first pass → view link. It needs a gate stack that is not the alpha's. It was parked on
0132 T8, a stack of the gate's own; 0132 D7 superseded T8 by giving testers `ownpace-live`
instead, so the OTA stack the gate rebuilds every night now holds no tester's data, and the journey
can run there.

**(d) Stage 7 on the owner's own real mapping (owner; before a tester prepares a cutover).** The
§20 gate over real volumes. It touches no DNS and stops nothing (`owner-test-runbook.md`:335-338).

### T13 — the O365 lane and the live-target lane (after)

**(a) The runner and the secrets (owner).** Either add the label named after the machine to the runner, or drop it
from `runs-on` (`e2e-o365.yml`:85). #1137 left this choice to the owner. Also check in the
repository settings that the `O365_*` secrets exist for the flow the owner wants. *2026-11-02:
the owner added the label (about 07:40 UTC). The first run to get the runner, 41418432093 on
`main`, failed at its step "Validate required secrets": `O365_CLIENT_ID` and `O365_TENANT_ID`
are not set as repository secrets. Setting them, as `docs/test-tenant.md` lists them, is what is
left of (a) (Status, 2026-11-02). At about 22:10 UTC the owner waived the lane for alpha.4; (a)
stays owed, for a later alpha (Status, 2026-11-02, latest).*
*2026-11-08: the label is no longer in the workflow; `runs-on` asks for
`[self-hosted, linux, arm64]`, as `e2e.yml` and `e2e-managed.yml` do, so the lane routes as those
two E2E lanes do, to the one runner (#1841).*
*2026-11-20: withdrawn by the owner, and the workflow deleted, without its secrets ever having
been set (Status, 2026-11-20, last). The harness runs by hand, as `docs/test-tenant.md` says.*

**(b) The scenario drives the product (proposed).**

- `test/e2e/o365-scenario.ts` is rewritten to build the product's `graph-*` sources through
  `source-face-builders.ts`, against Tenant A with application permissions (the `/users/{id}`
  scope). It discovers and fetches, including a handful of event bodies through `$value`, and
  writes nothing. The existing check on the token's claims keeps it read-only.
- Only then does a green run move `graph-*` from `owed` to `driven`. It also settles 0059 T5(a) for
  the application scope.
- The `microsoft` card stays `uncoverable`, because its delegated consent is a person's press, so T2
  remains its proof.
- 0008 T7 is marked ✅ Done with no run linked (0008:13, :114). Correcting it to 🟡 is 0147 T3
  (a)'s note, not this plan's. A green run of this lane is what then gets linked there.
- **Guard:** `scripts/an-o365-harness-that-runs-the-product.unit.test.ts`. The scenario imports the
  product's Graph source builders and defines no Graph client of its own, and `connector-coverage`
  refuses a `driven` verdict whose harness imports none of that connector. It fails today
  (`o365-scenario.ts`:385).

**(c) The live-target lane says when it stood down (built 2026-12-23).**

*Built with a repository variable, `LIVE_TARGET_ARMED`, and no deciding job: only the machine
knows its settings, so a job that asked it would be a second one on the self-hosted runner. The
sketch was:*

- A first job decides whether the lane is armed. The lane job runs only when it is, so an unarmed
  night shows the lane job as *skipped*.
- GitHub has no neutral conclusion for a job, and a run whose only remaining job was skipped still
  shows green. T1's rule is therefore what makes the lane evidence: a proof may cite a run only when
  its lane job ran.
- Arming is T7's step H, with an API token.
- **Guard:** `scripts/a-lane-that-stood-down-is-not-green.unit.test.ts`. `e2e-live-target.yml`
  runs the lane job only on the deciding job's `armed` output, and the driver writes that output. It
  fails today: there is one job, and a stand-down exits 0.

When either lane goes red, someone has to be told. That is 0142.

### T14 — the nightly managed gate's readiness rule (two nights, the owner's; before the first invitation)

**The rule (decided 2026-09-27: N is two nights).** Live's first deploy is from a tag whose commit C (0132 T6 step 1) meets
both of these:

- **The managed gate.** The last N *scheduled* runs of `e2e-managed.yml` on `main` are green, and
  the newest of them ran C.
  - Dispatched runs do not count, because somebody chose their moment.
  - A failed or cancelled scheduled run resets the count.
- **The appliance nightly.** At the same time, its scheduled runs of `e2e.yml` over the same N
  nights are green. Each of its two nightly schedules counts as a run, so two nights are four
  runs.

The live-target lane is not part of the rule until it is armed (T13).

**Read on 2026-09-27, late: the count is 0 of 2.**

- **The managed gate:** its last two scheduled runs on `main` both failed, #200 on 09-27 and #199
  on 09-26. #198 and #197 before them were green, and a red one resets the count.
- **The appliance nightly:** its last four scheduled runs, #234 to #237 over 09-26 and 09-27, are
  green.
- **What comes next.** The next scheduled run of the managed gate is the first to carry #1253,
  which repaired the task deploy #1236 broke (the dispatched #202 proved it). If it and the one
  after it are green, the rule is met two nights from now, for the commit the second one ran.
- **When they run.** GitHub starts the gate's 03:30 UTC schedule about five hours late, as
  `e2e-managed.yml`'s own comment records, so a night's run is read the next morning.

**The order, with 0132.** Under 0132 D7 the gate is not switched off: it keeps running on the OTA
stack every night, before and during the alpha (0132 T0, T1g). So the count builds on its own. The
owner reads it before live's first bring-up from a tag (0132 T0 step 3), or accepts fewer in
writing (0131 T5's rule). With N = 2 and one scheduled run a night, that takes at least two
nights from the first green scheduled run. #1137, merged 2026-09-24, asks for one dispatched run
of the gate first, for Node 24. That run is a precondition, not part of the count.

**During the alpha,** each later deploy to live meets the same rule for its tag, or the owner
accepts fewer in writing. Either way it is written in 0132's deploy log (0132 T6 step 9).

**The rule as Release reads it (the owner, 2026-10-23).** This is the one
statement of it; `docs/release.md`, `docs/testing.md`, 0132 T6 step 1 and 0146
point here. The Release workflow (`.github/workflows/release.yml`) reads it
with `scripts/release-nights.mjs`, in its preflight and again just before it
cuts the tag (a re-run that finds its own tag already made does not read them
again), and refuses a commit it does not hold for:

- **Both nights on C.** The newest two completed scheduled runs of
  `e2e-managed.yml` on `main` both ran C, not only the newer one (decision 2 of
  the Release design: the owner's own wording, `docs/release.md` §5 and 0132
  T6 step 1). A run still queued or running at the top is named and passed
  over until it finishes.
- **Every attempt green.** A scheduled run with any failed attempt does not
  count, though the run list shows only the last attempt: #255 of 2026-10-15
  is listed green, and its first attempt failed (decision 3).
- **No night missing.** The newer counted run is at most 30 hours old, and at
  most 30 hours lie between the two: GitHub starts these schedules hours late
  and sometimes drops one.
- **The appliance nightly's four.** The newest four completed scheduled runs
  of `e2e.yml` created after C reached `main` (or after the managed run before
  the two counted ones, when that is later) and before the newer counted
  managed run: each ran C, each green on every attempt. Not assigned night by
  night, since an early managed run or a late appliance run would move a run
  across a boundary. A failed scheduled appliance run on C after them resets
  the count.
- Dispatched runs never count; the live-target lane joins when T13 arms it.

**The freeze** (decision 4), the word 0146, 0139 and the legal README use:
from the merge of the CHANGELOG fold (which is C) until Release has tagged,
nothing merges to `main`, docs and Dependabot included, and nobody dispatches
E2E (managed) on any branch or E2E (self-hosted) on `main`, either of which
can cancel a pending scheduled run, which resets the count. The fold merges
before 23:30 UTC on the eve of the first night, so all four appliance runs
are on C. Release does not enforce the freeze; it shows its result: with both
nights on C nothing merged between them, and its summary counts the commits
on `main` after C.

**Accepting fewer nights is Release's `waive_nights` input**, the owner's
waiver. Decision 9 of 2026-10-23 said it would not be an input, and the
break-glass was a tag pushed by hand. The owner, 2026-10-30, for alpha.3:
*"I approve alpha.3 tag now, we skip the waiting days. No one is in the alpha
yet."* (0146 Status, 2026-10-30). It is the owner's call, and it is taken only
for a version listed in
`WAIVER_VERSIONS` (`scripts/release-nights.mjs`) with the owner's words:
alpha.3 alone so far, and the next is a pull request that adds one. With it,
the rule above is read as always and its refusals are notes that quote the
waiver; the commit is given, not picked; the tag job uses the waiver only when
the preflight did; the tag's message says the nights were waived, by whom and
in what words, and that line is the acceptance 0132's deploy log cites. It
waives this rule and nothing else (`docs/release.md` §2, *When the owner
waives the nights*).

*2026-12-23: what it waives is the wait for scheduled nights. The commit still
needs one green run of E2E (managed) and one of E2E (self-hosted), for which a
dispatched run counts: v0.2.0-alpha.41 was tagged with neither (0146 Status,
2026-12-23). So under a waiver those runs are dispatched on `main` at C, and
the freeze's rule against dispatching them holds only while nights are
counted.*

*2026-11-08: the first invitation waits for `v0.2.0-alpha.7` or a later tag
(the owner: *"Tag with first invitation is 7 or even later. I did not decide
yet"*). alpha.3 to alpha.6 were tagged with their nights waived; alpha.7 is
planned with both nights read on its commit, not waived (Status, 2026-11-08).*

**Reading it** without Release:

```bash
node scripts/release-nights.mjs --pick          # the commit, when the rule holds
node scripts/release-nights.mjs --commit <sha>  # the rule for one commit
```

Held by `scripts/two-nights-read-from-the-record.unit.test.ts`, on runs
recorded from the API: today's record refuses, `a6be6129`'s nights of 09-30
and 10-01 pass, and #255's failed first attempt refuses. Release first read it
on `main` on 2026-10-23 (run 1, at `54e4c3d2`), and refused: no counted
night had run that commit (Status, 2026-10-23).

## 4. Order

1. **Code, as pull requests:** T1 (the record, with 0131 T2's table), T11's minimum and T10's move.
   T13 and T12(b) can follow at any time.
2. **Counting (T14)** starts once #1137's dispatched run of the gate is green (#1137 merged on
   2026-09-24). It runs in parallel with everything else.
3. **T14 is read, and live is brought up from that tag** (0132 T0 step 3, T6 step 1).
4. **The owner's sittings, cheapest first:** T9, T5, T4, T2 and T3's Dropbox half, on live once it
   stands, into the targets open question 3 settles. T7 runs on the OTA stack, whose demo
   Nextcloud is its source; it does not wait for live. *(2026-11-08, open question 1 answered: T9
   first, before the first invitation; then T2, its calendar first, before a tester who names
   Microsoft 365 calendars is granted; T5, T4, T3's Dropbox half and T7 when there is time, since
   no tester waits for them.)*
5. **T12's walk,** on live, after 0133 T4.
6. **The first invitation.** Each later tester is granted once the sources they named have their
   proof, or have the label and nothing more, as open question 1 settles. *(2026-11-08: the label,
   but for Microsoft 365 calendars, which wait for T2.)*

## Not in this plan

- The label itself, and the table behind it: 0131 T2.
- Consent screens, test users and the Microsoft registration: 0140.
- The mail half of the walk: 0133 T4.
- Phones, screen readers and in-app browsers: 0145.
- Being told when a lane or the gate goes red: 0142.
- Capacity, including Google's project quota shared by every tenant with no 429 backoff outside
  Tasks (0126 T5): 0143.
- A known-limitations page that lists what T1's record says is unproven: 0144.
- A release name testers can quote, and which commit C was: 0146.
- In-app guides a tester can use: W15, now 0148.
- Removal that fails closed on targets: W18, now 0149, whose T1 to T3 carry T8 (c).

## Open questions

1. **Does a tester who names a source wait for that source's proof?** This plan proposes waiting
   for the cheap proofs on the owner's own accounts (T2, T3's Dropbox half, T4, T5 and T7), and
   letting the label alone carry Box, a second Google account and whole-domain delegation. The
   alternative is 0131 open question 3 (a), which 0131 recommends: the label is enough for every
   source. Recommended here: wait, because each of those proofs is one sitting, and the Microsoft
   calendar may need a rebuild rather than a fix. **Answered 2026-11-08: (a), with one
   exception**, 0131's recommendation, on the owner's *"Build the recommended for alpha 7."* A
   tester who names a source does not wait for that source's proof: the experimental label
   answers it. The exception is Microsoft 365 calendars: their fetch of an event as iCalendar is
   unconfirmed (0059 T5), so a tester who names them waits for T2, the owner's own Microsoft 365
   sitting (Status, 2026-11-08).
2. **Box.** Does the owner have a Box account in which a Platform app can be approved? If not, the
   first Box tester's supervised run is the proof (T3).
3. **Where proofs on live write to.** Live has no demo Nextcloud or Stalwart (0132 T1b, T5), and
   once 0136 T1 lands, live refuses a target inside the OTA stack, as it refuses every private
   address and the other stack's ports. So a sitting on live needs a target a tester could also
   reach: a Nextcloud and a mailbox the owner holds at a provider, or ones the owner runs outside
   both stacks under a public name. Which does the owner use for T2 to T5 and T9? T7 is not
   affected: it runs on the OTA stack, whose demo Nextcloud stays (0132 T5 is parked there).
4. **Shared mailboxes.** Partial for the alpha (T10 (a), recommended), or the consent run first
   (T10 (b))? **Answered 2026-09-25:** (a) now, before the first invitation, and the consent run
   after (Status, 2026-09-25).
5. **The O365 runner.** Add the label named after the machine to the runner, or drop it from the workflow? Are the
   `O365_*` secrets set? **Answered 2026-11-02:** the label, added to the runner (about 07:40
   UTC); the secrets, not set: run 41418432093 failed at its check that `O365_CLIENT_ID` and
   `O365_TENANT_ID` exist (Status, 2026-11-02).
6. **N, and dispatched runs.** Recommended: N = 5, the review's number, and scheduled runs only.
   0132 T6 step 1 reads the same N. **Answered 2026-09-27: two nights**, *"two nights"*, on
   scheduled runs only: the managed gate's last two, and the appliance nightly's four.
7. **The credential model for directory reads on managed** (T11, after). Each tenant's stored
   registration, or the deployment's app with an administrator's consent in each tenant (0140 T4)?
   0026 row 14 records the owner's decision of 2026-08-09 that *"per-customer app registration is
   the model"*, which points at the first. Recommended: the first, for the `oauth2` and `graph`
   cards, while the `microsoft` card keeps the delegated reason from T11's minimum.
   **Parked 2026-09-27**, *"later / park"*.
8. **A tester's pass as a proof.** With the tester's agreement, counts only, recorded as "a
   tester's, supervised"? Recommended: yes. It is the only route for Box, and the natural one for a
   second Google account.
9. **The Soverin sitting's source (T7).** The runbook's source, the OTA stack's demo Nextcloud,
   cannot be picked through the managed front door, which offers no CalDAV, CardDAV or Nextcloud
   source (Status, 2026-09-27). The choices:
   - (a) a source the door offers, in an account that holds only what step B seeds, such as a
     throwaway Google account that is a test user of the OTA stack's Google client. No code. Its
     seed must be made without that provider mailing event 1's or event 4's attendee, or step F
     turns red for a reason that is not the product's;
   - (b) a CalDAV and CardDAV source on the managed door: code, and a card of its own;
   - (c) the mapping written into the database, as `seed-managed.ts` writes the demo tenants'. The
     sitting then no longer walks the front door, which is half of what it proves.

   Recommended: (a), because it needs no code and keeps the front door. **Answered 2026-11-24:
   (b), with WebDAV beside it**, on the owner's *"yes to all, build them. But dont add the
   nextcloud as source card, add only the generic cards as source."* Built as workplan 0169:
   CalDAV, CardDAV and WebDAV source cards in the protocol lane, labelled experimental, and no
   Nextcloud source card, so the demo Nextcloud is picked as a source through those three.
10. **The live-target lane's product half (T7, T13).** On the OTA stack the lane signs in with the
    identity provider's ID token, which lives until its `exp` and is never renewed, so the product
    half is armed only by hand, for a run. To keep it armed: a longer ID-token lifetime at the
    provider, which applies to every sign-in on the OTA instance (no tester signs in there under
    0132 D7), or a lane that signs in by itself, as the managed smoke's `sign_in_as` does, which is
    code for T13. Until one is chosen, the lane runs its control, sweep and silence every night.
