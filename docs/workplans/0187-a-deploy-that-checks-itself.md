# Workplan 0187 — A deploy that checks itself

> **In one line:** Live's deploy ran from a sheet of some 37 pasted blocks whose expected output was written out by hand; `deploy-check.sh before`, `after` and `afternoon` work out every expectation from the tag, deploys.log, the copy's note and the stack, and print one short line per check, `ok` or `STOP`.

## Status — 2027-01-02 (update this block at the end of every session)

**2027-01-02, records: the twelfth deploy with it, of alpha.61, the fifth in one command (T6, T8).**
Live took alpha.61 in the morning, reversible over alpha.60 (0132's Status). `deploy-day.sh` ended
with *DONE*: `before` without a refusal, the visits counted, the deploy, and `after` with ok on all
its checks. The probe from outside ended green, a minute or two after the hold went off.

**2027-01-01, records: the eleventh deploy with it, of alpha.60, the fourth in one command (T6,
T8).** Live took alpha.60 in the evening, reversible over alpha.59 (0132's Status). `deploy-day.sh`
ended with *DONE*: `before` without a refusal, the visits counted, the deploy, and `after` with ok
on all twenty-one checks. The probe from outside was green before the hold went off.

**2027-01-01, records: the tenth deploy with it, of alpha.59, the third in one command (T6, T8).**
Live took alpha.59 at 08:52 UTC, reversible over alpha.58 (0132's Status). `deploy-day.sh` ended
with *DONE*: `before` without a refusal, the visits counted, the deploy, and `after` with ok on all
twenty-one checks. The probe from outside was green before the hold went off.

**2026-12-31, records: the ninth deploy with it, of alpha.58, the second in one command (T6, T8).**
Live took alpha.58 at 14:30 UTC, one-way over alpha.57 (0132's Status), three hours after that one.
`deploy-day.sh` ended with *DONE*: `before` without a refusal, the visits counted, the deploy, and
`after` with ok on all twenty-one checks. The probe from outside was green before the hold went off,
which it was not the time before.

**2026-12-31, records: the eighth deploy with it, of alpha.57, and the first in one command (T6,
T8).** Live took alpha.57 at 11:28 UTC, one-way over alpha.55 (0132's Status). `deploy-day.sh`
was run out of git's objects, because live's checkout had no copy of it yet, and ended with *DONE*:
`before` without a refusal, the visits counted, the deploy, and `after` with ok on all twenty-one
checks. The owner pasted it once. By hand stayed the runner, the hold on and off, the look in the
app and the check from outside, as §4 says. alpha.56, whose deploy was to be the first with it, was
not deployed.

**2026-12-30, records: the seventh deploy with it, of alpha.55 (T6).** Live took alpha.55 at
10:52 UTC, one-way over alpha.50 (0132's Status). `before` said ok to all twenty-two checks, `after`
to all twenty-one and `afternoon` to all nine. Its steps were pasted one by one, each after the owner
had asked for it. The command that takes four of them together (T8, below) was built that afternoon.

**2026-12-30: what stands between the hold and the runner is one command (T8).** In a pull request of
its own, for alpha.56. The owner asked on 2026-12-21 whether *"most of the steps"* could be merged
*"into one or a few scripts"*. T1 to T3 took the reading out of a deploy. The steps stayed: at
alpha.55's deploy the owner pasted ten times, and sat out two waits of which a machine knows the end.
`deploy/compose/deploy-day.sh <tag>` runs `before` until the hold is ready, `site-visits.sh`,
`deploy-live.sh`, and `after` ten minutes later, once more when that stopped. It adds no check, and
three rules. It goes on only after an ok. It does not begin outside `tmux`, where a lost connection
would end it halfway. And a deploy that `before` calls one-way wants `--one-way` on the command line:
in a row of pastes somebody reads that line before the next one, and here nobody has to. **What stays
by hand is what §4 says**: the runner, which takes sudo, the hold on
and off, the look in the app and the check from outside. It answers question 3 of §7: the visits are
counted by the command, right before the deploy. **Held by**
`scripts/a-deploy-in-one-command.unit.test.ts`, 15 cases in a real git checkout with a real tag and
stand-ins for the four scripts; seven ways to break it each fail a case. **Open:** the first deploy
with it, which is alpha.56's, run out of git's objects because live's checkout has no copy yet.

**2026-12-27: `after` reads two more settings through `settings-check.sh`**, the switches of *who
writes* (0139's Status). Its own line does not change: *the containers' agree with the privacy
policy*, or the settings that do not.

**2026-12-27: the guide's first step says where an old shell opens.** The step named
`tmux new -s deploy -c ~/ownpace-live` and `tmux attach -t deploy` as one thing. A session left
from another day opens in the directory it was left in, and at alpha.50's deploy that was
another checkout (the entry below). The step now says to go to live's checkout after attaching,
and that `before` says so in its first line when it is asked from elsewhere. The check did its
work that day; the sentence saves the minute it cost.

**2026-12-27, records: the sixth deploy with it, of alpha.50 (T6).** Live took alpha.50 at 10:42
UTC, one-way (0132's Status). `after` said ok to all twenty-one checks. **`before` was first asked
from another directory than live's checkout.** It stopped at its first line, *no .env with live's
marker here: run this from live's checkout*, and read nothing else: what that check is for. The
shell was a `tmux` session left over from another day, which `tmux attach` opens in the directory
it was left in; the guide's first step names both commands and does not say so (open).
`afternoon` for alpha.49 was never asked: it was due after the duties of 2026-12-26, the day
alpha.49 took (the entry below says the day after, a day late), and alpha.50 took first. For
alpha.50 it is due after the duties of 2026-12-27, the day it took.

**2026-12-26, records: the fifth deploy with it, of alpha.49 (T6).** Live took alpha.49 at 09:38
UTC, reversible (0132's Status). `after` said ok to all twenty-one checks. `afternoon` for alpha.48
was never asked: alpha.49 took before the daily duties of the day it was due. For alpha.49 it is
due after the duties of 2026-12-27.

**2026-12-26: a case of its tests failed in the first twenty minutes of a day.** The case that
holds a value set by hand out of what `after` prints also asks that the output carries a clock
time, such as *took at 23:55 UTC*. Its staged deploy took twenty minutes before the test runs. For
the first twenty minutes of a day that is the day before, and then the script says the time with
its date before it, as it should (the rule of 2026-12-25, which the case about a copy of another
day holds). Since 2026-12-25 the line asked for the time alone, and a CI run at 00:17 UTC on
2026-12-26 failed on it. It takes the date before the time now. Proven with a deploy staged three
minutes before the day began: there the line as it read fails and the line as it reads passes, and
both pass on a deploy of the same day. The script did not change.

**2026-12-25, records: the fourth deploy with it, of alpha.48 (T6).** Live took alpha.48 on
2026-12-25 at 23:44 UTC, one-way (0132's Status). `after` said ok to twenty of its twenty-one checks
at once; the last, the visits, wants ten minutes after a deploy, was asked sooner and passed when it
was asked again. `afternoon` is due after the daily duties of 2026-12-26.

**2026-12-25, later still: `before` names the copy a deploy would keep, and a one-way deploy's way
back.** Live's deploy of alpha.46 kept the copy taken before alpha.45, whose update was not proven
yet, and took none of its own: the rule (0139). `before` had said so in eight words, *keeps the
copy, its update not proven yet*, without the time that copy was taken; and of the deploy that it
would be one-way, without saying that its way back would then be the older copy. The `copy take`
line now names the copy by the time it was taken and its age (*keeps the copy of 2026-12-24 21:03
UTC (11 h old): its update not proven*), and a one-way deploy's `dry run` line says that this copy
is its way back. A rollback from it loses what was done since that copy, not since the deploy.
Neither line stops a deploy: asked whether `before` should say it, the owner answered *"Yes, as a
note"* (2026-12-25). For a copy of right before the deploy instead, the update before it is proven
first, and its copy deleted. `deploy-live.sh` said *the copy this script takes*, which is not the
copy when one is kept; its two sentences name both now. The take's dry run is asked once, where the
check asked it and read one sentence of it. Eight new cases run the check with the take's own
script, and the deploy's own test reads its two sentences; twenty-three breaks, each failing a case.

**2026-12-25, later, records: `afternoon` ran for the first time, and T6 is done.** For alpha.46,
after the daily duties of 2026-12-25 passed at 13:17 UTC, it said ok to all nine of its checks,
with the copy still kept for want of a pass since the deploy. A pass succeeded minutes later, and
the box checks deleted the copy and mailed *Update proven* (0132's Status). `before`, `after`,
`hold` and `afternoon` have each run on live now.

**2026-12-25, records: the third deploy with it, of alpha.46 (T6).** On 2026-12-25 live took
alpha.46 with `before` from the tag's copy through a pipe, as twice before. `afternoon` for
alpha.45 never came due: alpha.46 took before the daily duties of that day, so the one that is due
is alpha.46's, after them.

**2026-12-25, records: the second deploy with it, of alpha.45, and `after` said ok to all 21 checks
(T6).** The two stops of the first deploy (below) were the script's own, and alpha.45 carries their
fix. The same evening, 2026-12-24 at 21:05 UTC, live took alpha.45 with `before` from the tag's copy
through a pipe, and `after` had nothing to stop on. `afternoon` is due after the daily duties of
2026-12-25.

**2026-12-24: the first deploy with it, and two stops that were its own (T6).** Live went from
alpha.37 to alpha.44, with `before` from the tag's copy through a pipe (§6). `after` said `ok` to 19
of its 21 checks and `STOP` to two, with nothing wrong behind either:

- `copy`: one file missing. `copy-before-update.sh take` lists the copy's directory while it writes
  the note, so every note so far names the note's own temporary file, which gets its real name a
  moment later. The note no longer lists itself. The check passes over that name in the notes made
  before, and over a dump the note lists as made by hand before the copy: the daily duties delete
  that one at its own time.
- `images`: the sign-in service's container could not be inspected. The question to Docker named the
  CPUs in the JSON's spelling (`NanoCpus`), which Docker's own type does not have. Docker then fills
  the whole template from the raw JSON, where a container without a health check has no `Health`, and
  asking for it is an error. The sign-in service is the one container the check looks at without a
  health check. The question uses the type's own name now (`NanoCPUs`).

Both had passed because a stand-in answered what the script's writer believed. The test of `take`
holds the note to the files that are there, the stand-in for Docker refuses what Docker refuses, and
`scripts/a-container-without-a-health-check.integration.test.ts` asks a real Docker every question
the scripts in `deploy/compose` ask about a container's health. What is left of T6 is `afternoon`, on
2026-12-25.

**2026-12-23: two stops that were not the deploy's.** The path from alpha.37 to the next release was
read against the scripts and the code, before the first deploy that uses this one (T6).

- `after` and `afternoon` counted every run that failed since the hold, a migration's own included.
  One tester's expired password fails a pass, so the afternoon after a deploy could have said
  `STOP jobs` for a reason its page had already told that tester. The queues somebody asks for
  (`run-…`) are now said and stop nothing; one of the service's own (`managed-…`) still does, and so
  does an afternoon on which runs failed and no pass has succeeded since the deploy.
- `after` asked whether each migration was applied after the hold of *this* deploy began. A deploy
  that did not take may have applied them; with that hold lifted and a later one for the deploy that
  took, it would have said `applied before the hold began` for good. It now asks whether a hold was
  on when the file was applied, whichever.

The steps say how to run `before` while live has no copy of the script (step 5), and
`docs/release.md` and the operator runbook no longer ask for a dump by hand on live:
`deploy-live.sh` takes the copy itself, and nothing would delete that dump. Two cases more, 54 in
all.

**2026-12-23: `after` also holds the settings to the privacy policy.** Merged in #2495 (`cc0d681f`).
`after` has a 21st check, `settings`: `settings-check.sh` (0139), which compares what the api and
the worker run with against the policy of the tag.
`STOP settings: not as published: OWNPACE_STAGE (api)` names the setting and its container, and -v
says why, never its value. The same script is a daily duty. The guard runs the real one, on the
repository's own policy, and gains a case (48 cases).

**2026-12-23: `before` knows a kept copy's last day.** On that day the daily duties fail on `copies`
to say so, and the take refuses every update. `before` said *"the last run failed: copies"* and
*"prove its update or roll back"*, and never that waiting, and one run of the duties, is all it
takes. Its `daily duties` line now says *"only the copy's last day; run them once from <time>"*, and
its `copy take` line from when a new copy can be taken. Once that time has passed it says to run them
now, and after the copy was ended by hand, or a new one taken, to run them once more. `-v` has the
command on a line of its own. Another duty that failed beside `copies`, or `copies` on a copy that is
not on its last day, is still said as a failure. The time comes from the copy's note and
`copy-before-update.sh`'s own limit, rounded up, so it is never early. Three cases more in
`scripts/a-deploy-that-checks-itself.unit.test.ts`, 50 in all; one of them runs the real
`copy-before-update.sh expire` between two runs of `before`, and the second says `ALL OK`. The rule
and the ways through for a security fix are in `docs/security-fix-fast-path.md` (0134's Status).

**2026-12-22: read again before its first run, and six faults fixed.** An independent read of the
script, against the scripts and the code it reads, found six faults no stub showed. `after` listed
the site's processes with `docker top … -eo uid`, which Docker refuses without the PID column it
keeps a container's processes by, so `after` would never have said ALL OK while the site is on. The
jobs check read pg-boss's own counter of failed runs, which keeps every failure for its retention (7
days), so a failure from before the deploy would have stopped `after` and `afternoon` for a week:
the database now names the runs that failed since the hold that covered the deploy began, and the
line says how many older ones are kept. A copy taken by a deploy that stopped before its line in
deploys.log read as one taken before another release, since `$(…)` drops the empty last line. A
stored credential no key reads was counted in its line, and the counts were shown under -v; the
worker's CPUs and memory from `.env` were printed; and git's own words, when origin could not be
read, came above the check lines. Each has a case that fails on the script before (45 cases, all
pass), and the stub for `docker top` now refuses a listing without a PID column, as Docker does. Two
read as plausible stay as they are: a pnpm that switches itself to the checkout's `packageManager`
makes `before` compare the running release's pin, not the tag's (alpha.37 and the next both name
11.29.1); and right after midnight UTC, until the box checks' next count, today's day total is not
in yet, which its line now says.

**2026-12-22: T1 to T5 built, for the release after alpha.37.** `deploy/compose/deploy-check.sh`
runs four phases from live's checkout: `before <tag>` (22 checks, the sheet's 0a, 0b, 0d, 0e, 2d,
2e and 3, with 1 and 2's hold and drain), `after <tag>` (20 checks, 5, 6a to 6f, 6h and 6i, and
6g's count of organisations; it writes 6d's line in deploys.log, once), `afternoon <tag>` (8
checks, 7c and 7d, with 7's hold lifted and R2's runner on again) and `hold` (1 and 2, and 7).
Each prints one line per check, at most 90 characters, and `ALL OK (<n> checks)` or
`STOP: <k> of <n> checks failed` last; -v says, under each STOP, what that check read.
`scripts/a-deploy-that-checks-itself.unit.test.ts` holds it: 41 cases on a real git origin with
three annotated releases, the real `copy-before-update.sh` and `check-env-agreement.sh`, and the
statements every phase sends replayed on PGlite with both migration chains applied. Before the
script existed the file could not set up; against a script that does nothing, 38 of its first 39
cases failed (the one that passed holds that `before`, `afternoon` and `hold` write nothing). All
41 pass. Nothing here ran against a real Docker or a real live: every container, journal and
database answer in the tests is a stub's. Left: T6, the first deploy with it, which runs `before`
from a pipe (§6), and T7, what that first real run shows.

| Task | State | Note |
|---|---|---|
| T1 `before <tag>` | ✅ Built 2026-12-22 | S. The checkout and deploys.log, the tag and its message, the shell, `.env`'s keys, the runner, the timers and duties, the copy and the take's dry run, the hold, the database, the images, the site, the worker's size, the app, the credentials and keys, the deploy's dry run. |
| T2 `after <tag>`, and 6d's one line | ✅ Built 2026-12-22 | S. The deploy, the copy, the containers and their images, the site and every file it serves, the migrations, pg-boss, row security, the queues, the tick, the sign-in service, the credentials and keys, the visits; the Release cited once. |
| T3 `afternoon <tag>` and `hold` | ✅ Built 2026-12-22 | S. The first daily duties since the deploy, the hold lifted, the runner on, the copy kept and why or deleted and by whom, the queues; the hold and the drain. |
| T4 The guard | ✅ Written 2026-12-22 | S. `scripts/a-deploy-that-checks-itself.unit.test.ts`, 54 cases since 2026-12-23. |
| T5 The docs | ✅ Written 2026-12-22 | S. docs/managed-bring-up.md, *A deploy, step by step*; the runbook's Upgrade; docs/release.md §5; the changelog. |
| T6 The first deploy with it | ✅ **done** 2026-12-25: `before` and `after` on 2026-12-24, twice, with two stops of its own at alpha.44's deploy, and all 21 ok at alpha.45's; a third deploy, of alpha.46, on 2026-12-25, whose `afternoon` said ok to all nine checks | S. From alpha.37, whose checkout has no copy of the script: `before` from the tag's copy, through a pipe (§6). |
| T8 One command from the hold to the last check: `deploy-day.sh` | ✅ Built 2026-12-30, for alpha.56 | S. `before` until the hold is ready, the visits, the deploy, `after`; `--one-way` for a deploy with no way back. The runner, the hold and the check from outside stay by hand. Its first run was alpha.57's deploy, on 2026-12-31. |
| T7 What the first real run shows | ⏳ The owner's run | S. A check a stub answered and live answers otherwise is fixed in the script, with a case. |

## 1. Why

The owner, 2026-12-21: *"The deployment now costs a lot of steps, that I copy paste. Can you
perhaps merge most of the steps into one or a few scripts, or remove steps that are no longer
needed?"*

Live's deploy of alpha.37 (alpha.33 to alpha.37, 2026-12-22) ran from a sheet of about 37 blocks
of bash, grouped into ten pastes, each block with the output it should print written out beside
it. The owner pasted each from a phone-sized terminal and sent the output back, where it was read
against the sheet's prose, line by line. A paste of some 20 KB was cut off on its way into the
terminal, and an old terminal session was found stuck in a paste cut off the same way. Every value
the sheet expected was one the machine can work out itself, or a rule the repository already
states: the tag's object, commit, version and message; the last deploy that took; the copy's note
and what the take would do with it; the last file of each migration chain at a tag; pg-boss's
schema version at a tag; the images a tag's `managed.yml` and `www.yml` name; the worker's size
from `MAX_PASSES_IN_FLIGHT`; the pages `site/dist` holds. Writing them out by hand for each release
was the work, and reading the output against them was the owner's.

## 2. What it does

```bash
cd ~/ownpace-live
./deploy/compose/deploy-check.sh before <tag>      # right before the deploy
./deploy/compose/deploy-check.sh after <tag>       # right after it, and ten minutes on
./deploy/compose/deploy-check.sh afternoon <tag>   # after the first daily duties since
./deploy/compose/deploy-check.sh hold              # the hold and the drain, any time
```

**What it prints.** One line per check, made for a phone: `ok   <check>: <what it found>` or
`STOP <check>: <why>`, at most 90 characters, then `ALL OK (<n> checks)` or
`STOP: <k> of <n> checks failed`. Exit 0 only when every check is ok. With `-v`, under each STOP,
what that check read, folded and indented. Never a value from `.env` (a check names the key), a
key or a key's id (compared, never shown), an address or the site's port, a count of visitors or
of stored credentials, a package list, the name of the machine a journal line was written on, or
the home directory. What a script it runs says passes through `own-addresses.sh`'s filter before
-v shows it.

**What it writes.** One line, once: `after`, when the deploy of the tag took, appends to
deploys.log the line that cites what proved the tag (docs/release.md §5), from the tag's message:
`# <UTC time> <tag> <commit>: Release run <url>; Proved by: <what>[; <waiver>]`. Every reader of
deploys.log skips a `#` line. A second run finds it and adds none. Every statement it sends the
database is a SELECT, as the image's owner over the postgres container's own socket.

**A check that stops itself is a STOP.** Each runs in a subshell; one that ends without saying ok
or STOP says that it stopped (hard rule 9). A database, Docker or journal that cannot be read is a
STOP for every check that needed it, never an ok.

## 3. Where each expectation comes from

| Phase | Check | Expected, and where from |
|---|---|---|
| before | checkout, last deploy | A clean tree at the commit deploys.log's last `took` line names; that line the last deploy line. |
| before | tag | release-tag.sh's rule (on origin, the same object here, annotated, `v`, its package.json's version, what live is kept by), and its message naming a Release run and what proved it. |
| before | node and pnpm, this shell | The tag's `engines.node` and `packageManager`; no `OWNPACE_JOB_RUNNER`, `COMPOSE_FILE` or `COMPOSE_ENV_FILES` in the shell; a umask that lets others read the site the deploy builds. |
| before | runner | No `actions.runner.*` unit active (the CI runner shares the machine's Docker). |
| before | .env, .env readers | The keys the bring-up and the api need set, `SECRET_ENCRYPTION_KEY_PREVIOUS` empty, mode 600, no key the tag's worker reads set to a comment (the bring-up's `worker_env_fit`); `check-env-agreement.sh` passes. |
| before | timers, daily duties | Both user timers active; the duties' last run passed, within 26 hours (the box checks' rule). A run that failed on `copies` alone is read beside the copy: on its last day, the line says when one run of the duties ends it. |
| before, after, afternoon | copy | Its note's header readable, its directory holding exactly the files the note names, `from=` the release deploys.log says ran when it was taken, `before=` the next deploy logged (or `from=`'s own tag, for a key rotation's copy); its day, and the day the daily duties delete it at the latest. |
| before | copy take | `copy-before-update.sh take --dry-run <tag>` keeps it, or would take one; on its last day, from when it would. |
| before, hold | hold | One open, begun after the last deploy took, at least `DEPLOY_LIVE_QUIET_MINUTES` old, nothing in flight, no pg-boss job waiting: deploy-live.sh's own count. |
| before | migrations, pg-boss | Each chain's last applied file the running release's last; pg-boss's schema the running release's `PG_BOSS_SCHEMA_VERSION`. |
| before | images | Every image the running release and the copy's release run, by name, here: the way back runs on them. |
| before | site, worker size, app | The site on the image the running release's `www.yml` names, healthy, its config readable by uid 101; the worker's size (`.env`'s or the rule's) within the machine's; `/api/version` through the front naming the running release. |
| before, after | credentials, keys | `operator.sh secrets`: every row read, none under a previous key, no previous key; `rotate-secret-key.sh check`: the api and the worker hold the key `.env` names, the one the rows are under. |
| before | dry run | `deploy-live.sh --dry-run <tag>` passes; one-way or reversible, and the images it would build first, said. |
| after | deploy, checkout | deploys.log's last line the tag's `took`; the checkout clean at its commit. |
| after | api and worker, worker size, images, site | `OPENMIG_COMMIT` the tag's, the jobs on the runner job-runner.sh reads, both healthy; the worker at its size; the database, the pooler and the sign-in service on the images the tag's `managed.yml` names; the site on the image its `www.yml` names, healthy, started in this deploy's hold, no process as root. |
| after | settings | `settings-check.sh`: `OWNPACE_STAGE`, `BACKUP_RETENTION_DAYS`, `LEDGER_RETENTION_DAYS` and `ZAMMAD_URL`, as the api's and the worker's containers have them, agree with the checkout's privacy policy in both languages. |
| after | site pages | Every file of `site/dist` served on loopback byte for byte; every page stamped `v<version> · <commit>`; the home page sent the strict policy `www-nginx.conf` states. |
| after | migrations, pg-boss, row security | Each chain ending at the tag's last file; every file the tag adds over the release before applied while a hold was on; pg-boss's schema the tag's; every table the tag's migrations FORCE row security on forced. |
| after | jobs, tick, schema refusals | `operator.sh jobs`: every queue made; no run of the service's own (`managed-…`) failed since the hold that covered the deploy began (pg-boss's own counter keeps a week of failures), and how many of migrations' runs (`run-…`) did, which stops only an afternoon without one pass that succeeded; the tick's beat within five minutes (`TICK_LATE_AFTER_MS`); no `pg-boss schema version` refusal in the worker's and the api's logs since the hold began. |
| after | sign-in service | `setup-zitadel.sh --count-organisations`: one organisation. |
| after, afternoon | visits | The box checks' `visits:` lines since the deploy, the last one a count (`site-visits.sh --today` exit 0); today's day total in the database; in the afternoon, `totals.tsv` and `trends.html` beside the reports. |
| afternoon | deploy, hold, daily duties, timers, runner, copy, jobs | Still the tag's `took` and checkout; no hold open, one lifted since the deploy; the duties passed after the deploy; the timers and the runner on; the copy kept (and why) or deleted (and by whom, from the box checks' or the duties' journal); the queues. |

## 4. What stays the operator's, and what goes

**Stays, by hand:** the CI runner off before and on after (`sudo systemctl`: never in a script
that could run without the operator watching; two one-liners in the steps); the hold on and off,
in the app; the visits counted by hand right before the deploy (`site-visits.sh`, the sheet's 2b,
which writes a report and `totals.tsv`: the deploy replaces the site's container and its log);
the deploy itself; what a browser shows (6g: the sign-in page's support address, the Support
page, a *Test* per provider); the reads from outside the mesh (8a to 8c, optional).

**Goes:**

- **R1b, the images built by hand before the hold.** `deploy-live.sh` builds the images a tag
  builds on this machine itself, before anything moves, since alpha.34 (#2413); a run before the
  hold builds them and stops at *no hold is open*. `before`'s dry-run line says how many it would
  build.
- **6i's count by hand after the deploy.** The box checks count today's visits every ten minutes
  since alpha.37, and the daily duty the rest; `after` reads the box checks' lines and today's
  day total.
- **The sheet's per-release prose** (the texts' sentences in 6f, the package lists in 6a and R1b,
  0c's diff of the two releases): a release's own tests hold its texts and images; `after` holds
  that the site serves exactly what the tag's build wrote, and the dry run says what is one-way.
- **0d's reads of what the bring-up or the app already refuse**, or that no rule derives: the
  Trigger.dev plane and keys (removed in alpha.18; the bring-up removes what is left), the
  Microsoft tenants' forms (the app refuses them, naming the key),
  `MAX_MIGRATIONS_PER_ORGANISATION` (the owner's own value), the volume count.

## 5. The steps

docs/managed-bring-up.md, *A deploy, step by step*, has them, eleven steps where the sheet had ten
pastes of some 37 blocks.

## 6. The first deploy with it

`before` runs the running release's copy of the script, as `deploy-live.sh` runs the running
release's; alpha.37 has none. Its deploy to the release that brings the script runs the tag's copy
from git's objects, from live's checkout, with nothing written:

```bash
cd ~/ownpace-live && git fetch -q --tags origin && git show <tag>:deploy/compose/deploy-check.sh | bash -s -- before <tag>
```

Read from a pipe, it takes `deploy/compose` under the directory it runs in as its own, and
sources the helpers there, alpha.37's, which carry every function it uses. `after` and `afternoon`
run from the checkout, at the tag by then.

## 7. Open questions

1. **The credentials' count before and after.** The sheet held 6h's count of stored credentials to
   2e's. The script keeps nothing between phases (it writes one line, §2), so `after` reads the
   same verdict again (every row read, under the key `.env` names, none under another) and does
   not compare the count. A private file of counts between `before` and `after` would; the owner
   decides whether it is worth a second write.
2. **`check-env-agreement.sh` stops a deploy now.** On the sheet it informed (0d, the owner's yes
   of 2026-12-06: the next alpha wires it in only if it passes on live's `.env`, which it did at
   alpha.33 and alpha.37). `before` says STOP when it does not pass. Keep, or let it inform?
3. **The count by hand before the deploy (2b)** stays a command of its own, because it writes.
   `deploy-live.sh` could run it right before the site step, inside the hold; that is a change to
   the deploy, not to its checks. **Answered 2026-12-30:** `deploy-day.sh` runs it, right before
   the deploy (T8). By hand it stays a command of its own.
