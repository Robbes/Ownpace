# Workplan 0132 — ownpace-live beside the nightly gate, on one box

> **In one line:** `ownpace-live`, a second compose stack at the production names beside the OTA `ownpace-managed` stack and nightly gate: project-derived container and network names, own `.env`, database passwords, Trigger.dev plane and Zitadel, loopback ports, tag deploys.

## Status — 2027-01-02 (update this block at the end of every session)

**2027-01-02, records: live runs alpha.61 (T6), reversible over alpha.60.** Read from what the owner
pasted and said; times are UTC.
- **alpha.61 took on 2027-01-02, before 11:00**, within an hour of the publishing of its release at
  10:08 (Release run #117). The exact time is in `deploys.log`.
- **It is reversible over alpha.60:** no migration, and no version of the job schema, pg-boss or the
  identity provider moved.
- **What stands between the hold and the runner went in one command, for the fifth time**
  (`deploy-day.sh`, 0187 T8). `after` said ok to all its checks.
- **The outside probe ended green at 10:58** (#27), started on the owner's word (*"Go probe"*). The
  hold went off a minute or two before that.
- **With it on live:** every scan comes over, also where a scanner gives them all one number; files
  that moved are known by the number that the old account gives them; a new file under the name of a
  removed one is copied; *Sharing* reads a Dropbox; and one press leaves a long list as it is.
- **Open:** `afternoon`, after the daily duties of 2 January, 13:17.

**2027-01-01, records: live runs alpha.60 (T6), reversible over alpha.59.** Read from what the owner
pasted and said; times are UTC.
- **alpha.60 took on 2027-01-01, in the evening**, within half an hour of the publishing of its
  release at 18:29 (Release run #115). The exact time is in `deploys.log`.
- **It is reversible over alpha.59:** no migration, and no version of the job schema, pg-boss or the
  identity provider moved.
- **What stands between the hold and the runner went in one command, for the fourth time**
  (`deploy-day.sh`, 0187 T8). `after` said ok to all twenty-one checks.
- **The outside probe ended green before 18:55**, started on the owner's word (*"Go probe"*), and
  the hold was lifted after it.
- **With it on live:** two old accounts with the same mail bring each letter once and can both
  switch over; a letter that a mail server gives another number is still recognised; and a file
  whose name another one has in the new account is told by name.
- **`afternoon` was not asked.** alpha.61 took on the next morning, before the daily duties of 13:17.

**2027-01-01, records: live runs alpha.59 (T6), reversible over alpha.58.** Read from what the owner
pasted and said; times are UTC.
- **alpha.59 took on 2027-01-01, at 08:52**, a quarter of an hour after the publishing of its
  release (Release run #114).
- **It is reversible over alpha.58:** no migration, and no version of the job schema, pg-boss or the
  identity provider moved. The box checks proved it within three hours, and the copy from before it
  is gone.
- **What stands between the hold and the runner went in one command, for the third time**
  (`deploy-day.sh`, 0187 T8). `after` said ok to all twenty-one checks.
- **The outside probe ended green at 09:11** (run 53117430265), started on the owner's word (*"go
  probe"*). The hold was lifted after it, at 09:13, and the runner is back.
- **With it on live:** a draft waits until nothing in it has changed for a day; what has the name of
  another thing, or takes one that was in use, is followed as itself; after the switch nobody is
  asked about what they tidy in the old account; and the confirmed list finds both copies of a mail
  in two folders.
- **What was left out of it on purpose:** that each of several emails with one number is copied, as
  a scanner sends them. That had to be tried in a real installation first.
- **`afternoon` said ok to eight of its nine checks at noon.** The ninth is the daily duties of 13:17,
  and alpha.60 took on that evening before it was asked again.

**2026-12-31, records: live runs alpha.58 (T6), one-way from alpha.57.** Read from what the owner
pasted and said; times are UTC.
- **alpha.58 took on 2026-12-31, at 14:30**, within half an hour of the publishing of its release
  (Release run #113), and three hours after alpha.57.
- **It is one-way over alpha.57**, by two migrations of the ledger (0082 and 0083), applied under
  the hold. The way back is the copy that the deploy took right before them, for alpha.57 was proven
  an hour before. The box checks proved this one the same afternoon.
- **What stands between the hold and the runner went in one command again** (`deploy-day.sh`, 0187
  T8). `after` said ok to all twenty-one checks.
- **The outside probe ended green at 15:04** (run 52986854621), started on the owner's word (*"Go
  probe"*). The hold was lifted after it, and the runner is back.
- **With it on live:** a mail arrives as it was sent and not as it was being written, a mail in two
  folders and an appointment in two calendars arrive in both, one that moved to another calendar is
  still followed, an Outlook folder with a slash in its name is a folder of its own, and *About
  Ownpace* is in the menu of the site.
- **What this version leaves out:** in a migration that ran before it, with both Outlook mail and
  calendars, an appointment in two calendars does not get its second copy. Mended for alpha.59
  (0092's Status), after which it comes by itself.
- **`afternoon` was not asked of it:** alpha.59 took on the next morning, before the daily duties of
  13:17.

**2026-12-31, records: live runs alpha.57 (T6), one-way from alpha.55.** Read from what the owner
pasted and said; times are UTC.
- **alpha.57 took on 2026-12-31 at 11:28**, within an hour and a quarter of the publishing of its
  release (Release run #112). It carries two releases: alpha.56 was tagged, and the owner skipped
  its deploy.
- **It is one-way over alpha.55**, by one migration of the ledger (0081) and one managed one (0083),
  applied under the hold. The way back is the copy that the deploy took right before them, for
  alpha.55 was proven the day before.
- **What stands between the hold and the runner went in one command**, for the first time
  (`deploy-day.sh`, 0187 T8). `after` said ok to all twenty-one checks.
- **The outside probe ended green at 11:46** (run 52958635456), started on the owner's word (*"Go
  probe"*). The hold was lifted at 11:45, while it still ran.
- **With it on live:** files over WebDAV read to the last folder, both of two Google Drive files
  with one name, descriptions of events without words stuck together, sent mail in the new account's
  own *Sent*, the question whether to keep or finish a migration with nothing left to do, and *About
  Ownpace* on the site.
- **What this version does wrong, as every release before it:** a mail that was being written when a
  pass came by arrives as that draft, and what was sent does not, where the mail program keeps its
  Message-ID. Found within an hour of the deploy, and mended for alpha.58 (0092 T16). Also mended
  there: an email in two folders arrives in one of them, and an event that moved to another calendar
  and was then changed keeps its old time (T13 to T15).
- **`afternoon` said ok to all nine checks** after the daily duties of 13:17. The update was proven by
  the box checks, and the copy from before it is gone.

**2026-12-30, T1g: the test stack's site goes with its app.** The gate brought the app there to `main`
every night, and nothing did so for the site beside it. A person rebuilt it, out of the operator's
checkout. The owner went to look at alpha.57 there before it goes to live, and found the site on an
older release: *"Also, www.ota.ownpace.eu still has an old alpha"*.
- **The gate moves it now**, as its last step, so only after a green smoke and restore drill:
  `deploy/compose/www-ota.sh`. The owner can run it by hand too.
- **It stands outside every checkout**, in the stack's own persisted directory. The gate's checkout is
  cleaned by the next job on that runner, and the operator's is a person's.
- **It cannot take the site off its public name unnoticed.** With `WWW_BIND` empty while the running
  site answers on more than loopback, it refuses and leaves the site as it is. It refuses live's
  `.env` too.
- **It asks the site itself afterwards**: the version and the commit on the home page, and every page
  that the build wrote.
- **The owner's own look at the test stack is a step of a release now** (`docs/release.md` §1). The
  owner asked: *"Didn't I first have to test on OTA?"* `docs/ending-the-alpha.md` said so, and the
  release's own list did not.

**2026-12-30, records: live runs alpha.55 (T6), one-way from alpha.50.** Read from what the owner
pasted and said; times are UTC.
- **alpha.55 took on 2026-12-30 at 10:52**, an hour after its release was published (Release run
  52723866694, at 09:53). It is one-way over alpha.50, by alpha.54's three migrations,
  one of the ledger and two managed, applied under the hold.
- **It carries five releases.** alpha.51 to alpha.54 were tagged, and the owner skipped their deploys,
  so most of the UX review's work (0189) reached live in one go.
- **The way back is a copy of right before it.** alpha.50 was proven on 2026-12-27, so live held no
  copy of an earlier state, and the deploy took one before its migrations.
- **`before` said ok to all twenty-two checks, and `after` to all twenty-one.**
- **The outside probe ended green at 11:16** (run 52738457767), started on the owner's word (*"Go
  probe"*), and the hold was lifted right after it, at about 11:18. That is the sheet's order. At the
  two deploys before this one the hold went while the probe still ran.
- **With it on live:** the first two steps of the UX review and the beginning of the third (0189), one
  link for a person's whole journey (0176), and three new mails.
- **Proven the same day.** Live's own checks found the update proven, by the rule the copy before an
  update has (0139), said so to the owner by mail (*Update proven*), and deleted that copy. From then
  on a bad update is fixed forward with a new tag, and the next deploy takes a copy of its own.
- **`afternoon` said ok to all nine checks**, after the daily duties of 13:17. Nothing of this deploy is
  open.
- **What this version does wrong, found the same day:** a relative's link goes on asking for a
  password that was just given on it, and a new account that no longer lets Ownpace in is not said
  after the first copy. Both are mended for alpha.56 (0176's and 0150's Status).

**2026-12-27, records: alpha.50 is proven on live (T6).** About an hour after its hold was lifted
at 10:55 UTC, live's own checks found the update proven, by the rule the copy before an update
has (0139), and said so to the owner by mail (*Update proven*). Live deleted the copy taken
before alpha.50, as that rule has it. From then on a bad update is fixed forward with a new tag,
and the next deploy takes a copy of its own. Still open from the entry below: `afternoon` for
alpha.50, after the daily duties of 2026-12-27.

**2026-12-27, records: live runs alpha.50 (T6), one-way from alpha.49.** Read from what the
owner pasted and said; times are UTC.
- **alpha.50 took on 2026-12-27 at 10:42**, 55 minutes after its release was published (Release
  run 52089709622, at 09:47). It is one-way over alpha.49, by the four migrations of *who writes
  to a mailbox* (0188): two of the ledger and two managed, applied under the hold.
- **The way back is a copy of right before it.** alpha.49 was proven the day before (the owner:
  *"Update proven came in yesterday"*), so live held no copy of an earlier state, and the deploy
  took one before its migrations. `after` names that copy on its first day.
- **`after` said ok to all twenty-one checks.**
- **The outside probe ended green at 10:56** (run 52097908662), started on the owner's word (*"go
  probe"*) at 10:54. The hold was lifted at 10:55, while it still ran, where the sheet puts the
  probe first; so it went at alpha.49's deploy too. The order counts most at a one-way deploy:
  while the hold is on, going back to the copy loses nothing.
- **`before` was first asked from another directory than live's checkout**, and said so in its
  first line (0187's Status).
- **With it on live:** the fixes of 2026-12-26 (0093's Status), and *who writes* behind its two
  switches, which nothing in the deploy's steps sets.
- **alpha.49's `afternoon` was never asked.** It was due after the daily duties of 2026-12-26,
  the day alpha.49 took (the entry below names the day after, a day late), and alpha.50 took
  before it was asked.
- Open: `afternoon` for alpha.50, after the daily duties of 2026-12-27, and its copy, until the
  update is proven.

**2026-12-26, records: live runs alpha.49 (T6), reversible from alpha.48.** Read from what the
owner pasted and said; times are UTC.
- **alpha.49 took on 2026-12-26 at 09:38**, six minutes after its release was published (Release
  run 51928222147, at 09:32). It is reversible over alpha.48: no migration came with it.
- **`after` said ok to all twenty-one checks.** It names a copy taken before alpha.49, on its
  first day.
- **The outside probe ended green at 09:42** (run 51929592501), started on the owner's word (*"go
  probe"*). The hold was lifted while it still ran (*"Hold is off"*), where the sheet puts the
  probe first. It noted once more that the variable for the front's ports was set and no longer
  read, and the owner deleted that variable the same morning.
- **With it the fix for letting somebody in is on live** (0093's Status): the owner met the fault
  that morning and asked for the fix in this release.
- **alpha.48's `afternoon` was never asked.** alpha.49 took before the daily duties of the day it
  was due.
- Open: `afternoon` for alpha.49, after the daily duties of 2026-12-27, and its copy, until the
  update is proven.

**2026-12-25, records: live runs alpha.48 (T6), one-way from alpha.46.** Read from what the owner
pasted and said; times are UTC.
- **alpha.48 took on 2026-12-25 at 23:44**, half an hour after its release was published (Release
  run 51858683934, at 23:14). It is one-way over alpha.46, by the two managed migrations alpha.47
  brought (0077 and 0078) and alpha.48 carries: alpha.47 was released that afternoon and never ran
  on live. The deploy took a copy of its own first, since alpha.46 was proven that afternoon and its
  copy was gone (the entry of that day, below).
- **`after` said ok to twenty of its twenty-one checks at once**: the deploy and its line in the
  log, the copy, the api and the worker on the tag's commit, both migration chains at the tag's last
  file with the two new ones applied under the hold, and no refusal over the schema. The
  twenty-first, the visits, wants ten minutes after a deploy and was asked sooner; asked again, it
  passed (the owner: *"All ok, runner on, hold lifted"*).
- **The outside probe was green at its first run with the rule that asks a port what it is** (run
  51866259092, at 23:47; T3 (c), the entry below). It stopped on nothing. It notes that
  `EXPOSURE_PROBE_FRONT_PORTS` is still set and no longer read; deleting the variable is the owner's
  step.
- **Open.** `afternoon`, after the daily duties of 2026-12-26. The copy taken before alpha.48 goes
  once a pass proves the update, or after day 6.

**2026-12-25, later: the outside probe asks a port what it is (T3 (c)), for alpha.47.** The owner,
asked on 2026-12-25 whether to change it: *"Yes, ask the port"*.
- **What was so.** A port that answered on the front's address failed the probe unless the owner had
  listed it in a repository variable (`EXPOSURE_PROBE_FRONT_PORTS`), after a capture on the machine
  had shown that nothing arrived. The front is NetBird's shared proxy and holds ports for others, so
  the list grew by hand: one port on 2026-10-29, five on 2026-11-21, more on 2026-12-24, which cost
  five red runs in one day for ports that were the front's own.
- **What is so now.** On an address a production name resolves to, and only there, a tried port that
  answers is asked what it is, and fails when the answer is one of live's own services: PostgreSQL
  (its SSLRequest), the job dashboard's TLS front (a certificate from Caddy's own local CA), the app
  and the API (a build stamp at `/version.json` and at `/api/version`), the sign-in service (the
  discovery document, asked by the issuer's own name, live's and the OTA stack's), the status page
  (its own list, with a row of the stack's group), or a first page that names Ownpace. The HTTP
  questions are asked plainly, and over TLS where the port finished a handshake. A question that
  could not be put fails, as before. Any other answer is a note. The variable is no longer read;
  set, the probe says once that it can be deleted, which is the owner's step.
- **Unchanged.** The machine's own address, and an address only the OTA names resolve to, are asked
  nothing: there every answer fails. The ports tried are those either stack publishes and live's
  own; the list of the front's ports added none that either publishes.
- **What it cannot see**, said in the script's header: a service that answers none of these
  questions (the mail catcher and the demo's two servers, which are the OTA stack's), and whose a
  recognised answer is: somebody else's PostgreSQL, or build stamp, on one of these ports fails the
  probe too, and is then looked at on the machine (`docs/managed-bring-up.md`, step 5).
- **Each question is held to the product** (`scripts/a-probe-that-knows-its-own-services.unit.test.ts`):
  the API's own build identity, the file the web build writes, the app's own first page, the group
  the status page's configuration gives its rows and the smoke reads by, and the issuers' names. The
  HTTP question itself runs against servers on loopback, plain and over TLS with a certificate made
  for the run.
- **Not dispatched yet.** The probe runs on the owner's *go*; its first run with this rule is the
  one after the next deploy of live.

**2026-12-25, later, records: alpha.46 is proven (T6).** Docs only; times are UTC.
- **`afternoon` said ok to all its checks**, after the daily duties passed at 13:17: the deploy took
  at 08:23, the hold was lifted since, the runner was on again with this tag's list, and the copy
  was still kept, for want of a pass since the deploy.
- **A pass that started after the deploy succeeded at 13:26**: the owner's test migration from a
  Microsoft account, which copied both of its marked mails (0162's Status). The box checks then
  deleted the copy and mailed *Update proven*.
- **The copy was the one taken before alpha.45**, on 2026-12-24 at 21:03. alpha.45 was replaced
  before it was proven, so alpha.46's deploy kept its copy and took no second one
  (`copy-before-update.sh`, *a copy is here already*). Live holds no copy until alpha.47's deploy
  takes one, right before its migrations.

**2026-12-25, records: live runs alpha.46 (T6).** Docs only; times are UTC.
- **alpha.46 took on 2026-12-25**, after its release was published at 08:18 (run 51752400746) and
  before 08:34, reversible over alpha.45: no migration and no pin moved. The deploy's own checks
  answered.
- **The outside probe was green at the first run** (run 51756107154, at 08:35), with the list of
  the front's ports as it stood since 2026-12-24. The hold's last lift reads 08:34.
- **Open:** `afternoon` for alpha.46, due after the daily duties of 2026-12-25 (0187 T6), and what
  the owner's test migration from a Microsoft account reads on live (0162), which no lane can.
- **The next deploy is one-way**: alpha.47 carries two managed migrations (0146's Status).

**2026-12-25, records: live runs alpha.45, after alpha.44 the evening before (T6).** Docs only; times
are UTC. The entry of 2026-12-24 below planned alpha.43 for the evening of 2026-12-25. The owner
skipped it as well and took alpha.44 the evening it was tagged (*"We indeed skip deployment of 43,
and go with 44"*, 2026-12-24).
- **alpha.44 took on 2026-12-24 at 18:00**, one-way over alpha.37, past alpha.38 to alpha.43. The
  copy of 19 December was on its last day, on which no take goes through, so the owner ended it by
  hand first (docs/security-fix-fast-path.md, *The copy's last day*), and the deploy took a fresh
  one. `deploy-check.sh` said `before` and `after` for the first time (0187).
- **The outside probe was red five times before it was green** (run 51647918299). More ports answered
  on the front's address than the probe's list knew. They are the shared front's own and none of
  live's: the owner looked at each on the front's dashboard and by a capture on the machine, and
  listed them. Two of the five were red because a value was saved in the other variable's box. The
  secret that named a host of its own for the probe was deleted on purpose: it held an address the
  probe's runner cannot reach. The hold was lifted at 19:02.
- **The update was proven the same evening**: a pass that started after the lift succeeded, and the
  box checks deleted the copy and mailed *Update proven*.
- **alpha.45 took at 21:05**, reversible over alpha.44: no migration and no pin moved. `after` said
  ok to all 21 checks, the probe was green on that commit (run 51669103276), and the hold was lifted.
- **Live has a Cirrux client of its own** since that deploy (0160): files can go to Cirrux Drive
  from live.

**2026-12-24: live takes alpha.43 from 2026-12-25 at 18:12, and skips alpha.38 to alpha.42 (T6).**
Docs only; times are UTC. alpha.43 was tagged this afternoon (0146). The entry of 2026-12-23 below
holds for it: one-way over alpha.37, the same first possible moment and for the same reason, and the
runner's own list in the same window. What came since alpha.40:
- **Two more managed migrations**, 0075 and 0076, as one-way as 0074.
- **Three containers are recreated once**: Postgres, which takes 200 connections now, and the
  identity provider and the status page, whose images are pinned by digest since alpha.42. The
  identity provider also gets the limit on wrong sign-in codes.
- **No `.env` change**, and `deploy-live.sh` and `deploy-check.sh` are alpha.42's.
- **The outside probe** is step 10 of the bring-up's *A deploy, step by step*, before the hold is
  lifted, as the entry below says.

**2026-12-23, later: the outside probe is a step of every deploy of live (T3 (c)).** It stays
dispatch only (open question 6), and no step of a deploy named it. The bring-up's *A deploy, step by
step* has it as step 10 now, once and green before the hold is lifted, and `docs/release.md` §5
lists it. The daily clock watch says when the last green run on `main` is older than 14 days (0142).

**2026-12-23: live takes alpha.40 from 2026-12-25 at 18:12, and skips alpha.38 and alpha.39
(T6).** Docs only; times are UTC. alpha.40, folded on 2026-12-23 (#2471), is one-way over alpha.37
by ledger 0077 and managed 0074, which came with alpha.39, and by the identity provider's pin,
Zitadel v4.20.6 to v4.23.2 (#2375). So its deploy waits for 2026-12-25 at 18:12, as the entry of
2026-12-22 below says for alpha.39: before 2026-12-24 at 18:12 a take would keep the copy before
alpha.33 as the way back, and from then until 2026-12-25 at 18:12 a take refuses. From then the
take deletes that copy and takes its own, which holds the identity provider's database
(`dump-idp.sh --dir`), the way back from v4.23.2.
- **The first deploy that runs `deploy-check.sh`** (0187): `before` from the tag's copy in git's
  objects, since alpha.37's checkout has none, and `after` and `afternoon` from the checkout at the
  tag (the bring-up's *A deploy, step by step*).
- **No `.env` change.** The identity provider reads the same `ZITADEL_MASTERKEY` from its
  environment since alpha.39 (#2461), and the demo Nextcloud's admin password is the demo's, which
  live does not run. None of the three images built on the machine moved since alpha.37.
- **The runner's own list (0006 §AF)**, installed in the same window: with the runner stopped,
  `install-job-hook.sh` from the checkout at the tag, its `--check`, and `chmod 700 ~/.persistent`;
  the runner's start after the deploy takes the hook. A dispatch of `e2e-live-target.yml` on a
  branch then shows it refusing.
- **Live's key rotation (0186 T8)** follows this deploy (the owner, 2026-12-23: *"4: yes, after"*).

**2026-12-22, morning: live runs `v0.2.0-alpha.37`, one-way over alpha.33 by managed 0073 and
pg-boss's job schema, with the copy of alpha.30's databases as its way back (T6).** The owner
deployed it the morning after its tag and before the first invitation (*"We launch Tuesday
morning"*), in one run of alpha.33's `deploy-live.sh`, the checkout's, from a run card that put the
sheet's checked blocks into ten pastes. Live never took alpha.34, alpha.35 or alpha.36, so this
deploy carries their changes too. Times are UTC, on 2026-12-22 unless a day is named. No values.

- **The deploy log (T6 step 9).** 2026-12-22, `v0.2.0-alpha.37`: took at 07:22:42; one-way.
  - The tag is tag object `d37a5a3c…` on `6100ffa9` (the fold, #2451), made on 2026-12-21 at 21:20
    by Release run 50901422870, after its preflight (run 50901202124). Its message names *Proved by:
    CI run #7453, Security Scan run #7720 on main, its image scan, Security Scan run #7721,
    windows-payload run #129* and the gate scan, run 50901663480.
  - The owner waived its counted nights in standing words (`WAIVER_VERSIONS`, #2451). Block 6d cited
    the tag message's waiver line in `deploys.log` at 07:28:26.
  - One-way, as the dry run said, for two reasons: managed migration 0073 (#2450), and pg-boss's
    version, from 12.41.0 to 12.43.0, with its job schema from 48 to 49 (#2443). No ledger
    migration, no identity-provider pin, no key and no unit moved. The database's, the pooler's and
    the site's images were renamed (#2445, #2447), and the api's, the worker's and the web app's
    images moved.
- **The self-hosted runner, stopped for the deploy (R1)**, after a check that it ran no job, and
  started again at R2, after the hold went off.
- **What block 4 builds from (R1b)**, all before the hold: the database's and the pooler's new
  images were on the machine already, built for the OTA stack on 2026-12-21; the site's nginx was
  built by name; Node's base, the runtime base, the web's nginx base and GoAccess's Alpine 3.25.1
  were fetched; Alpine's mirror answered. The new database image carries the running database's ICU
  and musl, so no index needed rebuilding.
- **Read-only checks first (0a to 0e)**, each as the sheet expects. The copy before alpha.33 was on
  day 3 of 7 and not proven, and the take's dry run kept it; the daily duties of 2026-12-21 passed,
  the line in which they keep the copy again missing from what 0a reads of their log.
  `check-env-agreement.sh` passed on live's `.env`. The app answered through the front with
  alpha.33's commit. The first paste, about 20 KB, was cut off by the terminal in its last block,
  which was then pasted alone; every later paste was kept well under that.
- **The hold (T6 step 2)** went on at 07:04:49, with no pass in flight. The site's visits since the
  last daily duties were counted by hand just before it (2b), before block 4 made the site's
  container again.
- **The stored credentials (2e and 6h)** were read before and after, by format and key, as the sheet
  expects: the counts the same after as before, the key the api and the worker hold the one `.env`
  names, no previous key set, and `rotate-secret-key.sh check` exiting 0. No key changed.
- **The dry run (block 3)** exited 0 and said one-way, naming 0073 and pg-boss's version and schema
  and nothing else. The take would keep the copy before alpha.33 and take none.
- **The deploy shell.** The `tmux` session of alpha.33's deploy was still there, stuck in a paste
  cut off on 2026-12-19; it was cleared, and block 4 ran from a line that first checked, in that
  shell, what 2d asks: tmux, Node 26, pnpm 11.29.1, the umask and no `OWNPACE_JOB_RUNNER`.
- **The take (block 4)** at 07:22:42: one-way. The database and the pooler were made again on their
  new images, inside the hold, and the api, the web app and the worker on alpha.37's; the api
  applied 0073 as it started, at 07:21:31, and the worker moved pg-boss's job schema to 49. The
  site's container was made again on its new image at 07:22:11. The identity provider ran on as it
  was. The app answered with alpha.37's commit, and every check after the bring-up passed.
- **The copy (block 5)**: none was taken. The copy before alpha.33, of alpha.30's databases, is
  kept, its entries and note unchanged: its last day starts on 2026-12-24 at 18:12, it can go from
  2026-12-25 at 18:12, and the daily duties delete it at their run on 2026-12-26, or the box checks
  once a pass proves this deploy. The owner accepted that way back on 2026-12-21 (*"Yes"*).
- **After the take (blocks 6a to 6i):**
  - the api and the worker at `6100ffa9`, on pg-boss: Node 26.15.0, `libc6` 2.41-12+deb13u6, and no
    system OpenSSL; the worker at its size;
  - the database and the pooler on their new images, made again inside the hold; the database, the
    pooler, the web image and the site's nginx with OpenSSL 3.5.10-r0 and BusyBox 1.37.0-r35;
  - the site's container as `101:101`, healthy since 07:22:11, and answering from inside;
  - 17 job queues, none failed, and the tick holding while the hold was on; no schema refusal in the
    worker's or the api's logs;
  - PostgreSQL 18.7, pg-boss's schema at version 49 with its index `job_common_i18` valid, the
    ledger chain to 0076 and the managed chain to 0073; ledger 0076 and managed 0071 and 0072
    applied on 2026-12-19 at 19:13:54 and 0070 at alpha.26's time, so the database is the one that
    ran; `site_visit_day` with row security forced;
  - the site served from the tag, exactly as the sheet expects: the texts at 1.0 with their new
    dates and the owner's word in privacy §5, the tester guide's two changes, the four plans counted
    in people, the sitemap and the structured data;
  - the identity provider on v4.20.6, still accepting its provisioning token; the owner's own
    sign-in to live working, the plans offered at the door with no Extra large, and the Support page
    with the *Numbers* card above *Records*;
  - the website's visits in live's database (6i): the count by hand failed first, since the site's
    new container had served nobody through the public name yet (fixed by #2452); after one visit it
    passed and wrote every day `totals.tsv` keeps. The box checks' ten-minute count wrote today and
    yesterday from 07:30 on; its run at 07:20, inside block 4 and before 0073 existed, said `not
    counted`, as the sheet expects.
- **The hold went off (block 7)** at 07:48:09, after 43 minutes and 20 seconds, ahead of R2 and of
  the owner's look in the browser; nothing ran in between, and both followed as the sheet expects.
  7b's checks were as the sheet expects: no hold open, no pass in flight, the box checks on time,
  and the copy as block 5 showed it.
- **The first daily duties after the deploy (7c and 7d)**, read on 2026-12-22 after 14:00:
  - They ran that afternoon from alpha.37's checkout, and all 8 duties passed. The visits duty
    counted on GoAccess's image that 6i built on Alpine 3.25.1, with BusyBox 1.38.0-r13 and no
    OpenSSL, wrote the totals by day and by week and the page drawn from them, and wrote the day
    totals into live's database, for the *Numbers* card. The line in which the duties keep the copy
    before alpha.33, on day 3 of 7, was again missing from what 7c reads of their log; the copy was
    as block 5 showed it, its entries and its note unchanged.
  - 7d: the 17 job queues on pg-boss, none failed, and `operator.sh jobs` exiting 0.
- **Next.** alpha.38, tagged on 2026-12-22 and without a migration, is deployed before 2026-12-24 at
  18:12, the first deploy that runs `deploy-check.sh` (0187 T6). The copy before alpha.33 is kept
  until a pass proves this deploy or its days are up: from its last day, 2026-12-24 at 18:12, every
  take refuses but a deploy of alpha.30, the release it holds. From 2026-12-25 at 18:12, six days
  less an hour after it was taken, a take deletes it first, as the daily duties would at their run
  on 2026-12-26 at 13:17, and then takes a copy of its own (`cmd_take` in
  `copy-before-update.sh`; this line said until 2026-12-22 that only that run deleted it). alpha.39,
  tagged on 2026-12-22, is one-way by ledger 0077 and managed 0074, so its deploy, or alpha.40's,
  waits for 2026-12-25 at 18:12: before 2026-12-24 at 18:12 a take would keep this copy as its way
  back, the databases as they were on 2026-12-19, and from then a take refuses it. Live's key
  rotation (0186 T8) keeps this copy as its way back, and its `retire` follows the copy's deletion.

**2026-12-19, evening: live runs `v0.2.0-alpha.33`, one-way over alpha.30 by three migrations and
pg-boss's version, on a copy of alpha.30's databases (T6).** The owner deployed it the evening of
its tag, in one run of alpha.30's `deploy-live.sh`, the checkout's, pasting the sheet's checked
blocks one at a time. Live never took alpha.31 or alpha.32, so this deploy carries their changes
too. Times are UTC, on 2026-12-19 unless a day is named. No values.

- **The deploy log (T6 step 9).** 2026-12-19, `v0.2.0-alpha.33`: took at 19:15:04; one-way.
  - The tag is tag object `255d6784…` on `f61efd16` (the fold, #2425), made on 2026-12-19 at
    16:47 by Release run 50512900916. Its message names *Proved by: CI run #7356, Security Scan
    run #7608 on main, its image scan, Security Scan run #7609, windows-payload run #118* and the
    gate scan, run 50513023157.
  - The owner waived its counted nights (`WAIVER_VERSIONS`, #2407, in the owner's words of
    2026-12-18). Block 6d cited the tag message's waiver line in `deploys.log` at 20:00:03.
  - One-way, as the dry run said, for two reasons: three migrations, ledger 0076 and managed 0071
    and 0072, and pg-boss's version, from 12.40.1 to 12.41.0 (#2367); its job schema stayed at
    version 48. alpha.30's script does not know alpha.32's rule for format 2, so its dry run did not
    name it: from the first stored credential written after this deploy, alpha.30 could not read
    it either. No identity-provider pin, no key and no unit moved. Images moved for the api and the
    worker, on Node 26.15.0 and their runtime base with `libc6`'s fix, and for the web app; the
    database's, the pooler's and the site's nginx did not, so live built none of the three.
- **The self-hosted runner, stopped for the deploy (R1)** at 18:50, after a check that it ran no
  job, so no E2E run could start on the Docker daemon live shares, and started again at R2,
  after the hold went off.
- **What block 4 builds from (R1b)**: Node's new base and the api's and the worker's new runtime
  base, fetched before the hold; Alpine's mirror answered.
- **Read-only checks first (0a to 0e)**, each as the sheet expects. The copy before alpha.30 had
  gone, as alpha.30's block 5 said it would; the daily duties passed; and neither migration would
  refuse anything on live's data. `check-env-agreement.sh` passed on live's `.env`. The app
  answered through the front with alpha.30's commit.
- **The hold (T6 step 2)** went on at 18:52:25, with no pass in flight. The site's visits since the
  last daily duties were counted by hand inside it (2b), before block 4 made the site's container
  again.
- **The stored credentials (2e and 6h)** were read before and after, by format and key, as the
  sheet expects: the counts the same after as before, the key the api and the worker hold the one
  `.env` names, no previous key set, and `rotate-secret-key.sh check` exiting 0. No key changed.
- **The dry run (block 3)** exited 0 and said one-way, naming the three migrations and pg-boss's
  version and nothing else. The take would take the copy.
- **The take (block 4)** at 19:15:04: one-way. The database and the pooler ran on as they were,
  since neither image moved; the api, the web app and the worker were made again on alpha.33's
  images, and the api applied the three migrations as it started, at 19:13:54. The site's
  container was made again on alpha.30's image with the tag's `www-nginx.conf`. The identity
  provider was made again on its pin, as the sheet expects when the sign-in token's duty has
  written a new date. The app answered with alpha.33's commit, and the exposure check passed.
- **The copy before alpha.33 (block 5)** was taken at 19:12:35, 5 entries, of alpha.30's databases,
  the identity provider's included. The daily duties keep it for at most 7 days: its last day
  starts on 2026-12-24 at 18:12, it can go from 2026-12-25 at 18:12, and the daily duties delete
  it at their run on 2026-12-26.
- **After the take (blocks 6a to 6h):**
  - the api and the worker at `f61efd16`, on pg-boss: Node 26.15.0, `libc6` 2.41-12+deb13u6, and
    no system OpenSSL; the worker at its size;
  - the database and the pooler up since before the deploy, on the same images; the database, the
    pooler, the web image and the site's nginx with OpenSSL 3.5.10-r0 and BusyBox 1.37.0-r32, the
    findings accepted to 2027-01-02 until Alpine serves the fix for both architectures the images
    are built for (#2418, #2400);
  - the site's container as `101:101`, healthy since 19:14:33;
  - 17 job queues, none failed, and the tick holding while the hold was on; no schema refusal in
    the worker's or the api's logs;
  - PostgreSQL 18.7, pg-boss's schema at version 48, the ledger chain to 0076 and the managed
    chain to 0072, applied at 19:13:54, and 0070's applied time the one alpha.26's deploy wrote, so
    the database is the one that ran; the switch 0076 drops gone, its index there, no plan record of
    Extra large, and 0072's function there;
  - the site served from the tag, as the sheet expects: the plans counted in people, the estimate's
    addresses sent to the pricing pages, the sitemap and the structured data, Apple's export, and
    the terms' §6 and the privacy policy's §4.4 and §11 at 1.0;
  - the identity provider on v4.20.6, the owner's own sign-in to live working, the four plans in
    the app with no Extra large, and the Support page's three buttons under *Records*.
  - The first connection to a provider under TLS 1.3 from live (#2349) is the next pass's.
- **The hold went off (block 7)** at 20:10:34, after 1 hour, 18 minutes and 9 seconds. 7b's checks
  were as the sheet expects: no hold open, no pass in flight, the box checks on time, and the copy
  as block 5 showed it.
- **The first daily duties after the deploy (7c and 7d)**, on 2026-12-20:
  - They ran at 13:17 from alpha.33's checkout, and all 8 duties passed. The visits duty built
    GoAccess's image anew on Alpine 3.25.0, with BusyBox 1.38.0-r9 and no OpenSSL, and the totals by
    day and by week and the page drawn from them are both there. The line in which the duties keep
    the copy before alpha.33, on day 1 of 7, was again missing from what 7c reads of their log; the
    copy was as block 5 showed it, its entries and its note unchanged.
  - 7d: the 17 job queues on pg-boss, none failed, and `operator.sh jobs` exiting 0.
- **Next.** The copy before alpha.33 is kept until it is proven or its days are up. On its last
  day, from 2026-12-24 at 18:12, every take refuses but a deploy of alpha.30, the release it holds;
  unproven, it is kept by the daily duties of 2026-12-25, which fail and mail, as they must, and
  deleted by those of 2026-12-26, at 13:17. So the next deploy is planned after that run. The credentials key's rotation was rehearsed on the OTA stack on 2026-12-20
  (0186 T7); live's (T8) keeps this copy as its way back, and its `retire` follows the copy's
  deletion.

**2026-12-19: live's deploy builds the images a tag builds on the machine before anything moves, or
refuses (T6), merged for alpha.34.** Merged at 21:15:28 UTC as #2413 (`95f156b2`), with 0119. The
database's and the pooler's images (`managed.yml`) and the site's nginx (`www.yml`) are built on
the machine, each under a name that ends in the hash of its Dockerfile's instructions, and a
release that changes one of those Dockerfiles names an image the machine does not have.
`deploy-live.sh` met that build late, inside the hold for the first two and after the release's
migrations for the third, and live's deploys of alpha.28 and alpha.30 built the images by hand, by
name, before the hold (R1b). Now, among its refusals and before it asks the database for the hold,
the script asks Docker for each image the tag's `managed.yml` builds on the machine, and the tag's
`www.yml` when `WWW_LIVE=true`, and builds what is missing from the tag's own Dockerfile, read from
git's objects and handed to `docker build` on standard input, so the checkout is not touched. The
bring-up and the site step then find the names and build nothing. A build that fails refuses the
deploy (exit 1), naming the image, with Docker's last words and nothing moved; so do a Docker it
cannot ask, a tag without the Dockerfile its `build:` names, and a build that leaves the machine
without the name. `--dry-run` builds nothing and names what the deploy would build. It never builds
a name the machine already has.

**From which deploy on.** A deploy runs the script of the release live is on, so the first deploy
that builds the images this way is the one after the deploy that moves live onto the first release
that carries #2413. That deploy is run by the release before it and builds them where it always
did: for that one deploy, the images are built by hand, by name, before the hold, as before. The
script's header and `docs/managed-bring-up.md` (*The images a release builds on this machine*, the
list of refusals and the `--dry-run` paragraph) say so.
`scripts/a-deploy-from-a-named-tag.unit.test.ts` has 24 new cases, all failing against the script
as it was; nothing in the change ran against a real Docker.

**2026-12-06, evening: live runs `v0.2.0-alpha.30`, one-way over alpha.28 by pg-boss's version
alone, on a copy of alpha.28's databases (T6).** The owner deployed it the evening of its tag, in
one run of alpha.28's `deploy-live.sh`, the checkout's, pasting the sheet's checked blocks one at
a time. Live never took alpha.29, so this deploy carries alpha.29's changes too. Times are UTC, on
2026-12-06 unless a day is named. No values.

- **The deploy log (T6 step 9).** 2026-12-06, `v0.2.0-alpha.30`: took at 20:40:06; one-way.
  - The tag is tag object `628803d7…` on `3a1d1ae5` (the fold, #2337), made on 2026-12-06 at
    14:00 by Release run 47657967115. Its message names *Proved by: CI run #7109, Security Scan
    run #7330 on main, its image scan, Security Scan run #7332, windows-payload run #103* and the
    gate scan, run 47658095931.
  - The owner waived its counted nights (`WAIVER_VERSIONS`, #2338, in the owner's words of
    2026-12-06). Block 6d cited the tag message's waiver line in `deploys.log` at 20:45:33.
  - One-way, as the dry run said, for one reason: pg-boss's version moved from 12.40.0 to
    12.40.1 (#2330). Its job schema stayed at version 48, and no migration moved in either chain;
    no identity-provider pin, no key, no unit, no page added. The privacy texts changed only in
    their internal note on the visits, which the site does not publish (6f read it absent). Two
    images moved: the site's nginx, a local build named by the hash of its instructions, which now
    ends as `101:101` (#2321), and Node 26.14.0 under the api and the worker (#2330). Of the
    scripts the deploy and its checks run, four changed: `nginx/Dockerfile` and `www.yml` with the
    site's image, `operator.sh` by its new verb `numbers` (#2323), and `site-visits.sh` by the
    visits' totals by day and by week (#2320).
- **The self-hosted runner, stopped for the deploy (R1).** It was stopped after a check that it
  ran no job, so no E2E run could start on the Docker daemon live shares, and it started again at
  R2.
- **The site's new image, built by name before the hold (R1b)**, from Docker Hub and Alpine's
  mirror, its user `101:101`; Node's base was fetched for the api's and the worker's builds.
- **Read-only checks first (0a to 0d)**, each as the sheet expects. The line in which the daily
  duties keep the copy before alpha.28 was again missing from what 0a reads of their log, while
  `all 8 duties passed` was there.
- **The hold (T6 step 2)** went on at 20:29:31, with no pass in flight. The site's visits since the
  last daily duties were counted by hand inside it (2b), before block 4 made the site's container
  again.
- **The dry run (block 3)** exited 0 and said one-way, naming pg-boss's version and nothing else.
  - 3a deleted the copy taken before alpha.28 (5 entries, of alpha.26's databases), on the
    owner's yes of 2026-12-06. The take would otherwise have kept that copy and taken none of
    alpha.28's.
  - 3b as the sheet expects: the take would now take the copy.
- **The take (block 4)** at 20:40:06: one-way. The database, the pooler and the identity provider
  ran on as they were, since none of their images moved; the api, the web app and the worker were
  made again on alpha.30's images, and the site's container on its new image. The app answered
  with alpha.30's commit, and the exposure check passed.
- **The copy before alpha.30 (block 5)** was taken at 20:37:45, 5 entries, of alpha.28's
  databases, the identity provider's included. The daily duties keep it for at most 7 days: its
  last day starts on 2026-12-11 at 19:37, it can go from 2026-12-12 at 19:37, and the daily
  duties delete it at their run on 2026-12-13.
- **After the take (blocks 6a to 6g):**
  - the api and the worker at `3a1d1ae5`, on pg-boss: Node 26.14.0, ten Debian packages and no
    system OpenSSL; the worker at its size;
  - the database, the pooler and the identity provider up since before the deploy, on the same
    images and the same v4.20.6; the database, the pooler, the web image and the site's nginx
    with OpenSSL 3.5.10-r0 and BusyBox 1.37.0-r32, the database keeping libxml2 2.13.9-r5;
  - the site's container on its new image as `101:101`, every process in it as uid 101 and none
    as root, healthy since 20:39:35 and answering from inside. GEN-21 of the outside check of
    2026-12-05 (0006 §Z), fixed by #2321, is fixed on live from here;
  - 17 job queues, none failed, and the tick holding while the hold was on; no schema refusal in
    the worker's or the api's logs;
  - PostgreSQL 18.7, pg-boss's schema at version 48, no ledger migration after 0075, and managed
    migrations to 0070 with no new one; 0070's applied time the one alpha.26's deploy wrote, so
    the database is the one that ran;
  - the site served from the tag, as the sheet expects: the legal texts at their versions and
    dates, §9's row and the country line in both languages, the four plans and no page naming
    Extra large, and the calculator's hash the same in the site's config and in its header on
    both calculator pages;
  - the identity provider with its organisations as `setup-zitadel.sh` expects them, and the
    owner's own sign-in to live working.
- **The hold went off (block 7)** at 20:49:48, after 20 minutes and 17 seconds. 7b's checks were as
  the sheet expects: no hold open, no pass in flight, the box checks on time, and the copy as
  block 5 showed it. `operator.sh numbers`, new in this deploy, answered and exited 0; its numbers
  are the owner's.
- **The first daily duties after the deploy (7c and 7d)**, on 2026-12-07:
  - They ran at 13:17 from alpha.30's checkout, and all 8 duties passed. The visits duty ran
    alpha.30's `site-visits.sh` for the first time: the totals by day and by week and the page
    drawn from them are both there. GoAccess's image did not move: BusyBox 1.37.0-r32, and no
    OpenSSL. The line in which the duties keep the copy before alpha.30, on day 1 of 7, was again
    missing from what 7c reads of their log; the copy was as block 5 showed it, its entries and
    its note unchanged.
  - 7d: the 17 job queues on pg-boss, none failed, and `operator.sh jobs` exiting 0.
- **Next.** The copy before alpha.30 has its last day from 2026-12-11 at 19:37: the next deploy
  comes before then, or once the copy can go, from 2026-12-12 at 19:37.

**2026-12-05, morning: live runs `v0.2.0-alpha.28`, reversible from alpha.26, on a copy of
alpha.26's databases (T6).** The owner deployed it two days after its tag, in one run of
alpha.26's `deploy-live.sh`, the checkout's, pasting the sheet's checked blocks one at a time.
alpha.27 was tagged without a deploy, on the owner's word of 2026-12-02, so this deploy carries
alpha.27's changes too. Times are UTC, on 2026-12-05 unless a day is named. No values.

- **The deploy log (T6 step 9).** 2026-12-05, `v0.2.0-alpha.28`: took at 07:30:07; reversible.
  - The tag is tag object `296dc795…` on `a9e97bf1` (the fold, #2313), made on 2026-12-03 at
    15:04 by Release run 47133362319. Its message names *Proved by: CI run #7044, Security Scan
    run #7250 on main, its image scan, Security Scan run #7252, windows-payload run #96* and the
    gate scan, run 47133758505.
  - The owner waived its counted nights (`WAIVER_VERSIONS`, #2315, in the owner's words of
    2026-12-01 for alpha.27 and alpha.28). Block 6d cited the tag message's waiver line in
    `deploys.log` at 07:37:41.
  - Reversible, as the dry run said: no migration in either chain, no identity-provider pin, and
    pg-boss's version and schema version as they were; no key, no unit, no legal text or page.
    Three images moved, each a local build named by the hash of its instructions: the
    database's and the pooler's, with OpenSSL 3.5.10-r0 and BusyBox 1.37.0-r32 (#2279, #2301),
    and the site's nginx, built here since #2308. Of the scripts the deploy and its checks run,
    `copy-before-update.sh` changed in its `since`, GoAccess's Dockerfile, `www.yml` and
    `nginx/Dockerfile` with the images, and `deploy-live.sh`, `bootstrap-managed.sh` and
    `site-visits.sh` in comments and one message each.
- **The self-hosted runner, stopped for the deploy (R1).** It was stopped after a check that it
  ran no job, so no E2E run could start on the Docker daemon live shares, and it started again at
  R2, after the lift.
- **The three new images, built by name before the hold (R1b).** The database's and the pooler's
  were on the machine already, made on 2026-12-02; the site's nginx was built then, from Docker
  Hub and Alpine's mirror, so block 4 had only to make the three containers again.
- **Read-only checks first (0a to 0d)**, each as the sheet expects. 0a also read the count
  alpha.26's sheet had left open (its 7e): no organisation has two erasure requests standing, or
  two purged. The line in which the daily duties keep the copy before alpha.26 was again missing
  from what 0a reads of their log, while `all 8 duties passed` was there.
- **The hold (T6 step 2)** went on at 07:16:27, with no pass in flight. The site's visits since the
  last daily duties were counted by hand inside it (2b), before block 4 made the site's container
  again.
- **The dry run (block 3)** exited 0 and said reversible.
  - 3a deleted the copy taken before alpha.26 (5 entries, of alpha.25's databases), on the
    owner's yes of 2026-12-01. The take would otherwise have kept that copy and taken none of
    alpha.26's.
  - 3b as the sheet expects: the take would now take the copy.
- **The take (block 4)** at 07:30:07: reversible. The bring-up made the database again on its new
  image, then the pooler; the app answered with alpha.28's commit, the exposure check passed, and
  the site was built again from the tag and served from the new nginx build.
- **The copy before alpha.28 (block 5)** was taken at 07:27:20, 5 entries, of alpha.26's
  databases, the identity provider's included. The daily duties keep it for at most 7 days: its
  last day starts on 2026-12-10 at 06:27, it can go from 2026-12-11 at 06:27, and the daily
  duties delete it at their run on 2026-12-11.
- **After the take (blocks 6a to 6g):**
  - the api and the worker at `a9e97bf1`, on pg-boss: Node 26.13.1, ten Debian packages and no
    system OpenSSL; the worker at its size;
  - the database, the pooler and the site made again in the hold on their new images, each with
    OpenSSL 3.5.10-r0 and BusyBox 1.37.0-r32, the database keeping libxml2 2.13.9-r5; the web
    image with the same versions from Alpine's mirror; the identity provider made again on the
    same v4.20.6;
  - 17 job queues, none failed, and the tick holding while the hold was on; no schema refusal in
    the worker's or the api's logs;
  - PostgreSQL 18.7, pg-boss's schema at version 48, no ledger migration after 0075, and managed
    migrations to 0070 with no new one; 0070's applied time the one alpha.26's deploy wrote, so
    the database is the one that ran;
  - the site served from the tag, as the sheet expects: the legal texts at their versions and
    dates, §9's row and the country line in both languages, the four plans and no page naming
    Extra large, and the calculator's hash the same in the site's config and in its header on
    both calculator pages;
  - the identity provider with its organisations as `setup-zitadel.sh` expects them, and the
    owner's own sign-in to live working.
- **The hold went off (block 7)** at 07:41:11, after 24 minutes and 44 seconds. The owner lifted it
  after 6g and before R2, the other way round from the sheet, which changed nothing: the runner
  started again right after. 7b's checks were as the sheet expects: no hold open, no pass in
  flight, the box checks on time, and the copy as block 5 showed it.
- **The first daily duties after the deploy (7c and 7d)**, the same afternoon:
  - They ran at 13:17 from alpha.28's checkout, and all 8 duties passed. The visits duty built
    GoAccess's image again from the tag's Dockerfile: BusyBox 1.37.0-r32, and no OpenSSL. The line
    in which they keep the copy before alpha.28, on day 1 of 7, was again missing from what 7c
    reads of their log; the copy was as block 5 showed it, its entries and its note unchanged.
  - 7d: the 17 job queues on pg-boss, none failed, and `operator.sh jobs` exiting 0.
- **Next.** The copy before alpha.28 has its last day from 2026-12-10 at 06:27: the next deploy
  comes before then, or once the copy can go, from 2026-12-11 at 06:27.

**2026-12-01, afternoon: live runs `v0.2.0-alpha.26`, one-way over alpha.25 by managed migration
0070 and pg-boss's job schema 48, on a copy of alpha.25's databases (T6).** The owner deployed it
the afternoon of its tag, in one run of alpha.25's `deploy-live.sh`, the checkout's, pasting the
sheet's checked blocks one at a time. Times are UTC, on 2026-12-01 unless a day is named. No
values.

- **The deploy log (T6 step 9).** 2026-12-01, `v0.2.0-alpha.26`: took at 15:57:02; one-way.
  - The tag is tag object `92658b65…` on `6dbb16ad` (#2277's squash, the last of the five fixes
    for the outside check's finding), made on 2026-12-01 at 15:09 by Release run 46674673859.
    Its message names *Proved by: CI run #6872, Security Scan run #7061 on main, windows-payload
    run #81* and the gate scan, run 46675354424.
  - The owner waived its counted nights, for this version alone (`WAIVER_VERSIONS`, #2271).
    Block 6d cited the tag message's waiver line in `deploys.log` at 16:00:32.
  - One-way, as the dry run said, by managed migration 0070 (#2277) and pg-boss 12.39.0 to
    12.40.0, its schema 47 to 48 (#2268). No ledger migration, no image pin, no key, no unit.
- **The self-hosted runner, stopped for the deploy (R1)**, as before, and started again at R2,
  after the lift.
- **Read-only checks first (0a to 0d)**, each as the sheet expects. 0a read the daily duties' run
  of 13:17 on alpha.25's checkout, which passed all 8.
- **The hold (T6 step 2)** went on at 15:46:46, with no pass in flight.
- **The dry run (block 3)** refused at first, the hold then 1 minute old, as the script refuses any
  hold younger than 5 minutes; run again after, it exited 0 and said one-way, by 0070 and
  pg-boss's version and schema version.
  - 3a deleted the copy taken before alpha.25 (5 entries, of alpha.23's databases), on the
    owner's yes. The take would otherwise have kept that copy and taken none of alpha.25's.
  - 3b as the sheet expects: the take would now take the copy.
- **The take (block 4)** at 15:57:02: one-way. The app answered with alpha.26's commit, the
  exposure check passed, and the site was built again from the tag and served.
- **The copy before alpha.26 (block 5)** was taken at 15:54:44, 5 entries, of alpha.25's
  databases, the identity provider's included. Its last day would have started on 2026-12-06 at
  14:54; alpha.28's block 3a deleted it on 2026-12-05, on the owner's yes.
- **After the take (blocks 6a to 6g):**
  - the api and the worker at `6dbb16ad`, on pg-boss: Node 26.13.1, ten Debian packages and no
    system OpenSSL; the worker at its size; the database, the pooler and the identity provider
    kept running, not made again, since alpha.26 changes no image of theirs;
  - 17 job queues, none failed, and the tick holding while the hold was on; no schema refusal in
    the worker's or the api's logs;
  - managed migration 0070 applied at 15:55:52, inside the hold and before the take; pg-boss's
    schema at version 48, with the queue table's `paused_on`; no ledger migration after 0075;
  - the site served from the tag, as the sheet expects;
  - the identity provider with its organisations as `setup-zitadel.sh` expects them, and the
    owner's own sign-in to live working.
- **The hold went off (block 7)** at 16:04:21, after 17 minutes and 35 seconds. 7b's checks were
  as the sheet expects, and R2 started the runner again after them.
- **The first daily duties after the deploy (7c, 7d and 7e)**, on 2026-12-02:
  - 7d, read before that day's duties: the 17 job queues on pg-boss, none failed, and
    `operator.sh jobs` exiting 0.
  - 7c, read after the duties: they ran at 13:17 from alpha.26's checkout, all 8 passed, and they
    kept the copy before alpha.26, on day 1 of 7, the line that says so in their log this time;
    the copy was as block 5 showed it.
  - 7e, the count of erasure requests standing or purged twice for one organisation, did not come
    back that day; alpha.28's block 0a read it on 2026-12-05: none of either.
- **Next.** Live skipped alpha.27 and took alpha.28 on 2026-12-05, reversible (the entry above).

**2026-11-30, evening: live runs `v0.2.0-alpha.25`, one-way over alpha.23 by managed migration
0069, on a copy of alpha.23's databases (T6).** The owner deployed it the evening of its tag, in
one run of alpha.23's `deploy-live.sh`, the checkout's, pasting the sheet's checked blocks one at
a time. alpha.24 was tagged without a deploy (0146's Status, 2026-11-30), so this deploy carries
alpha.24's changes too. Times are UTC, on 2026-11-30 unless a day is named. No values.

- **The deploy log (T6 step 9).** 2026-11-30, `v0.2.0-alpha.25`: took at 20:40:56; one-way.
  - The tag is tag object `6281402f…` on `e3b52379` (the fold, #2263), made on 2026-11-30 at
    18:17 by Release run 46481984037. Its message names *Proved by: CI run #6835, Security Scan
    run #7017 on main, windows-payload run #78* and the gate scan, run 46482428279.
  - The owner waived its counted nights, for this version alone (`WAIVER_VERSIONS`, #2251).
    Block 6d cited the tag message's waiver line in `deploys.log` at 20:47:14.
  - One-way, as the dry run said, by managed migration 0069 (the four plans, #2260) alone: no
    ledger migration, no pin, no key, no unit. The api's and the worker's runtime base moved
    (#2259), and of the scripts the deploy and its checks run, `deploy-live.sh`,
    `setup-zitadel.sh`, `stack-kind.sh`, `operator.sh` and `scripts/nginx-config.mjs` changed.
- **The self-hosted runner, stopped for the deploy (R1).** It was stopped after a check that it
  ran no job, so no E2E run could start on the Docker daemon live shares, and it started again at
  R2, after block 6 and before the lift.
- **Read-only checks first (0a to 0d)**, each as the sheet expects. 0a read the daily duties'
  last run, the one started by hand at 14:53, which passed all 8 and kept the copy; 0d read
  live's support address as set, so 0e, which would have put one in, did not run.
- **The hold (T6 step 2)** went on at 20:29:10, with no pass in flight.
- **The dry run (block 3)** exited 0 and said one-way, by 0069 alone.
  - 3a deleted the copy taken before alpha.23 (5 entries, of alpha.22's databases), on the
    owner's yes. The take would otherwise have kept that copy and taken none of alpha.23's.
  - 3b, pasted once before 3a had run, still read that copy as kept, and the sheet stopped there,
    as it should, before block 4. With 3a run, 3b read as the sheet expects: the take would now
    take the copy.
- **The take (block 4)** at 20:40:56: one-way. The app answered with alpha.25's commit, the
  exposure check passed, and the site was built again from the tag and served.
- **The copy before alpha.25 (block 5)** was taken at 20:38:33, 5 entries, of alpha.23's
  databases, the identity provider's included. The daily duties keep it for at most 7 days: its
  last day starts on 2026-12-05 at 19:38, it can go from 2026-12-06 at 19:38, and the daily
  duties delete it at their run on 2026-12-07.
- **After the take (blocks 6a to 6g):**
  - the api and the worker at `e3b52379`, on pg-boss and the new runtime base: Node 26.13.1, ten
    Debian packages and no system OpenSSL; the database, the pooler and the identity provider
    kept running, not made again, since alpha.25 changes no image of theirs;
  - 17 job queues, none failed, and the tick holding while the hold was on; no schema refusal in
    the worker's or the api's logs;
  - managed migration 0069 applied at 20:39:43, inside the hold and before the take, with
    `ceiling_override` there, its row security forced, and nothing in it; pg-boss's schema at
    version 47; no ledger migration after 0075;
  - the site served from the tag: the four plans, by their Dutch names in Dutch, no page naming
    Extra large, §9's new row in both languages, and the calculator's hash the same in its page,
    its script and the site's header;
  - the identity provider with its organisations as `setup-zitadel.sh` expects them, and the
    owner's own sign-in to live working, the support address named before sign-in and the four
    plans offered on the request-access page.
- **The hold went off (block 7)** at 20:53:16, after 24 minutes and 6 seconds. 7b's checks were
  as the sheet expects: no hold open, no pass in flight, the box checks on time, and the copy as
  block 5 showed it.
- **The first daily duties after the deploy (7c and 7d)**, on 2026-12-01:
  - They ran at 13:17 from alpha.25's checkout, and all 8 duties passed. The line in which they
    keep the copy before alpha.25, on day 1 of 7, was again missing from what 7c reads of their
    log, while `all 8 duties passed` was there; the copy was as block 5 showed it, its entries and
    its note unchanged.
  - 7d: the 17 job queues on pg-boss, none failed, and `operator.sh jobs` exiting 0.
- **Next.** alpha.26 followed on 2026-12-01, taking at 15:57, one-way again, by pg-boss's job schema
  48 (#2268) and managed migration 0070 (#2277); its block 3a deleted the copy before alpha.25
  first, on the owner's yes. Its entry follows its first daily duties.

**2026-11-30, evening: E2E (self-hosted)'s test Nextcloud on loopback alone, for alpha.26.** The
later step the entry below names, on the owner's word of 2026-11-30: `deploy/compose/dev.yml`'s
`nextcloud` publishes on 127.0.0.1 only, so a run at the time of the daily duties no longer brings
up a port their `exposure` check refuses. Every host-side caller already asked it on 127.0.0.1,
and a container reaches it by name; `scripts/a-port-published-on-purpose.unit.test.ts` holds
both, and fails with either undone. A run by hand keeps clear of 12:55 to 13:30 UTC all the same.

**2026-11-29, evening: live runs `v0.2.0-alpha.23`, reversible from alpha.22, on a copy of
alpha.22's databases (T6).** The owner deployed it the evening of its tag, in one run of
alpha.22's `deploy-live.sh`, the checkout's, pasting the sheet's checked blocks one at a time.
Times are UTC, on 2026-11-29 unless a day is named. No values.

- **The deploy log (T6 step 9).** 2026-11-29, `v0.2.0-alpha.23`: took at 21:03:58; reversible.
  - The tag is tag object `71b3e947…` on `61f71459` (#2242, `operator.sh testers`, which merged
    after the fold and the waiver on the owner's word), made on 2026-11-29 at 20:17:38 by Release
    run 46305319050. Its message names *Proved by: CI run #6773, Security Scan run #6947 on main,
    windows-payload run #74* and the gate scan, run 46305509162.
  - The owner waived its counted nights, for this version alone (`WAIVER_VERSIONS`, #2241).
    Block 6d cited the tag message's waiver line in `deploys.log` at 21:06:08.
  - Reversible, as the dry run said: no migration in either chain, no pin, no key, no unit, no
    legal text or page. Of the scripts the deploy and its checks run, only `operator.sh` changed,
    its usage and help gaining `testers`.
- **The self-hosted runner, stopped for the deploy (R1).** It was stopped after a check that it
  ran no job, so no E2E run could start on the Docker daemon live shares, and it started again at
  R2, after block 6 and before the lift.
- **Read-only checks first (0a to 0d)**, each as the sheet expects, with one note on 0a: the line
  in which the daily duties keep the copy before alpha.22 was again missing from what 0a reads of
  their log, while `all 8 duties passed` was there.
- **The hold (T6 step 2)** went on at 20:53:50, with no pass in flight.
- **The dry run (block 3)** exited 0 and said reversible.
  - 3a deleted the copy taken before alpha.22 (5 entries, of alpha.20's databases), on the
    owner's yes. The take would otherwise have kept that copy and taken none of alpha.22's.
  - 3b as the sheet expects: the take would now take the copy.
- **The take (block 4)** at 21:03:58: reversible. The app answered with alpha.23's commit, and the
  site was built again from the tag and served.
- **The copy before alpha.23 (block 5)** was taken at 21:01:41, 5 entries, of alpha.22's
  databases, the identity provider's included. The daily duties keep it for at most 7 days: its
  last day starts on 2026-12-04 at 20:01, it can go from 2026-12-05 at 20:01, and the daily
  duties delete it at their run on 2026-12-06.
- **After the take (blocks 6a to 6g):**
  - the api and the worker at `61f71459`, on pg-boss; the database, the pooler and the identity
    provider kept running, not made again, since alpha.23 changes no image of theirs;
  - 17 job queues, none failed, and the tick holding while the hold was on; no schema refusal in
    the worker's or the api's logs;
  - pg-boss's schema at version 47; no ledger migration after 0075; managed migrations 0064 to
    0068 applied, and no new one;
  - the site served from the tag, as the sheet expects;
  - the identity provider with its organisations as `setup-zitadel.sh` expects them, and the
    owner's own sign-in to live working, its support page included.
- **The hold went off (block 7)** at 21:09:15, after 15 minutes and 25 seconds. 7b's checks were as
  the sheet expects: no hold open, no pass in flight, the box checks on time, and the copy as
  block 5 showed it.
- **The first daily duties after the deploy (7c and 7d)**, on 2026-11-30:
  - They ran at 13:17 from alpha.23's checkout and kept the copy before alpha.23, on day 1 of 7;
    the line that says so was in their log this time.
  - One of the eight failed, `exposure`. It named `ownpace-dev-nextcloud`, published on every
    interface: an E2E (self-hosted) run, dispatched by hand at 13:16 for a pull request, had
    brought up the appliance gate's test Nextcloud. The timer's 13:17 keeps clear of the nightly
    runs, not of one dispatched by hand, so a run by hand keeps clear of 12:55 to 13:30. The
    test Nextcloud on loopback alone, so that no run can trip the duty, is a later step, on the
    owner's word.
  - Run again by hand at 14:53, as the incident runbook says for a failed duty
    (`systemctl --user start ownpace-box-duties.service`): all 8 duties passed, `exposure`
    among them, and the copy was kept.
  - 7d: the 17 job queues on pg-boss, none failed, and `operator.sh jobs` exiting 0.
- **Next.** Live goes from alpha.23 to alpha.24. The copy before alpha.23 has its last day from
  2026-12-04 at 20:01: alpha.24's deploy comes before then, or once the copy can go, from
  2026-12-05 at 20:01.

**2026-11-29: live runs `v0.2.0-alpha.22`, one-way over alpha.20 by five managed migrations and
the identity provider's pin, on a copy of alpha.20's databases (T6).** The owner deployed it on
2026-11-29, the morning of its tag, pasting the sheet's checked blocks one at a time. alpha.21 was
tagged without a deploy (0146's Status, 2026-11-27), so this deploy carries alpha.21's changes
too. Times are UTC, on 2026-11-29. No values.

- **The deploy log (T6 step 9).** 2026-11-29, `v0.2.0-alpha.22`: took at 11:42:18 UTC; one-way.
  - The tag is tag object `702e3f3e…` on `6b893c8d` (#2232, the fold), made on 2026-11-29 at
    09:23:43 by Release run 46246947397. Its message names *Proved by: CI run #6747, Security
    Scan run #6917 on main, windows-payload run #71* and the gate scan, run 46247060716.
  - The owner waived its counted nights, for this version alone (`WAIVER_VERSIONS`, #2233).
    Block 6d cited the tag message's waiver line in `deploys.log` at 11:51:23.
  - It is one-way twice over, as the dry run said: managed migrations 0064 to 0068 (alpha.21),
    and the identity provider's pin from Zitadel `v4.20.5` to `v4.20.6` (#2223). pg-boss stays
    at 12.39.0 and its schema at version 47; the ledger chain gains no file.
- **The self-hosted runner, stopped for the deploy (R1).** It was stopped after a check that it
  ran no job, so no E2E run could start on the Docker daemon live shares. It started again at
  R2, after block 6 and before the lift.
- **Read-only checks first (0a to 0d)**, each as the sheet expects, with one note on 0a: the line
  in which the daily duties keep the copy before alpha.20 was again missing from what 0a reads of
  their log, while `all 8 duties passed` was there, as on 2026-11-25 and 2026-11-26.
- **The country (0e).** Before the hold, one line of live's `.env` set `OWNPACE_COUNTRY` to `NL`,
  the country privacy §7 names (#2189). alpha.20 reads no such key. 2d put it in the deploy
  shell too, since alpha.20's script, which ran this deploy, builds the site from that shell.
- **The hold (T6 step 2)** went on at 10:53:30, with no pass in flight.
- **The dry run (block 3)** exited 0 and said one-way, as above. Its test build of the tag's site
  passed, with the country.
  - 3a, on the owner's word (*"3a: yes"*), deleted the copy taken before alpha.20 (5 entries, of
    alpha.18's databases). The take would otherwise have kept that copy and taken none of
    alpha.20's.
  - 3b as the sheet expects: the take would now take the copy.
- **The take (block 4)** at 11:42:18: one-way, with the exposure check clean (notes only).
  - The database's container was made again from its new image (libxml2 2.13.9-r5, #2184), and
    then the pooler, inside the hold.
  - The identity provider moved to `v4.20.6`. The worker came up healthy on pg-boss, at the
    size its rule gives.
  - The app answered with alpha.22's commit at `/api/version` and `/version.json`.
  - The page carried its security headers as the template states them.
  - `/api/ready` answered 200 and `/api/auth/mode` answered `managed`. The API ran in production.
  - The site was built again from the tag and served.
- **The copy before alpha.22 (block 5)** was taken at 11:39:29, of alpha.20's databases, the
  identity provider's included. The daily duties keep it for at most 7 days: its last day starts
  on 2026-12-04 at 10:39, it can go from 2026-12-05 at 10:39, and the daily duties delete it at
  their run that day.
- **After the take (blocks 6a to 6g):**
  - the api and the worker at `6b893c8d`, on pg-boss; the database on its new image, the pooler,
    and the identity provider on `v4.20.6`, all up and the first two healthy;
  - the worker running and healthy, at its size;
  - 17 job queues, none failed, and the tick holding while the hold was on; no schema refusal in
    the worker's or the api's logs;
  - pg-boss's schema at version 47; no ledger migration after 0075; managed migrations 0064 to
    0068 applied;
  - the site served from the tag: the legal texts at version 1.0 as of 2026-11-25, the page
    about a gift in both languages, and the home page naming the Netherlands, in both languages;
  - the identity provider ready on `v4.20.6` and still accepting the provisioning token, with
    its organisations as `setup-zitadel.sh` expects them, and the owner's own sign-in to live
    working.
- **The hold went off (block 7)** at 11:58:25, after 1 hour, 4 minutes and 55 seconds. 7b's
  checks were as the sheet expects: no hold open, no pass in flight, the box checks on time, and
  the copy as block 5 showed it.
- **The first daily duties after the deploy (7c and 7d), the same day.** They ran at 13:17:04 on
  alpha.22's checkout, and all 8 passed; their last run reads passed at 13:17:09. The deploy log's
  last line was still block 4's take, and the copy as block 5 showed it. As in 0a, the line in which
  they keep the copy was missing from what 7c reads of their log, while `all 8 duties passed` was
  there, and the copy with it. In 7d, the checkout at `v0.2.0-alpha.22`, its 17 job queues, none
  failed, and the operator's exit 0.
- **Next.** Live goes from alpha.22 to alpha.23. The copy before alpha.22 has its last day from
  2026-12-04 at 10:39: alpha.23's deploy comes before then, or once the copy can go, from
  2026-12-05 at 10:39.

**2026-11-28: the front's two addresses serve one and the same certificate.** Each public name of
both stacks (live's `app`, `id`, `www` and `status`, and the OTA instance's `app`, `id` and `www`)
resolves to two addresses of NetBird's shared reverse proxy; the bare domain resolves to one. Read
by the owner on 2026-11-28 with one TLS handshake per address and name: for every name, both
addresses serve the same certificate, with the same serial and the same expiry, the first of
them on 2027-01-03. So the front does not fetch a certificate per address. The refusals of
2026-10-28, 11-15, 11-22, 11-24 and 11-27 (`tlsv1 alert internal error`, curl exit 35, one name
at a time) were one of the two addresses not serving one name for a while. On 2026-11-27 it was
the OTA instance's identity provider's name, on one of the two addresses, for about an hour: E2E
(managed) 46002378885 stopped in its bring-up on both attempts, and by 14:00 UTC both addresses
answered again, with nothing changed on the machine. The owner was advised to keep the names as
NetBird gives them, and to report the pattern to NetBird with its dates. Nothing on the machine
changes for it.

**2026-11-26: live runs `v0.2.0-alpha.20`, one-way over alpha.18 by pg-boss's schema and the
identity provider's pin, on a copy of alpha.18's databases (T6, T9); what was left of Trigger.dev
is removed.** The owner deployed it on 2026-11-26 from 09:02, the day after its tag, pasting the
sheet's checked blocks one at a time. alpha.19 was tagged without a deploy (0146's Status,
2026-11-24), so this deploy carries alpha.19's changes too. Times are UTC, on 2026-11-26 unless
said. No values.

- **Before it, alpha.18's last blocks, on 2026-11-25 in the evening.**
  - 7c and 7d read that day's daily duties: all eight passed, from 13:17:00 to 13:17:05, with the
    copy before alpha.18 kept on its day 2.
  - Block 8 removed the plane's 9 volumes and 3 networks by name (`remove-trigger-plane.sh
    --yes`). A second run found nothing left.
- **The deploy log (T6 step 9).** 2026-11-26, `v0.2.0-alpha.20`: took at 09:16:22 UTC; one-way.
  - The tag is tag object `1ceab167…` on `70582df2` (#2152, the fold), made on 2026-11-25 at
    14:21:41 by Release run 45632310711. Its message names *Proved by: CI run #6467, Security
    Scan run #6627 on main, windows-payload run #67* and the gate scan, run 45632912539.
  - The owner waived its counted nights, for this version alone (`WAIVER_VERSIONS`, #2121).
    Block 6e cited the tag message's waiver line in `deploys.log` at 09:32:19.
  - It is one-way three times over, as the dry run said: pg-boss moves from 12.38.2 to 12.39.0,
    its schema from version 46 to 47, and the identity provider's pin from Zitadel `v4.20.4` to
    `v4.20.5`. Neither migration chain gains a file between alpha.18 and alpha.20.
- **The self-hosted runner, stopped for the deploy (R1).** It was stopped after a check that it ran
  no job, so no E2E run could start on the Docker daemon live shares. It started again at R2, at
  about 09:35.
- **Read-only checks first (0a to 0d)**, each as the sheet expects, with two notes on 0a:
  - The line in which the daily duties keep the copy before alpha.18 was missing from what 0a
    reads of their log, as on 2026-11-25. The duties passed; how 0a reads that log is a known gap
    and changes nothing the duties do.
  - 0a read no acceptance of the legal texts. The one alpha.17's sheet read belonged to a test
    organisation closed on 2026-11-18. Its purge, after the seven days, deletes acceptances with
    the organisation (`PURGED_TABLES`).
- **The hold (T6 step 2)** went on at 09:02:39, with 0 passes in flight.
- **The dry run (block 3)** exited 0, and said one-way, as above.
  - 3a, on the owner's word (*"3a: yes"*), deleted the copy taken before alpha.18 (5 entries).
    The take would otherwise have kept that copy and taken none of alpha.18's.
  - 3b as the sheet expects.
- **The take (block 4)** at 09:16:22: one-way, with the exposure check clean (notes only).
  - The app answered with alpha.20's commit at `/api/version` and `/version.json`.
  - The page carried its security headers as the tag states them.
  - `/api/ready` answered 200 and `/api/auth/mode` answered `managed`. The API ran in production.
  - The site was built again from the tag and served.
- **The copy before alpha.20 (block 5)** was taken at 09:13:36, of alpha.18's databases. The daily
  duties keep it for at most 7 days: its last day starts on 2026-12-01 at 08:13.
- **After the take (blocks 6a to 6h):**
  - live at `70582df2`, its jobs on pg-boss, and the worker running and healthy;
  - nothing of Trigger.dev's plane left: no container, volume or network;
  - 17 job queues, none failed;
  - pg-boss's schema at version 47; no ledger migration after 0075 and no managed migration after
    0063;
  - the privacy texts served from the tag, at version 1.0;
  - one organisation on the instance, and sign-in working.
- **The hold went off (block 7)** at 09:35:18, after 32 minutes and 39 seconds. 7b's checks were
  as the sheet expects.
- **Block 9: what was left of Trigger.dev, on the owner's yes of 2026-11-25.** 9a listed it,
  read-only, and 9b removed it at 09:51:38:
  - the 555 images of the plane's repositories, none of them used by a container;
  - the deploy CLI's folder, with its login (one file);
  - Trigger.dev's 28 key lines in live's `.env`, after a copy of that file (mode 600). The copy
    goes once the daily duties after it have passed. Compose reads live's `.env` as before, and
    every address of this machine that live's logs hide stays hidden.
  - 9c and 9d did the same for the OTA stack, whose E2E runs share this machine, on the owner's
    yes of the same day. 9c read what of the plane it still held, read-only. 9d removed it at
    11:10:28, with no job on the runner and the daily duties not running:
    - Trigger.dev's 27 key lines in the OTA stack's `.env`, after a copy of that file (mode 600);
    - the copy of the deploy CLI's login that the OTA gate kept (one file);
    - the Docker builder the plane's deploys had made, the leftover that 2026-11-24's entry
      noted. It was not the one Docker builds with by default.

    Compose reads that `.env` as before, and every address of this machine that the gate's
    public logs hide stays hidden. The next two managed E2E runs brought the OTA stack up from it
    and were green: 45808221622 at 11:10 (#2178), and the scheduled 45824514388 at 12:57 on
    main.
  - Both copies were deleted at about 16:38, with `rm -i`: live's once 7c had read the daily
    duties after 9b pass, and the OTA stack's once the managed E2E runs had brought that stack up
    from its trimmed `.env`. Nothing else was asked about.
- **The first daily duties after the deploy (7c and 7d), the same day.**
  - 7c read the duties' run on alpha.20's checkout: all eight passed, from 13:17:04 to 13:17:09,
    with the copy before alpha.20 kept on its day 1. The line that says so was there this time:
    the reads of 2026-11-24 and of this morning's 0a missed it, so how that line reaches the log
    is still to be read. The copy was as 7b showed it: 5 entries, its note unchanged.
  - 7d read the jobs on pg-boss after that first day of schedules on schema 47, on alpha.20's
    checkout: 17 queues, none failed, nothing queued or active, and the operator's exit 0.
- **Next.** Live goes from alpha.20 to alpha.21. The copy before alpha.20 has its last day from
  2026-12-01 at 08:13. alpha.21 renames both Postgres builds (libxml2 2.13.9-r5, #2184), so its
  deploy builds the new image and recreates live's database containers inside the hold.

**2026-11-24: the front refused the TLS handshake for one name at a time, twice, and recovered by
itself.** Times are UTC.

- **At 15:22, in a run.** E2E (managed) run 45424451225's first attempt, on #2100's branch, stopped
  in the bring-up. The identity provider reported ready after 10 seconds. Then the front before it
  refused the handshake for the provider's name six times over a minute (curl exit 35, `tlsv1
  alert internal error`), so the read gave up after its 62 seconds (2026-11-22's entry below).
  Every container was up and none unhealthy. The second attempt was green, from 15:27 to 15:50
  (0119's Status).
- **From before 17:46 to about 17:51, outside any run.** The owner found the OTA instance's app
  name not answering. Through the same front, the identity provider's name answered 200 and the
  app's name refused the handshake (curl exit 35, `tlsv1 alert internal error`). On the machine,
  every container was up and healthy, and the mesh was connected. The web answered 200 on the
  machine itself, and at the address the front reaches it on. It came back by itself, with
  nothing changed.
- **So the refusal is the front's, one name at a time, and not the stack's.** It is the fifth in
  a month: four in runs (2026-10-28, 2026-11-15, 2026-11-22 and this one) and the first seen
  outside one. Nothing changes for it today. If it comes back, the reverse proxy's events in
  NetBird's dashboard for that minute are the next thing to read.

**2026-11-24, afternoon: live runs `v0.2.0-alpha.18`, one-way over alpha.17 by ledger migration
0075, on a copy of alpha.17's databases (T6, T9).** The owner deployed it on 2026-11-24 from
14:20, the day after its tag, pasting the sheet's checked blocks one at a time, and ran the checks
after it the same afternoon. Times are UTC, on 2026-11-24 unless said. No values.

- **The deploy log (T6 step 9).** 2026-11-24, `v0.2.0-alpha.18`: took at 14:37:44 UTC; one-way.
  - The tag is tag object `4d7cc879…` on `2c32fa7d` (#2089, the fold), made on 2026-11-23 at
    about 21:00 by Release run 45264370415. Its message names *Proved by: CI run #6199, Security
    Scan run #6350 on main, windows-payload run #63* and the gate scan, run 45264815130.
  - The owner waived its counted nights, for this version alone (`WAIVER_VERSIONS`, #2069). Block
    6e cited the tag message's waiver line in `deploys.log` at 14:41:42.
  - alpha.18 removes Trigger.dev's plane from both stacks (workplan 0167 T9). It also carries
    0168's follow-ups and ledger migration 0075 (0146's Status, 2026-11-23, the fold).
- **The self-hosted runner, stopped for the deploy (R1).** It was stopped after a check that it ran
  no job, so no E2E run could start on the Docker daemon live shares. It started again at R2, at
  about 14:46.
- **Read-only checks first (0a to 0d)**, each as the sheet expects.
- **The hold (T6 step 2)** went on at 14:20:17, by its own row, with 0 passes in flight.
  - Block 2's read, ten minutes later, was clean: 0 in flight.
  - 2d: in live's checkout, the deploy shell read the pnpm the tag pins, 11.28.13, and no job runner
    named.
- **The dry run (block 3)** exited 0.
  - 3a, on the owner's word that day, deleted the copy taken before alpha.17 (5 entries). The take
    would otherwise have kept that copy and taken none of alpha.17's.
  - 3b as the sheet expects.
- **The take (block 4)** at 14:37:44: one-way, with the exposure check clean. A leftover BuildKit
  builder container from the removed plane's builds is noted for the owner's clean-up after block 8.
- **The copy before alpha.18 (block 5)** was taken at 14:35:25, of alpha.17's databases. The daily
  duties keep it for at most 7 days, as every such copy.
- **After the take (blocks 6a to 6h):**
  - live at `2c32fa7d`, its jobs on pg-boss, and the worker running and healthy;
  - no container of Trigger.dev's plane left, with its volumes and networks kept until block 8
    removes them by name, once alpha.18 is proven;
  - 17 job queues, none failed;
  - ledger migration 0075 applied at 14:36;
  - one organisation on the instance, the accessibility statement linked from the site, and
    sign-in working.
- **The hold went off (block 7)** at 14:45:55, after 25 minutes and 38 seconds. 7b's checks were as
  the sheet expects. 7c, 7d and block 8 follow on 2026-11-25.
- **Next:** alpha.19 is tagged without a deploy (0146's Status, 2026-11-24, evening). Live goes
  from alpha.18 to alpha.20, planned for 2026-11-26.

**2026-11-23, evening: live runs `v0.2.0-alpha.17`, one-way over alpha.16 by ledger migrations 0071
to 0074 and managed migration 0063, on a copy of alpha.16's databases (T6, T9).** The owner
deployed it on 2026-11-23 from 18:50, the day of its tag, pasting the sheet's checked blocks one at
a time, and ran the checks after it the same evening. Times are UTC, on 2026-11-23 unless said. No
values.

- **The deploy log (T6 step 9).** 2026-11-23, `v0.2.0-alpha.17`: took at 19:11:57 UTC; one-way. The
  tag is tag object `296ffa2e…` on `5b51a82b` (#2068, the fold), made at 09:27:39 by Release run
  45146685430, which its message names with *Proved by: CI run #6113, Security Scan run #6259 on
  main, windows-payload run #61* and the gate scan, run 45146930775. The owner waived its counted
  nights, for this version alone (`WAIVER_VERSIONS`; 0146's Status, 2026-11-22, night, later); the
  acceptance is the tag message's own line, *Nights waived by Robbes, in their words: "waived by
  me"*, which block 6e cited in `deploys.log` at 19:22:40. alpha.17 carries workplan 0168, a new
  address for one a person cannot take along, with its five migrations (#2067); the worker running
  at most `MAX_PASSES_IN_FLIGHT` + 2 runs at once, with its memory by a new rule; the web image and
  the site on nginx 1.31.9; and the privacy policy's new text, still version 1.0 (0146's Status,
  2026-11-23, morning, later, the fold).
- **Why 0a stopped, and went on.** 0a read one acceptance of privacy 1.0 by someone who is not an
  operator, in one organisation. alpha.17 changes the privacy text and keeps it at version 1.0,
  which the sheet allows only while no tester has accepted 1.0. The owner said the acceptance is
  their own test account, the sheet's own exception, so the deploy went on. The organisation is
  not named here.
- **The self-hosted runner, stopped for the deploy (R1).** At about 18:55, after a check that it
  ran no job, so that no E2E run could start on the Docker daemon live shares while the deploy ran.
  No job ran on the box until R2. #2085, in CI only, merged to `main` at 19:04:15, during the hold;
  live runs from the tag, so it moved nothing there.
- **Read-only checks first (0a to 0d), each as the sheet expects** but for 0a's one line above. 0a,
  as the owner, not root: live's checkout at `v0.2.0-alpha.16`, clean; `deploys.log`'s last two
  lines alpha.14's took one-way and alpha.16's took reversible (06:52:30); both box timers active;
  the day's daily duties, 13:17:04 to 13:17:09, all eight passed, with the copy before alpha.14 on
  day 2 of at most 7, kept; that copy with its 6 entries and its note `taken=2026-11-22T09:16:21Z`,
  `before=v0.2.0-alpha.14` and `from=v0.2.0-alpha.12 (b4d11ee7…)`; the take's own dry run: that
  copy not proven, so kept, and no second copy taken, nothing written, exit 0; and no hold open. 0b:
  the tag object `296ffa2e…` on origin, a tag, on `5b51a82b`, version `0.2.0-alpha.17`, with its
  Release run's and waiver's lines, and the owner's words beside `'v0.2.0-alpha.17'` in
  `scripts/release-nights.mjs`. 0c, between the two tags: the five migrations added; the
  Trigger.dev pin (v4.8.8), Zitadel v4.20.4, ClickHouse 26.8.37.168 and pg-boss 12.38.2 (its
  schema 46) as they were; the jobs on pg-boss by `managed.yml`'s default; the bring-up's rule for
  the worker's memory, 512 MB a run and 256 more; no unit, and none of the scripts the deploy and
  these checks run, changed; nginx 1.31.9-alpine-slim by digest `5bfced78…`, the template's headers
  unchanged and its `:key` map in 3 lines; the privacy text at version 1.0, last updated
  2026-11-23, in English and Dutch; and pnpm 11.28.13 and Node 26 or later. 0d: the worker's keys
  in live's `.env` as the sheet expects, the jobs' database password set and no job runner named,
  room on the machine for the worker at alpha.17's rule, and 12 volumes of `ownpace-live`.
- **The hold (T6 step 2)** went on at 18:55:16, by its own row, with 0 passes in flight. Block 2's
  read, at about 19:00, was clean: one hold, 5 minutes old, 0 passes in flight. Then 2b:
  `env-upsert.sh` set `WORKER_MEMORY` in live's `.env` to alpha.17's rule, which the bring-up reads,
  on the owner's yes given that day; `WORKER_CPUS` was at the rule already. 2d, in the deploy shell
  in the checkout: Node 26 and the pnpm the tag pins, and no job runner named in the shell.
- **The dry run (block 3)**, at about 19:05, exited 0: the tag annotated on origin at `5b51a82b`;
  the jobs on pg-boss now and after; the hold on and nothing in flight; compared with alpha.16, the
  last deploy that took, one-way, naming the five migrations, all added; no `--trigger`, since
  alpha.17's bring-up starts no Trigger.dev plane and nothing migrates its database (0167 T7); and
  the take would keep the copy before alpha.14 and take no other.
- **The copy before alpha.14, deleted by hand (block 3a, destructive, on the owner's word, given
  that day).** It held alpha.12's databases and was not proven. Kept, a take would have kept it and
  taken no copy of alpha.16's, so the only way back from alpha.17 would have been alpha.12's
  databases, with everything since 2026-11-22 at 09:16 lost on them. At about 19:08, 3a read the
  copy's note and its 6 entries, then deleted them: the directory left with 0 entries, at mode 700.
  The take's dry run then said it would take the copy before v0.2.0-alpha.17: the app's database,
  the sign-in service's database and the roles. 3b, the dry run again, at about 19:09: the same,
  one-way, exit 0.
- **The run (T6 steps 3 to 7).** From about 19:09, one run of alpha.16's `deploy-live.sh`, the
  checkout's, the same file at alpha.17. The take, at 19:09:31, made the copy before
  v0.2.0-alpha.17, `from=v0.2.0-alpha.16 (b657f86b…)`, 5 entries: the app's database, the sign-in
  service's database and the roles; with the jobs on pg-boss, no task runner's database. The new
  api applied ledger migrations 0071 to 0074 and managed migration 0063 at 19:10. *The deploy
  took* at 19:11:57, one-way, exit 0, having answered every check of its own, with no NOTE.
- **The checks after it, with the hold on (T6 step 7),** each as the sheet expects. 5: the deploy's
  line, the checkout at `v0.2.0-alpha.17`, clean, and the copy with its 5 entries and its note
  `taken=2026-11-23T19:09:31Z`, `before=v0.2.0-alpha.17`, `from=v0.2.0-alpha.16 (b657f86b…)`. 6a:
  the api and the worker on the tag's commit, the jobs on pg-boss. 6b: the worker running and
  healthy, at the size alpha.17's rule gives. 6c: the plane's 11 services exited, and kept, with
  the 12 volumes 0d counted. 6d: `operator.sh jobs`: 17 queues, none failed, and the tick's lines in
  the worker's log. 6e: the Release run and the waiver cited in `deploys.log`. 6f: ledger
  migrations 0071 to 0074 and managed migration 0063 applied at 19:10, after 0070 and 0062 on
  2026-11-22 at 09:19; `address_change` and `address_change_person` with 0 rows, row security on
  and forced, 4 policies each; the new columns on `item` and `mailbox_mapping`, with no item
  carrying an address digest and no migration with the addresses applied; their four checks added
  `NOT VALID`; and the support view `support_tenant_address_changes`. 6g: both privacy pages, in
  English and Dutch, served as the tag's build, `v0.2.0-alpha.17 · 5b51a82`, version 1.0, last
  updated 2026-11-23, and `site/legal` the tag's. 6h: the web on nginx 1.31.9, healthy, started at
  19:10:43; the `:key` map's 3 lines in the running config, as in the template; the app's five
  headers as the template states them; and a probe for a made-up address answered 404, logged as
  `:key`, without the address. 6i: `setup-zitadel.sh --count-organisations` found the provider
  still accepting the provisioning token, with *organisations on this instance: 1, as it should
  be*, exit 0; and the owner signed in, and the Support page opened.
- **The runner back (R2), after 6i,** at about 19:25: `loaded active running`, started by its
  unit's full name, as the sheets have done since alpha.16's (the entry below).
- **The lift (T6 step 8).** The owner lifted the hold at 19:26:06, by the hold's own row (started
  18:55:16), so the hold was on for 30 minutes 50 seconds. `live-pass-check.sh` was not run: the
  only organisation on live is closed (0139 T7 (b)), so a pass there would answer
  `account_closed`. The owner's check after the lift (7b) read `yes|0|-1|0`, no hold open and no
  pass in flight; the box checks' timer having run 6 minutes before and running again within 4; and
  the copy's directory with its 5 entries and its note, kept, since nothing has proven alpha.17. The
  first E2E run on the box after it, E2E (self-hosted) on PGlite on #2086's head (run
  45249100555), ran from 19:27:15 to 19:32:18, green.
- **What is left (T9).** Nothing has proven alpha.17, and no pass can while the only organisation
  on live is closed. So the copy before alpha.17 is kept to its day 6: it expires on 2026-11-29 at
  18:09:31, 6 days less an hour after its take, its last day from 2026-11-28 at 18:09:31, on which
  every take refuses but a deploy of alpha.16, the release it holds, and the daily duties of
  2026-11-29 fail and mail; those of 2026-11-30, at 13:17, delete it. It holds alpha.16's
  databases, so it is the way back from alpha.17, which its five migrations make one-way; the copy
  before alpha.14, of alpha.12's, is gone. 7c, the daily duties on alpha.17's checkout passing with
  the copy kept, is read on 2026-11-24 at 14:00.

**2026-11-23, morning: live runs `v0.2.0-alpha.16`, reversible over alpha.14, its jobs on pg-boss
and Trigger.dev's plane stopped (T6, T9).** The owner deployed it on 2026-11-23, the morning of its
tag, from the sheet filled from the tag, running the blocks alone, and sent the checks after the
lift, 7b and 7c, at about 07:00; no block was reported as stopped. So this entry has no hold times
and none of block 6's readings. alpha.15, released on 2026-11-22, never ran on live (the entry of
2026-11-22, after alpha.15's release), so this deploy took its changes too. Times are UTC, on
2026-11-23 unless said. No values.

- **The deploy log (T6 step 9).** 2026-11-23, `v0.2.0-alpha.16`: took at 06:52:30 UTC; reversible.
  The tag is tag object `bcb7d82b…` on `b657f86b` (#2055, the fold), made at 06:24:46 by Release
  run 45123378033, which its message names with *Proved by: CI run #6076, Security Scan run #6217
  on main, windows-payload run #59* and the gate scan, run 45123595275. The owner waived its
  counted nights, for this version alone (#2035); the acceptance is the tag message's own line,
  *Nights waived by Robbes, in their words: "waived"* (0146's Status, 2026-11-23, morning).
- **Reversible, by the deploy's own rule.** Between alpha.14 and alpha.16 no migration file moved,
  and none of the three pins the deploy compares (Trigger.dev's, the identity provider's and
  ClickHouse's). alpha.14's `deploy-live.sh`, the checkout's, ran it. alpha.16's bring-up runs the
  jobs on pg-boss, in the `worker` container, and stops Trigger.dev's plane, which stays installed
  with its volumes (0167).
- **The copy before alpha.14, kept.** The take found it, taken on 2026-11-22 at 09:16:21 with 6
  entries, alpha.12's databases and the task runner's, and not proven, since the only organisation
  on live is closed and no pass can run (0139 T7 (b)); so it kept it and took no other.
- **The checks after the lift (7b, 7c), as the owner sent them.** 7b, at about 06:59: no hold open
  and no pass in flight (`0|-1|0`, the line's first field cut off in the paste); the box checks'
  timer having run 8 minutes before and running again within a minute; and the copy's directory
  with its 6 entries and its note unchanged. 7c ran before that day's daily duties, so it read the
  run of 2026-11-22 at 13:17:39, passed, beside the deploy's line, the checkout at
  `v0.2.0-alpha.16` and the copy unchanged. The duties of 2026-11-23, 13:17:04 to 13:17:09, ran all
  eight on alpha.16's checkout and passed, the copy on day 2 of at most 7, kept, as alpha.17's 0a
  read them (the entry above).
- **The runner back (R2), after 7b.** R2's start of the runner's unit by a pattern left it stopped
  (systemd: *unit globs expand to loaded units, so start will usually have no effect*). Started by
  its unit's full name, read from systemd's own list, it ran again at about 07:04, and an E2E
  (managed) run that had queued since 07:00 took it. The sheets since start it by its full name.
- **What was left (T9).** With alpha.16 reversible, a deploy of alpha.14 was a way back beside the
  copy, which held alpha.12's databases. alpha.17's deploy that evening deleted the copy on the
  owner's word and took its own (the entry above).

**2026-11-23: alpha.18 removes Trigger.dev's plane from both stacks (workplan 0167 T9).** The
owner, 2026-11-23: *"i will remove trigger.dev, but the machine runs OTA and managed, so both have
to be move out of triggerdev."* What this workplan says of the plane on either stack, its ports,
its TLS front, its dashboard, its tokens and its share of the box, is the record of alpha.1 to
alpha.17 from here. On the OTA stack the gate removes what is left of it after each bring-up
(`remove-trigger-plane.sh --yes` in E2E (managed)); on live, alpha.18's bring-up removes its
containers and the owner removes its volumes once alpha.18 is proven
(docs/managed-bring-up.md, "Trigger.dev's plane, removed").

**2026-11-22, a read of the identity provider waits about a minute:** `setup-zitadel.sh` and
`smoke-managed.sh` now ask a read that got no answer six times, waiting 2, 4, 8, 16 and 32
seconds, 62 in all, where they asked four times and waited 14 (`IDP_READ_ATTEMPTS`, still the one
setting for both). The front before the provider outlasted the 14 seconds three times with
`tlsv1 alert internal error` (curl exit 35), each time with every container up and none unhealthy,
and each time the next attempt was green: #1725's E2E (managed) on 2026-10-28 (run 40684434123,
attempt 1), #1907's on 2026-11-15 (run 43695259732, attempt 1), and E2E (managed) run 497 on
2026-11-22 (45066115111, Trigger.dev mode on #2050's branch; run 498 green after it). The owner's
word that day: *"Ok, widen to about one minute"*. A status the provider gave is still taken at once,
a write is still sent once, and the last failure still stops the run with its message.

**2026-11-22, after alpha.15's release:** alpha.15, released on 2026-11-22, will not run on live, on
the owner's word that day (*"Ok, I go with 16."*), so alpha.16's deploy, from alpha.14, will take
its changes too.

**2026-11-22: live runs `v0.2.0-alpha.14`, one-way over alpha.12 by ledger migration 0070, managed
migration 0062 and the Trigger.dev pin, on a copy of alpha.12's databases and the task runner's (T6,
T9).** The owner deployed it on 2026-11-22, before any tester, pasting the sheet's checked blocks
one at a time, and ran the checks after it the same morning. alpha.13, released on 2026-11-21, never
ran on live, so this deploy took its changes too. Times are UTC, on 2026-11-22 unless said. No
values.

- **The deploy log (T6 step 9).** 2026-11-22, `v0.2.0-alpha.14`: took at 09:20:23 UTC; one-way. The
  tag is tag object `5caf7eb6…` on `9456f618` (#2028, the fold, made a third time), made at 07:46:01
  by Release run 44999515030, which its message names with *Proved by: CI run #5985, Security Scan
  run #6117 on main, windows-payload run #55* and the gate scan, run 44999608397. The owner waived
  its counted nights, for this version alone (`WAIVER_VERSIONS`, #1991; 0146's Status, 2026-11-21,
  later); the acceptance is the tag message's own line: *Nights waived by Robbes, in their words:
  "waived by me"*. With alpha.13's changes, alpha.14 carries a migration with a test marker that
  copies only its marked items, with ledger migration 0070, and an operator's test mark on an
  organisation's support page, with managed migration 0062 (#1975, #2003, #2011, #2013), a closed
  organisation taking nobody in (#1972), Trigger.dev v4.8.8 (#2009), both databases on libxml2
  2.13.9-r3 (#2015), Redis and the Trigger.dev webapp without PAM (#2016), the Docker socket proxy
  on docker-socket-proxy v0.6.0 as HAProxy's uid 99 (#1967, #1979), the dashboard's TLS front on
  Caddy's newer index (#1982), and the other alpha.13 and alpha.14 pull requests (0146's Status,
  2026-11-21 and 2026-11-22, the folds).
- **Why block 1 ran, and why this morning.** The copy before alpha.12, taken at alpha.12's deploy on
  2026-11-20 at 17:20:23, held alpha.11's databases and was not proven. While it was there, a take
  would keep it, add the task runner's database to it and take no copy of alpha.12's, so the
  deploy's only way back would have been alpha.11's databases, with everything since 2026-11-20 lost
  on it. The sheet named two ways: in (A), the owner's word deletes that copy by hand (block 1), and
  the deploy runs in the first window after the tag; in (B), the deploy waits for 2026-11-26 from
  16:25, when the take deletes that copy first, as the daily backstop would. It ran in (A), on the
  owner's word. The owner began at about 08:33, in their words *"Let's do it now"*, in the morning
  after the tag, ahead of the sheet's window, which began at 14:05, after that day's daily duties.
- **The self-hosted runner, stopped for the deploy.** Before 0a the runner was stopped, after a
  check that it was running no job, so that no E2E run could start on the Docker daemon live shares
  while the deploy ran: E2E (managed) and E2E (self-hosted) both run there, and a deploy whose
  exposure check overlaps E2E (self-hosted)'s stack does not take. E2E (self-hosted)'s scheduled run
  45003936616, on PGlite, which GitHub created at 08:40:53 on `main` at `20eccaa0` (#2029), waited
  in the queue meanwhile (below).
- **Read-only checks first (0a to 0d), each as the sheet expects.** 0a, as the owner, not root, with
  live's `.env`: live's checkout at `v0.2.0-alpha.12`, clean; both box timers active; in live's
  `.env` `TRIGGER_IMAGE_TAG=v4.8.5`, `WWW_LIVE=true`, one `COPY_DELETE_WHEN_PROVEN=true` line, no
  `PGBOUNCER_USERLIST` line, the userlist being a file in the checkout, `OWNPACE_REACHABLE_HOSTS`,
  `MOLLIE_API_KEY` and `CIRRUX_OAUTH_CLIENT_ID` empty, `WEB_URL`, `API_URL` and `CORS_ORIGIN` each
  `https://app.ownpace.eu`, and no `DOCKER_SOCKET_GID` line yet, the Docker socket's group readable
  as the bring-up reads it; `deploys.log`'s last three lines alpha.10's took reversible, alpha.11's
  took one-way and alpha.12's took one-way (2026-11-20T17:22:57Z); the copy before alpha.12 at mode
  700 with its 5 entries, its note `taken=2026-11-20T17:20:23Z`, `before=v0.2.0-alpha.12` and
  `from=v0.2.0-alpha.11 (95ccf152…)`; the take's own dry run, with `--trigger`: that copy on day 2
  of at most 7 and its update not proven, so kept, with no second copy taken, and a take would add
  the task runner's database to it; nothing written, exit 0; no copy volume or ClickHouse list made
  by hand; and ClickHouse's goose record 56. 0b: the deploy shell's own Node 26, and pnpm 11.28.12.
  0c, which checks itself, read all 132 of its lines as expected: the tag object, its message and
  its pins; between the two tags, the two migrations added, the worker's package and config, the
  lockfile and the scripts under `deploy/compose` the sheet names; the migrations' statements; and
  `managed.yml`'s lines, among them the six new image names and the socket proxy's `group_add`. The
  13 images live ran were on the shared daemon. 0d: the npm registry answered 200 for corepack
  0.36.0, pnpm 11.28.13 and 10.34.9, and effect 3.22.4; Docker Hub's, GitHub's and Google's
  registries 401, so reachable; Alpine's mirror 200 for libxml2 2.13.9-r3; github.com's release
  download 206; and the tasks' base and Trigger.dev v4.8.8's two images were readable from GitHub's
  registry without a login, exit 0.
- **The copy before alpha.12, deleted by hand (block 1, destructive, on the owner's word).** At
  about 08:57 it read the copy's note and its 5 files, then deleted the 5 files: the directory left
  with 0 entries, at mode 700.
- **The hold (T6 step 2)** went on at 09:00:52, by its own row. Block 2's read, at about 09:05, 305
  seconds after, was clean: one hold, 305 seconds old, 0 passes in flight, and nothing unfinished.
  With the runner stopped, no E2E run ran on the shared daemon until it was back, after block 6; and
  nothing was merged to `main` from before 0a until after the lift: #2029, at 08:05:50, was the last
  merge before them. The dry run (block 3), at about 09:10, exited 0: one-way over alpha.12, naming
  ledger migration 0070 and managed migration 0062, both added, and the Trigger.dev pin's move from
  v4.8.5 to v4.8.8; the take, with `--trigger`, would take the copy before v0.2.0-alpha.14, of the
  app's database, the sign-in service's database and the roles, and the task runner's database. Then
  3b, at about 09:12: `env-upsert.sh` set `TRIGGER_IMAGE_TAG=v4.8.8` in live's `.env`, which the
  bring-up reads.
- **The run (T6 steps 3 to 7).** From about 09:16, one run of alpha.12's `deploy-live.sh`, the
  checkout's, which is alpha.11's byte for byte. The take, at 09:16:21, made the copy before
  v0.2.0-alpha.14, `from=v0.2.0-alpha.12 (b4d11ee7…)`, 6 entries: the app's database; with
  `dump-idp.sh`, the sign-in service's database while it ran Zitadel v4.20.4, 701 entries read back
  (410,119 bytes, its roles file 1,771 bytes); and, with `trigger-version.sh backup
  before-v0.2.0-alpha.14`, the task runner's database (80,475,612 bytes), the first take on live
  with the task runner's database since alpha.8's. In its data phase the bring-up wrote the Docker
  socket's group into live's `.env` as `DOCKER_SOCKET_GID` (#1979). Trigger.dev's webapp, on v4.8.8,
  applied 17 Prisma migrations to the task runner's database as it started, from 09:17; the tasks
  deployed as `20261122.1`, 17 tasks on CLI and SDK 4.8.8, at 09:19; and the new api applied ledger
  migration 0070 and managed migration 0062 at 09:19. Every check of its own passed: both version
  endpoints at the tag's commit, the app's headers as the tag's template states them (0158 T4),
  `/api/ready`, the auth mode managed, `NODE_ENV` production, the site, and the exposure check. *The
  deploy took* at 09:20:23, one-way, exit 0. It printed no NOTE: block 5 found the tree clean,
  nothing to put back.
- **The checks after it, with the hold on (T6 step 7),** each as the sheet expects. Both version
  endpoints at alpha.14's `9456f618`, `0.2.0-alpha.14`. On new builds, up for minutes: both
  databases on `localhost/postgres:18.7-alpine-6adabb723757`, Redis on
  `localhost/redis:7.4.12-bookworm-65e47a4df92f`, the webapp on
  `localhost/trigger.dev:v4.8.8-c8ebb4044c16`, the supervisor on
  `localhost/supervisor:v4.8.8-f21dbbd335dd`, the socket proxy on
  `localhost/docker-socket-proxy:3.4.7-alpine-98dbd75c6730` and the dashboard's TLS front on
  `localhost/caddy:2.11.9-alpine-9c1f752119a3`; the pooler on its build of alpha.12, `abd8080fb98b`,
  recreated after the app's database; the api and the web on their builds from the tag. Every image
  exactly as the tag pins it, Zitadel at GHCR's `2133708c0093…`; started after alpha.12's deploy
  took: the two databases, the pooler, Redis, the proxy, `minio-init`, the webapp,
  `trigger-tls-init`, the front, the supervisor, the api and the web; ClickHouse, the registry,
  MinIO, Zitadel and Gatus not since, and 0 restarts. All 16 containers, live's and the site's, with
  `no-new-privileges` (*without no-new-privileges: 0*), `drop=[ALL]` but `trigger-api`'s, and none
  added on Redis, the web, the front or the proxy; the web as 101:101 with its sysctl for
  unprivileged ports, the front as 65532:65532, its one-shot `trigger-tls-init` as root, and the
  socket proxy now as 99:99, where it ran as root before #1979, in the socket's group, the one
  `DOCKER_SOCKET_GID` names. Trigger.dev's two on Node v24.22.3, and in the webapp's and Redis's
  images none of linux-pam's four packages or the three that need them, 7 of 7 not installed in each
  (#2016). The switches as before: MinIO's update and call-home off, telemetry off
  (`TRIGGER_TELEMETRY_DISABLED=1`, `POSTHOG_PROJECT_KEY` empty, `CHECKPOINT_DISABLE=1`),
  `CLI_LOGIN_IDLE_TIMEOUT_DAYS=90` and `ADMIN_API_ENABLED=false`, the api's `CIRRUX_OAUTH_CLIENT_ID`
  empty, and ClickHouse's crash reports off. The tasks' runners (6d): the runners of `20261122.1` on
  image `239b82bd3056`, and the current deployment, `20261122.1`, on the same image, built at the
  fixed 1970-01-01; the api's Node and the tasks' v26.13.1; in the tasks' image no `sh`, `/bin/sh`,
  `bash`, `/bin/bash` or `/busybox/sh`; and no container left behind. The task row
  `current|20261122.1|DEPLOYED|4.8.8|4.8.8|26.13.1|2026-11-22 09:19`; the tick's runs
  `COMPLETED_SUCCESSFULLY` on 4.8.8; the 17 Prisma migrations finished, none unfinished or rolled
  back (their names in 0119's Status, 2026-11-22); ClickHouse's goose record 56, as in 0a; managed
  migration 0062 applied at 09:19, after 0061 on 2026-11-20 at 17:21, and ledger migration 0070 at
  09:19, after 0069 on 2026-11-20 at 17:21; `mailbox_mapping.test_marker` text, with its check and
  its trigger; `test_organisation` with row security on and forced and 4 policies, and `test_marker`
  in the two support views; no migration with a test marker and no organisation marked as a test;
  the site's check ok; `deploys.log`'s last lines alpha.11's took one-way, alpha.12's took one-way
  and alpha.14's took one-way, at 09:20:23; and the copy as the take made it, `dump-idp.sh`'s one
  note naming v4.20.4 as running, with the task runner's dump. The sign-in service (6f):
  `setup-zitadel.sh --count-organisations` found it ready, still accepting the provisioning token,
  with *organisations on this instance: 1*, exit 0, running `ghcr.io/zitadel/zitadel:v4.20.4`; the
  owner signed in; and on the Support page the only organisation, which is closed (0139 T7 (b)),
  shows the new *Test organisation* section (#2013) saying *This is not a test organisation.*, with
  no marker form, which the page offers only while an organisation is open.
- **The runner back, after block 6.** The runner was started again and listened for jobs at
  09:46:19; at 09:46:21 it took the job `e2e-selfhost` of E2E (self-hosted) run 45003936616, queued
  since 08:40:53, which ran `main` at `20eccaa0` and completed green at 09:51:29, on its first
  attempt.
- **The lift (T6 step 8).** The owner lifted the hold at 09:51:03, by the hold's own row (started
  09:00:52), so the hold was on for 50 minutes 11 seconds. `live-pass-check.sh` was not run: the
  only organisation on live is closed (0139 T7 (b)), so a pass there would answer `account_closed`.
  The owner's check after the lift (7b) read `yes|0|-1|0`, no hold open and no pass in flight; the
  last hold from 09:00:52 to 09:51:03; the box checks' timer having run 5 minutes before and running
  again within 5; and the copy's directory with its 6 entries, kept, since nothing has proven
  alpha.14.
- **What is left (T9).** Nothing has proven alpha.14, and no pass can while the only organisation on
  live is closed: a pass there answers `account_closed`. So the copy before alpha.14 is kept to its
  day 6: it expires on 2026-11-28 at 08:16:21, 6 days less an hour after its take, its last day from
  2026-11-27 at 08:16:21, on which every take refuses but a deploy of alpha.12, the release it
  holds. It holds alpha.12's databases and the task runner's, so it is the way back from alpha.14,
  which its two migrations and the Trigger.dev pin make one-way; the copy before alpha.12, of
  alpha.11's, is gone. 7c, GoAccess's image as 65534:65534 after the next daily duties, built from
  the same commit under its renamed build argument (#1998), is read on 2026-11-23.

**2026-11-21: the outside probe knows the Trigger.dev dashboard on a port the front answers by
itself (T3 (c)).** Built on the branch `claude/ownpace-public-readiness-y7orc6-probe-dashboard-tls`,
not merged.
- **What the probe found.** Run 44930537313 on `main`, dispatched to check that it reads
  `EXPOSURE_PROBE_HOST` from its environment (0163 T1), failed on five more ports answering on
  both of live's front IPv4 addresses. Run 42448301600 of 2026-11-08 tried the same ports and met
  only 5432. The production names point at NetBird's shared reverse proxy.
- **What the owner checked.** NetBird's dashboard holds no TCP, TLS or UDP service on any of the
  five. A capture of every new connection over the mesh interface across run 44936535281 saw
  nothing arrive in the seconds the probe tried the ports; only its HTTPS requests to `app.`,
  `id.` and `status.ownpace.eu` arrived, at live's own ports for them. So the proxy holds the five
  for someone else, and the owner listed them in `EXPOSURE_PROBE_FRONT_PORTS` beside 5432: run
  44938020917 passed with them as notes.
- **What a forward could reach.** On the machine, the OTA stack's API and Trigger.dev webapp and
  the demo's Stalwart are published on loopback only, and live's services are public through the
  front anyway. The OTA stack's Trigger.dev dashboard, through its TLS front, is published on the
  mesh address too (`TRIGGER_TLS_BIND`), so the owner can open it from a laptop: a forward from
  the front could reach it, and on a listed port that answer was only a note.
- **The second tripwire (the owner's choice, 2026-11-21).** Each listed port that answers on a
  production name's address now also gets a TLS hello with no server name, and a certificate
  from Caddy's own local CA (`tls internal`; its intermediate is *Caddy Local Authority - ECC
  Intermediate* in caddy v2.11.9's source) fails, as does a hello that could not be sent. The
  issuer is read and never printed. On the measuring branch (run 44938718698), main's own Caddy
  build and `trigger-tls.Caddyfile` presented exactly that issuer, for an address and for a name,
  and none of the six listed ports on the front finished a TLS handshake: 5432 said nothing, and
  the five reset the hello.
- **Not covered.** The hello names no server, so a service that routes by the name it was given
  (a NetBird TLS service) answers it nothing: NetBird's dashboard is where such a service shows,
  as the bring-up guide's step 5 of the owner's steps says.

**2026-11-20, later: live's deploy refuses its three addresses unless they are live's own (T6 (a),
T1b step 4; 0140 T11).** Built on the branch `claude/ownpace-public-readiness-y7orc6-live-api-url`,
not merged. Before alpha.12's deploy, Google refused live's first connect with
`redirect_uri_mismatch`: live's `API_URL` still named `managed.env.example`'s localhost, and the
api builds every consent's redirect from it (0140's Status, 2026-11-20). Nothing in the deploy
path asked it: `stand-up-live.sh` held `WEB_URL` and `CORS_ORIGIN` to `https://app.ownpace.eu`
and not `API_URL`, the guide's step 6 for live did not set it, and the api refuses a localhost
`API_URL` only with `MOLLIE_API_KEY` set, which live keeps empty during the Alpha.
- **`deploy-live.sh`** refuses, before the fetch, the checkout and any docker call, in `--dry-run`
  too and in the same words, a `.env` whose `WEB_URL`, `API_URL` or `CORS_ORIGIN` is not set or
  empty, not `https://`, or localhost or a loopback address (`localhost`, a name under `.localhost`,
  a loopback address of either IP version, or the unspecified one), and one whose `API_URL` or
  `CORS_ORIGIN` is not the origin in `WEB_URL` with nothing after it. That last rule is certain on
  live, not a preference: live's api port stays on loopback (T1b step 3, which the stand-up
  enforces), and the web image refuses a `VITE_API_URL` that is not a path of the app's origin (0158
  D10), so from outside the api is reached at the app's origin alone, under `/api`; the three say
  the same on live since 2026-11-20. Compared as origins: case, the default https port written out
  and trailing slashes make no difference. The refusal names each key, never its value, among live's
  other settings, with one `env-upsert.sh` line that sets the keys it names,
  `https://app.example.eu` standing for live's name. It takes the place of the refusal of an empty
  or non-http(s) `WEB_URL`. `WEB_URL` is read as the deploy's checks and `setup-zitadel.sh` read it,
  double quotes and all; the other two as Compose hands them to the api.
- **`stand-up-live.sh`** refuses an `API_URL` that is not `https://app.ownpace.eu`, as it refuses
  `WEB_URL` and `CORS_ORIGIN`, with the line that sets it, and `docs/managed-bring-up.md`'s step 6
  for live sets it.
- **Why the deploy scripts, and not the api's boot guard.** `config-guards.ts` also runs on the OTA
  stack and in tests, so what makes the api refuse to start is a wider decision; live's deploy
  path already refuses live's settings by key before anything moves, and this is one more.
- **When it applies.** `deploy-live.sh` runs the checkout's copy from before the checkout moves, so
  the refusal first applies at the deploy after the one that moves live onto a release that
  carries it. Live's `.env` passes it already: the three say `https://app.ownpace.eu` since
  2026-11-20. Nothing for the owner to do.
- **The guards.** `scripts/a-deploy-from-a-named-tag.unit.test.ts` has 35 new cases (263 in all): 26
  refused, each by the deploy and by its dry run, whose words must be the same, with nothing moved,
  no docker call and no value printed; one beside `NODE_ENV`; six the dry run takes (trailing
  slashes, either quotes where they are allowed, capitals and the default port written out, a
  comment); a deploy that takes and asks the app at `WEB_URL`'s origin; and the example's three on
  localhost. `scripts/a-first-bring-up-of-live.unit.test.ts` has 4 for `API_URL` (207 in all), and
  `scripts/one-rule-for-a-release-tag.unit.test.ts`'s live `.env` carries the three. With the check
  taken out of `deploy-live.sh`, 27 of the 35 failed (the 26 refused and the one beside `NODE_ENV`),
  and so did the older case of a `.env` without `WEB_URL`, whose refusal it carries now; with the
  stand-up's line taken out, the 4. Each script was put back byte for byte (`cmp`).

**2026-11-20: live runs `v0.2.0-alpha.12`, one-way over alpha.11 by ledger migrations 0068 and 0069,
managed migration 0061 and the identity provider's pin, on a copy of alpha.11's databases (T6,
T9).** The owner deployed it on 2026-11-20, before any tester, pasting the sheet's checked blocks
one at a time, and ran the checks after it the same evening. Times are UTC, on 2026-11-20 unless
said. No values.

- **The deploy log (T6 step 9).** 2026-11-20, `v0.2.0-alpha.12`: took at 17:22:57 UTC; one-way. The
  tag is tag object `0a2b3244…` on `b4d11ee7` (#1962, the fold), made at 11:28:26 by Release run
  44726032197, which its message names with *Proved by: CI run #5670, Security Scan run #5788 on
  main, windows-payload run #48* and the gate scan, run 44727684552. The owner waived its counted
  nights, for this version alone (`WAIVER_VERSIONS`, #1958; 0146's Status, 2026-11-19); the
  acceptance is the tag message's own line: *Nights waived by Robbes, in their words: "I waive
  waiting time / nights."* alpha.12 carries Cirrux and Infomaniak as destinations, with ledger
  migrations 0068 and 0069 (#1941, #1961), *Who is it for?* choosing you, with managed migration
  0061 (#1954), the identity provider on Zitadel v4.20.4 (#1938), the web and the dashboard's TLS
  front without capabilities (#1951, #1953), and the other alpha.12 pull requests (0146's Status,
  2026-11-20, the fold).
- **Why block 1 ran: the API address.** The sheet named two ways for this day. In (C), a pass of the
  owner's own migration on live proves alpha.11 first, and the box checks then delete the copy
  before alpha.11 by themselves; in (A), the owner's word deletes that copy by hand (block 1), since
  it holds alpha.10's databases of 2026-11-18, a way back that would lose everything since. (C) was
  the plan. Before any such pass, Google refused the owner's first connect of a Google account on
  live with `redirect_uri_mismatch`: the api builds the consent's redirect from `API_URL`, and
  live's `.env` did not set it to live's outside address, so the redirect named a local address,
  which live's Google client does not list (0140's Status, 2026-11-20). The owner then chose (A), in
  their words *"A: fix with the deploy"*: at about 16:47, `env-upsert.sh` set
  `API_URL=https://app.ownpace.eu` in live's `.env`, its one `API_URL` line, beside `WEB_URL` and
  `CORS_ORIGIN`, which said the same already, for the deploy's new api to start with; and block 1
  deleted the copy before alpha.11, so that block 4's take made a copy of alpha.11's databases, the
  way back from alpha.12.
- **Read-only checks first (0a, at about 16:32, before the API address).** As the owner, not root,
  with live's `.env`: live's checkout at `v0.2.0-alpha.11`, clean; both box timers active; in live's
  `.env` `TRIGGER_IMAGE_TAG=v4.8.5`, `WWW_LIVE=true`, one `COPY_DELETE_WHEN_PROVEN=true` line, no
  `PGBOUNCER_USERLIST` line, the userlist being a file in the checkout, and
  `OWNPACE_REACHABLE_HOSTS`, `MOLLIE_API_KEY` and `CIRRUX_OAUTH_CLIENT_ID` empty; `deploys.log`'s
  last three lines alpha.9's took one-way (2026-11-15T16:29:16Z), alpha.10's took reversible
  (2026-11-16T07:02:20Z) and alpha.11's took one-way (2026-11-18T09:51:50Z); the copy before
  alpha.11 at mode 700 with its 5 entries, its note `taken=2026-11-18T09:49:21Z`,
  `taken_epoch=1794995361`, `before=v0.2.0-alpha.11` and `from=v0.2.0-alpha.10 (fe0b1be2…)`; the
  take's own dry run: the copy on day 3 of at most 7 and its update not proven, in the take's words
  *the deploy of v0.2.0-alpha.11 took at 2026-11-18T09:51:50Z and its hold is lifted, but no pass
  that started after it has succeeded yet*, so kept, no second copy taken and nothing written, exit
  0; and no copy volume or ClickHouse list made by hand.
- **The tag and what it moves (0b to 0d).** 0b: the deploy shell's `node` the owner's own v26.13.0,
  and pnpm 11.28.12. 0c, which checks itself, read all 104 of its lines as expected: the tag object,
  its message and its pins; between the two tags, the three migrations added, the web's Dockerfile,
  `bootstrap-managed.sh` and `set-task-env.sh` changed, the lockfile and the site's files; the
  migrations' statements; and `managed.yml`'s lines, among them the three new image names, the
  front's one-shot `trigger-tls-init`, Zitadel's `v4.20.3` to `v4.20.4` and the api's
  `CIRRUX_OAUTH_CLIENT_ID`. The 13 images live ran were on the shared daemon, and so were the new
  builds of the pooler (`abd8080fb98b`), the socket proxy (`a8d771e9f164`) and the front
  (`f4b403e49a96`), which E2E (managed) had built there on 2026-11-19, and Zitadel v4.20.4, at
  GHCR's index `2133708c0093`; of what those builds start from, the pooler's base and busybox 1.38
  were there, HAProxy's and Caddy's not, which only a build would need. No script `deploy-live.sh`
  runs moves between the tags, so `deploy-live.sh`, the copy's script and `dump-idp.sh` are
  alpha.11's. 0d: the npm registry answered 200 for corepack 0.36.0 and pnpm 11.28.12; Docker Hub's,
  GitHub's and Google's registries 401, so reachable; Alpine's mirror 200; and the tasks' base and
  Zitadel v4.20.4 were readable from GitHub's registry without a login, exit 0.
- **The copy before alpha.11, deleted by hand (block 1, destructive, the owner's).** At about 16:57
  it read the copy's note and its 5 files, then deleted the 5 files: the directory left with 0
  entries, at mode 700. The take's dry run again: a take would now take the copy before
  v0.2.0-alpha.12, of the app's database, the sign-in service's database and the roles, exit 0.
- **The hold (T6 step 2)** went on at 17:00:21, by its own row. Block 2's first read, at 17:00, 10
  seconds after, said STOP, as it must under 300 seconds; its second, at 17:05, was clean:
  `yes|1|308|0`, one hold, 308 seconds old, and 0 passes in flight, with nothing unfinished but a
  scheduled task's run. No E2E run was queued or running from before 0a until block 6 was done, and
  nothing was merged to `main` from the hold until then; only a pull request's CI ran meanwhile, on
  GitHub's hosted runners. The dry run (block 3), at about 17:12, exited 0: one-way over alpha.11,
  naming the three migrations and the pin's move; the take would make the copy; and the site at the
  tag test-built in a directory of its own, then removed.
- **The run (T6 steps 3 to 7).** From about 17:20, one run of alpha.11's `deploy-live.sh`, the
  checkout's. The paste of its output began at its closing lines, so what it did is read from them
  and from the checks after it (6b to 6e). The take dumped the sign-in service's database with
  `dump-idp.sh` while it ran Zitadel v4.20.3, 701 entries read back (409,236 bytes, its roles file
  1,771 bytes), and took the copy before v0.2.0-alpha.12 at 17:20:23 (`taken_epoch=1795195223`),
  `from=v0.2.0-alpha.11 (95ccf152…)`, 5 files, the app's database among them, with no task runner's
  database, since Trigger.dev's pin does not move. The new api applied ledger migrations 0068 and
  0069 and managed migration 0061 at 17:21, and the tasks deployed as `20261120.1` at 17:22. It
  closed with the one-way verdict, naming the three migrations and the pin's move, *Logged as took*,
  and exit 0, which it prints only after every check of its own passed: both version endpoints at
  the tag's commit, the app's headers as the tag's template states them (0158 T4), `/api/ready`, the
  auth mode managed, `NODE_ENV` production, the site, and the exposure check. *The deploy took* at
  17:22:57, one-way. Block 5 found the tree clean, nothing to put back.
- **The checks after it, with the hold on (T6 step 7),** each as the sheet expects. Both version
  endpoints at alpha.12's `b4d11ee7`, `0.2.0-alpha.12`. Every container with `no-new-privileges`
  (*without no-new-privileges: 0*); the web now as 101:101 with `drop=[ALL]`, none added, and
  `net.ipv4.ip_unprivileged_port_start` at 0; the dashboard's TLS front as 65532:65532 with
  `drop=[ALL]` and none added; its one-shot `trigger-tls-init` as root, exited 0, and the front's
  two volumes 65532's; `trigger-api` still without `drop=[ALL]`. The switches: MinIO's update and
  call-home off, telemetry off, `CLI_LOGIN_IDLE_TIMEOUT_DAYS=90` and `ADMIN_API_ENABLED=false`, and
  the api's `CIRRUX_OAUTH_CLIENT_ID` empty. Every image exactly as the tag pins it, Zitadel at
  GHCR's `2133708c0093…`; started after alpha.11's deploy took: the pooler, the socket proxy,
  `minio-init`, `trigger-tls-init`, the front, Zitadel, the api and the web; the other nine not
  since, and 0 restarts. The tasks' runners (6d): the runners of `20261120.1` on image
  `88e924036af6`, and the current deployment, `20261120.1`, on the same image, built at the fixed
  1970-01-01; the api's Node and the tasks' v26.13.1; in the tasks' image no `sh`, `/bin/sh`,
  `bash`, `/bin/bash` or `/busybox/sh`; and no container left behind. The task row
  `current|20261120.1|DEPLOYED|4.8.5|4.8.5|26.13.1|2026-11-20 17:22`; the tick
  `COMPLETED_SUCCESSFULLY|4.8.5|5`; no Prisma migration unfinished; managed migration 0061 applied
  at 17:21, after 0060 on 2026-11-18 at 09:50, and ledger migrations 0069 and 0068 at 17:21, after
  0067 on 2026-10-07; `connection.kind` taking `cirrux` and `infomaniak`, and `person.user_id` text,
  with its index and its key; the site's check ok; `deploys.log`'s last lines alpha.10's took
  reversible, alpha.11's took one-way and alpha.12's took one-way, at 17:22:57; and the copy as the
  take made it, `dump-idp.sh`'s one note naming v4.20.3 as running, and no task runner's dump. The
  sign-in service (6f): `setup-zitadel.sh --count-organisations` found it ready, still accepting the
  provisioning token, with *organisations on this instance: 1*, exit 0, running
  `ghcr.io/zitadel/zitadel:v4.20.4`; the deployment's `GET /api/provider-accounts` named `cirrux`
  and `infomaniak`, each with email, calendar, contact and task, and no deployment client for
  Cirrux; and the owner found the Accounts page's two new cards as expected.
- **The lift (T6 step 8).** Block 7's checks passed (*the copy before the update:
  before=v0.2.0-alpha.12*, then *OK: lift the hold*), and the owner lifted the hold at 18:01:46, by
  the hold's own row (started 17:00:21), so the hold was on for 1 hour 1 minute 25 seconds. The
  owner's check at about 18:13 read `yes|0|-1|0`, no hold open and no pass in flight; the last hold
  from 17:00:21 to 18:01:46; the box checks' timer's next run within 6 minutes; and the copy's
  directory with its 5 entries, kept, since nothing has proven alpha.12 yet.
- **What is left (T9).** Nothing has proven alpha.12 yet; the owner's own migration on live, before
  any invitation, is the proof. Once a pass proves it, the box checks delete the copy, at least an
  hour after the lift (`COPY_DELETE_WHEN_PROVEN=true`); otherwise it expires on 2026-11-26 at
  16:20:23, 6 days less an hour after its take, its last day from 2026-11-25 at 16:20:23, on which
  every take refuses but a deploy of alpha.11, the release it holds. The copy holds alpha.11's
  databases, so it is the way back from alpha.12, which its migrations and the identity provider's
  pin make one-way; the copy before alpha.11, of alpha.10's, is gone. Google's consent on live also
  waits on live's consent address on the Google client (0140 T11). 7c, GoAccess's image as
  65534:65534 after the next daily duties, is read the day after.

**2026-11-18: live runs `v0.2.0-alpha.11`, one-way over alpha.10 by managed migration 0060, on a
copy of alpha.10's databases taken under the owner's waiver (T6, T9).** The owner deployed it on
2026-11-18, before any tester, pasting the sheet's checked blocks one at a time, and ran the
checks after it the same morning. Times are UTC, on 2026-11-18 unless said. No values.

- **The deploy log (T6 step 9).** 2026-11-18, `v0.2.0-alpha.11`: took at 09:51:50 UTC; one-way.
  The tag is tag object `99dbec69…` on `95ccf152` (#1930, the fold), made at 06:52:17 by Release
  run 44254015396, which its message names with *Proved by: CI run #5572, Security Scan run #5682
  on main, windows-payload run #45* and the gate scan, run 44254311087. The owner waived its
  counted nights, for this version alone (`WAIVER_VERSIONS`, #1926; 0146's Status, 2026-11-17);
  the acceptance is the tag message's own line: *Nights waived by Robbes, in their words: "A,
  waive alpha.11's nights"*. alpha.11 carries the support page's close and reopen and the list
  that says which organisations nobody uses, with managed migration 0060 (#1928), MinIO's
  `59953701…` (#1929), pnpm 11.28.12 (#1925) and the other alpha.11 pull requests (0146's Status,
  2026-11-17, last).
- **Why it ran this day: the owner's waiver.** The copy before alpha.8, of alpha.7's databases,
  taken on 2026-11-14 at 15:01:07, was on its day 4 and its update not proven, in the take's words
  *the deploy of v0.2.0-alpha.10 took at 2026-11-16T07:02:20Z and its hold is lifted, but no pass
  that started after it has succeeded yet*. So a take would keep it and take no copy of alpha.10's
  databases, and that copy could not take live back to alpha.10; the sheet's window was Friday
  2026-11-20, after that copy's expiry (0146's Status, 2026-11-17). The owner, after the tag: *"I
  waive the proving, I want to deploy now"*. So the copy before alpha.8 was deleted by hand before
  block 4 (two bullets below), and block 4's take made a new copy, of alpha.10's databases: the
  way back from alpha.11, which managed migration 0060 makes one-way. The deploy ran on Wednesday
  2026-11-18, ahead of the sheet's window, because of that waiver.
- **Read-only checks first (0a).** The shell as the sheet expects it; live's checkout at
  `v0.2.0-alpha.10`, clean; both box timers active; live's `.env` as expected; `deploys.log`'s
  last three lines alpha.8's and alpha.9's took one-way and alpha.10's took reversible; the copy
  before alpha.8 at mode 700 with its 6 entries and its note; the take's own dry run keeping it, on
  day 4, exit 0; and no copy volume or ClickHouse list made by hand.
- **The copy before alpha.8, deleted by hand (a new block 1, destructive, the owner's).** It read
  the copy's note, `taken=2026-11-14T15:01:07Z` and `before=v0.2.0-alpha.8`, and its 6 files, then
  deleted the 6 files: the directory left with 0 entries, at mode 700. The take's dry run again: a
  take would now take the copy before v0.2.0-alpha.11, of the app's database, the sign-in
  service's database and the roles, exit 0.
- **The tag and what it moves (0b to 0d).** 0b: the deploy shell's `node` the owner's own
  v26.13.0, and pnpm 11.28.9, which switches itself to 11.28.12 in alpha.11's checkout. 0c, made
  to check itself for this deploy, read all 38 of its lines as expected: the tag object, its
  message and its pins; between the two tags, migration 0060 added and `pnpm-lock.yaml` changed
  (the comparison's exit 1); 0060's two statements, which replace the view `support_tenants` and
  its comment; and 4 lines of `managed.yml` that are not comments, MinIO's digest from
  `634c989a…` to `59953701…` on `minio` and `minio-init`. 13 of the 13 images live ran were on
  the shared daemon, and MinIO's new digest and busybox 1.38 were there already. No unit or script
  under `deploy/compose` moves between the tags, nor the web's header template, so
  `deploy-live.sh`, the copy's script and `bootstrap-managed.sh` are alpha.10's. 0d: the npm
  registry answered 200 for corepack 0.36.0 and pnpm 11.28.12; Docker Hub's, GitHub's and
  Google's registries 401, so reachable; and the tasks' base was readable from GitHub's registry
  without a login, exit 0.
- **The hold (T6 step 2)** went on at 08:48:14, by its own row, its Dutch sentence naming 12:30
  Dutch time (11:30 UTC). The owner's read at 09:35, 47 minutes after, was clean: `yes|1|2856|0`,
  one hold, 2,856 seconds old, and 0 passes in flight, nothing unfinished. The day's two scheduled
  E2E (self-hosted) runs ran C, both green: run 44238733688 from 04:38 to 04:43, and run
  44271686156 from 08:59 to 09:04, with the hold on; block 4 waited for that second run to end, so
  that its exposure check could not overlap it, and no E2E run was queued or running at 09:48.
  Nothing was merged to `main` from the hold until the checks after the deploy (block 6) were
  done. The dry run (block 3), which checked its own lines, exited 0: one-way over alpha.10, since
  the tag adds managed migration 0060; the take would make the copy; no refusal.
- **The run (T6 steps 3 to 7).** From about 09:48, one run of alpha.10's `deploy-live.sh`, the
  checkout's. The take deleted no old copy first, the one before alpha.8 being gone already; it
  dumped the app's database, 939 entries read back, and, with `dump-idp.sh`, the sign-in service's
  database while it ran Zitadel v4.20.3, 701 entries read back (407,640 bytes, its roles file
  1,771 bytes); and it took the copy before v0.2.0-alpha.11 at 09:49:21
  (`taken_epoch=1794995361`), `from=v0.2.0-alpha.10 (fe0b1be2…)`, 5 files, with no task runner's
  database, since Trigger.dev's pin does not move. Trigger.dev's images and the SDK agree at 4.8.5;
  `minio` and `minio-init` were recreated on `59953701…`, MinIO's bucket for the packets there;
  every service up and healthy. The new api applied managed migration 0060 at 09:50, and the tasks
  deployed as `20261118.1` with 17 detected tasks at 09:51. Its checks: `/api/version` and
  `/version.json` at `95ccf152…`, `0.2.0-alpha.11`; `/api/ready` 200; the auth mode managed;
  `NODE_ENV` production; the site running and healthy; the exposure check `ok`, 41 running
  containers and 35 publishes, each on loopback or an address the allow-list names, and 1 accepted
  as not Ownpace's. *The deploy took* at 09:51:50, one-way, exit 0. It printed no NOTE: the tree
  clean, so block 5 had nothing to put back.
- **The checks after it, with the hold on (T6 step 7),** each as the sheet expects. Both version
  endpoints at alpha.11's `95ccf152`. `minio` on `59953701…`, and no container on `634c989a…`; all
  15 services running, and `minio-init` exited 0. All 16 containers, live's and the site's, with
  `no-new-privileges`, `drop=[ALL]` but `trigger-api`'s, and `trigger-redis` adding none. The
  switches: MinIO's update and call-home off, telemetry off, `CLI_LOGIN_IDLE_TIMEOUT_DAYS=90` and
  `ADMIN_API_ENABLED=false`, and ClickHouse's crash reports off. Every image exactly as the tag
  pins it; started after alpha.10's deploy took: `minio`, `minio-init`, the api and the web, the
  other twelve not since, and 0 restarts. The tasks' runners (6d): the runners of `20261118.1` on
  image `eacbbf398672`, and the current deployment, `20261118.1`, on the same image, built at the
  fixed 1970-01-01; the api's Node and the tasks' v26.13.1; in the tasks' image no `sh`, `/bin/sh`,
  `bash`, `/bin/bash` or `/busybox/sh`; and no container left behind. The task row
  `current|20261118.1|DEPLOYED|4.8.5|4.8.5|26.13.1|2026-11-18 09:51`; the tick
  `COMPLETED_SUCCESSFULLY|4.8.5|5`; no Prisma migration unfinished; managed migration 0060 applied
  at 09:50, after 0059 on 2026-10-28 at 06:19, and the shared chain's last 0067; `support_tenants`
  with its 12 columns, 0060's 5 beside the 7 before it; the site's check ok; `deploys.log`'s last
  lines alpha.9's took one-way, alpha.10's took reversible and alpha.11's took one-way, at
  09:51:50; and the copy as the take made it. The sign-in service (6f): `setup-zitadel.sh
  --count-organisations` found it ready, still accepting the provisioning token, with
  *organisations on this instance: 1*, exit 0; the owner signed in; and the support page's new
  list showed the two organisations the owner's own test grants made (0139's Status, 2026-11-16)
  as not in use, each Active. Closing them from that page is the owner's, not yet recorded.
- **The lift (T6 step 8).** Block 7's checks passed, and the owner lifted the hold at 11:26:43, by
  the hold's own row (started 08:48:14), so the hold was on for 2 hours 38 minutes 29 seconds. The
  owner's check at about 11:43 read `yes|0|-1|0`, no hold open and no pass in flight; the last hold
  from 08:48:14 to 11:26:43; the box checks' timer's next run within 8 minutes; and the copy's
  directory with its 5 entries, kept, since nothing has proven alpha.11 yet. #1932 merged after,
  at 11:27:31 (0146's Status, 2026-11-18).
- **What is left (T9).** Nothing has proven alpha.11 yet; the owner's own migration on live,
  before any invitation, is the proof. Once a pass proves it, the box checks delete the copy, at
  least an hour after the lift (`COPY_DELETE_WHEN_PROVEN=true`); otherwise it expires on 2026-11-24
  at 08:49:21, 6 days less an hour after its take, its last day from 2026-11-23 at 08:49:21, on
  which every take refuses but a deploy of alpha.10, the release it holds. The copy holds
  alpha.10's databases, so it is the way back from alpha.11, which managed migration 0060 makes
  one-way; the copy before alpha.8, of alpha.7's, is gone.

**2026-11-16: live runs `v0.2.0-alpha.10`, reversible over alpha.9 (T6, T9).** The owner deployed it
on 2026-11-16, before any tester, pasting the sheet's checked blocks one at a time, and ran the
checks after it the same morning. Times are UTC, on 2026-11-16 unless said. No values.

- **The deploy log (T6 step 9).** 2026-11-16, `v0.2.0-alpha.10`: took at 07:02:20 UTC; reversible.
  The tag is tag object `b3d6fa9f…` on `fe0b1be2` (#1918, the fold), made on 2026-11-15 at 21:26:26
  by Release run 43763395814, which its message names with *Proved by: CI run #5546, Security Scan
  run #5651 on main, windows-payload run #43* and the gate scan, run 43763524263. The owner waived
  its counted nights, for this version alone (`WAIVER_VERSIONS`, #1917; 0146's Status, 2026-11-15,
  after the fold); the acceptance is the tag message's own line: *Nights waived by Robbes, in their
  words: "I waive the waitings"*. alpha.10 carries #1915, a token endpoint's refusal in the
  provider's own words and a reconnect that carries the migration on (0136, 0140), and Nextcloud
  35.0.3 for the OTA stack's demo (#1907), which live never starts; no pin live runs moves.
- **Read-only checks first** (0a at about 06:45, before the hold; 0b to 0d during it, until about
  06:55). As the owner, not root, with live's `.env`: live's checkout at `v0.2.0-alpha.9`, clean;
  both box timers active; in live's `.env` `TRIGGER_IMAGE_TAG=v4.8.5`, `WWW_LIVE=true`, one
  `COPY_DELETE_WHEN_PROVEN=true` line, no `PGBOUNCER_USERLIST` line, the userlist being a file in
  the checkout, and `OWNPACE_REACHABLE_HOSTS` and `MOLLIE_API_KEY` empty; `deploys.log`'s last three
  lines alpha.7's took reversible (2026-11-10T14:21:09Z), alpha.8's took one-way
  (2026-11-14T15:05:12Z) and alpha.9's took one-way (2026-11-15T16:29:16Z); the copy before alpha.8
  at mode 700 with its 6 entries, its note `taken=2026-11-14T15:01:07Z`, `taken_epoch=1794668467`,
  `before=v0.2.0-alpha.8` and `from=v0.2.0-alpha.7 (45375ac2…)`; the take's own dry run, alpha.9's
  `copy-before-update.sh take --dry-run v0.2.0-alpha.10`: the copy on day 2 of at most 7 and its
  update not proven, so kept, no second copy taken and nothing written, exit 0; and no copy volume
  or ClickHouse list made by hand. The deploy shell's `node` the owner's own v26.13.0, pnpm 11.28.9.
- **The tag and what it moves.** The tag annotated on origin, on `fe0b1be2`, tag object
  `b3d6fa9f…`, made on 2026-11-15 at 21:26:26, with its four message lines. Its pins: the version
  `0.2.0-alpha.10`, pnpm 11.28.9 and node `>=26`; `TRIGGER_IMAGE_TAG:-v4.8.5` twice; every image
  line in `managed.yml` as at alpha.9: ClickHouse `26.8.37.168@sha256:a5670285…`, Chainguard's MinIO
  `634c989a…` twice, Gatus v5.38.0, Zitadel v4.20.3, Caddy 2.11.9 `f52a976e646f`, the socket proxy
  3.4.7 `98bf1b1c7226`, the pooler v1.26.1-p0 `db1368bd0eb6`, PostgreSQL 18.7 `2d3b1894d8f1` twice,
  Redis 7.4.12 `d5301e0623d4`, the supervisor v4.8.5 `e3631e107ba7`, Trigger.dev v4.8.5
  `c3d2ec340994` and the registry 3.1.2 by `82f6ff4a…`; the SDK and the CLI 4.8.5; the tasks' base
  `sha-b05fb1b@sha256:444d3833…`; and `FROM node:26.13.1`. Between the tags no migration file, unit
  or script under `deploy/compose` moves, nor the api's or the web's Dockerfile, the web's header
  template, the worker's packages and config, the lockfile or the site, so `deploy-live.sh`, the
  copy's script and `bootstrap-managed.sh` are alpha.9's. Under `deploy/compose` two files change,
  `dev.yml` and `managed.yml`, by 2 lines each that are not comments: Nextcloud's move from 35.0.2
  to 35.0.3 (#1907), the OTA stack's demo, which the bring-up starts only with `--with-demo`, never
  on live. All 14 images the run needs were on the shared daemon already, nginx's and busybox's
  among them. The npm registry answered 200 for corepack 0.36.0 and pnpm 11.28.9; Docker Hub's,
  GitHub's and Google's registries 401, so reachable; and the tasks' base was readable from
  GitHub's registry without a login.
- **The hold (T6 step 2)** went on at 06:47:20, by its own row, its Dutch sentence naming 09:15 Dutch
  time (08:15 UTC). The owner's read at 06:56, about 9 minutes after, was clean: `yes|1|525|0`, one
  hold, 525 seconds old, and 0 passes in flight, no task run unfinished and none stale. No E2E run
  was queued or running at 06:57, before block 4 (the two runs still queued were a CI run and a
  Security Scan run of 2026-08-06, on an old branch): the day's first scheduled E2E (self-hosted),
  run 43795123661, had run from 02:56 to 03:01, green, and nothing was merged to `main` or
  dispatched while the hold was on. The dry run, alpha.9's `deploy-live.sh --dry-run
  v0.2.0-alpha.10`, exited 0: the tag annotated on origin at `fe0b1be2…`; the Node v26.13.0, the tag
  asking `>=26`; the site test-built, with 0 unfilled placeholders and a `--public` build that
  passed; the hold on and nothing in flight; over alpha.9 alone, the last deploy that took,
  *reversible: over each of those, v0.2.0-alpha.10 adds, changes or removes no migration file in
  either chain, and moves none of the Trigger.dev, identity-provider and ClickHouse pins in
  managed.yml*; the copy's dry run, with no `--trigger`, the copy before alpha.8 on day 2, kept, and
  no second copy; a deploy now reversible; stopped before the checkout.
- **The run (T6 steps 3 to 7).** From about 06:58, in `tmux`, one run, alpha.9's
  `deploy-live.sh v0.2.0-alpha.10`, the checkout's; `TRIGGER_IMAGE_TAG` stayed v4.8.5, as alpha.10
  pins it. The tasks deployed as `20261116.1` at 07:01. *The deploy took* at 07:02:20, reversible,
  exit 0, on the first run: *v0.2.0-alpha.10 (fe0b1be2…) runs, and answered every check*, after the
  exposure check's ok, then the comparison again, reversible over alpha.9, with *If it misbehaves,
  v0.2.0-alpha.9 can be deployed again with this script*, the hold still on, and *Logged as took*.
  The owner sent only that end of its output, so its lines for the take, the bring-up and its
  checks are not in this record; *answered every check* is the line the script prints only when
  none of its checks failed. The take is known from the dry run and from the checks after it: it
  kept the copy before alpha.8, whose note and 6 entries are unchanged, and took no second copy.
  The tree clean, nothing to put back.
- **The day's tasks around the run.** Block 4 began before the window given for it, 07:05 to 07:15,
  between the drift detection's daily run at 07:00 and the cadence mail's at 07:30, so the task
  deploy at 07:01 came right after the drift detection's run started. That run, on alpha.9's tasks
  (`20261115.1`), completed successfully from 07:00:00 to 07:00:04, before the new deployment; every
  other task run of the three hours before it, the hourly ones at :23 and :41 and the group
  discovery at 06:30, completed successfully on `20261115.1` too.
- **The checks after it, with the hold on (T6 step 7),** from about 07:07 to about 07:15.
  `/api/version` and `/version.json` at `fe0b1be2…`, `0.2.0-alpha.10`. All 15 services running,
  none unhealthy or starting, and `minio-init` exited 0; the api and the web on the images block 4
  built, up 6 minutes and healthy, every other service up since alpha.9's deploy or before. Each
  image read from Docker, as at alpha.9: `postgres` and `trigger-db` on
  `localhost/postgres:18.7-alpine-2d3b1894d8f1`, the pooler on
  `localhost/pgbouncer:v1.26.1-p0-db1368bd0eb6`, `trigger-redis` on
  `localhost/redis:7.4.12-bookworm-d5301e0623d4`, `trigger-docker-proxy` on
  `localhost/docker-socket-proxy:3.4.7-alpine-98bf1b1c7226`, `trigger-api` on
  `localhost/trigger.dev:v4.8.5-c3d2ec340994`, `trigger-tls` on
  `localhost/caddy:2.11.9-alpine-f52a976e646f`, `trigger-supervisor` on
  `localhost/supervisor:v4.8.5-e3631e107ba7`, the identity provider on
  `ghcr.io/zitadel/zitadel:v4.20.3` and Gatus on v5.38.0, each on the image of that name; ClickHouse
  on `a56702852d7c…`, `minio` and `minio-init` on `634c989a2f10…` and `trigger-registry` on
  `82f6ff4a7f98…`, each by the digest it was pulled by. Started after alpha.9's deploy took:
  `minio-init`, the api and the web, the one-shot every bring-up runs again and the two new builds;
  the other 13 not since, and 0 restarts among the 16. All 16 containers, live's and the site's,
  with `no-new-privileges`, `drop=[ALL]` but `trigger-api`'s, each adding only the capabilities the
  tag's `managed.yml` and `www.yml` give it, and `trigger-redis` none. The switches: MinIO's update
  and call-home off, Trigger.dev's telemetry and checkpoint off with no PostHog key,
  `CLI_LOGIN_IDLE_TIMEOUT_DAYS=90` and `ADMIN_API_ENABLED=false`, and ClickHouse's crash reports and
  logical errors not sent. The tasks' runners on their base (6d): a runner of `20261116.1`, the
  deployment Trigger.dev calls current, on image `d507dbc39068`, built at the fixed
  `1970-01-01 00:00 UTC`; the api's Node and the tasks' v26.13.1; in the tasks' image no `sh`,
  `/bin/sh`, `bash`, `/bin/bash` or `/busybox/sh`; and no container left behind. The task row
  `current|20261116.1|DEPLOYED|4.8.5|4.8.5|26.13.1|2026-11-16 07:01`; the tick 4 times
  `COMPLETED_SUCCESSFULLY` on 4.8.5 in five minutes, one more pending for its minute; no Prisma
  migration unfinished. `www-live` ok. `deploys.log` ends
  `2026-11-16T07:02:20Z v0.2.0-alpha.10 took reversible`, after alpha.8's and alpha.9's lines; the
  copy's note as 0a read it, and its 6 entries, among them `dump-idp.sh`'s note, which says the
  sign-in service ran v4.20.1 when it was taken, its dump (403,680 bytes, 701 entries read back) and
  its roles file (1,771 bytes), and the task runner's dump before alpha.8 (66,627,544 bytes), the
  only one; the tree clean. The sign-in service (6f): ready on loopback, still accepting the
  provisioning token, with 1 organisation, exit 0; the sheet then asks for one sign-in through the
  stack's login before the lift, and the owner lifted the hold after it, with no failure reported.
- **The lift (T6 step 8).** Block 7's checks printed `the copy before the update:
  before=v0.2.0-alpha.8` and `OK: lift the hold`, and the owner lifted it at 07:16:17, by the hold's
  own row (started 06:47:20), so the hold was on for 28 minutes 57 seconds. The owner's check at
  about 07:32 read no hold open and no pass in flight; the box checks' timer's last run 2 minutes
  before, its next 7 minutes away; and the copy's 6 entries kept.
- **What is left (T9).** No migration has run on live, so nothing has proven alpha.10, and
  `live-pass-check.sh` does not apply yet (no `LIVE_PASS_CHECK_MIGRATION`); the owner's own
  migration on live, before any invitation, is the proof. The box checks keep the copy before
  alpha.8 until then, and the daily duties delete it in any case: its last day starts on 2026-11-19
  at 14:01, the duty of 2026-11-20 fails on it and mails, as it should, and the duty of 2026-11-21
  deletes it. On that last day every take refuses but a deploy of alpha.7, the release the copy
  holds. That copy holds alpha.7's databases, so it is no way back from alpha.10; the way back from
  alpha.10 is a deploy of alpha.9 with the same script, reversible, since no migration file and
  none of the three pins differs between the two tags (the sheet's block 8).

**2026-11-15: live runs `v0.2.0-alpha.9`, one-way over alpha.8, by the ClickHouse pin alone (T6,
T9).** The owner deployed it on 2026-11-15, before any tester, pasting the sheet's checked blocks,
and ran the checks after it the same day. Times are UTC, on 2026-11-15 unless said. No values.

- **The deploy log (T6 step 9).** 2026-11-15, `v0.2.0-alpha.9`: took at 16:29:16 UTC; one-way. The
  tag is tag object `d9624fa8…` on `2524db42` (#1912, the fold), made at 07:41:12 by Release run
  43690849909, which its message names with *Proved by: CI run #5529, Security Scan run #5630 on
  main, windows-payload run #41* and the gate scan, run 43690942548. The owner waived its counted
  nights, for this version alone (`WAIVER_VERSIONS`, #1905; 0146's Status, 2026-11-14, last); the
  acceptance is the tag message's own line, which quotes the owner's words: *"I waive all waitings,
  so we can work efficiently."* alpha.9 carries ClickHouse 26.8.37.168 (#1906), MinIO's `634c989a…`
  (#1904), both Trigger.dev images without cross-spawn 5.1.0 (#1909), the task images' registry on a
  network of its own (#1902), GoAccess on Alpine 3.24.4 (#1892) and Dependabot's npm group (#1893),
  with the other alpha.9 pull requests (0146's Status, 2026-11-15).
- **Read-only checks first** (0a to 0d, from about 14:55 to about 15:03). As the owner, not root,
  with live's `.env`: live's checkout at `v0.2.0-alpha.8`, clean; both box timers active; in live's
  `.env` `TRIGGER_IMAGE_TAG=v4.8.5`, `WWW_LIVE=true`, one `COPY_DELETE_WHEN_PROVEN=true` line, no
  `PGBOUNCER_USERLIST` line, the userlist being a file in the checkout, and
  `OWNPACE_REACHABLE_HOSTS` and `MOLLIE_API_KEY` empty; `deploys.log`'s last three lines alpha.6's
  took one-way (2026-11-08T00:32:28Z), alpha.7's took reversible (2026-11-10T14:21:09Z) and
  alpha.8's took one-way (2026-11-14T15:05:12Z); the copy before alpha.8 at mode 700 with its 6
  entries, its note `taken=2026-11-14T15:01:07Z`, `taken_epoch=1794668467`, `before=v0.2.0-alpha.8`
  and `from=v0.2.0-alpha.7 (45375ac2…)`; the take's own dry run, alpha.8's
  `copy-before-update.sh take --dry-run v0.2.0-alpha.9`: the copy on day 1 of at most 7 and its
  update not proven, so kept, no second copy taken and nothing written, exit 0; and no ClickHouse
  copy volume or list. The deploy shell's `node` the owner's own v26.13.0, pnpm 11.28.9.
- **The tag and what it moves.** The tag annotated on origin, on `2524db42`, tag object `d9624fa8…`,
  made at 07:41:12, with its four message lines. Its pins: the version `0.2.0-alpha.9`, pnpm 11.28.9
  and node `>=26`; `TRIGGER_IMAGE_TAG:-v4.8.5` twice; in `managed.yml` ClickHouse
  `26.8.37.168@sha256:a5670285…` (#1906), Chainguard's MinIO `634c989a…` twice (#1904), the
  supervisor v4.8.5 `e3631e107ba7` and Trigger.dev v4.8.5 `c3d2ec340994` (#1909), and, as at
  alpha.8, Zitadel v4.20.3, Caddy 2.11.9 `f52a976e646f`, the socket proxy 3.4.7 `98bf1b1c7226`, the
  pooler v1.26.1-p0 `db1368bd0eb6`, PostgreSQL 18.7 `2d3b1894d8f1` twice, Redis 7.4.12
  `d5301e0623d4` and the registry 3.1.2 by `82f6ff4a…`, now on a network of its own,
  `trigger-task-images` (#1902); the SDK and the CLI 4.8.5; the tasks' base
  `sha-b05fb1b@sha256:444d3833…`; and `FROM node:26.13.1`. Between the tags no migration file, unit
  or script under `deploy/compose` moves but `smoke-managed.sh` and `stand-up-live.sh`, so
  `deploy-live.sh`, the copy's script and `bootstrap-managed.sh` are alpha.8's; 9 files under
  `deploy/compose` change, counted by the lines that are not comments: `clickhouse-merge-tree.xml`
  9, `clickhouse-no-crash-reports.xml` 11 and `clickhouse-users-profile.xml` 10, each the same as at
  alpha.8 once its comments are taken out, `goaccess/Dockerfile` 4, `managed.yml` 14,
  `smoke-managed.sh` 11, `stand-up-live.sh` 2, `supervisor/Dockerfile` 27 and
  `trigger.dev/Dockerfile` 23. ClickHouse answered 26.8.36.3, its volumes
  `ownpace-live_clickhouse_data_v2` and `ownpace-live_clickhouse_logs`. All 13 images the run and
  the copy by hand need were on the shared daemon already, the OTA stack's E2E (managed) having
  pulled ClickHouse's and MinIO's and built both Trigger.dev images on the branches that moved them
  (runs 43643803859, 43651027054 and 43661536922). The npm registry answered 200 for corepack
  0.36.0, pnpm 11.28.9 and pnpm 10.34.9; Docker Hub's, GitHub's and Google's registries 401, so
  reachable; GitHub's release download of goose v3.30.1 206, GoAccess's source on github.com 200,
  and Alpine's mirror 200. The tasks' base and Trigger.dev v4.8.5's two upstream images were
  readable from GitHub's registry without a login.
- **The hold (T6 step 2)** went on at 15:14:44, by its own row, its Dutch sentence naming 18:00
  Dutch time (17:00 UTC). The owner's read at 15:24, about 10 minutes after, was clean:
  `yes|1|593|0`, one hold, 593 seconds old, and 0 passes in flight, no task run unfinished and none
  stale. No E2E run was queued or running at 16:25, before block 4 (the two runs still queued were a
  CI run and a Security Scan run of 2026-08-06, on an old branch): the day's scheduled E2E
  (managed), run 43708337672, had run from 11:19 to 11:26, and nothing was merged to `main` or
  dispatched while the hold was on. The dry run, alpha.8's
  `deploy-live.sh --dry-run v0.2.0-alpha.9`, exited 0. The owner sent its end: one-way over alpha.8
  and alpha.9, by one line, the ClickHouse pin `26.8.36.3@sha256:d426d2f6…` ->
  `26.8.37.168@sha256:a5670285…`, with the script's three
  sentences for it, the last *That copy holds no ClickHouse volume, …*; the copy's dry run, with no
  `--trigger`, the copy before alpha.8 on day 2, kept, and no second copy; a deploy now one-way;
  stopped before the checkout, the site test-built. Its first lines were not sent.
- **ClickHouse's volume, copied by hand** (3a to 3d: `docs/managed-bring-up.md`, *Moving
  ClickHouse*, *On live*, with the two lines a move within 26.8 changes: 3b reads 26.8.36.3, and the
  copy and 3b's two files are named `…_before_26_8_37`). The CPU aarch64; the project
  `ownpace-live`; ClickHouse's volume 236 MB, with 1,107 GB free on Docker's disk after the copy,
  more than live's floor of 15 GB and the sheet's 10 GB margin. 3b's two files: 35 of Trigger.dev's
  tables and views, and 0 parts already detached. Then, at about 16:19, `trigger-supervisor`,
  `trigger-api` and ClickHouse stopped, the copy `ownpace-live_clickhouse_data_v2_before_26_8_37`
  created at 16:19:35, and the volume and the copy read the same, 7,006 entries and 205,920,268
  bytes in files on both sides: *the way back is taken*. At about 16:24 the three started again,
  container by container, each healthy.
- **The run (T6 steps 3 to 7).** From 16:26, in `tmux`, a terminal that outlives a dropped
  connection, one run, alpha.8's `deploy-live.sh v0.2.0-alpha.9`, the checkout's;
  `TRIGGER_IMAGE_TAG` stayed v4.8.5, as alpha.9 pins it. ClickHouse was recreated on 26.8.37.168 at
  16:26, on its volume, and the tasks deployed as `20261115.1` at 16:28. *The deploy took* at
  16:29:16, one-way, exit 0, on the first run: *v0.2.0-alpha.9 (2524db42…) runs, and answered every
  check*, then the comparison again, one-way over alpha.8 and alpha.9 on the ClickHouse line, with
  *That copy holds no ClickHouse volume, …*, the hold still on, and *Logged as took*. The owner sent
  only that end of its output, so its lines for the take, the bring-up and its checks are not in
  this record; *answered every check* is the line the script prints only when none of its checks
  failed. The take is known from the dry run and from the checks after it: it kept the copy before
  alpha.8, whose note and 6 entries are unchanged, and took no second copy. The tree clean, nothing
  to put back.
- **The checks after it, with the hold on (T6 step 7),** from about 16:40 to about 16:55. ClickHouse
  first: 26.8.37.168, started at 16:26 with 0 restarts, running and healthy;
  `allow_dimensions_outside_sorting_key` 1 and `auto_statistics_types` empty, both changed;
  `cast_string_to_date_time_mode` and `date_time_input_format` `basic` and
  `input_format_read_datetime_number_as_raw_value` 1, each changed; every table of 3b's list
  loading, no part detached since 3b, and Trigger.dev's last ClickHouse migration 56; its copy,
  created at 16:19:35, there. `/api/version` and `/version.json` at `2524db42…`, `0.2.0-alpha.9`.
  All 15 services running, none unhealthy or starting, and `minio-init` exited 0. On alpha.9's
  images, each read from Docker: ClickHouse on `a56702852d7c…`, `minio` and `minio-init` on
  Chainguard's `634c989a2f10…` and `trigger-registry` on `registry:3.1.2` by `82f6ff4a7f98…`, each
  by the digest it was pulled by, and `trigger-api` on `localhost/trigger.dev:v4.8.5-c3d2ec340994`
  and `trigger-supervisor` on `localhost/supervisor:v4.8.5-e3631e107ba7`, each on the image of that
  name; unchanged, `postgres` and `trigger-db` on `localhost/postgres:18.7-alpine-2d3b1894d8f1`,
  both started 2026-11-14 at 15:01 with 0 restarts and healthy, the pooler on
  `localhost/pgbouncer:v1.26.1-p0-db1368bd0eb6`, the identity provider on
  `ghcr.io/zitadel/zitadel:v4.20.3`, `trigger-docker-proxy` on
  `localhost/docker-socket-proxy:3.4.7-alpine-98bf1b1c7226`, `trigger-redis` on
  `localhost/redis:7.4.12-bookworm-d5301e0623d4`, `trigger-tls` on
  `localhost/caddy:2.11.9-alpine-f52a976e646f` and Gatus v5.38.0. All 16 containers, live's and the
  site's, with `no-new-privileges`, `drop=[ALL]` but `trigger-api`'s, each adding only the
  capabilities the tag's `managed.yml` and `www.yml` give it, and `trigger-redis` none. The
  switches: MinIO's update and call-home off, Trigger.dev's telemetry and checkpoint off with no
  PostHog key, `CLI_LOGIN_IDLE_TIMEOUT_DAYS=90` and `ADMIN_API_ENABLED=false`, and ClickHouse's
  crash reports and logical errors not sent. The registry on `ownpace-live_trigger-task-images`
  alone, a network that is not internal and has no other member, and the name `trigger-registry`
  unknown from the api container (ENOTFOUND), the smoke's check by hand; `trigger-api`'s
  `DEPLOY_REGISTRY_HOST` and the supervisor's `DOCKER_REGISTRY_URL` the same loopback port.
  Trigger.dev's two services on Node v24.22.3, the webapp's goose v3.30.1, in `trigger-api` no
  `apt`, `apt-get`, `mount`, `setpriv` or `mke2fs`, with `libsystemd0` and `libudev1` not installed,
  and each path of cross-spawn 5.1.0 the removal names gone, two in `trigger-api` and three in the
  supervisor. The tasks' runners on their base (6d): the owner read the block against the sheet and
  called it OK; its output was not sent. The task row
  `current|20261115.1|DEPLOYED|4.8.5|4.8.5|26.13.1|2026-11-15 16:28`; the tick 4 times
  `COMPLETED_SUCCESSFULLY` on 4.8.5 in five minutes, one more pending for its minute; no Prisma
  migration unfinished. `www-live` ok. `deploys.log` ends
  `2026-11-15T16:29:16Z v0.2.0-alpha.9 took one-way`, after alpha.7's and alpha.8's lines; the
  copy's note as 0a read it, and its 6 entries, among them `dump-idp.sh`'s note, which says the
  sign-in service ran v4.20.1 when it was taken, its dump (403,680 bytes, 701 entries read back)
  and its roles file (1,771 bytes), and the task runner's dump before alpha.8 (66,627,544 bytes),
  the only one; the tree clean.
- **The lift (T6 step 8).** Block 7's checks printed `OK: lift the hold`, and the owner lifted it at
  16:57:19, by the hold's own row (started 15:14:44), so the hold was on for 1 hour 42 minutes 35
  seconds. The owner's check at about 17:55 read no hold open and no pass in flight;
  the box checks' timer's last run 6 minutes before, its next 3 minutes away; and the copy's 6
  entries kept.
- **The sign-in service's check (6f), after the lift.** The owner ran it between 18:07 and 19:05:
  the identity provider ready on loopback, still accepting the provisioning token, with 1
  organisation, exit 0; and the owner signed in once through the stack's login, the check that the
  api's jose 6.2.17 (#1893) still takes the sign-in service's tokens.
- **ClickHouse's copy, removed** (*Moving ClickHouse*, *On live*, step 5). Between 18:07 and 19:05
  the owner ran the sheet's *Afterwards* block, the docs' *Once the move has held* with this move's
  names: it read ClickHouse at 26.8.37.168 and every table of 3b's list loading, with no part
  detached since 3b, then removed `ownpace-live_clickhouse_data_v2_before_26_8_37` and 3b's two
  files. From then on the sheet's way back, block 8, has no ClickHouse volume to restore.
- **What is left (T9).** No migration has run on live, so nothing has proven alpha.9, and
  `live-pass-check.sh` does not apply yet (no `LIVE_PASS_CHECK_MIGRATION`); the owner's own
  migration on live, before any invitation, is the proof. The box checks keep the copy before
  alpha.8 until then, and the daily duties delete it in any case: its last day starts on 2026-11-19
  at 14:01, the duty of 2026-11-20 fails on it and mails, as it should, and the duty of 2026-11-21
  deletes it. On that last day every take refuses but a deploy of alpha.7, the release the copy
  holds. That copy holds alpha.7's databases, from before alpha.8, so it is no way back from alpha.9
  (the sheet's block 8); with ClickHouse's copy gone too, the way back is forward, in the script's
  own words.

**2026-11-14: live runs `v0.2.0-alpha.8`, one-way over alpha.7 (T6, T9).** The owner deployed it on
2026-11-14, before any tester, pasting the sheet's checked blocks, and ran the checks after it the
same day. Times are UTC, on 2026-11-14 unless said. No values.

- **The deploy log (T6 step 9).** 2026-11-14, `v0.2.0-alpha.8`: took at 15:05:12 UTC; one-way. The
  tag is tag object `2332d217…` on `20a1c0e1` (#1898, the fold), cut at 10:02:25 by Release run
  43583062424, which its message names with *Proved by: CI run #5485, Security Scan run #5578 on
  main, windows-payload run #39* and the gate scan, run 43583188358. The owner waived its counted
  nights, for this version alone (`WAIVER_VERSIONS`, #1885; 0146's Status, 2026-11-13); the
  acceptance is the tag message's own line: *Nights waived by Robbes, in their words: "Yes, waive
  alpha.8's waiting nights."* alpha.8 carries Zitadel v4.20.3 (#1897, after v4.20.2, #1877),
  Trigger.dev v4.8.5 (#1883), PostgreSQL 18.7 (#1882), the pooler built here (#1891), MinIO's
  `ddfab4c4…` (#1890), the registry by its index digest (#1896), Node 26.13.1 (#1878) and goose
  v3.30.1 (#1895), with the other alpha.8 pull requests (0146's Status, 2026-11-14).
- **Read-only checks first** (from about 12:09). Live's checkout at `v0.2.0-alpha.7`, clean; both
  box timers active; in live's `.env` `TRIGGER_IMAGE_TAG=v4.8.3`, `WWW_LIVE=true`, one
  `COPY_DELETE_WHEN_PROVEN=true` line, no `PGBOUNCER_USERLIST` line, the userlist being a file in
  the checkout, and `OWNPACE_REACHABLE_HOSTS` and `MOLLIE_API_KEY` empty; `deploys.log`'s last
  three lines alpha.4's took one-way (2026-11-04T22:55:26Z), alpha.6's took one-way
  (2026-11-08T00:32:28Z) and alpha.7's took reversible (2026-11-10T14:21:09Z); the copy before
  alpha.6 (taken 2026-11-08T00:29:17Z, `before=v0.2.0-alpha.6`, `from=v0.2.0-alpha.4`) still there,
  at mode 700 with its 5 entries, since the daily duty that deletes it runs at 13:17; and no
  ClickHouse copy volume. The duty of 13:17 deleted it, past its day 6: the same checks again at
  about 13:35 read the copy's directory at mode 700 with 0 entries and no note, and everything else
  as before, so no delete by hand was needed. The deploy shell's `node` the owner's own v26.13.0,
  pnpm 11.28.9.
- **The tag and what it moves.** The tag annotated on origin, on `20a1c0e1`, tag object
  `2332d217…`, made by `github-actions[bot]` at 10:02:25, with its four message lines. Its pins:
  the version `0.2.0-alpha.8`, pnpm 11.28.9 and node `>=26`; `TRIGGER_IMAGE_TAG:-v4.8.5` twice; in
  `managed.yml` Chainguard's MinIO `ddfab4c4…` twice, Zitadel v4.20.3, Caddy 2.11.9 `f52a976e646f`,
  the socket proxy 3.4.7 `98bf1b1c7226`, the pooler v1.26.1-p0 `db1368bd0eb6` (built here, #1891),
  PostgreSQL 18.7 `2d3b1894d8f1` twice, Redis 7.4.12 `d5301e0623d4`, the supervisor v4.8.5
  `9c532368504f`, Trigger.dev v4.8.5 `1c2ba0d89644` and the registry 3.1.2 by `82f6ff4a…` (#1896),
  with `trigger-api`'s `CLI_LOGIN_IDLE_TIMEOUT_DAYS: "90"` and `ADMIN_API_ENABLED: "false"`; the
  SDK and the CLI 4.8.5; the tasks' base `sha-b05fb1b@sha256:444d3833…`; and `FROM node:26.13.1`.
  Between the tags no migration file, unit or script under `deploy/compose` moves but
  `deploy-tasks.sh` (a comment only) and `bootstrap-managed.sh` (2 lines); 11 files under
  `deploy/compose` change, counted by the lines that are not comments: `bootstrap-managed.sh` 2,
  `deploy-tasks.sh` 0, `dev.yml` 2, `docker-socket-proxy/Dockerfile` 2, `managed.env.example` 2,
  `managed.yml` 26, `pgbouncer/Dockerfile` 35 (new), `postgres/Dockerfile` 25,
  `supervisor/Dockerfile` 88, `trigger.dev/Dockerfile` 169 and `www.yml` 2. Every image the deploy
  needs was already on the shared daemon, the OTA stack's E2E (managed) having built or pulled
  them, but the site's nginx, `1.31.8-alpine-slim@sha256:9c68ad4f…`, which the run pulled, its
  layers all there already; Zitadel v4.20.3 there by GHCR's index `1b30fea7ed88…`. The npm registry
  answered 200 for corepack 0.36.0, pnpm 11.28.9 and pnpm 10.34.9; Docker Hub's, GitHub's and
  Google's registries 401, so reachable; GitHub's release download of goose v3.30.1 206; and
  Alpine's mirror 200. The tasks' base, Zitadel v4.20.3 and Trigger.dev v4.8.5's two upstream
  images were readable from GitHub's registry without a login.
- **The hold (T6 step 2)** went on at 13:24:43, by its own row, its Dutch sentence naming 16:30
  Dutch time (15:30 UTC). The owner's read at 13:42, 18 minutes after, was clean: `yes|1|1095|0`,
  one hold and 0 passes in flight, one `managed-sync-tick` run pending for its minute and no stale
  task run. No E2E run was queued or running at 12:09, 13:25, 13:46 or 14:59: the day's E2E
  (managed), run 43586708026, had run from 10:44 to 10:51, and the self-hosted nightlies were done;
  nothing was dispatched or merged from the hold until the checks after the deploy were done. The
  dry run, alpha.7's `deploy-live.sh --dry-run v0.2.0-alpha.8`, at about 13:45, exited 0: the tag
  annotated, at `20a1c0e1`; Node v26.13.0 against `>=26`; the site test-built `--public`, 0
  placeholders unfilled; the hold on and nothing in flight; and, compared with alpha.7, the last
  deploy that took, one-way over alpha.7 and alpha.8, by two lines, the Trigger.dev pin v4.8.3 ->
  v4.8.5 and the identity provider's v4.20.1 -> v4.20.3. Its copy would take the app's database,
  the sign-in service's database and the roles, and the task runner's database; it wrote nothing.
- **A read too early, and the dry run again.** At about 14:52 a first read of the checks after the
  deploy found the stack still on alpha.7 (`trigger-supervisor` on v4.8.3, up 6 days, and
  `trigger-api` without alpha.8's two settings): step 3b and the run had not been started. A
  read-only check confirmed that nothing had moved (the checkout at alpha.7, `deploys.log`'s last
  line alpha.7's, the copy's directory empty, `TRIGGER_IMAGE_TAG=v4.8.3`), and the dry run, run
  again at about 14:59, exited 0 with the same lines.
- **The run (T6 steps 3 to 7).** At about 15:00 `env-upsert.sh` set `TRIGGER_IMAGE_TAG=v4.8.5` in
  live's `.env` (step 3b). Then, from about 15:00, in a terminal session that outlives a dropped
  connection (`tmux`), one run, alpha.7's `deploy-live.sh v0.2.0-alpha.8`, the checkout's. One-way,
  so it took the copy before the update at 15:01:07, 6 files: the note; the app's dump;
  `dump-idp.sh`'s dump of the sign-in service's database, taken while it ran
  `ghcr.io/zitadel/zitadel:v4.20.1` (403,680 bytes, 701 entries read back), with its roles file
  (1,771 bytes) and its note; and the task runner's dump (66,627,544 bytes, taken at 15:01:08).
  `postgres` and `trigger-db` restarted on 18.7 at 15:01, and the tasks deployed as `20261114.1` at
  15:04, with the CLI's remembered token. Its checks: `/api/version` and `/version.json` at
  `20a1c0e1…`, `0.2.0-alpha.8`; the app's page with its five headers as the template states them,
  the script's own read (0158 T4); `/api/ready` 200; `/api/auth/mode` managed; `NODE_ENV`
  production in the api container; the site rebuilt `--public` from the tag and `ownpace-live-www`
  recreated, running and healthy, `/` 200 and indexable with its request-access links to the app,
  and `/robots.txt` 200 with `Allow: /`; the exposure check `ok`, 41 running containers and 35
  publishes, each on loopback or an address the allow-list names, and 1 accepted as not Ownpace's.
  *The deploy took* at 15:05:12, one-way, exit 0, on the first run. The tree clean, nothing to put
  back.
- **The checks after it, with the hold on (T6 step 7),** from about 15:10. All 15 services running,
  none unhealthy or starting, and `minio-init` exited 0. On alpha.8's images: `postgres` and
  `trigger-db` on `localhost/postgres:18.7-alpine-2d3b1894d8f1`, the pooler on
  `localhost/pgbouncer:v1.26.1-p0-db1368bd0eb6`, the identity provider on
  `ghcr.io/zitadel/zitadel:v4.20.3` (pulled by GHCR's index `1b30fea7ed88…`), `trigger-api` on
  `localhost/trigger.dev:v4.8.5-1c2ba0d89644`, `trigger-supervisor` on
  `localhost/supervisor:v4.8.5-9c532368504f`, `trigger-docker-proxy` on
  `localhost/docker-socket-proxy:3.4.7-alpine-98bf1b1c7226`, `minio` and `minio-init` on
  Chainguard's `ddfab4c402bf…`, and `trigger-registry` on `registry:3.1.2` by `82f6ff4a7f98…`;
  unchanged, `trigger-redis` on `localhost/redis:7.4.12-bookworm-d5301e0623d4`, `trigger-tls` on
  `localhost/caddy:2.11.9-alpine-f52a976e646f`, ClickHouse 26.8.36.3 by `d426d2f6…` and Gatus
  v5.38.0. All 16 containers, live's and the site's, with `no-new-privileges`, `drop=[ALL]` but
  `trigger-api`'s, and `trigger-redis` adding no capability. The switches: MinIO's update and
  call-home off, Zitadel's service ping and telemetry off, Trigger.dev's telemetry and checkpoint
  off with no PostHog key, `CLI_LOGIN_IDLE_TIMEOUT_DAYS=90` and `ADMIN_API_ENABLED=false`. Both
  database services started at 15:01, 0 restarts, healthy, answering PostgreSQL 18.7, server and
  binary. Trigger.dev's two services on Node v24.22.3, read on live for the first time (the sheet
  had it from upstream's Dockerfile), the webapp's goose v3.30.1, and in `trigger-api` no `apt`,
  `apt-get`, `mount`, `setpriv` or `mke2fs`, with `libsystemd0` and `libudev1` not installed. The
  tasks' runners and the current deployment, `20261114.1`, on one image (`fe4e47cd4f50`), built
  1970-01-01 (`SOURCE_DATE_EPOCH=0`), whose Node is v26.13.1 like the api's, with no shell under
  any of five names, and nothing left behind. The task row
  `current|20261114.1|DEPLOYED|4.8.5|4.8.5|26.13.1|2026-11-14 15:04`; the tick 4 times
  `COMPLETED_SUCCESSFULLY` on 4.8.5 in five minutes, one more pending for its minute; no Prisma
  migration unfinished, v4.8.4's 12 finished and none rolled back; the CLI's token (made
  2026-10-07) with no expiry and no idle limit, last used at 15:04. `www-live` ok. `deploys.log`
  ends `2026-11-14T15:05:12Z v0.2.0-alpha.8 took one-way`; the copy's note says
  `taken=2026-11-14T15:01:07Z`, `before=v0.2.0-alpha.8` and `from=v0.2.0-alpha.7 (45375ac2…)`; the
  tree clean. The identity provider ready on loopback, still accepting the provisioning token, with
  1 organisation; and the owner signed in once through the stack's login, on v4.20.3.
- **The lift (T6 step 8)** at 15:37:49, by the hold's own row (started 13:24:43), so the hold was
  on for 2 hours and 13 minutes. The owner's check at about 15:55 read `yes|0|-1|0`, no hold open
  and no pass in flight; the box checks' timer's last run under two minutes before, its next eight
  minutes away; and the copy's 6 entries kept.
- **What is left (T9).** No migration has run on live, so nothing has proven alpha.8, and
  `live-pass-check.sh` does not apply yet (no `LIVE_PASS_CHECK_MIGRATION`); the owner's own
  migration on live, before any invitation, is the proof. The box checks keep the copy before
  alpha.8 until then, and the daily duties delete it in any case: its last day starts on 2026-11-19
  at 14:01 (four days and 23 hours after its take), the duty of 2026-11-20 fails on it and mails,
  as it should, and the duty of 2026-11-21 deletes it. On that last day every take refuses but a
  deploy of alpha.7, the release the copy holds. The way back is forward, or the copy, until its
  day 6: the sheet's way back restores the task runner's database from the copy, since the 12
  migrations v4.8.5 ran there (v4.8.4's) go one way, then deploys alpha.7; the identity provider's
  way back is v4.20.1, with no setup step between them (read from the diffs, not run). v4.20.3 runs
  on live from 15:05:12, about 39 hours before 0135 T7's seven days end (2026-11-16 at 06:23).
  Still the owner's to report: the deletion of the OTA stack's dump set `20261114T040734Z`, the
  command sent at 10:52 (0135's Status, 2026-11-14, later). *(Deleted at about 18:50, with the
  sets of 2026-10-25 and 2026-11-13: 0135's Status, 2026-11-14, latest.)*

**2026-11-10 to 2026-11-12: live runs `v0.2.0-alpha.7`, reversible over alpha.6 (T6, T9).** The
owner deployed it on 2026-11-10, before any tester, pasting checked blocks, and ran the checks
after it on 2026-11-12. Times are UTC. No values.

- **The deploy log (T6 step 9).** 2026-11-10, `v0.2.0-alpha.7`: took at 14:21:09 UTC; reversible.
  The tag is tag object `db38802d…` on `45375ac2` (#1849, the fold), cut on 2026-11-09 at 11:04:07
  by Release run 42605474898, which its message names with *Proved by: CI run #5376, Security Scan
  run #5452 on main, windows-payload run #35* and the gate scan, run 42605726499. The owner waived
  its counted nights, for this version alone (`WAIVER_VERSIONS`, #1860; 0146's Status,
  2026-11-09); the acceptance is the tag message's own line: *Nights waived by Robbes, in their
  words: "Waive the waiting"*. alpha.7 carries #1846 (Redis's and the webapp's purge take
  `libsystemd0` and `libudev1` too), #1845 (`deploy-live.sh` reads the app's headers through the
  front after each deploy, 0158 T4) and #1841 (the machine's product name out of the repository's
  text), with the other alpha.7 pull requests of 2026-11-08 (0146's Status, 2026-11-08, later).
- **Read-only checks first** (2026-11-10, from about 14:01). Live's checkout at
  `v0.2.0-alpha.6`, clean; both box timers active; in live's `.env` one
  `COPY_DELETE_WHEN_PROVEN=true` line; `deploys.log`'s last line alpha.6's took; the copy before
  alpha.6 (taken 2026-11-08T00:29:17Z, `before=v0.2.0-alpha.6`, `from=v0.2.0-alpha.4`) at mode 700
  with its 5 entries, and no ClickHouse copy volume. The deploy shell's `node` the owner's own
  v26.13.0, pnpm 11.28.9. The tag annotated, on `45375ac2`, with its four message lines; its pins
  Trigger.dev 4.8.3 (images and SDK), Zitadel v4.20.1, the tasks' base `sha-2886230@sha256:91fec895…`
  and `FROM node:26.13.0`, the version `0.2.0-alpha.7`. Between the tags no migration file moves,
  nor `copy-before-update.sh`, `dump-idp.sh`, the units, the api's and the web's Dockerfiles or the
  worker's packages; under `deploy/compose` 19 files do, of which four change more than comments:
  `deploy-live.sh` (45 lines, the headers check), `managed.yml` (4), `redis/Dockerfile` (9) and
  `trigger.dev/Dockerfile` (9). The two builds alpha.7 moves,
  `localhost/redis:7.4.12-bookworm-d5301e0623d4` and `localhost/trigger.dev:v4.8.3-42a2fcc298b0`,
  were already on the shared daemon, the OTA stack's E2E (managed) having built them, so the run
  built none. npm, Docker Hub, ghcr.io, gcr.io and github.com reachable, and the tasks' base
  readable from ghcr.io without a login.
- **The hold (T6 step 2)** went on at 14:11, its sentence naming 16:30 Dutch time. The owner's
  first read of it came 20 seconds after (one hold, 0 passes in flight), too early for the drain's
  five minutes; the read after them was clean. The dry run, alpha.6's script, exited 0:
  reversible over alpha.6, since between the two tags no migration file and none of the
  Trigger.dev, identity-provider and ClickHouse pins moves; the copy before alpha.6 kept, on its
  day 3, its update not proven.
- **The run (T6 steps 3 to 7),** from about 14:18, in a terminal session that outlives a dropped
  connection (`tmux`). One run, alpha.6's `deploy-live.sh`, the checkout's: reversible, so it took
  no copy, and kept the one before alpha.6. The bring-up, the tag's own, with Trigger.dev 4.8.3 and
  the task deployment `20261110.1`; `/api/version` and `/version.json` at `45375ac2`,
  `0.2.0-alpha.7`; the exposure check `ok`, 40 containers and 35 publishes, each on loopback or an
  address the allow-list names, and one accepted as not Ownpace's; *the deploy took* at
  14:21:09Z, exit 0. `apps/worker/package.json` needed nothing, the tree clean.
- **The checks after it, with the hold on (T6 step 7),** ran on 2026-11-12 from about 07:00, when
  the owner came back to them; the hold stayed on in between. Every service up, none unhealthy,
  starting or restarting, each on the tag's image: `trigger-redis` on
  `localhost/redis:7.4.12-bookworm-d5301e0623d4` and `trigger-api` on
  `localhost/trigger.dev:v4.8.3-42a2fcc298b0`, the rest on the pins alpha.7 does not move
  (`trigger-supervisor` `v4.8.3-9fa6db37008b`, `trigger-tls` Caddy 2.11.9, Zitadel v4.20.1, MinIO
  on Chainguard's `aea6c163…`); nothing on an image alpha.7 replaced. All 16 containers with
  `no-new-privileges`, `drop=[ALL]` but `trigger-api`'s;
  `trigger-redis` as `999:999` with no capability added, answering as uid 999, Redis 7.4.12, its
  append-only file loaded and writing; `apt`, `apt-get`, `mount`, `setpriv` and `mke2fs` absent
  from `trigger-redis` and `trigger-api`, and `libsystemd0` and `libudev1` not installed in either
  (#1846). The tasks' runners and the current deployment, `20261110.1`, on one image, whose Node is
  v26.13.0 like the api's, with no shell under any of five names, and no runner left of an older
  deployment. The task row `current|20261110.1|DEPLOYED|4.8.3|4.8.3|26.12.1|2026-11-10 14:20`, the
  tick 4 times in five minutes `COMPLETED_SUCCESSFULLY` on 4.8.3. `www-live` ok. Through the front,
  the app's page answered 200 with its policy, HSTS and the three beside them as the tag's
  template states them, read by the tag's own `scripts/app-headers.mjs` with live's issuer (0158
  T4), and the owner signed in.
- **The lift (T6 step 8)** at 07:55:49 on 2026-11-12, by the hold's own row (started 2026-11-10
  14:11:13), so the hold was on for 41 hours and 45 minutes. The owner's check at about 11:00 read
  `yes|0|-1|0`, no hold open and no pass in flight; the box checks' timer running every ten
  minutes, its next run eight minutes away; and the copy's 5 entries kept.
- **What is left (T9).** No migration has run on live, so nothing has proven alpha.6 or alpha.7,
  and `live-pass-check.sh` does not apply yet; the owner's own migration on live, before any
  invitation, is the proof. The box checks keep the copy before alpha.6 until then, and the daily
  duties delete it in any case: its last day starts on 2026-11-12 at 23:29 (five days less an hour
  after its take), the duty of 2026-11-13 fails on it and mails, as it should, and the duty of
  2026-11-14 deletes it. On that last day every take refuses but a deploy of alpha.4, the release
  the copy holds, so a deploy, and a way back to alpha.6, waits until the copy is gone. The way
  back is a deploy of alpha.6 by alpha.7's script, reversible, on the images the machine still
  has. The next deploy runs alpha.7's own script, which reads the app's headers through the front
  after the bring-up.

**2026-11-08, later still, recorded: the outside probe passes, and reads the app's headers through
the front for the first time (T3 (c); 0158 T4, 0135 T1, 0139 T10).** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-a7-records-2`. The owner dispatched *Exposure probe* on
`main` at `200185fd`, with `ota_names=report` and `site_name=required`: run 42448301600, from
04:48:51 to 04:49:20 UTC on a GitHub-hosted runner. It is the probe's first run since 2026-10-29,
and the first with the checks of #1753 and #1845. It ended `exposure-probe: pass`. Its log prints
no address, and none is quoted here.

- **The ports.** `pass  no tried port answers on 2 address(es), beside 2 the front answers by
  itself`. Both are IPv4 addresses of the front, each behind all seven names. On each, port 5432
  answered, the front's own (`EXPOSURE_PROBE_FRONT_PORTS`), and said nothing when asked in
  PostgreSQL's protocol, so it was not counted.
- **The four public names.** `app.`, `id.`, `status.` and `www.ownpace.eu` answer over TLS on
  443, `www.` on live's front, held there by `site_name=required` for the first time (0139 T10).
  The discovery document at `id.ownpace.eu` names `https://id.ownpace.eu` as issuer, and no
  NetBird sign-in stands in front of any of the four (0139, item 8).
- **The form that founds an organisation** at `id.ownpace.eu`, `/ui/login/register/org`, answers
  404 (0135 T1): the probe's first ask of live's page since #1753 merged.
- **The app's headers, through the front (0158 T4).** `pass  https://app.ownpace.eu/ carries
  Content-Security-Policy, Strict-Transport-Security, X-Content-Type-Options, X-Frame-Options,
  Referrer-Policy, each once, as apps/web/nginx.conf.template at 59b9145822a1 states them with
  https://id.ownpace.eu (workplan 0158 T4)`. The commit is the one live's own `/version.json`
  names, alpha.6's (`59b91458`, #1834). Until this run nothing read them at live's https address.
- **Two notes, both as chosen.** The three OTA names answer over TLS, recorded in report mode, as
  the owner chose (*"11: c, leave public for now."*, open question 7). `EXPOSURE_PROBE_HOST` is not
  set, so the machine's own address was not tried, as in the earlier runs.

**2026-11-08: the machine's product name is out of the repository's text, and a guard keeps it
out (alpha.7).** Built on the branch `claude/ownpace-public-readiness-y7orc6-a7-machine-name`,
merged as #1841 (`fd0508bd`). **Answered 2026-11-08** (about 01:50 UTC), the owner: *"Build the
recommended for alpha 7."* What was recommended: one pull request for the docs and comments, and a
guard so the name does not return; git history keeps the old text, and it is not rewritten.
- **The rule, written down for the first time.** Public text calls the box that runs CI's pushes,
  the nightly gates, the OTA stack and live the machine, the box, the host, the arm64 machine or
  the self-hosted runner, never by its hardware product name. A quotation of the owner keeps its
  words, with the substitution in square brackets: *"[The machine] has a lot free memory and disk,
  it will fit."* Until now agents were told it, and no file said it or checked it.
- **The sweep.** At `origin/main` `200185fd`, a case-insensitive whole-word search for the name
  found 360 lines in 142 tracked files, and none is left. 359 now say the repository's own neutral
  term, each read in context: 9 workflows, 17 of the stacks' files, 20 files in `apps/` and
  `packages/`, 36 under `scripts/` (guard headers among them), 37 workplans and their index, 5 ADR
  files (one a frozen record), 11 other documents, the CHANGELOG, the README, AGENTS.md, 2 E2E tests
  and the site's build. Five test fixtures' host names and a runbook's placeholder got neutral
  names, and the tests that read them pass unchanged. One record (0025 T1) named the self-hosted
  runner itself; it now says "the self-hosted runner". Eighteen quotations of four things the owner
  said carry the brackets. The 360th line was the O365 lane's runner label (below).
- **The guard.** `node scripts/machine-product-name.mjs --check`, a step of `docs-hygiene`, so it
  runs on every change. It compares the SHA-256 of each lowercased token, and of each adjacent
  pair for the names of two words, with a list of digests, and names a hit's file, line and
  column, never the word. It reads 2,895 files and passes over 11 binaries and `pnpm-lock.yaml`,
  whose names are third-party packages'. It has no exceptions: a hit anywhere fails. Its guard,
  `scripts/a-machine-called-by-its-product-name.unit.test.ts`, has 12 cases, among them one added
  word, and the old runner label put back, each turning a temporary repository red and green
  again. Five mutations each turned it red: a word in a doc, the label put back in the workflow,
  a digest dropped, a hyphen kept inside a token, and the CI step removed.
- **The O365 lane's runner label, dropped (0141 T13 (a)).** `e2e-o365.yml`'s `runs-on` asked for the
  label named after the machine, which the owner added to the runner on 2026-11-02 rather than drop
  it. Since 2026-11-08 it asks for `[self-hosted, linux, arm64]`, as `e2e.yml` and `e2e-managed.yml`
  do. The 110 self-hosted jobs read on 2026-11-08 (CI's pushes, the nightly lanes, the scan, and the
  O365 lane's run 41418432093) all ran on the one runner, so the lane lands where it did. The runner
  may keep the old label: nothing public names it once the workflow does not.
- **The host's Docker apt repository, reworded.** 14 places in 0119 and 0132 now call it a
  third-party apt repository, and its package set "that repository's set".
- **Outside the repository, unchanged:** the runner's own name and its host's name, which every
  self-hosted job prints into its public log at set-up, both hold the word; and git history,
  commit messages and earlier pull request text.

**2026-11-08, records: two notes corrected (T9, the pooler's fix).** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-a7-records-cleanup`, merged as #1844 (`200185fd`), read from
GitHub on 2026-11-08. The entry of 2026-11-03 called the pooler's fix built on a branch, not merged:
it merged as #1798 that day at 06:38 UTC (`fee22669`). T9's row said `COPY_DELETE_WHEN_PROVEN` is
`true` again, written before alpha.4's deploy set it `false` (2026-11-04); it is `true` again since
2026-11-08, when the owner removed both of alpha.4's copies (the entry below), and the row says so.
The entry below's reading of the task image's 1970-01-01 date is a lesson now, in step 5 of live's
deploy in `docs/managed-bring-up.md` and in `scripts/a-task-image-dated-1970.unit.test.ts`; so is
its run inside `tmux` (step 4, `scripts/a-deploy-a-dropped-connection-could-stop.unit.test.ts`).

**2026-11-08, later: CI's push jobs run on GitHub's hosted arm64 runner for the alpha's weeks (open
question 1, answered).** Asked with the list of what to build into alpha.7, where this was
recommended for every job that does not need the machine, the owner answered: *"Build the
recommended for alpha 7."* Built on branch
`claude/ownpace-public-readiness-y7orc6-a7-ci-hosted-push`, merged as #1842 (`c4b50214`). Times are
UTC.

- **What moves.** None of the push jobs needs the machine: none reads `~/.persistent`, a stack's
  `.env` or `managed.yml`, and the containers they start are their own. So a push to `main` or a
  tag runs `ci.yml`'s `detect-changes`, `docs-hygiene`, `fixture-uuid-check`, `migration-lint`,
  `lint`, `unit-tests`, `ui-tests` and `integration-tests` on `ubuntu-24.04-arm`, and a push to
  `main` runs `security-scan.yml`'s repository scan there. Same commands, same pins, and still one
  `unit-tests (all)` leg and one arm64 leg of `migration-lint` and of `integration-tests`.
  `commit-convention` (pull requests only) and `ci-complete` (it reads results and runs no
  repository code) stay on `ubuntu-24.04`. A pull request, the weekly schedule, a tag's scan, the
  image scans and Release's two dispatches keep the runners they had.
- **One switch turns it back:** the repository variable `CI_PUSH_ON_SELF_HOSTED`. Unset, or
  anything but `true`, the push jobs stay on GitHub's runner; `true` sends every one of them back
  to the self-hosted runner and changes nothing else. Both workflows' headers say so. A dispatch
  runs a push's jobs on the push's runner while the switch is on (for `security-scan.yml`, with
  its new `push_runner` input), so a branch proves the push path before it merges. It never takes
  the self-hosted runner, whatever the variable says, since it can run a branch nobody merged.
- **The guard**, `scripts/a-merge-that-ran-beside-the-socket.unit.test.ts`, evaluates every
  workflow's runners, matrices and job conditions for every event, every ref a push trigger admits
  and both states of the switch. While the switch is on, nothing a push starts can run on the
  self-hosted runner. `true` sends the nine jobs back and moves nothing else. No pull request in
  any workflow, and no event but a push in these two, reaches the self-hosted runner in either
  state. A dispatch runs what a push to main runs, on the same runners. It fails closed on a
  runner it cannot tell. Against `main`'s two workflows it fails on every push job, by name, and
  each of its mutations of the real files fails with its own message.
- **What the self-hosted runner gave unasked, and what stands in for it.**
  - Release's preflight required `integration-tests (self-hosted)` by name. A hosted push run names
    its leg `integration-tests (ubuntu-24.04-arm)`, so the next release would have been refused.
    The preflight now takes either name and refuses an amd64 leg; with the old list, its test
    refuses a hosted run.
  - The pnpm store on disk: setup-node's `cache: pnpm` restores it on GitHub's runner, as on a pull
    request. The security scan installs cold, as a pull request's does.
  - Chromium's cache is keyed on `runner.environment` too. The copy the machine saved under the
    old key would unpack outside a hosted runner's home (read from actions/cache's code).
  - The unit tests' cap of four workers is the machine's, and is now keyed on
    `runner.environment`: on GitHub's runner vitest keeps its default, as a pull request's legs do.
  - Trivy's database on disk: the scan's `ON_SELF_HOSTED` reads the switch too, so trivy-action's
    own daily cache is on wherever the scan runs on GitHub's runner.
  - Docker and buildx are on GitHub's arm64 image. Node 26, pnpm, Trivy, Atlas, stalwart-cli and
    Chromium are set up or downloaded and checked by the jobs themselves, as on a pull request's
    arm64 legs. No job here sets a timeout or a service.
  - A dispatch of `ci.yml` has a concurrency group of its own, so on `main` it cannot take a
    pending push run's place.
- **What stays on the machine.** `e2e.yml`, `e2e-managed.yml` and `e2e-live-target.yml` still run
  `main` there each night, `pnpm install` included, and `e2e-o365.yml` on dispatch. So the path is
  slower, not gone: a merged change still reaches the machine by the next night.
- **Proven before the merge** by one dispatch of each workflow on the branch at `67052006`, each
  job on the runner the API reports:
  - CI run 42439765838, green. `detect-changes`, `docs-hygiene`, `fixture-uuid-check`,
    `migration-lint (ubuntu-24.04-arm)`, `lint`, `unit-tests (all)`, `ui-tests` and
    `integration-tests (ubuntu-24.04-arm)` ran on `ubuntu-24.04-arm`, `ci-complete` on
    `ubuntu-24.04`, and `commit-convention` was skipped. Atlas v1.3.6 checked both sums and linted
    124 migrations. The unit tests read 1277 files and 20305 tests, none skipped; main's last push
    on the machine (run 42434299055) read 1276 and 20281, 34 of them skipped. The 24 more are this
    change's 23 and the one test per guard that `lessons.unit.test.ts` adds. The 34 need nginx and
    PostgreSQL's server binaries, which GitHub's runners have and the machine does not, so a push
    now runs them, as a pull request's shards already did. The integration tests read 97 files and
    824 tests, as on the machine. The UI tests passed, 72, with Chromium fetched under its new key.
  - Security Scan run 42439767206 (`push_runner`, no image legs), green in about a minute: Node
    v26.13.0 and pnpm 11.28.9; the audit's line as on main's last push scan (1 moderate, dev only);
    Trivy 0.76.1 with both sums as pinned and its daily cache restored; 617 bytes of SARIF, taken by
    code scanning. Main's last push scan wrote 643: the 26 bytes are the longer workspace path the
    report names as its root (reasoned from the two paths).
  - The pull request's own runs, on its usual runners, were green on the same commit (CI run
    42439962944).
- **The records** that said a push runs on the machine now say what is true: SECURITY.md, 0131
  §4, this plan's §1, D1, §4 and open question 1, the runbook's *This box also runs CI*,
  `docs/testing.md`, `docs/release.md`, the architecture document, the bring-up and
  `e2e-managed.yml`'s header.

**2026-11-08, later: the OTA names stay public for now (open question 7).** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-a7-records`, merged as #1843 (`d227b15f`). Offered a NetBird
proxy of their own, TLS for the three names on the machine, or the names left public for now, the
owner answered: *"11: c, leave public for now."* The probe stays at `report`, and mesh-only comes
back after the first invitation (open question 7's last bullet).

**2026-11-08: open question 7 answered, on the mesh only, and what the owner's step takes recorded
(T3; alpha.7's item 11); the probe reads the app's headers (0158 T4)**, on branch
`claude/ownpace-public-readiness-y7orc6-a7-headers`, merged as #1845 (`0536708e`). Nothing ran on
the machine, and the probe was not dispatched.

- **The answer.** The owner: *"Build the recommended for alpha 7."*, which took item 11's yes:
  the OTA names on the mesh only once testers are on the production names, from the first
  invitation. The tag that carries it is open: *"0: Tag with first invitation is 7 or even later.
  I did not decide yet"*.
- **The probe (T3 (c)).** Its `ota_names: mesh-only`, built with it, is the pass condition: none
  of the three OTA names answers on 443 from the internet. The default stays `report` until the
  owner's step; the input's description and the probe's note now say the answer, and the guard
  holds the note's words.
- **What the step takes.** No switch at today's front: NetBird-Only Access needs a proxy with the
  `Private` capability, which NetBird Cloud's shared clusters do not offer, and the machine
  itself reaches the OTA names through that front from the internet. Open question 7 and
  `docs/managed-bring-up.md`, *The OTA names on the mesh only*, give the two ways: a NetBird
  proxy of the owner's own, or TLS for the three names on the machine.
- **The app's headers through the front.** The probe now also asks `https://app.ownpace.eu/` and
  holds its headers to the template at the commit live's own `/version.json` names (0158 T4).
  From its first dispatch after the merge it proves that a browser on the internet gets the
  app's policy and HSTS from live. `deploy-live.sh` checks the same after each deploy, from the
  first deploy started from alpha.7.

**2026-11-08: live runs `v0.2.0-alpha.6`, and alpha.4's two copies are gone (T6, T9).** The owner
deployed it on 2026-11-08, before any tester, pasting checked blocks. Times are UTC. No values.

- **The deploy log (T6 step 9).** 2026-11-08, `v0.2.0-alpha.6`: took at 00:32:28 UTC; one-way. The
  tag is tag object `0b68615c…` on `59b91458` (#1834), cut by Release run 42367456781, which its
  message names. The owner waived its counted nights, for this version alone (`WAIVER_VERSIONS`;
  0146 Status, 2026-11-07); the acceptance is the tag message's own line: *Nights waived by Robbes,
  in their words: "we waive the night counts"*. Its timing is the owner's word of 2026-11-07: *"I
  waive the waits. We do the alpha release to live as soon as possible."* So it did not wait for
  alpha.5's MinIO build to pass its three days (2026-11-09 10:15). alpha.5 never ran on live: the
  run went from alpha.4.
- **Read-only checks first.** Live's checkout at `v0.2.0-alpha.4`, clean; both box timers active; in
  live's `.env`, `TRIGGER_IMAGE_TAG=v4.8.3`, `WWW_LIVE=true`, one `COPY_DELETE_WHEN_PROVEN=false`
  line, no `PGBOUNCER_USERLIST` line and the checkout's userlist file, `OWNPACE_REACHABLE_HOSTS` and
  `MOLLIE_API_KEY` empty; `deploys.log`'s last line alpha.4's took. The deploy shell's `node` the
  owner's own v26.13.0, pnpm 11.28.9. The tag annotated, on `59b91458`, with its three message
  lines; its pins Trigger.dev 4.8.3 (images and SDK), Zitadel v4.20.1, the tasks' base
  `sha-2886230@sha256:91fec895…` and `FROM node:26.13.0`. Between the tags no migration file moves,
  nor `deploy-live.sh`, `copy-before-update.sh`, `dump-idp.sh`, `deploy-tasks.sh` or the units;
  under `deploy/compose` seven files do, and the bring-up gains six comment or `note` lines. Every
  image the run needed was already on the daemon (the OTA stack's E2E had built and pulled them),
  Zitadel v4.20.1's index `4817dbd8…`; npm, Docker Hub, ghcr.io, gcr.io and github.com reachable,
  and the tasks' base readable from ghcr.io without a login. `trigger-redis` still on alpha.4's
  upstream image (no user of its own, four capabilities), and every file in its `/data` uid 999's.
- **alpha.4's two copies, removed first** (the alpha.4 entry's last bullet, and *Moving ClickHouse*,
  *On live*, step 5, done before this deploy: while the copy before alpha.4 was there, the take
  would have kept it and taken no copy of alpha.4). Read first: the copy's header
  (`taken=2026-11-04T22:51:27Z`, `before=v0.2.0-alpha.4`, `from=v0.2.0-alpha.3`), its 6 entries each
  the note's own; ClickHouse's copy volume, created 2026-11-04 22:35:59; ClickHouse 26.8.36.3
  loading every table, no part detached since the copy. Then, at about 00:16: the copy removed by
  hand, its 6 files, the directory kept at mode 700 (no pass had proven alpha.4, so the docs' delete
  did not apply); ClickHouse's copy and the two lists its step 2 wrote removed;
  `COPY_DELETE_WHEN_PROVEN=true`, one line.
- **The hold (T6 step 2)** went on at about 00:15:30 UTC, its sentence naming 03:00 Dutch time. The
  owner's block at 00:21 read one hold, 309 s old, 0 passes in flight, nothing unfinished but the
  tick (three reads before it were early). The dry run, alpha.4's script, exited 0: one-way, its one
  line `moves the identity provider pin in managed.yml: ghcr.io/zitadel/zitadel:v4.20.0 ->
  ghcr.io/zitadel/zitadel:v4.20.1`, and a take of the app's database, the sign-in service's database
  and the roles, with no `triggerdb`.
- **The run (T6 steps 3 to 7),** from 00:26, in a terminal session that outlives a dropped
  connection (`tmux`). One run, alpha.4's `deploy-live.sh`: the copy taken at 2026-11-08T00:29:17Z,
  `before=v0.2.0-alpha.6`, `from=v0.2.0-alpha.4` (`69f35528`), 5 entries and no `triggerdb`
  (Trigger.dev's pin did not move); its sign-in part is `dump-idp.sh`'s dump on v4.20.0, 701 entries
  read back (0135 T7). The bring-up, the tag's own, with Trigger.dev 4.8.3 and the task deployment
  `20261108.1`; `/api/version` and `/version.json` at `59b91458`, `0.2.0-alpha.6`, `/api/ready` 200,
  `/api/auth/mode` managed, `NODE_ENV` production; the site rebuilt and healthy; the exposure check
  `ok`, 40 containers and 35 publishes, each on loopback or an address the allow-list names, and one
  accepted as not Ownpace's; *the deploy took* at 00:32:28Z, exit 0. `apps/worker/package.json`
  needed nothing, the tree clean.
- **The checks after it, with the hold on.** Every service up, none unhealthy, starting or
  restarting, each on the tag's image: Zitadel v4.20.1, `trigger-redis` on
  `localhost/redis:7.4.12-bookworm-63d89fa5f426`, `trigger-api` and `trigger-supervisor` on their
  alpha.6 builds, `trigger-tls` on Caddy 2.11.9, MinIO and `minio-init` on Chainguard's build
  `aea6c163…`; nothing on an image alpha.6 replaced. All 16 containers with `no-new-privileges`,
  `drop=[ALL]` but `trigger-api`'s; `trigger-redis` with no capability added (alpha.4's had four),
  as `999:999`, answering as uid 999, Redis 7.4.12, its append-only file loaded and writing; `apt`,
  `apt-get`, `mount`, `setpriv` and `mke2fs` absent from `trigger-redis` and `trigger-api`; MinIO's
  and Zitadel's switches that phone home off. The task row
  `current|20261108.1|DEPLOYED|4.8.3|4.8.3|26.12.1|2026-11-08 00:31`, the tick 5 times
  `COMPLETED_SUCCESSFULLY` on 4.8.3, its runners on one image whose Node is v26.13.0 like the api's,
  with no shell under any of five names. That image's creation time reads 1970-01-01: Trigger.dev
  4.8.3's CLI builds with `SOURCE_DATE_EPOCH=0` and `rewrite-timestamp=true` (its
  `deploy/buildImage.js`), so a task image's date says nothing of when it was built. `www-live` ok.
  The owner read the sign-in service's check on v4.20.1 (the organisations count) and one sign-in of
  their own as OK.
- **The lift (T6 step 8)** at about 01:08 UTC. The owner's check at about 01:23 read `yes|0|-1|0`,
  the box checks' timer running every ten minutes, and the copy's 5 entries kept.
- **What is left (T9).** No migration has run on live, so nothing has proven alpha.6, and
  `live-pass-check.sh` does not apply yet; the owner's own migration on live, before any invitation,
  is the proof. Until then the box checks keep the copy before alpha.6, and the daily duties delete
  it after its day 6 in any case. The way back is still a deploy of alpha.4 by the same script,
  which calls it one-way too, on images the machine still has. The alpha.4 entry's last bullet is
  done: both of its copies went on 2026-11-08, and `COPY_DELETE_WHEN_PROVEN` is `true` again.

**2026-11-05, records: T0 step 5's `NODE_ENV` check reads it from Docker.** Docs only, on the
branch `claude/ownpace-public-readiness-y7orc6-distroless-readbacks`. Step 5 (*Run the checks*)
said `docker compose … exec -T api printenv NODE_ENV`; the distroless API, live's since alpha.3
and the OTA stack's since #1709, has no `printenv`, so it now reads the variable the container
was started with, `docker container inspect`'s `.Config.Env`, the bring-up guide's form (#1710).
0134 T0 step 3 moves the same way.

**2026-11-04/05: live runs `v0.2.0-alpha.4`, ClickHouse 26.8.36.3 with it, and both copies are
kept for now (T6, T9).** The owner deployed it on 2026-11-04, before any tester, pasting checked
blocks. Times are UTC. No values.

- **The deploy log (T6 step 9).** 2026-11-04, `v0.2.0-alpha.4`: took at 22:55:26 UTC; one-way.
  The tag is tag object `41274cbb…` on `69f35528` (#1809), cut by Release run 41769231540,
  which its message names. The owner waived its counted nights, for this version alone
  (`WAIVER_VERSIONS`; 0146 Status, 2026-11-05). The acceptance is the tag message's own line:
  *Nights waived by Robbes, in their words: "Just make it without waitings, I can run E2e or you
  do so yourself."* That citation belongs here, and not in live's `deploys.log`.
- **Read-only checks first.** Live's checkout at `v0.2.0-alpha.3`, clean; both box timers
  active; in live's `.env`, `TRIGGER_IMAGE_TAG=v4.8.1`, `WWW_LIVE=true`, one
  `COPY_DELETE_WHEN_PROVEN=true` line, no `PGBOUNCER_USERLIST` line (the pooler mounts the
  checkout's own userlist file, as before), `OWNPACE_REACHABLE_HOSTS` and `MOLLIE_API_KEY`
  empty; `deploys.log`'s last line alpha.3's took; the copy directory empty, mode 700. The deploy
  shell's `node` the owner's own 26.13.0, pnpm 11.28.9, libatomic1 installed. The tag's pins:
  Trigger.dev v4.8.3 (images and SDK), ClickHouse `26.8.36.3@sha256:d426d2f6…`; ClickHouse
  answering 26.2.19.43; every `localhost/` image already on the daemon (the OTA stack's E2E had
  built them); npm, Docker Hub, ghcr.io, gcr.io, deb.debian.org, Alpine's mirror and github.com's
  goose v3.29.0 asset reachable; both databases' data files owned by `postgres`.
- **The hold (T6 step 2)** went on at about 22:21 UTC; the owner's block at 22:32 read one hold,
  684 s old, 0 passes in flight, nothing unfinished but the tick. The dry run exited 0: one-way,
  `moves the Trigger.dev pin in managed.yml: v4.8.1 -> v4.8.3`, a take that would include
  `triggerdb`. The script was alpha.3's, the checkout's, so it named no ClickHouse move
  (*Moving ClickHouse*, *On live*, now says so).
- **ClickHouse's volume, copied by hand** (*Moving ClickHouse*, *On live*, steps 1 and 2): the
  CPU aarch64; the volume 156 MB with 1,610 GB free after it; 3b's lists written (no part
  detached, `task_events_search_mv_v1` and `task_events_search_v1` listed); the plane and
  ClickHouse stopped, the copy `ownpace-live_clickhouse_data_v2_before_26_8` made and read as
  the volume's size, 5,590 entries and 144,503,933 bytes in files on both sides. Starting the
  plane again, `docker compose start` started ClickHouse and refused `trigger-api`:
  `trigger-api is missing dependency minio-init`, the one-shot's container gone since the last
  bring-up. The three were started container by container, each `healthy`, and the bring-up
  guide's block now does that.
- **The run (T6 steps 3 to 7).** `TRIGGER_IMAGE_TAG=v4.8.3` was set first. One run, alpha.3's
  `deploy-live.sh`: the copy taken at 2026-11-04T22:51:27Z, `before=v0.2.0-alpha.4`,
  `from=v0.2.0-alpha.3` (`e1b21aac`), 6 files, `triggerdb` among them; the bring-up with
  Trigger.dev 4.8.3, the task deployment `20261104.1` with 17 tasks; `/api/version` and
  `/version.json` at `69f35528`, `0.2.0-alpha.4`, `/api/ready` 200, `/api/auth/mode` managed,
  `NODE_ENV` production; the site rebuilt and healthy; the exposure check `ok`; *the deploy
  took* at 22:55:26Z, exit 0. `COPY_DELETE_WHEN_PROVEN=false` was set at once, so the box checks
  keep the copy before the update until ClickHouse's goes with it. `apps/worker/package.json`
  needed nothing, the tree clean.
- **The checks after it, with the hold on.** ClickHouse `26.8.36.3`, the settings as the guide
  reads them; the load check, its two lines for v4.8.3's migration 056 (it drops exactly
  `task_events_search_mv_v1` and `task_events_search_v1`): those two gone, every other table
  loading, no part detached, goose's last migration 56. Every service up, none unhealthy,
  starting or restarting, each on the tag's image; all 16 containers with `no-new-privileges`,
  `drop=[ALL]` but `trigger-api`'s; the switches that phone home off (Trigger.dev's three,
  MinIO's two, ClickHouse's crash reports). The task row
  `current|20261104.1|DEPLOYED|4.8.3|4.8.3|26.12.1|2026-11-04 22:54`, the tick
  `COMPLETED_SUCCESSFULLY` on 4.8.3, `www-live` ok, the copy's 6 files and ClickHouse's copy there.
- **The lift (T6 step 8)** at about 23:23 UTC. The owner's check at about 23:40 read
  `yes|0|-1|0`, the box checks' timer running every ten minutes, and both copies kept.
- **What is left (T9).** No migration has run on live, so nothing has proven the update and
  `live-pass-check.sh` does not apply yet; the owner's own migration on live, before any
  invitation, is the proof (the CHANGELOG's alpha.4 summary asks for it too, for Node 26's HTTP/2 to Google). The copy
  before the update's last day starts at about 2026-11-09 21:51 UTC; ClickHouse's copy, which
  nothing deletes on its own, goes with it, by 2026-11-10 (*Moving ClickHouse*, *On live*,
  step 5), and `COPY_DELETE_WHEN_PROVEN` goes back to `true` after both.

**2026-11-03: the OTA stack's pooler lost its userlist to another workflow's checkout, and was
down until a hand fix; the fix built on a branch, not merged.** *(Merged as #1798 on 2026-11-03
at 06:38 UTC, `fee22669`: the entry of 2026-11-08, records.)* On the branch
`claude/ownpace-public-readiness-y7orc6-pgbouncer-userlist`, from `main` at `21fa6ff8`, with
`main` at `162bd55c` (#1797, the records entry below) merged in; not merged, and CI and E2E
(managed) are owed on it. The incident from the owner's readings; times are UTC.
- **What happened.** The nightly gate brings the OTA stack up from the self-hosted runner's work
  folder, and its `pgbouncer` bind-mounted `deploy/compose/pgbouncer/userlist.txt` from there:
  gitignored, so the gate's restore copied it in from the persisted directory on every run. But
  `ci.yml` runs on the same runner, in the same folder, on a push to `main`. At 02:51 its
  checkout's clean (`git clean -ffdx`) deleted the file under the running pooler, which went on
  serving from the file it had open. At 03:58 the Docker daemon restarted for the host's Docker
  upgrade (0119 §2.4): the bind source was missing, Docker made a directory in its place, and
  `pgbouncer` exited 127 (`error mounting ".../deploy/compose/pgbouncer/userlist.txt" to rootfs
  at "/etc/pgbouncer/userlist.txt": ... not a directory`). Every OTA API call that needs the
  database goes through it. A host reboot would have done the same. Live was not affected: it
  runs from its own checkout, which no workflow touches (T1g).
- **And the kept copy was stale.** The persisted directory's `userlist.txt` no longer matched
  the container's `PGBOUNCER_AUTH_PASSWORD` or the database role (`password authentication
  failed for user "pgbouncer_auth"`): `ensure-env-secrets.sh` rewrote the checkout's file from the
  `.env` on every run, the gate persisted the `.env` back, and for the userlist it only printed a
  `cp` for a human.
- **The owner's fix, at about 04:31:** the userlist written by hand from the container's own
  `PGBOUNCER_AUTH_PASSWORD`, its value not printed. The pooler and the API came back.
- **The fix, built.** `managed.yml` mounts `${PGBOUNCER_USERLIST:-./pgbouncer/userlist.txt}`.
  The gate's Fill step writes `PGBOUNCER_USERLIST=<persisted directory>/userlist.txt` into the
  OTA stack's `.env` on every run, before `ensure-env-secrets.sh`, which writes that file in
  place (same inode, mode 644) from the `.env`'s password, and the step's copy-back persists the
  key, so the operator's checkout, which links that `.env`, mounts the same file. The restore
  copies no userlist into the checkout, and the refuse-early step no longer prints the `cp`. One
  file, the one mounted, in no checkout. `bootstrap-managed.sh` refuses, before any compose call
  of every phase, a named userlist that is missing or a directory, so Compose never gets to make
  one; `ensure-env-secrets.sh` refuses a directory there; and both refuse a shell that exports
  another `PGBOUNCER_USERLIST` than the checkout's `.env` (`pgbouncer_userlist`, `env-read.sh`),
  since Compose would follow the shell, the way `set -a; . .env` in one stack's checkout leaks
  into a command in the other's. `docs/managed-bring-up.md`, *PgBouncer's userlist lives in the
  persisted directory*, and a row in *When it goes wrong*.
- **Live, unchanged, shown.** Live's `.env` does not set the key. `docker compose config` of
  `managed.yml` with a live-shaped `.env` (`COMPOSE_PROJECT_NAME` and `STACK_KIND=production`
  set, no `PGBOUNCER_USERLIST`) renders byte for byte the same before and after the change, and
  `config --hash` gives every service, `pgbouncer` included, the same hash: live's next deploy
  recreates nothing for it. With the key set, `pgbouncer`'s hash moves, so the first gate run
  after the merge recreates it once, on the persisted file. Nothing is the owner's to do.
- **Guard:** `scripts/a-pooler-file-another-workflow-deleted.unit.test.ts`, 30 cases: the mount,
  the resolution and its refusals run, `ensure-env-secrets.sh` run with and without the key,
  the gate's restore and Fill step read and the Fill step run twice on a stale persisted file
  left 0600 (so its 0644 afterwards is the script's), the bring-up's refusal run, and the
  runbook; each of 17 reverts of one piece of the fix fails it (the 17th, `ensure-env-secrets.sh`
  without its `chmod 644`, failed none before the review). Four guards follow it:
  `a-gate-that-leaves-the-alpha-alone` (the restore copies no userlist), `bootstrap-managed` and
  `the-state-that-lived-in-a-nameless-volume` (an interpolated bind source is read by its
  default), and `a-stack-that-names-its-mode` (its `load_env` harness stubs the new refusal).
- **Not changed, and worth knowing:** the OTA stack's other bind mounts (`pgbouncer.ini`, the
  dashboard front's Caddyfile, the status page's config, ClickHouse's files, Nextcloud's
  `php.ini`) are tracked files in the same work folder. A checkout cannot delete them, but
  `ci.yml`'s on a push to `main` can change them under the running stack, and a restart then
  reads them as of that push, not as of the night's run.

**2026-11-03, records: the host's Docker upgraded with both holds on, the OTA stack's
`pgbouncer` down after the restart and fixed by hand, and the copy before 26.8 removed.** On
the branch `claude/ownpace-public-readiness-y7orc6-records-2026-11-03`; 0119's Status entry of
the same name has the detail, and §2.4 there the host's readings. Read from GitHub and from
the owner's readings on 2026-11-03; times are UTC.
- **The copy before 26.8 is gone.** The owner ran *Once the move has held* at about 23:05 on
  2026-11-02: its checks passed (26.8.36.3; the 35 tables and views of step 2's list each
  load; no part detached since step 2), and the volume
  `<project>_clickhouse_data_v2_before_26_8` and step 2's two files went. The entry below said
  sent, not done; it says done now.
- **The host's Docker, 29.2.1 → 29.6.2**, with containerd.io 2.2.5, the Compose plugin 5.2.0
  and the Buildx plugin 0.35.0, from a third-party apt repository, in a window the owner
  pulled forward from 11:00 to about 03:30. The order, revised so that a scheduled E2E arriving
  late queues instead of starting against the holds: `main`'s CI on `21fa6ff8` done on the
  runner at 03:33; the runner stopped; both holds on at about 03:49; live's drain read
  *DRAINED*; the OTA stack judged drained on 0 passes in flight and a hold older than 300
  seconds, since its Trigger.dev drain read could not empty (the next bullet); 41 containers
  running, 40 to come back and 1 a task run's; the upgrade, apt exiting 0, the daemon back at
  03:57:59. After it: live's 15 services running and healthy, `/api/ready` ok, the scheduler
  ticking (04:20:27), `/api/version` `0.2.0-alpha.3` at `e1b21aac`, the checkout's, and the
  site's check returning 0; AppArmor enabled, live's API under `docker-default`. The runner
  back at about 04:24, both holds lifted at about 04:33, and the five packages held with
  `apt-mark` (the owner's choice; the rest of the host's updates, and the 7.0 kernel line,
  after alpha.4). Green on the new Docker: E2E (self-hosted) run 41575338615, created by its
  schedule at 03:58 while the runner was stopped, its job 04:24 to 04:30; and E2E (managed) run
  41578935380 on `main` at `21fa6ff8`, 04:34 to 04:41.
- **The Trigger.dev drain read on the OTA stack** never emptied: 8 runs Trigger.dev never
  finished, 6 of `managed-sync-tick` in `DEQUEUED` (last changed 2026-09-17) and 2 of
  `run-verification` in `PENDING_VERSION` (2026-08-20). `managed-bring-up.md`'s read (beside
  the MinIO pin) now counts only rows changed in the last 24 hours, and a second read lists
  the older ones apart, as stale (0119's entry says why a day, and how such a run is cancelled
  through Trigger.dev, never by deleting rows).
- **The incident, the OTA stack only: `pgbouncer` did not come back.** It mounts the gitignored
  `deploy/compose/pgbouncer/userlist.txt` from the runner's checkout, where E2E (managed)
  brings the stack up. `main`'s CI checked out there at 02:51 (`git clean -ffdx`) and deleted
  the file under the running container; at the daemon's restart Docker made a directory at the
  missing source, and `pgbouncer` exited 127, *not a directory*. The copy kept outside the
  checkout was stale, its password no longer `.env`'s: `e2e-managed.yml` saves `.env` back but
  not `userlist.txt`, which `ensure-env-secrets.sh` writes afresh on every run. The owner wrote
  the file from the container's own `PGBOUNCER_AUTH_PASSWORD` at about 04:31 and refreshed the
  kept copy. Live, which runs from a checkout of its own, was not affected. **Owed:** the fix in
  code, in progress on `claude/ownpace-public-readiness-y7orc6-pgbouncer-userlist`.

**2026-11-02, later, recorded: the night after ClickHouse's move is green, and its copy can go
(sent, not done; done at about 23:05 UTC, the entry above).** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-records-2026-11-02-b`; 0119's Status entry of the same
day (records, later) has the detail. Read from GitHub on 2026-11-02; times are UTC.
- **Two green runs of `main` on the OTA stack, both on ClickHouse 26.8.36.3.** E2E (managed) run
  41437395519, dispatched on `a7748fb6` at 11:30, its job 11:36 to 11:45, and the scheduled run
  41437468785 on the same commit, created at 11:31 (its cron says 03:30) and queued behind the
  first, its job 11:46 to 11:53: each *verify: done apply: applied*, *SMOKE PASS*, nothing
  unhealthy, and `clickhouse/clickhouse-server:26.8.36.3@sha256:d426d2f6…` pulled. The
  scheduled one is the night *Once the move has held* (`managed-bring-up.md`, *Moving
  ClickHouse*) waits for.
- **The copy before 26.8 can go; sent, not done.** The block that removes
  `<project>_clickhouse_data_v2_before_26_8` and step 2's two files was sent to the owner at
  about 11:55. It had not been run when this was written; it is the owner's. *(Run at about
  23:05, its checks passed, the copy gone: the entry of 2026-11-03, records, above.)*
- **Still the owner's:** the host's Docker, 29.2.1 to the 29.6.2 set from a third-party apt
  repository, in a window with live's hold and the OTA stack's both on (0119 §2.4), not done
  on 2026-11-02. *(The owner, at about 22:10: within alpha.4, so before the counted nights of
  2026-11-05 and 2026-11-06; the slot, set later that evening, is Tuesday 2026-11-03, 11:00 to
  13:00 UTC. The copy's removal, above, was not answered: sent, not confirmed. 0119's Status,
  2026-11-02, records, latest.)* *(2026-11-03: the copy removed at about 23:05 on 2026-11-02,
  and the host's Docker upgraded from about 03:30 on 2026-11-03, the window pulled forward:
  the entry of 2026-11-03, records, above.)*

**2026-11-02, recorded: the copy from before v4.8.3 removed, ClickHouse 26.8.36.3 on the OTA
stack, and the host's Docker from a third-party apt repository.** Docs only, on the
branch `claude/ownpace-public-readiness-y7orc6-records-2026-11-02`; 0119's Status entry of the
same day (records) has the detail. Read from GitHub and from the owner's readings on
2026-11-02; times are UTC.
- **The way back from v4.8.3 is gone, as sent.** The owner removed
  `<project>_clickhouse_data_v2_before_v4_8_3` on the OTA stack at about 02:10, their block
  printing the volume's name, after the night of 2026-11-01 (run 41298604750) had proven the
  move. The entry below said **sent, not done**; it says done now.
- **ClickHouse 26.8.36.3 on the OTA stack** since E2E (managed) run 41400187583 (06:29 to 06:39),
  #1785's move, after the owner's window of about 03:35: the hold on and the drain done, the copy
  `<project>_clickhouse_data_v2_before_26_8` (478 MB; Docker's data root had 1.7 TB free), the
  hold lifted. #1785 merged at 07:17 (`0b16a82e`) once step 4's checks read as shown. The copy
  stays until `main`'s next scheduled E2E (managed) is green. *(Later 2026-11-02: run 41437468785
  was that night, green at 11:53, and the removal was sent at about 11:55, not done: the entry
  above.)* Live runs 26.2.19.43 until a tag
  carries #1785 (alpha.4), and takes the same copy by hand before that deploy
  (`managed-bring-up.md`, *Moving ClickHouse*, *On live*); the same tag brings #1774's and
  #1784's networks to live (0136 T4).
- **The host's Docker** comes from a third-party apt repository, not from Docker's, as
  0119 §2.4 had it since 2026-11-01; §2.4, where the host's readings live (the entry of
  2026-11-01, recorded, below points there), is corrected. Its upgrade is the owner's, to that repository's set (29.6.2), in a window
  with live's hold and the OTA stack's both on, since it restarts every container on the
  machine, with Docker's own 29.2.1 packages kept on the machine as the way back (0119 §2.4).
  *(Done 2026-11-03: the entry of 2026-11-03, records, above.)*

**2026-11-01, later, recorded: the OTA stack's first scheduled night on Trigger.dev v4.8.3, Node
26 and ClickHouse's own network; T3 (c)'s new ask merged.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-records-2026-11-01-later`. Read from GitHub on
2026-11-01; times are UTC.
- **The night of 2026-11-01 is green.** `main`'s scheduled E2E (managed), run 41298604750 (#333),
  ran `bb452f1a` (#1780's merge) on the OTA stack from 10:41 to 10:50, attempt 1: *verify: done
  apply: applied*, *SMOKE PASS*, and under *unhealthy*, none. It is the first scheduled run on
  Trigger.dev v4.8.3 (#1755; it built `localhost/trigger.dev:v4.8.3-0df1cbbe547c`), on Node 26
  (#1767; the API container runs `/nodejs/bin/node v26.13.0`) and with ClickHouse on
  `trigger-event-store` (#1774; *clickhouse: answers trigger-api, its one client, on
  trigger-event-store* and *no such name from the API container (ENOTFOUND)*). It also seeded and
  checked 0141 T9 (b)'s organiser canary, event 3 (#1759).
- **The night of 2026-10-31 was red, as designed.** Run 41190363814 (#319) on `52f0275f` failed in
  *Bring the stack up* on the Trigger.dev version-drift check (0018 T0): *images: v4.8.3
  (TRIGGER_IMAGE_TAG …)* against *SDK/CLI: 4.8.1 (apps/worker/package.json)*. The OTA stack's
  persisted `.env` named v4.8.3 from the owner's window that morning, and `main` pinned 4.8.1
  until #1755 merged at 19:01 UTC; the check stopped the bring-up before anything started, which
  is what it is for (0119's Status, 2026-10-31). Nothing is owed. It does count against the
  nights: a failed scheduled run resets the count (0146's Status, 2026-11-01, later).
- **The way back from v4.8.3 can go now; the owner has been sent the step.** #1755's window kept
  a copy of ClickHouse's volume from before v4.8.3, to be removed *once the move has held*
  (merged, and `main`'s next nightly green). Run 41298604750 is that night. The owner was sent the
  removal of the volume `<project>_clickhouse_data_v2_before_v4_8_3` (the command in #1755's
  body) on 2026-11-01: **sent, not done**, and done on 2026-11-02 at about 02:10 (the entry
  above); the `before-v4.8.3` dump of `triggerdb` leaves with
  `trigger-version.sh`'s keep-seven rotation.
- **T3 (c): the ask of live's organisation sign-up page merged** as #1753 on 2026-10-31 at 23:05
  UTC (`d669141d`). The entry of 2026-10-31 below and T3's row said built, not merged. No
  *Exposure probe* has been dispatched since (its newest runs are of 2026-10-29), so the owner's
  dispatch in that entry is still owed.

**2026-11-01, recorded: T9's step 3 read on live, and the host's Docker (the owner,
2026-10-31 and 2026-11-01).** Docs only, on the branch `claude/ownpace-public-readiness-y7orc6-e9-records`.
- **T9 step 3: `LIVE_PASS_CHECK_MIGRATION` is not set.** The owner counted its lines in live's
  `.env` and read 0. `live-pass-check.sh` reads the key with `env_value`, which gives a key that
  is not there as empty, and refuses an empty one before it asks Docker anything: exit 2,
  *"refused, nothing was started: LIVE_PASS_CHECK_MIGRATION in live's .env is empty"*
  (`deploy/compose/live-pass-check.sh`:116-119). Nothing else reads it: `deploy-live.sh` names it
  in its closing words only (:778), and the box checks prove an update by T9 (a)'s rule
  (`deploy/compose/copy-before-update.sh`, `auto_read`): a succeeded initial copy or
  incremental pass that started after the deploy, of a migration with a data type completed
  since the pass began, no hold on, and an hour after the hold was last lifted, whoever started
  the pass. So after a deploy the update is proven by the first such pass the tick runs, or,
  while live holds no migration, its copy goes after day 6, as before T9.
  **Nothing is owed:** step 3 matters once a migration of the owner's own runs on live (none had,
  by the entry of 2026-10-31), and then only for a pass on demand. T9's row says so.
- **The host's Docker** on the machine that runs live, the OTA stack and the self-hosted runner
  is behind, with security fixes between, and its upgrade is the owner's, in a window with
  live's hold on: without `live-restore`, it restarts every container on the machine, live's
  included. Recorded in 0119 §2.4, where the host's runtimes are, as an open owner item.
  *(2026-11-02: the packages come from a third-party apt repository, not Docker's, and
  the upgrade is to that repository's set, with both holds on: the entry above. 2026-11-03:
  upgraded, 29.6.2: the entry of 2026-11-03, records, above.)*

**2026-10-31: the outside probe asks live's form that founds an organisation (T3 (c), 0135 T1).**
The ask in T3 below, which 0135 T1 made: `GET https://id.ownpace.eu/ui/login/register/org`
answers 404 once `disallowPublicOrgRegistration` holds. The smoke asks that page on the OTA
instance every night and never runs on live (`deploy-live.sh` skips it), so after the owner's
read of 2026-10-29 nothing asked live's page again, and a Zitadel upgrade or a setting that
reopened organisation sign-up would have gone unseen. On branch
`claude/ownpace-public-readiness-y7orc6-exposure-probe-registration`, merged as #1753 on 2026-10-31 at 23:05 UTC
(`d669141d`).
- **What it asks.** `ORG_REGISTRATION`, the issuer's own page (`ISSUER` plus Zitadel's path, no
  name typed again), once, through the same reader as the four names' pages: no redirect
  followed, the status, a redirect's `Location`. A 404 passes; a 2xx fails as the form served; a
  redirect fails, wherever it leads, named by its host and never its query (it may carry a
  request's id), never when the host is an address; NetBird's own page fails whatever its status;
  any other status fails; no answer fails with the error's code, as the discovery document's
  does, since a page nobody could ask is not known to be closed. Live's page only: the OTA
  instance's is the smoke's.
- **Not a known finding.** `EXPOSURE_PROBE_FRONT_PORTS` (the owner's *known, with a tripwire*,
  2026-10-29) covers ports the front answers by itself, on a production name's address; nothing
  makes this page a note, whatever `ota_names`, `site_name` or the variable say.
- **Proved.** `scripts/exposure-probe.unit.test.ts` gains 20 cases, 54 to 74
  (`a-sign-in-in-front-of-the-front-door`'s 27 stay, its fake answering the form closed and its
  count of the four names' pages leaving the form out): a 404 passes, asked once at the issuer;
  200 and 204 fail; five redirect statuses fail on the same name, to another host and to an
  address, with no query and no address printed; a redirect with no `Location` fails; three
  network errors fail; NetBird's own page fails as a 404, a 200 and a 401; five other statuses
  fail; no dispatch input or variable makes it a note; the real reader reads a 404 as a 404 and
  follows no redirect. With the probe as it was on `main`, 19 cases fail; eight mutations each
  turned cases red: the check dropped (19), a redirect passed (4), only a 2xx failed (9), no
  answer a note (3), a redirect's `Location` printed whole (3), the redirect followed (3),
  NetBird's page taken at its status (3), the path changed (1).
- **Still the owner's.** Dispatch *Exposure probe* once this merges; it ends `exposure-probe:
  pass` only while live's page answers 404.

**2026-10-30/31: live runs `v0.2.0-alpha.3`, and neither copy before an update is kept (T6,
T9).** The owner deployed it on 2026-10-30, before any tester (the owner: *"No one is in the
alpha yet."*), pasting checked blocks. Times are UTC. No values.

- **The deploy log (T6 step 9).** 2026-10-30, `v0.2.0-alpha.3`: took at 23:44:35 UTC; one-way.
  The tag is tag object `b0d01c09…` on `e1b21aac` (#1740), cut by Release run 41066208430 (#16),
  which its message names. The owner waived its counted nights, for this version alone (0141
  T14; 0146's decision 9, amended for `v0.2.0-alpha.3` only by the owner's answer of 2026-10-30,
  in #1741, merged as `7e2fbbbe`). The acceptance is the tag message's own line: *Nights waived
  by Robbes, in their words: "I approve alpha.3 tag now, we skip the waiting days. No one is in
  the alpha yet."* That citation belongs here, in the repository's record, and not in live's
  `deploys.log`, which scripts read.
- **Read-only checks first.** Live's checkout at `v0.2.0-alpha.2`, clean; both box timers
  (`ownpace-box-duties`, `ownpace-box-checks`) active; in live's `.env`,
  `TRIGGER_IMAGE_TAG=v4.7.6`, `WWW_LIVE=true` and no `COPY_DELETE_WHEN_PROVEN` line;
  `deploys.log`'s last line alpha.2's took of 2026-10-28T06:21:26Z; the four `localhost/` images
  (Postgres, the Trigger.dev webapp and supervisor, the socket proxy) already there (the OTA
  stack's E2E had built them on the shared daemon); npm, Docker Hub, ghcr.io, gcr.io and
  deb.debian.org reachable; both databases' data files owned by `postgres`.
- **The hold (T6 step 2)** went on at about 23:12 UTC. The owner's first block read one hold,
  302 s old, and 0 passes in flight (T6 step 3).
- **The copy taken before alpha.2, removed by hand.** It was not proven: no migration had run on
  live, so no pass could prove alpha.2's update (the entry of 2026-10-27 to 2026-10-29). Its note
  read `taken=2026-10-27T20:56Z`, `before=v0.2.0-alpha.2`, `from=v0.2.0-alpha.1`. Had it stayed,
  `take` would have kept it in place of a new one (the same entry). The owner chose to remove it
  by hand (*"you deploy alpha 3 and remove alpha 2"*), so that the alpha.3 deploy would take a
  fresh copy of alpha.2 as its way back: 7 files, the rollback rehearsal's
  `since-the-copy-<stamp>.sql` among them; the directory kept, empty, mode 700. This replaces
  the entry below's wait for that copy to expire (about 2026-11-02 19:56 UTC), and T9's *For the
  owner* step 1 with it.
- **The two runs (T6 steps 3 to 7; 0146 T13).** `TRIGGER_IMAGE_TAG=v4.8.1` was set first. The
  dry run exited 0: one-way, its reason *cannot be compared … on the Trigger.dev pin*, a take
  that would include `triggerdb`. Run 1, alpha.2's `deploy-live.sh`: the copy taken at
  2026-10-30T23:30:32Z, `before=v0.2.0-alpha.3`, `from=v0.2.0-alpha.2` (`f62bcbe2`), 6 files,
  `triggerdb` among them; did-not-take at 23:34:53Z with the `NODE_ENV` line alone under it, as
  expected; the site and the exposure check passed. `apps/worker/package.json` was unchanged and
  the tree clean. Run 2, alpha.3's own script: *the deploy took* at 23:44:35Z, exit 0, its
  comparison reading *v4.7.6 -> v4.8.1*. It says that only after `/api/version` and
  `/version.json` both name the tag's version and commit (`deploy-live.sh`, step 7).
  `COPY_DELETE_WHEN_PROVEN=false` was set right after, as the bring-up guide's *The deploy from
  alpha.2 to alpha.3 runs twice* says.
- **The checks after it.** `www-live` ok; no container unhealthy, starting or restarting;
  `trigger-docker-proxy` on `localhost/docker-socket-proxy:3.4.7-alpine-86292f1f80d6`, the
  supervisor at v4.8.1, Redis 7.4.12, MinIO `268d68a2…`; the task deployment's row
  `current|20261030.2|DEPLOYED|4.8.1|4.8.1|24.22.1|2026-10-30 23:44`; the tick
  `COMPLETED_SUCCESSFULLY` on 4.8.1; the copy's 6 files.
- **The lift (T6 step 8)** at about 23:57 UTC. The owner's check after it, between about 00:10
  and 00:20 UTC on 2026-10-31, read `yes|0|-1|0`, and the box checks' timer was active.
- **Alpha.2's copy, removed by hand too.** The owner: *"After successfully done that, we remove
  alpha 2"*. The copy taken at 2026-10-30T23:30:32Z went by hand, 6 files, between about 00:00
  and 00:10 UTC on 2026-10-31; `COPY_DELETE_WHEN_PROVEN` is back to `true`, and the copy
  directory is empty. No migration has run on live, so `live-pass-check.sh` and the *Update
  proven* mail (T9's *For the owner*, steps 5 and 6) do not apply, and nothing has proven the
  update. **The way back from alpha.3 is forward only:** a fix, a new tag and a deploy (0146
  T5, *Rollback, stated plainly*). The bring-up guide asked to keep this copy until the task
  runner had run real work for a few days (0146 T16); the owner chose otherwise.

**2026-10-27 to 2026-10-29: live runs `v0.2.0-alpha.2` with the site, `www.ownpace.eu` is
routed to it, and the outside probe passes (T0, T1e, T3, T6, T9).** The owner's steps (the
owner's checklist of 2026-10-27, its T21 to T26), written down here as T0 step 6 asks. No
values.

- **The deploys (T6).** On 2026-10-27/28 the owner deployed `v0.2.0-alpha.2` to live with
  `WWW_LIVE=false`; the copy before the update that live keeps was taken at 2026-10-27 20:56
  UTC. Then the owner rehearsed the way back on live, before any tester: the operator
  runbook's *Rolling back from it, by day 6*, to `v0.2.0-alpha.1`, steps 1 to 10, and step 11
  as far as lifting the hold. It worked. Step 11's proof could not follow: live has no
  migration, so no pass ran, and the copy was kept rather than deleted. Then the owner deployed
  `v0.2.0-alpha.2` again over it, this time with `WWW_LIVE=true`, by 2026-10-28. Nobody but the
  owner uses live yet.
- **`www.ownpace.eu` (T1e), 2026-10-28.** The owner routed it in NetBird to live's
  `WWW_PORT`. Its certificate could not be issued until the owner removed the domain
  registrar's web-redirect records for `www`, an A and a TXT record the registrar's redirect
  service had made; the owner also added a DNS record that NetBird's routing needed. After the
  route the owner set the repository variable `EXPOSURE_PROBE_LIVE_PORTS` to live's `*_PORT`
  values, and `CLOCK_WATCH_SITE` to `required`, so the daily *Clock watch* requires the site
  since 2026-10-28.
- **The outside probe (T3 (c)).** Its runs of 2026-10-28, and run 40801646849 of 2026-10-29
  (01:38 UTC), failed on one finding only: TCP 5432 on both of live's front IPv4 addresses (the
  entry below). The owner confirmed that NetBird has no TCP or other L4 service on 5432, and
  the capture in the entry below ran across run 40801646849 (01:38:38–01:38:58 UTC). After
  #1730 the owner set `EXPOSURE_PROBE_FRONT_PORTS` to `5432`, then captured every SYN on the
  mesh interface to any port but live's routed ones, across runs 40833492206 (07:08:17–07:08:41
  UTC) and 40835664486 (07:28:39–07:29:04 UTC; its tries of 5432 were 07:28:48–07:28:58).
  Nothing went to 5432, and nothing arrived at the times the probe tried 5432. The only other
  traffic over the mesh went to the OTA stack's sign-in port, which is routed, and to services
  that are not Ownpace's, at times unrelated to the probe's. The machine's clock is
  synchronised by NTP. Both runs end `exposure-probe: pass`:
  5432 is a note on both front addresses (*"asked in PostgreSQL's protocol it said nothing"*);
  443 answers over TLS on `app.`, `id.`, `status.` and `www.ownpace.eu`; the issuer is
  `https://id.ownpace.eu`; no NetBird sign-in stands in front of the four names (0139 item 8);
  the OTA names are report-only. `EXPOSURE_PROBE_HOST` holds no address, so the probe did not
  try the machine's own address; the owner chose not to (2026-10-29).
- **Alpha.2's copy is not proven, so it expires (T9).** No migration has run on live, so no
  pass has started since the deploy, and nothing has proven the update:
  `copy-before-update.sh delete` needs such a pass, and so does the box checks'
  `delete-if-proven` from alpha.3 on. Unless a pass of the owner's own runs and succeeds
  first, the copy of 2026-10-27 20:56 UTC goes at the
  daily duties' first `copies` run after about 2026-11-02 19:56 UTC (6 days less an hour after
  it was taken), and the alpha.3 deploy waits until it is gone: before then, `take` would keep
  this copy in place of a new one of alpha.2, and on the copy's last day it refuses every
  deploy but the rollback's. The daily duties' run on that last day keeps the copy and fails,
  mailing the owner *"If its update is not proven, roll back from it today"* (`expire`, 0142
  T3's mail on failure): expected here, and no reason to roll back, since the way back to
  alpha.1 is gone (the next bullet). The next day's run deletes the copy. The alpha.3 deploy
  runs `deploy-live.sh` twice, with
  `TRIGGER_IMAGE_TAG=v4.8.1` set first and `COMPOSE_PROGRESS=plain` on the first run (the
  bring-up guide, *The deploy from alpha.2 to alpha.3 runs twice*).
- **Live's way back to alpha.1 is gone (2026-10-28, about 22:30 UTC).** While that copy was
  still kept, the owner removed the Bitnami-era `ownpace-live_minio_data`, the volume alpha.1's
  MinIO mounts, together with the OTA stack's and the old images (0146 T7). A rollback to
  alpha.1 can no longer bring back Trigger.dev's packet store as alpha.1 left it (the operator
  runbook, *Rolling back from it, by day 6*).

**2026-10-29: the outside probe knows a port the front holds by itself (T3 (c)).** Its runs of
2026-10-28 and 2026-10-29 found TCP 5432 answering on both of live's front IPv4 addresses, the
only finding left. On the machine, a 15-minute capture of every SYN to port 5432 across a probe
run saw only the containers' own connections, none over the mesh interface or the network card:
the front answers 5432 itself and nothing reaches the machine. The owner chose (2026-10-29)
*known, with a tripwire*: the optional repository variable `EXPOSURE_PROBE_FRONT_PORTS` lists
such ports; on a production name's address a listed port answering is a note, after the probe
sends it PostgreSQL's SSLRequest, and an `S` or `N` back fails; a tripwire that cannot ask
fails; on the machine's own address, and on an address only the OTA names resolve to, every
answer still fails; a listed port that stops answering is said, so the list can shrink. Only
PostgreSQL trips the wire, so the bring-up guide asks for a capture of every port before a port
is listed, and NetBird's dashboard for an L4 service on it. Branch
`claude/ownpace-public-readiness-y7orc6-probe-front-ports`, merged as #1730 on 2026-10-29
(`e8dd2c1e`); the owner set `EXPOSURE_PROBE_FRONT_PORTS=5432` the same day (the entry above).

**2026-10-27: T9 built** (the owner, 2026-10-28: *build both*, one draft PR for alpha.3), on
branch `claude/ownpace-public-readiness-y7orc6-live-pass-check`, merged as #1724 on 2026-10-28
(`24864dcc`); it reaches live with the alpha.3 tag. An update to live is now proven without the
owner waiting for a pass, and its copy goes without the owner's step.

- **Why.** `deploy-live.sh` skips the smoke on live: the smoke makes organisations and users and
  ends every open hold, so a deploy to live is checked by its version and its pages. The update
  is proven only once a pass that started after the deploy has succeeded, and until then
  `copy-before-update.sh delete` refuses. Passes come every hour for 14 days, then every 6 hours,
  then once a day (`packages/orchestration/src/sync-due.ts`), so after lifting the hold the owner
  waited hours for one, and then deleted the copy by hand.
- **(a) The box checks delete the copy once the update is proven.** `box-checks.sh`, every ten
  minutes after the duties' check, asks `copy-before-update.sh delete-if-proven`. That applies
  `delete`'s rule through the same `prove()`, then also needs, each read: no hold on at all, the
  next update's included; live's checkout at the commit the took line names (`deploys.log`'s third
  column: a deploy that stopped half-way logs no line); a pass the rule counts whose migration has
  a data type completed (`migration_status.completed_at`) at or after that pass began; the hold
  last lifted, or the took line if that is later, at least an hour ago
  (`COPY_AUTO_GRACE_SECONDS=3600`); every entry in the copy's directory named in its note; and
  `COPY_DELETE_WHEN_PROVEN` in live's `.env` empty or `true`, on a line `env_value` reads (an
  indented one, or one with a space before `=`, deletes nothing). It deletes with `delete`'s own
  `delete_all` and prints one line on stdout: `none`, `kept` and why, `deleted` with the tags,
  times, passes and number of files, or `unread` and what it could not read. A deleted copy is
  one mail, *Update proven*. Its line is kept in `box-checks/copy-proven` before the mail is
  tried, and while that mail is unsent no other delete is asked for. A kept copy is no mail: the
  *Daily summary* has a line for the copy, kept and why. An answer it cannot read is a NOT DONE
  and a failed run, never a mail. `copy-before-update.sh delete`, the owner's, keeps its rule
  unchanged.
- **(b) A pass on demand.** `deploy/compose/live-pass-check.sh`, from live's checkout with no
  arguments, reads as the owner over the postgres container's socket, SELECTs only: the open
  holds, the migration `LIVE_PASS_CHECK_MIGRATION` names, and the passes in flight by the tick's
  own rule. It refuses a migration that is not in an organisation where a platform operator is an
  active owner, is not running or selects nothing (exit 2), an open hold (3), and the tick's caps
  full or a pass of that migration running (4). Then it runs `apps/api/src/scripts/live-pass.ts`
  inside the api container, with Node at its absolute path, as `app_user` under row security. That
  calls `pressSyncNow` (`apps/api/src/routes/migrations/sync-now.ts`): the route's gates and its
  one enqueue, moved there unchanged and shared with `POST /api/migrations/:mappingId/sync`. It
  records no visit. It follows the pass by its run id (`orchestrator_ref`) for up to 15 minutes and
  ends with a `verdict:` line: 0 succeeded, every data type the migration selects completed in
  that pass; 1 failed after its retries, or cancelled; 5 timed out, the pass goes on; 6 ended
  unfinished; 7 could not tell.
- **The owner's answers, 2026-10-28** (every recommendation taken): (1) the automatic delete waits
  an hour after the hold was last lifted, or after the took line if that is later; (2) it is
  stricter than `delete`'s rule, as (a) lists, and an entry in the copy's directory that its note
  does not name keeps the whole copy; (3) the press records no visit, so the owner's migration
  keeps its cadence; (4) the automatic delete is on by default, and `COPY_DELETE_WHEN_PROVEN=false`
  in live's `.env` turns it off. Who deletes the copy is recorded in 0139's Status.
- **Proved:**
  - `scripts/one-copy-before-each-update.unit.test.ts`, 128 cases, 42 of them new: every
    condition beyond `prove()` keeps the copy in a case of its own, on PGlite with both chains,
    among them the next update's hold on, the state in which `delete` deletes; a migration that
    completed only in a pass that failed, began before the took line or was not a pass; the hour
    counted from the took line when it is later than the lift; `COPY_DELETE_WHEN_PROVEN` in a form
    `env_value` does not read and Compose does (indented after the example's `true`, a space
    before `=`, `:` for `=`), which deletes nothing; a real take, with `--trigger` and with a
    trigger part added later, is recognised whole.
  - `scripts/a-disk-that-says-it-is-filling.unit.test.ts`, 67 cases, 32 new or changed: the one
    mail, the line kept before the mail is tried, an unsent mail sent before the next delete is
    asked for, all eleven reasons for a kept copy in the summary, and the sweep over every mail
    and output.
  - `scripts/a-deploy-the-owner-waited-hours-to-prove.unit.test.ts`, new, 70 cases:
    `live-pass-check.sh` with `docker` and `psql` stubbed, every refusal before Docker is asked,
    every exit, the follow by run id, the first read and the follow on PGlite with both chains,
    and its copies of the tick's window, default caps and kinds and of run-delta-sync's attempts
    and backoff, each against its source.
  - `apps/api/src/scripts/live-pass.unit.test.ts`, new, 13 cases: the press and `POST /sync` on the
    same migration make the same trigger call; the route records a visit and the script does not.
  - Edited: `a-hold-that-holds-every-door` and `an-organisation-closed-at-every-door` (the moved
    gates), `a-verify-that-measured-a-race`, `a-runbook-for-every-alert` (*Update proven*'s row)
    and `a-deploy-from-a-named-tag` (`deploy-live.sh`'s closing words name both scripts).
  - Red first: 73 of the 74 new or changed cases of the two box-checks guards failed on the code
    before (the one that passed exits 2 either way); all 70 of the new guard failed on the tree
    without the script and its records. `live-pass.ts`'s tests were written with its code.
  - Mutations, each turning a case red: 16 of `copy-before-update.sh` and `box-checks.sh` (the
    any-hold check, the commit, the completed data type, the pass's status, its start after the
    took line and its kind, the hour, the hour counted from the took line, the unnamed entry, the
    off switch, the switch's line in a form `env_value` does not read, the line stored before the
    mail, the line stored only after a failed mail, the unsent mail blocking the next delete, the
    kept reasons, and the script's own output kept out of the journal line); 15 of
    `live-pass-check.sh` (the hold, the caps, the completed data types, the retry's 180 s, the
    follow by run id, a bare `node`, the migration's id printed, the operator check, the press's
    hold answer, and each of its six copies of the tick's and run-delta-sync's values); and 5 of
    `live-pass.ts` and `sync-now.ts`.
  - By hand: `live-pass-check.sh` against a throwaway Postgres 16 with both chains
    (`scripts/local-pg.sh`), through a stub `docker`, for every exit.
- **Not proved here:** that Trigger.dev keeps a run's id across its retry attempts. The follow
  assumes it; if each attempt had an id of its own, a failed first attempt would read as final
  after 180 s, and the box checks would still count the retry when it succeeds.
- **For the owner, after `deploy-live.sh` to a tag that carries this:**
  1. Before the alpha.3 deploy, as today: once alpha.2's update is proven, delete its copy from
     live's checkout with `./deploy/compose/copy-before-update.sh delete`. Alpha.2's box checks
     do not delete it, and `take` refuses a proven copy. *(2026-10-29: not for alpha.2. No
     migration has run on live, so its update cannot be proven. Its copy expires after day 6
     instead, about 2026-11-02 19:56 UTC, and the alpha.3 deploy waits for that; see the entry
     of 2026-10-27 to 2026-10-29 above.)* *(2026-10-31: replaced. The owner removed that copy by
     hand on 2026-10-30, before the alpha.3 deploy; see the entry of 2026-10-30/31 above.)*
  2. `systemctl --user is-active ownpace-box-checks.timer` prints `active`; if not, the bring-up
     guide's *Installing them*.
  3. Name one of your own migrations once, a small one in an organisation where you are an owner
     (its id is the last part of its page's address), from live's checkout:
     `./deploy/compose/env-upsert.sh deploy/compose/.env LIVE_PASS_CHECK_MIGRATION=<the id>`.
     Only to keep deleting the copy yourself: `COPY_DELETE_WHEN_PROVEN=false` the same way.
  4. Deploy alpha.3 as the bring-up guide's *The deploy from alpha.2 to alpha.3 runs twice*
     says. No unit needs copying. The first run, alpha.2's script, exits 3 on `NODE_ENV: the api
     container could not be asked` and keeps the copy; after `git checkout --
     apps/worker/package.json`, the second, alpha.3's own script, takes, and its closing words
     already name `./deploy/compose/live-pass-check.sh` and the box checks' delete of the copy.
  5. Lift the hold after looking; starting it again within the hour keeps the copy. Then
     `./deploy/compose/live-pass-check.sh`: `verdict: succeeded` and exit 0 within 15 minutes. 3:
     the hold is still on. 4: run it again once a pass ends. 5: the pass goes on. 1 or 6: the run
     log on the migration's page. 2, not an operator's organisation:
     `./deploy/compose/operator.sh list`.
  6. About an hour after the lift, the mail *[ownpace-live] Update proven: <the tag>*;
     `journalctl --user -u ownpace-box-checks -n 50 --no-pager` names the files, and the next
     *Daily summary* has the line *The copy before an update*. Write the verdict, the mail's time
     and anything unexpected here, under T9.

**2026-10-24: the machine's runner service had been down since 2026-09-25, and it showed only when
the queue stopped.** E2E (self-hosted) #292 (scheduled, on `cf47ea50`) waited from 01:48 UTC for a
runner that never came. The runner's systemd unit had failed on 2026-09-25 with `Result:
oom-kill`: the OOM killer took a process of a job, the listener then exited with code 0 (*"no
retry needed"*), and the unit had no restart policy, so it stayed failed. The jobs after that ran
on a runner started by hand from the same directory, which stopped between the last push run on
`main` (2026-10-23 12:49 UTC) and 01:48 UTC. The owner started the unit again at 03:16 UTC, and
#292 started at once. A systemd drop-in now sets `Restart=always` and `RestartSec=30`, so a
killed or crashed runner comes back by itself (the operator runbook, *This box also runs CI*). A
second runner on the box, in a container, serves another repository and never took this
repository's jobs. Not changed: a job still has no memory limit of its own on this box.

**2026-10-22, recorded: T7's voice merged** as #1664 on 2026-10-21 (`6bd020f6`): the 2026-10-21
T7 entry below, and 0142 T3. Live takes it with the first tag that carries it.

**2026-10-21 to 2026-10-22: the NetBird front answered 502 for the OTA stack's identity
provider, and two branch gates stopped on it.** From about 20:00 UTC on 2026-10-21, E2E
(managed) #263 (on #1656's branch) and #264 (on #1662's, at 21:00) failed in *Bring the stack
up* on a read `setup-zitadel.sh` makes through the public issuer: NetBird's reverse proxy
answered HTTP 502 with its own *Connection Error* page, before the provider was reached. #263
died on it in both attempts, the first on the token check and the second on a later read, after
others had gone through. #264 already carried #1662's first retry, and its retry lines show the
token check answered 502 on all four tries. No pull request caused it, and its cause is not known
here. It was gone by the scheduled run #265 at 08:47 UTC on 2026-10-22, green on main
(`91b49de9`), and the branches it had held up then merged on green runs: #1656 after #266, #1662
after #267, #1672 after #268.
Since #1662 (`d98f54f2`) and #1672 (`be6a857f`), `setup-zitadel.sh` and `smoke-managed.sh` ask a
read of the provider again on a 502, 503 or 504, four asks with 14 seconds of waiting between
them (`IDP_READ_ATTEMPTS`), and still send each write once. A short 502 on a read no longer
fails the gate, but no retry rides out an outage like this one. The follow-up was the
owner's: making sure the machine's NetBird peer cannot expire (the owner's checklist of
2026-10-21, T10, by 2026-10-27), since a peer whose login expires takes the tunnel down, and
every public name with it. The owner's call on T10, 2026-10-22: not now. When every public
name stops answering at once, the first thing to check is the machine's peer login (`netbird
status` on the machine).

**2026-10-21, T7: the daily duties have a voice** (0142 T3), on branch
`claude/ownpace-public-readiness-y7orc6-owner-told`, not merged. `ownpace-box-duties.service` has
`OnFailure=ownpace-tell-owner@%n.service`, so a failed run mails the owner the duties that failed.
`box-duties.sh` leaves a record of each run in `~/.persistent/<project>/box-duties/`, and
0142's `box-checks.sh` reads it to mail *Daily duties late* after 26 hours with no pass, which
`OnFailure=` cannot. `stand-up-live.sh` copies five units now, and `deploy-live.sh` names those the
tag changed. 0142's Status block has the rest. The owner copies the units after the next tag's
deploy (the bring-up guide, *Installing them*).

**2026-10-07, T1b (live bring-up): a missing `zitadel` role is a first bring-up, not a refused
password**, on branch `fix/zitadel-role-first-run-not-refused`, PR open. The owner ran
`stand-up-live.sh` on live and the `trigger` phase refused: `the zitadel role does NOT accept the
password in .env`, with the remedy `zitadel-db-password.sh --sync`. The operator ran it and got
`ERROR: role "zitadel" does not exist` — live's Postgres had no `zitadel` role and no `zitadel`
database at all, because live's identity provider had never initialised against this volume. The
check's `*"does not exist"*` branch, which the header relies on for the first-run exit 0, is
**unreachable over the network**: Postgres answers a nonexistent role with the same
`password authentication failed` (28P01) it gives a wrong password, so a first bring-up and a real
mismatch arrive at the same text. The check therefore said REFUSED, and `--sync` ran `ALTER ROLE`
against a role with no name.

- **The fix.** After the network check refuses, the script asks a second question over the **admin**
  connection, which has proven itself and is told the truth: `SELECT EXISTS (SELECT 1 FROM pg_roles
  WHERE rolname = …)`. Absent → the first bring-up, exit 0, as the header promises. Present → a real
  mismatch, exit 1, unchanged. Cannot tell → exit 2, because hard rule 9 refuses naming a cause the
  check did not establish. The probe goes over `-h "$DB_ADDR"`, the same channel as every other
  question here; the socket would answer with `trust` and prove nothing.
- **The guard, and that the old one passed.** `scripts/the-role-that-was-not-there.unit.test.ts`,
  8 cases, run against a `docker` stub that answers the two questions the way Postgres does —
  `password authentication failed` for the role's own connection, `t`/`f` for the admin's. First
  bring-up passes (check and `--sync`), a real mismatch still refuses, an admin that cannot answer
  says NOT ESTABLISHED. The existing text guard for this script
  (`the-stack-knew-and-did-not-say`) asserted the `*"does not exist"*` branch existed. It did, and
  it never fired — which is exactly why the bug survived a guard. This one runs the script.
- **Not done here.** `stand-up-live.sh`'s `trigger` phase still refuses before Zitadel's first start
  on a brand-new volume; the fix makes the refusal say *first bring-up, start Zitadel* rather than
  *change the password*. Making the phase start Zitadel itself is a later slice.

**2026-10-05, T3 (b): the exposure check accepts, by name, the owner's containers that are not
Ownpace's (`EXPOSURE_NOT_OURS`)**, on branch
`claude/ownpace-public-readiness-y7orc6-the-owners-other-containers-on-the-box`, not merged. The
owner ran `exposure-check.sh` against the OTA stack's `.env`: three containers of the owner's own,
unrelated to Ownpace, publish on every interface, so the check fails, and with it
`stand-up-live.sh`'s step 7, every `deploy-live.sh` and the daily duty. The owner, verbatim:
*"leave the host services alone and continue. I just want to be able to bring the live up. The box
is airgapd behind netbird, so no issue there."*

- **The change.** `EXPOSURE_NOT_OURS`, read from the stack's `.env` as `EXPOSURE_ALLOW` is
  (`env_value`, never the shell; quotes read; commas; the last line in force), lists container
  names, matched exactly. For a container named there, a publish on every interface or on an
  address `EXPOSURE_ALLOW` does not list is a note naming the container, the port and the rule,
  never an address; it does not fail the run, and the `ok:` line counts it. A publish it cannot
  read still fails; a listed name that is not running is a note, naming the entry by its place,
  never repeating it (a mistyped host name must not reach a log). Empty, the example's value, means
  the check is what it was. So the check no longer holds every publish on the machine to loopback
  and `EXPOSURE_ALLOW`: the listed containers' are the owner's to judge.
- **An Ownpace container the check recognises is refused.** Exit 2 for a name beginning with
  `ownpace` (any case, running or not: `managed.yml` and `www.yml` build every `container_name`
  from the project, every Ownpace project on the machine is `ownpace…` (`ownpace-managed`,
  `ownpace-live`, `ownpace-live-www`, `ownpace-www`, `ownpace-selfhost`, `ownpace-upgrade-drill`),
  and the fixed names, the dev and demo Stalwarts, the dev Nextcloud and the appliance's, are
  `ownpace…` too; every container Ownpace starts here but `dev.yml`'s Postgres is named so), and
  for a running container Docker labels as Ownpace's Compose stack, the labels the listing now
  carries as a fourth and fifth field: its project `ownpace…`, its files (`config_files`) under
  `deploy/compose/` or `deploy/selfhost/` whatever the project, or its project `compose` with no
  files said. `dev.yml` has no `name:`, so the appliance nightly's dev stack runs as `compose`; so
  does any compose file in a directory called `compose`, the owner's own among them, and the files
  tell the two apart. The two- and three-field `--from` formats still read, with no labels. An
  entry that is not a container name, an address among them, is refused without being repeated.
  **Not recognised:** a container started without Compose and without an `ownpace` name, by hand
  or by tests (a `docker run` of an Ownpace image, `scripts/squash-migrations.sh`'s Postgres, the
  CI jobs' testcontainers, Trigger.dev's task runs). The owner lists only services of their own.
- **`stand-up-live.sh`.** Its preflight asks `exposure-check.sh` about each bind, so a bad
  `EXPOSURE_NOT_OURS` is refused before anything changes, under its own key. The one recorded line
  it hands the check is now a container named `ownpace-bind`, a name the list can never carry: as
  `bind` it would have passed every bind address had the owner listed `bind`.
- **Guards first.** `exposure-check.unit.test.ts` 21 new cases and one extended (Docker is asked
  for the project label); all 22 failed before the change, the other 20 passed.
  `a-first-bring-up-of-live` 3 new cases; the refusal under its own key failed before. Mutations:
  without the Ownpace refusal 13 cases fail, every (3); with the note path open to unlisted names
  14 fail, (2) among them; the stand-up's line named `bind` again fails *never widens*.
- **Review.** The `compose` project was refused whatever its files, which would have stopped live
  for an owner's service kept in a directory called `compose`; it now reads Docker's
  `config_files` label. A recorded line with no name aborted on a bash error; it is a finding again,
  as before the change. The not-running note no longer repeats the entry. The guide, the example,
  the release checklist and the duties table say what the check recognises and what it does not,
  and that live's `.env` needs the key and the tag a script that reads it. Guards first: 6 new or
  changed cases in `exposure-check.unit.test.ts` failed before, 48/48 after; each fix's mutation
  turns its case red. This review half merged after v0.2.0-alpha.1; the tag carries #1534 alone,
  whose check refuses a listed container in a project named `compose` whatever its files. The
  owner's three services run in projects of their own names (2026-10-05), so alpha.1's check
  accepts them.
- **Still the owner's.** Copy `EXPOSURE_NOT_OURS` into the OTA stack's `.env` and live's (the
  bring-up guide, *Containers on the machine that are not Ownpace's*), with the names `docker ps`
  prints, then run `exposure-check.sh` from a checkout that has #1534 (the OTA stack's, or the
  release clone at the tag): it must end `ok:`. The tag must carry #1534: the tag's own
  `exposure-check.sh` is the one step 7, `deploy-live.sh` and the daily duty run. v0.2.0-alpha.1
  does (C, `6ec1c528`).

**2026-10-05, the owner's checks: Docker's log driver is `json-file`, and NetBird shows no
sign-in.** Plans only. Two of the items the entries of 2026-09-28 and 2026-09-29 left as *Still
the owner's*:

- **The log driver (ops-log-driver (a)).** The owner ran `docker info --format
  '{{.LoggingDriver}}'` on the machine, in the OTA stack's directory, and it printed `json-file`.
  The driver is the daemon's, and both stacks share one daemon (D7), so live's containers
  write with it too. `stand-up-live.sh` takes `json-file` or `local`, so its check passes, and
  privacy §9's server logs, kept until the part that wrote them is replaced, hold. There is no
  journald setting to undo. Done.
- **NetBird's sign-in, NetBird's side (T3 (c); 0139 item 8).** The owner: *"Netbird: no SSO or
  password, i checked."* The proof from outside the NetBird network is still owed: a dispatch of
  the exposure probe that passes for the four names, once `EXPOSURE_PROBE_LIVE_PORTS` is set. It
  comes with live. 0139's Status has the record.
- (d)'s check, one log line of each on live, still waits for live to stand.

**2026-10-05, after the owner's run: T2 step B built: `TRIGGER_DB_PASSWORD` is judged as the
four**, on branch `claude/ownpace-public-readiness-y7orc6-the-tasks-database-key-is-required`, not
merged. Once it is merged, T2's code covers all five keys.

- **The change: one list entry.** `'TRIGGER_DB_PASSWORD trigger_db_data'` joins
  `SHIPPED_PASSWORD_KEYS` in `shipped-passwords.sh`. Everything that loops over that list picks it
  up: `load_env`'s refusal on a real address (empty, `change-me…`, the literal or another listed
  value, naming the key and never a value), the note on localhost, the `env` phase's *"STILL AT
  THEIR SHIPPED DEFAULTS"*, and `ensure-env-secrets.sh`, which generates it while
  `trigger_db_data` does not exist, replaces a published value then, and writes nothing once it
  exists. Its *LEFT AS IT IS* line now says what it says for `postgres_data` (*"which keeps the
  password its role was made with"*), not the stores' sentence, and the advice under it is the
  four's: `rotate-db-passwords.sh --check`, then `--rotate --with-trigger-stores`. On live the
  refusal adds `stand-up-live.sh`'s own remedy when the key is the one refused:
  `reset-trigger.sh --yes` before live's Trigger.dev account exists, then the stand-up sets a new
  one. `reset-trigger.sh`'s *Next* now runs `ensure-env-secrets.sh` before `--from trigger`, since
  a reset is the moment `trigger_db_data` is new.
- **`managed.yml` keeps the fallback, as the four keep theirs. A departure from the plan above.**
  The step-A entry said *"`managed.yml`'s three carriers lose the fallback"*, and `managed.yml`'s
  comment said *"step B drops it"*. #1504 never touched `managed.yml` (`git show --stat 5e2e32eb`):
  the four keep `${KEY:-default}`, and "required" for them means the bring-up refuses an empty or
  published value on a real address, never `${KEY:?…}`. Doing the same keeps
  `${TRIGGER_DB_PASSWORD:-trigger_password}` on its three lines. Dropping it would have made an
  empty key on localhost a compose error rather than a note, failed `managed-env-contract` (a
  `:?` key must be generated by an `ensure` line or have an example value), stopped the gate's
  backfill (`exit 1` on a `:?` key with neither), and broken `db_roles_env`'s model of the
  fallback in the bring-up and the rotation. Nothing renders `managed.yml` without `.env`: no
  workflow runs `docker compose … config` on it, and every script that does
  (`bootstrap-managed.sh`, `deploy-live.sh`, `stand-up-live.sh`, `rehearse-capacity.sh`) has
  one; `deploy/selfhost` has no `trigger-db`. A new guard holds the five keys' `${KEY:-default}` and fails on `:?` or a bare
  `$KEY`.
- **`stand-up-live.sh` unchanged.** Its `PASSWORDS` already held the five; it stays a list of its
  own (it also refuses a published value whose volume exists), and a guard now holds it equal to
  `SHIPPED_PASSWORD_KEYS`, key for key and volume for volume.
- **Comments and docs.** Every *"NOT TRIGGER_DB_PASSWORD, YET"*, *"step B drops/adds/puts…"*,
  *"before the owner's run"* and *"does not write this key yet"* is gone from `shipped-passwords.sh`,
  `bootstrap-managed.sh`, `ensure-env-secrets.sh`, `rotate-db-passwords.sh`, `managed.yml`,
  `managed.env.example` (its note now in the four's shape), `docs/managed-bring-up.md` (phase 2,
  *The five database passwords* with `trigger_db_data`; phase 5; the procedure's closing note) and
  `docs/operator-runbook.md` (the generated keys, and the OTA stack's `trigger-db` after the
  owner's run). A guard reads those eight files with comment lines joined and fails on any of
  that wording. `docs/rls-guide.md` lists no keys and is unchanged.
- **The OTA stack: nothing to do.** The owner's run wrote a generated `TRIGGER_DB_PASSWORD` to the
  persisted `.env` (the entry below) and set `trigger-db`'s `trigger` to it; E2E (managed) #242 was
  green on it and `--check` exits 0. That value is not published, so the gate's Fill step keeps it
  without asking docker, `load_env` passes it, and the trigger phase sets the role to the value it
  already holds. The guard runs the gate's Fill step on such an `.env` with every volume present:
  the five unchanged in the checkout and the persisted copy, docker not asked. **Live: nothing new**:
  `stand-up-live.sh` generates the key before live's volume exists, as it did.
- **Proved, guards first.** `a-password-the-repository-knows` grew from 72 to 82 cases: the five
  that held the key apart (*"ensure-env-secrets.sh never writes TRIGGER_DB_PASSWORD"*, its
  bring-up case among them) replaced by nine that judge it as the four, the list flipped from
  `not.toMatch` to `toContain`, `(e)`'s case on the fallback split in two (set on localhost,
  refused in `load_env` on a real address), a fifth key in every loop over the four, and new cases
  for `managed.yml`'s `${KEY:-default}` and for `trigger_db_data` alone. The OTA
  fixture of `a-demo-on-a-real-address` and the retention guard's passwords gained the fifth key.
  Those three files, run against `main` as it was (`f2de156c`, in a throwaway worktree): 34 of 107
  failed, all in `a-password-the-repository-knows`; the 73 that passed are the ones that must hold
  before and after. After: 107 of 107. Every guard under `scripts/`: 5064 of 5065. The one red is
  `a-bundle-built-from-a-stale-install`, which this change does not touch: the building machine's
  `apps/worker/node_modules` holds `@trigger.dev/sdk` 4.5.16 while `main` pins 4.7.2 (#1519), so
  `deploy-tasks.sh` stops at its SDK check before the `curl` the case waits for. 19 mutations, each
  undoing one part and each restored, all turned the guards red (1 to 29 cases): the key left out
  of the list (29), the refusal skipping it (10), a refusal on localhost too (6), live's remedy
  dropped (1), `ensure-env-secrets.sh` skipping it (17) or writing over a volume that exists (6),
  the stores' sentence for `trigger_db_data` (1), `managed.yml`'s fallback made `:?` (4) or a bare
  variable (5), `managed.yml`'s, the example's, `shipped-passwords.sh`'s, the procedure's and the
  runbook's old words back (1 or 2 each), the example's note in its old shape (2),
  `stand-up-live.sh` losing the fifth (2, one in `rotate-db-passwords`), `reset-trigger.sh`'s next
  step without the generation (1), phase 2 back to four (1), the runbook's generated keys without
  it (1), and the demo guard's OTA fixture without it (1). `bash -n` on all 42
  `deploy/compose/*.sh`, `pnpm -s typecheck`, eslint on the three guards, `workplan-index`,
  `lessons`, `adr-operative` and `conflict-markers` `--check`: clean. Docker is not on the machine
  that built this; no real stack has run it. The first E2E (managed) run on `main` after the merge
  is its first.
- **After review, the same day.** A reason that was false is gone: `managed.yml`'s comment, the
  guide's phase 2 and the guard's comments said the fallback is kept *"so it renders without
  `.env`"*, and `managed.yml` has thirteen `${KEY:?…}` keys that stop any render without it; the
  reasons that hold stay. The guide's reset procedure now runs `ensure-env-secrets.sh` between
  `reset-trigger.sh --yes` and `--from trigger`, as the script's *Next* does, and says why. The
  guide's and the runbook's notes on the OTA stack name step A (the owner's run) for its value and
  step B for the refusal. `ensure-env-secrets.sh`'s history comment gives the real reason the key
  was kept out (the bring-up's refusal would have stopped the gate; this script would only have
  left a note, the volume existing), and §3 of this plan and the rotation guard's comments are in
  the past tense where the owner's run changed what they describe. Four guard gaps closed, each
  shown red first: live's remedy for the key absent, empty, the literal and a `change-me` value
  (it held the empty one only; red when the remedy is given for an empty key only), no
  `reset-trigger.sh` in the refusal off live (red when it is advised there), the `env` phase's
  *"STILL AT THEIR SHIPPED DEFAULTS"* naming all five, empty, absent or published (no guard read
  that line for any key; red with the fifth skipped), and the guide's reset block in the script's
  order (red on the guide as committed). `a-password-the-repository-knows`: 83 cases, all pass;
  with `a-demo-on-a-real-address`, `a-retention-the-bring-up-states` and
  `rotate-db-passwords`: 169 of 169. Every guard under `scripts/`: 5065 of 5066, the one red
  the stale install above.

**2026-10-05, last: T0 step 2's `trigger-db` part done by the owner, and the OTA stack on
Trigger.dev v4.7.2.** Step A merged in #1521 (`e8b01259`). On the OTA stack the owner ran
`rotate-db-passwords.sh --rotate --with-trigger-stores`. Every control opened first, `trigger-db`'s
on compose's fallback. It wrote new `APP_DB_PASSWORD`, `POSTGRES_PASSWORD`, `CLICKHOUSE_PASSWORD`,
`MINIO_ROOT_PASSWORD` and `TRIGGER_DB_PASSWORD` to the persisted `.env`, set `app_user`,
`openmigrate` and `trigger-db`'s `trigger` to them, and every shipped value was refused.
- **The run it dispatched stopped on the Trigger.dev pin.** E2E (managed) #241 refused at the
  trigger phase: #1519 (`6028ab1c`) had moved the SDK to 4.7.2, and the box's `.env` still pinned
  `TRIGGER_IMAGE_TAG=v4.5.16`. The data phase had already recreated `postgres`, so the API, the
  identity provider and `trigger-api` presented the old values until a run got past that phase.
- **The owner moved the box**, in the order `docs/managed-bring-up.md` gives for an upgrade: a
  verified backup (`trigger-version.sh backup before-v4.7.2`, in the stack's `trigger-backups`),
  then `TRIGGER_IMAGE_TAG=v4.7.2` in the persisted `.env`, then E2E (managed) on `main` again.
  One run was `EXECUTING` when the tag moved, most likely stranded by the rotation, which no wait
  would have drained.
- **E2E (managed) #242 was green** at Trigger.dev v4.7.2 with the new values. The bring-up, the
  provider step, the mail source, PgBouncer, the control plane's backup drill and the acceptance
  smoke through real runners all passed, and the smoke's verdict read *"verify: done   apply:
  applied"*. The API, the identity provider and the web app were recreated with the new values,
  `trigger-api` and the supervisor run v4.7.2, and nothing was left unhealthy. The run that was
  `EXECUTING` during the move did no harm: the smoke's runs reached their task bodies.
- **`--check` exits 0.** Every control opens: the two roles over the network and through the
  pooler, ClickHouse, MinIO and `trigger-db`'s `trigger`. No shipped value opens anything asked.
  The record for T0: *"2026-10-05: the OTA stack's database passwords changed, trigger-db's with
  them; the shipped values refused."*
- **Next: T2 step B**, the key required. *Built the same day, the entry above.*

**2026-10-05, latest: T2 step A built: the rotation changes `trigger-db`'s password too, the
check counts its published value, and the bring-up holds its role to `.env`**, on branch
`claude/ownpace-public-readiness-y7orc6-the-tasks-database-rotates`, not merged. Step B follows
the owner's run of it on the OTA stack.

- **The choice: under `--with-trigger-stores`, not on every `--rotate`.** The flag is named for
  Trigger.dev's stores, and `--check` already listed `trigger-db` among them with ClickHouse and
  MinIO. The three have one client, `trigger-api`, and take a new value when it is recreated.
  Every pointer the repository prints already names `--rotate --with-trigger-stores`: the check's
  hint, `ensure-env-secrets.sh`, the bring-up's refusal and the procedure's step 2. So step B
  needs no new advice. Plain `--rotate` keeps what it did: the app's two roles, and nothing asked
  of `trigger-db`, so it does not start refusing a stack whose Trigger.dev plane is down. The
  cost: the owner's run changes ClickHouse's and MinIO's values once more, and the E2E run it
  dispatches takes them up, as #237 did.
- **`--check`** asks `trigger-db`'s role `trigger` over the stack's network, as `trigger-api`
  asks it. A control first: `.env`'s `TRIGGER_DB_PASSWORD` as Compose reads it, `managed.yml`'s
  fallback when it is empty. Then the fallback, counted like the others. On the OTA stack it
  should exit 1, with that line the only `OPENS` and the hint `--rotate --with-trigger-stores`;
  nothing has run it there yet. A
  `trigger-db` on a value nobody published is left alone: its control opens, the fallback is
  refused, and the check exits 0. A refused control is "not established" (2) and points to
  `--sync --with-trigger-stores`. Nothing automated runs `--check`: no workflow and no script
  calls the rotation.
- **`--rotate --with-trigger-stores`** also refuses, before the prompt, a `trigger-db` that is
  not healthy or whose control is refused. It generates `TRIGGER_DB_PASSWORD` with the other
  four and writes it in the same `env-upsert.sh --from-env` call; the OTA stack's `.env` has no
  line for it, so the key is added. After the two roles are proven it sets `trigger` over
  `trigger-db`'s own socket, as that superuser, the way `db_roles_set` sets the two
  (`db-roles.sh`, `db_roles_trigger_set`): the value goes by name, and psql reads it inside the
  container. Then it proves the new value over the network, and checks that the fallback is
  refused. `trigger-api` is the one client (`DATABASE_URL`, `DIRECT_URL`); the supervisor, the
  task runners and the tasks never connect to `trigger-db`. The E2E (managed) run the script
  dispatches recreates `trigger-db` and `trigger-api` from the new `.env` in its trigger phase.
- **Kept out of the log.** `trigger-db` runs the image's defaults: no `command:`, no
  `pg_stat_statements`. The statement carries `db_roles_set`'s four session settings. It was run
  against two throwaway Postgres 16 servers with `log_statement = all` and
  `log_min_error_statement = error`, one of them with `pg_stat_statements` preloaded and
  `track_utility` on. The role took the new value and opened with it over TCP. A failing ALTER
  logged its error and not its statement. Neither the value nor the ALTER reached the log or the
  statistics. Without the module, the `track_utility` line makes a placeholder and does not fail.
- **Putting back.** Once `trigger-db`'s ALTER has been sent, a failure or an interrupt sets
  `trigger` back to the old `.env`'s value (on the OTA stack, the fallback) and proves it, with
  the two roles. If that does not complete, the kept copy stays and the second step it prints is
  `--sync --with-trigger-stores`, which this adds: with the flag, `--sync` also sets `trigger` to
  `.env`'s value. Plain `--sync`, `seed-managed.sh`'s remedy, is unchanged.
- **Live stays as it is.** `stand-up-live.sh` generates `TRIGGER_DB_PASSWORD` for live's new
  `trigger_db_data`, so live's `--check` will find the fallback refused once live stands.
  `--sync` and `--rotate` refuse live, with the flag or without it.
- **Docs.** `docs/managed-bring-up.md` (phase 2, *Rotating a secret*, the three modes, the
  procedure's steps 1, 3 and 4, the closing note), `docs/operator-runbook.md`,
  `docs/rls-guide.md`, the script's `--help`, and the comments in `shipped-passwords.sh`,
  `bootstrap-managed.sh`, `ensure-env-secrets.sh`, `managed.yml` and `managed.env.example`.
- **Proved, guards first.** `scripts/rotate-db-passwords.unit.test.ts` grew from 39 to 52 cases: 14
  new, one gone (the `trigger-db` line that waited for this code), and six changed with it. Run
  against `main` as it was (`5e2e32eb`), with `a-password-the-repository-knows` beside it, 15 of 119
  failed, each for its own reason; the 104 that passed are the ones that must hold before and after.
  After: 119 of 119. The `docker` stub now answers `compose exec trigger-db psql`: it wants the four
  settings and one transaction, takes the value only from the variable it was given by name, keeps
  `trigger`'s password, and records every argv and stdin. No value is in any of them or in the
  output. 29 mutations, each undoing one part, each turned it red (1 to 8 cases): the fallback not
  counted, no control, the control asking the fallback, the key left out of the flag, the value on
  docker's argv or in the SQL, the settings dropped, no putting back, the mark set after the ALTER,
  no ALTER, no proof, the fallback not asked after, plain `--rotate` changing it, no health check,
  the putting back to the fallback instead of the old `.env`'s value, the wrong step printed,
  `--sync` setting nothing, `stand-up-live.sh` not generating the key, `env-upsert.sh` not given the
  value, an empty value set, `DIRECT_URL` on the literal, the trigger phase without `trigger-api`,
  and the three table rows of the procedure. One survived the first guard: the `--rotate` row losing
  `TRIGGER_DB_PASSWORD`, because the guard found the key anywhere after the flag in the section. It
  now reads each mode's row. Docker is not on the machine that built this, so no real stack has run
  it: the owner's run is the first.
- **The owner's run, on the OTA stack**, from `~/ownpace-managed`, after that night's gate has
  finished and with nothing queued in E2E (managed), once this is merged. First `git pull` there:
  that checkout is pulled by hand, and an older script changes ClickHouse's and MinIO's values and
  leaves `trigger-db` alone. `./deploy/compose/rotate-db-passwords.sh --help` must list
  `--sync [--with-trigger-stores]`, which no older script does. Then
  `./deploy/compose/rotate-db-passwords.sh --check` exits 1, with `trigger-db`'s fallback the only
  `OPENS`. Then `./deploy/compose/rotate-db-passwords.sh --rotate --with-trigger-stores`, typing
  `ownpace-managed` when asked. The E2E (managed) run it dispatches (or one dispatched on `main`
  by hand, when `gh` is not signed in) must be green. Then `--check` again exits 0. The record
  for T0: *"<date>: the OTA stack's database passwords changed, trigger-db's with them; the
  shipped values refused."*
- **Review fixes, the same day.** Every finding of the review that held is fixed here.
  - **The gate did not hold `trigger-db`'s role to `.env`.** The data phase sets the two roles
    on every run; nothing set `trigger-db`'s. A rotation whose putting back could not reach
    `trigger-db`, or a gate run that started during a rotation and copied an older `.env` back,
    left the role and `.env` apart, and every later gate run would fail at `trigger-api`'s
    migration. Now the trigger phase brings `trigger-db` up on its own, sets `trigger` to `.env`'s
    value with `db_roles_trigger_set` (the function `--sync --with-trigger-stores` uses), proves it
    over the network, and only then brings `trigger-api` up. On the OTA stack before the owner's
    run it sets the fallback, which the role holds already; on live, the value the stand-up
    generated. A value a URL does not carry, a failed set and a refusal stop the phase before
    `trigger-api` starts. It also means the gate runs that statement on the real stack every
    night before the owner's run does.
  - **Guards that let a defect through.** The stubs held the four settings and `BEGIN` present,
    not before the statement, and did not ask for `-v ON_ERROR_STOP=1`; a run on throwaway
    Postgres 16 showed the review that the wrong order logs the password on a failed ALTER. Both
    `docker` stubs now refuse either. New cases: the fallback still opening after the ALTER, the
    fallback or the new value that cannot be asked, a question at `--check` that cannot be asked,
    `--sync --with-trigger-stores` refused, failing or facing an unhealthy `trigger-db`, a plain
    `--rotate` that fails with `trigger-db` down, and a write of `.env` that stops halfway.
  - **Docs.** The procedure begins with `git pull`, step 1 says every control must open, step 2
    names `trigger-api`'s own window, and the closing note no longer says nothing generates the
    key (`stand-up-live.sh` does, for live). The comments that said a new value in `.env` would
    lock `trigger-api` out now say what the trigger phase does. `--help`'s synopsis has its
    glosses back.
  - **Proved, guards first.** `rotate-db-passwords.unit.test.ts` has 61 cases (9 new) and
    `a-password-the-repository-knows` 72 (5 new). Run against the branch's code and docs as the
    review found them (`0bc60614`), 7 of 133 failed: the trigger phase's five cases, the guard on
    its order, and the procedure's steps 1 and 2. After: 133 of 133. 21 mutations, each undoing
    one part, all turned them red (1 to 20 cases). 15 of those had passed all 52 cases of the
    branch's guards: the settings after the ALTER and no `ON_ERROR_STOP`, for both databases; the
    fallback's `OPENS` or its unasked question not counted after the ALTER; an unasked question
    taken as proof; `--check`'s two unasked questions dropped; `--sync` ignoring `trigger-db`'s
    proof, its failed set, or its health; `trigger-db` marked touched from the start or at the
    write; and the write marked after the read-back. The other six undo the trigger phase: no
    set, the set after `trigger-api`, no proof, no URL check, an empty fallback, a failed set
    ignored. No real stack has run any of it.
- **Step B, after that run, not in this change.** `TRIGGER_DB_PASSWORD trigger_db_data` joins
  `SHIPPED_PASSWORD_KEYS`, so the bring-up refuses the fallback on a real address and
  `ensure-env-secrets.sh` generates the key while the volume is new. `managed.yml`'s three
  carriers lose the fallback. The cases in `a-password-the-repository-knows` that hold the key
  apart change with it. *Corrected when step B was built (the entry above): the carriers keep
  the fallback, as the four keys keep compose's defaults; #1504 never made them `:?`.*

**2026-10-05, earlier: the OTA stack's passwords changed by the owner, and T2's code without
`trigger-db`** (audit item 7, *default passwords*): ✅ merged in #1504 on 2026-10-05
(`5e2e32eb`), from branch `claude/ownpace-public-readiness-y7orc6-a-password-the-repository-knows`.
The E2E (managed) run the owner's rotation dispatched was green (#237, 2026-10-05).

- **T0 step 2, the owner's, 2026-10-05.** On the OTA stack: `rotate-db-passwords.sh --check`
  opened three shipped values (`app_user` on the migration's default, ClickHouse and MinIO on
  compose's defaults). `--rotate --with-trigger-stores` wrote new
  `APP_DB_PASSWORD`, `POSTGRES_PASSWORD`, `CLICKHOUSE_PASSWORD` and `MINIO_ROOT_PASSWORD` to the
  persisted `.env`, set the roles `app_user` and `openmigrate`, and dispatched one E2E (managed)
  run to recreate the containers. `--check` again: *"both controls open, and no shipped value
  opens anything asked"*. `trigger-db`'s literal still opens, and the check did not count it then
  (it does since step A, above).
  The record: *"2026-10-05: the OTA stack's database passwords changed; the shipped values
  refused."* That run, E2E (managed) #237, was green the same day.
- **The scope: `trigger-db` is split off** (the session's call, to keep the nightly gate running).
  The OTA stack's `trigger_db_data` still holds the literal `managed.yml` falls back to, and
  `rotate-db-passwords.sh` does not rotate it. Refusing it now would stop the gate; generating it
  would lock `trigger-api` out of its own database. So `TRIGGER_DB_PASSWORD` stays optional, with
  the literal as its fallback, as #1309 left it, and nothing here refuses or writes it. **Next
  step:** `rotate-db-passwords.sh` learns `trigger-db` (ALTER over its socket, `trigger-api`
  recreated): step A, built (above). The owner runs it once on the OTA stack. Then step B: the
  key is required, generated by `ensure-env-secrets.sh` and refused on a real address like the
  four.
- **One list.** `deploy/compose/shipped-passwords.sh` names the values once: the three Postgres
  values, ClickHouse's two and MinIO's two that `--check` tries, and `trigger-db`'s literal, with
  the four keys and the volume that keeps each. `rotate-db-passwords.sh`, `bootstrap-managed.sh`,
  `ensure-env-secrets.sh` and `stand-up-live.sh` source it and spell no value themselves.
- **The refusal (T2 (b)).** `load_env` runs `refuse_shipped_passwords` right after it reads
  `.env`, so every phase from `data` on, the gate's `--from data` and `deploy-live.sh`'s included,
  stops before any docker call. On a real address (`WEB_URL` https and not localhost, the test the
  mail note now shares, `web_url_is_real`) it refuses `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`,
  `CLICKHOUSE_PASSWORD` or `MINIO_ROOT_PASSWORD` when empty, in empty double quotes, a
  `change-me…` value or on the list, naming each key and never a value, and points to
  `rotate-db-passwords.sh` and *Changing the database passwords*. Not in the plan: it also refuses
  an `APP_DB_USER` other than `app_user` there, because 0001 would then make `app_user` with its
  published password beside it. On localhost it notes, once a run.
- **The data phase.** Once Postgres is healthy and before anything migrates, it calls
  `db_roles_set`, the function `--sync` uses: one transaction over the socket as the owner, which
  now creates the application role with `LOGIN` when it does not exist and sets it when it does,
  and sets the owner's. After the pooler is up it proves both over the stack's network and
  through PgBouncer, and stops on a role that does not open. `setup-auth.sql`'s `PGOPTIONS` now
  goes to the container by name, not as `-e PGOPTIONS=…` on docker's command line.
- **Departure: no session setting for the two roles.** §3 proposed one. `db-roles.sh`, built
  after, passes each value by name from the environment and reads it in the container with a
  psql variable, so it is on no command line and in no SQL text a container is given; the
  owner's rotation ran on it. The bring-up reuses it rather than a second mechanism. Both of its
  statements now also set `pg_stat_statements.track_utility` off for their session, as
  `managed.yml` does for the server. Run against a throwaway Postgres 16 (server default
  `track_utility` on): the role was created, then altered, each password opened, and no value
  reached the server log or the statistics. The old statement, run the same way, left its value
  in the statistics' query text.
- **`ensure-env-secrets.sh`.** The example ships the four empty, each with a note on its own line
  (`APP_DB_PASSWORD=app_password` and the `change-me…` values are gone). It generates each,
  48 hex digits through `env-upsert.sh --stdin`, while the key's own volume does not exist
  (`postgres_data`, `clickhouse_data_v2`, `minio_data`), and replaces a published value then.
  Once the volume exists it writes nothing for that key and says how to change it. A value that
  is not published is never touched, and docker is not asked. A daemon that does not answer is
  not a stack without volumes: nothing is written then either. Every secret it generates now goes
  on `env-upsert.sh`'s standard input, never its command line (the 2026-09-28 note's "T2's rest").
- **Docs.** `docs/managed-bring-up.md`: phase 2 (the four, generated while the volume is new,
  refused on a real address), phase 3 (the roles set every run, `PGOPTIONS` by name), *Rotating a
  secret* and the rotation section's closing note. `docs/operator-runbook.md`, *The database
  roles*. `managed.env.example`'s notes. The rotation's `trigger-db` line now says it waits for
  the code that rotates it, not for `TRIGGER_DB_PASSWORD`, which exists.
- **Proved, guards first.** `scripts/a-password-the-repository-knows.unit.test.ts` grew from 10
  to 60 cases. Run against `main` as it was (`606cc918`), 47 of 60 failed, each for its own reason
  (no refusal, no roles statement, `PGOPTIONS` on argv, nothing generated, the example, the docs).
  The 13 that passed are the ones that must hold before and after: `trigger-db`'s first half, a value
  nobody published never overwritten, and the gate's Fill step. After: 60 of 60. The `docker` stub
  keeps each role's password, applies the roles statement from the variables it names and the
  environment it was given by name, and records every argv and stdin: no value is in any of them
  or in the output. It also runs the gate's Fill step on an `.env` like the OTA stack's after the
  rotation: the four stay as they are, in the checkout and the persisted file, and docker is not
  asked. Seven mutations each turned it red: no refusal in `load_env` (10 red), `PGOPTIONS` back on
  argv (5), `ensure-env-secrets.sh` writing over an existing volume (6), no `CREATE` of
  `app_user` (9), docker asked before the value (2), no proof after the pooler (2), compose's
  MinIO default dropped from the list (7). Counting plain `http` as a real address stayed green:
  it is the same answer as the default branch, and a case now names it.
- **Review fixes, the same day.** `db_roles_init` reads `.env` as Compose does: `KEY="…"`
  without its quotes, and compose's default when that leaves nothing. Before, a quoted value set
  a role to the value with its quotes, which no container presents, and the proof passed because
  it asked with the same value. The data phase now refuses a `POSTGRES_PASSWORD` or
  `APP_DB_PASSWORD` that a URL does not carry as it is, before either role changes. On live the
  refusal names live's own way, T2 steps 3 and 4 by hand within its hold (T6), because
  `rotate-db-passwords.sh` only checks there. The bring-up and `ensure-env-secrets.sh` refuse
  xtrace before they read `.env`, as `db-roles.sh` asks of what sources it. The guard looks for
  every 8 characters of a value, not only the whole. The comments and phase 2 now say what the
  rotation relies on: Postgres keeps its password, and ClickHouse and MinIO take theirs when
  their containers are recreated. `docs/rls-guide.md`'s rows say the data phase sets both roles.
  Seven cases added: on the branch before these fixes all seven failed and the other 60 passed;
  after, 67 of 67. A die message that printed 10 characters of a value stayed green before and
  is red now.
- **Other guards, fixtures only.** `rotate-db-passwords` (the list moved, the example's values
  gone), `a-demo-on-a-real-address` (its OTA `.env` has the four), `a-stack-that-names-its-mode`
  (the helper copied, a `docker` stub in the Fill step), `the-stack-knew-and-did-not-say` (lifts
  `web_url_is_real`), `one-stack-one-env`, `idp-wiring` and `a-first-bring-up-of-live` (copy the
  helper).
- **What the next nightly gate does on the OTA stack.** The Fill step keeps the four: they are set
  and not published, so `ensure-env-secrets.sh` writes nothing and asks docker nothing. The
  bring-up's `load_env` passes: `WEB_URL` is real and the four are the owner's. The data phase
  finds both values hex, as the rotation made them. It sets `app_user` and `openmigrate` to the
  values they already hold since the rotation, sends `setup-auth.sql` its value by name, and asks
  both roles over `ownpace-managed_ownpace-network` and through PgBouncer, as `--check` did today.
  `trigger-db` is untouched.

**2026-10-04: T4 decided and built, and T4b added** (audit item 4, *settings that fail
safe*), on branch `claude/ownpace-public-readiness-y7orc6-a-stack-that-names-its-mode`, not
merged. The owner's answers: the OTA stack runs *"Development, said explicitly"*, and a live
deploy without `ALERT_ENABLED=true` is refused (*"Refuse to deploy"*, 0142 T0). §3 T4 quotes both
and names the rejected options; the first proposal, production on both, is kept there as history.

- **Every stack names its mode.** `managed.yml` takes `${NODE_ENV:?…}` with no default; the
  example keeps `production`, so a copied stack fails safe. The gate writes `development` into the
  OTA stack's `.env` when it gives no value (absent, blank, whitespace, a note alone), before its
  backfill from the example, and logs it. A value that is there is kept, with a warning when it
  is not `development`. The bring-up names the fix when Compose cannot render without it.
- **Live.** `deploy-live.sh` refuses a `.env` whose `NODE_ENV` is not `production` or whose
  `ALERT_ENABLED` is not exactly `true`, or with a line in a form its reader does not read and
  the bring-up does, before the fetch and any docker call, in `--dry-run` too, and asks the api
  container after the bring-up. `stand-up-live.sh` refuses the same `ALERT_ENABLED`, and its
  last steps ask for 0142 T0's test alert.
- **T4b: an issuer without an audience does not start.** No workplan owned it. The API refuses to
  start with `JWT_ISSUER` set and `JWT_AUDIENCE` empty, on every `NODE_ENV`, and the verifier
  never passes an empty audience (a 500 naming the setting, before the issuer is asked).
  `setup-zitadel.sh` writes both, so nothing changes on either stack.
- **Proved, guards first, each run on the unchanged code** (counts after the review round
  below).
  - `scripts/a-stack-that-names-its-mode.unit.test.ts` (new, 19 cases): 14 red before, 19 green
    after. It runs the gate's Fill step for real: absent, blank, whitespace, a note alone or `""`
    gives development, written and persisted; production or development already there, bare, with
    `export` or in double quotes, is kept and named, with a warning for production and none for
    development. With the write moved after the loop by hand, the absent and blank cases went red:
    the loop had written production. With the warning's `echo` replaced by `:`, the two production
    cases went red. It also runs `load_env` with a `docker` stub: on a `.env` without `NODE_ENV` it
    names both `env-upsert.sh` lines and this task, not `ensure-env-secrets.sh`.
  - `scripts/managed-env-contract.unit.test.ts` (8 cases): 2 red before (NODE_ENV required with
    the example's production; the gate's write before its loop), all green after.
  - `scripts/a-deploy-from-a-named-tag.unit.test.ts` (158 cases): 14 red before (eight `.env`
    refusals and three lines its reader does not read, each also in `--dry-run`; the api
    container's production on the happy path; two deploys that did not take on the container's
    answer), all green after.
  - `scripts/a-first-bring-up-of-live.unit.test.ts` (174 cases): 5 red before (four
    `ALERT_ENABLED` refusals; the fix and 0142 T0 named, on `--resume` too), all green after.
  - `apps/api`: 19 red before. `auth.unit.test.ts` (6 cases): a token minted for
    `some-other-service` was let through with `JWT_AUDIENCE` absent or empty, and given a 401 when
    blank, with `JWT_SECRET` beside the issuer or not; now a 500 before the issuer is asked (the
    stubbed discovery fetch is never called). `auth-verify.unit.test.ts` (13 cases):
    `assertManagedAudience`, with and without `JWT_SECRET`; its call, the first statement of
    `index.ts`'s start block; and the API itself, started with `node src/index.ts`, an issuer, a
    secret and no audience or database, on `NODE_ENV` development, production and unset: it stops
    on `JWT_AUDIENCE`, never on `DATABASE_URL`. All green after.
  - Fixtures only, green before and after: `one-rule-for-a-release-tag` (14), and
    `issuer-is-replaceable`, which now sets an audience.
- **Review round, same day** (each shown red by a mutation, then green):
  - `deploy-live.sh` read `NODE_ENV` and `ALERT_ENABLED` at the start of a line only. An indented
    `NODE_ENV=development` after a correct line passed, and the bring-up's `set -a; . .env` and
    Compose put it in force. It now refuses any key set in such a form, by line and key, as the
    stand-up does; `unread_keys` moved into `env-read.sh`. Its failure after the bring-up no
    longer blames a shell export, which the bring-up's `set -a` overrides.
  - The gate tested the line's shape, not its value: whitespace or a note counted as set, and an
    `export` line as absent, so development was appended after it. It reads the value now, and its
    loop leaves `NODE_ENV` alone.
  - Mutations the first build's tests let through: the boot call wrapped in a production check;
    an early return when `JWT_SECRET` is set; `getJWKS` asked before the door's refusal; the
    gate's warning dropped; the bring-up's advice dropped. Each now turns a test red.
- **For the owner, on each stack.**
  - **Live: before the next live deploy (or the stand-up), add `ALERT_ENABLED=true` to live's
    `.env`**, beside `NODE_ENV=production`. Once live stands, send 0142 T0's test alert and write
    its outcome in 0142's Status block. While alerts are on, a row red for three minutes during a
    bring-up mails you.
  - **OTA: read the gate's first run on a `main` carrying this.** Its Fill step logs either
    `wrote NODE_ENV=development` or `NODE_ENV is set in the OTA stack's .env, and kept:
    NODE_ENV=…`. `managed.env.example` has said `production` since 2026-07-19, and the bring-up
    copies it into a fresh `.env`, so the persisted file may say production already; what it says
    cannot be seen from here. If the run kept `production`, it also warns; then run
    `./deploy/compose/env-upsert.sh ~/.persistent/ownpace-managed/.env NODE_ENV=development`.
    A hand-run compose call in `~/ownpace-managed` needs the line too: a linked `.env` gets it
    from the gate's first run; a copy of its own needs it added by hand with `env-upsert.sh`
    (`docs/managed-bring-up.md`, *The OTA stack*).

**2026-09-29: review fixes to T6 step 4 and T7's backstop**, same branch, not merged;
0139's Status block (2026-09-29) says what each fixes and what proved it.

- **T6 (a): a tag without the scripts live is kept by is refused before anything moves.**
  `deploy-live.sh` now refuses a tag without `deploy-live.sh`, `exposure-check.sh`,
  `box-duties.sh`, `stack-kind.sh` or `copy-before-update.sh`, the list `stand-up-live.sh`
  checks, now named once in `release-tag.sh` (`release_tag_carries`), in the stand-up's words.
  Deploying an older tag (`v0.1.0-rc.1`, the only `v` tag in this clone, carries none of the
  five) would have left live without the daily duties' `copies` and the next deploy without a
  copy. A tag
  without `exposure-check.sh` used to get as far as the checks and not take (exit 3); it is now
  refused before the checkout (exit 1).
- **T6 step 4: what `take` refuses.** It refuses while the daily duties' timer is not active
  (`systemctl --user is-active ownpace-box-duties.timer`), and a kept copy the next daily run
  deletes, unless the tag is the release that copy holds (the rollback's own deploy). The
  Trigger.dev pin's comparison errs towards `--trigger` as it did; four guard cases now hold it
  there.
- **T6 step 4's rollback** starts with `copy-before-update.sh since`, which writes down what was
  erased, closed, reopened or deleted after the copy, and applies it again after the restore
  (the operator runbook, eleven steps).
- **T7: the backstop** deletes the copy once it is older than 6 days less an hour, and each
  other file there by its own age.

**2026-09-28: T6 step 4 and T7's drill, changed by 0139's copy before an update** (the
owner's answers rec-copies (a) and rec-drill (a)), on branch
`claude/ownpace-public-readiness-y7orc6-one-copy-before-each-update`, not merged. 0139's Status
block says how it was built and what proved it.

- **T6 step 4 is the script's.** `deploy-live.sh` takes the copy before the update right before
  its checkout, after every refusal (`copy-before-update.sh take <tag>`, with `--trigger` when
  the tag moves the Trigger.dev pin), and refuses the deploy when it cannot. The dump by hand,
  and 0134 T0 step 4's deletion by hand, go with it: the owner deletes the copy with
  `copy-before-update.sh delete` once the update is proven (the deploy logged as took, the hold
  that covered it lifted, a pass since completed), and T7's duties delete it after day 6
  whatever happens. The `trigger-version.sh backup before-<version>` copied out of
  `trigger-backups/` by hand is gone too: the copy holds that dump.
- **T7: the drill is off live.** It stays on the test stack, in the gate. `box-duties.sh`'s
  second duty is `copies` (`copy-before-update.sh expire`), still five duties, and on live
  `trigger-version.sh` refuses `drill`. `a-duty-the-gate-used-to-do` keeps the drill in its
  table of the gate's maintenance commands with no form for live, and fails when
  `box-duties.sh` names `trigger-version.sh`.
- **Open question 4's last sentence** no longer holds once this merges: nothing is deleted by
  hand.

**2026-09-27: T1 built on branch `claude/ownpace-public-readiness-y7orc6-a-stack-named-by-its-project`, not merged.**
Every name in `deploy/compose/managed.yml` now follows the compose project.

- **The names.** The 17 `container_name` values are derived, not dropped:
  `${COMPOSE_PROJECT_NAME}-db`, `-pgbouncer`, `-idp`, `-api`, `-web`, `-status`, `-mailpit`,
  `-nextcloud`, and `-trigger-db` to `-trigger-tls` for the nine Trigger.dev services. So the OTA
  stack's database is `ownpace-managed-db` and live's is `ownpace-live-db`. `name: ownpace-managed`
  stays as the default. `DOCKER_RUNNER_NETWORKS` is `${COMPOSE_PROJECT_NAME}_ownpace-network`.
- **One reader for the project.** `compose_project` in `deploy/compose/env-read.sh` takes it the
  way Compose does: `COMPOSE_PROJECT_NAME` from the environment, then from the `.env` beside
  `managed.yml`, then `name:`. It refuses a name Compose refuses. It also refuses when the shell's
  `COMPOSE_PROJECT_NAME` and the checkout's `.env` disagree, because Compose follows the shell, even
  an empty value, and would then act on the other stack. That refusal is not in §3; it closes the
  trap of `set -a; . deploy/compose/.env` in one checkout followed by a script in the other.
- **The 13 `ownpace-managed_` lines in six files** are built from the project: the runner network
  and a comment in `managed.yml`, `reset-trigger.sh`'s volume, `setup-managed-demo.sh`'s network
  default and two comments, two printed recipes and a comment in `setup-zitadel.sh`, two in
  `bootstrap-managed.sh`, two in `smoke-managed.sh`. A recipe is printed with the project filled in; a comment says
  `<project>`, which nothing fills in and nobody can mistake for a real name.
- **The scripts.** Printed recipes reach the database with
  `docker compose -f …/managed.yml exec -T postgres`, never `docker exec ownpace-db`
  (`bootstrap-managed.sh`, `setup-zitadel.sh`, `seed-managed.sh`, `seed-demo-dav-content.sh`).
  Scripts that `docker exec` a container take its name from the project (`smoke-managed.sh`,
  `zitadel-db-password.sh`, `trigger-version.sh`, `seed-demo-dav-content.sh`,
  `setup-managed-demo.sh`). `trigger-magic-link.sh` reads `docker compose logs trigger-api`. The
  persisted `.env` and the dump directory default to `~/.persistent/<project>` in
  `bootstrap-managed.sh`, `trigger-credentials.sh`, `trigger-version.sh`, `setup-zitadel.sh`'s hint,
  `e2e-managed.yml` (three steps) and `e2e-live-target.yml`. For the gate this is still
  `~/.persistent/ownpace-managed`, because its checkout sets no `COMPOSE_PROJECT_NAME`. T1b step 2's
  interim `MANAGED_ENV_PERSIST_DIR` is not needed once this is merged. `setup-zitadel.sh` labels a
  new mail relay with the project instead of `ownpace-managed`; it finds an existing one by host, so
  the OTA stack's is kept.
- **Docs.** `docs/managed-bring-up.md` has a new section, *Which stack a command reaches*: the
  naming table, the two ways a command reaches a stack, how to ask Compose for the project, and
  *one shell, one stack*. Its commands use `docker compose … exec|logs`, or `<project>`. *One box,
  one stack, one `.env`* is now *One stack, one `.env`*. The runbook's five `psql` recipes,
  `docs/dav-sync.md`'s one, `AGENTS.md` and `managed.env.example` (a comment on
  `COMPOSE_PROJECT_NAME`, deliberately with no empty key line) follow.
- **The guards, and that they failed first.** `scripts/two-stacks-on-one-box.unit.test.ts`, both
  halves. The first half reads `managed.yml`, every shell script under `deploy/compose/` and every
  workflow. The second renders `managed.yml` under `ownpace-managed` and `ownpace-live` with a port
  set each, runs `compose_project` in twelve situations, and runs `reset-trigger.sh` with a stub
  `docker` in each stack's checkout. On `main` it failed 14 of its 23 cases: the 17
  `container_name` values, the 13 `ownpace-managed_` lines, 33 more lines naming
  `ownpace-managed`, 41 uses of an old container name in 13 files, 13 lines with
  `~/.persistent/ownpace-managed`, 17 shared container names, the shared runner network,
  live's task runs on the OTA stack's network, the missing reader, and `reset-trigger.sh` removing
  `ownpace-managed_trigger_db_data` from live's checkout. `scripts/idp-wiring.unit.test.ts` now
  expects `${COMPOSE_PROJECT}_zitadel_machinekey` and the reader's assignment in
  `bootstrap-managed.sh`, and failed first on the literal. `scripts/pasteable-hints.unit.test.ts`
  now checks every volume a script runs or prints, `${COMPOSE_PROJECT}_<volume>` in code and
  `<project>_<volume>` in a comment, and that `COMPOSE_PROJECT` comes from the reader; it failed
  first on 2 cases. Thirteen mutations each turned a guard red: a fixed `container_name`, the runner
  literal, a fixed host port, `reset-trigger.sh`'s literal volume, the reader treating an empty
  shell value as unset, the reader following a disagreeing shell, `trigger-version.sh`'s fixed
  container, a workflow naming `ownpace-live`, `bootstrap-managed.sh`'s literal recipe and a
  project not from the reader (idp-wiring), and a literal prefix, a project not from the reader and
  a variable in a comment (pasteable-hints). `a-jit-that-compiled-a-crash` and
  `seed-demo-dav-content` pinned the old names and were moved to the new ones.
- **Checked with Compose itself** (5.1.1, here, not on the machine), with a throwaway `.env` that
  fills every required key with a placeholder:
  `docker compose -p ownpace-live -f deploy/compose/managed.yml --env-file <that file> config`
  names the 17 containers `ownpace-live-*`, the runner network `ownpace-live_ownpace-network`, the
  networks `ownpace-live_ownpace-network` and `ownpace-live_status-probe`, and every volume
  `ownpace-live_…`. Under `-p ownpace-managed` it shares none of the 17 names. Without `-p` it gives
  `ownpace-managed-db` and `ownpace-managed_ownpace-network`. A `COMPOSE_PROJECT_NAME=ownpace-live`
  line in the `.env` beside a copy of the file gives the same as `-p`, and `compose_project` agrees.
- **Departures from §3.** The names are derived rather than dropped, so a script can build one
  without asking Docker. `reset-trigger.sh` takes the volume's name from the shared reader rather
  than from `docker compose config`; the guard runs it in both stacks' shoes. The guard renders the
  YAML itself (the unit tier has no Compose); the render with Compose is the check above. The
  reader's refusal of a disagreeing shell is new.
- **PR #1210 (0149 T3), open in another session,** also edits `smoke-managed.sh`, at other lines
  (around 1455 and 2136 to 2230). The edits here are six small hunks: five near the top, at the
  token reader and at the Nextcloud cron line, and the runner-log watcher's one line at 826 (the
  review fixes below). So the two merge cleanly in either order.
- **On the machine, when this merges.** The next nightly gate run, or
  `./deploy/compose/bootstrap-managed.sh --from data --with-demo` from `~/ownpace-managed`,
  recreates the OTA stack's containers under the new names (`ownpace-managed-db`,
  `ownpace-managed-trigger-api`, …). Compose finds the old containers by their labels and replaces
  them. The volumes and networks keep their names, because the project does not change, so no data
  moves. The demo Stalwart (`ownpace-stalwart`, started outside Compose) keeps its name and its
  network.
- **Open, and whose.** The owner's, as T0 says: step 1, check with `docker ps` that the OTA
  containers carry `ownpace-managed-*` names after the first run, and
  `docker volume ls --filter name=ownpace-managed_` that the volumes are the same ones; and step 5,
  run the D9 network checks on the machine, including that
  `docker compose -f deploy/compose/managed.yml config | grep DOCKER_RUNNER_NETWORKS` renders the
  project there (the machine's Compose version is not visible from here; one that does not supply
  `COMPOSE_PROJECT_NAME` fails on the container names rather than running with wrong ones). Also
  the owner's: any habit, note or job on the machine outside this repository that names an old
  container (`docker exec ownpace-db …`) changes to `docker compose … exec postgres …` or to
  `ownpace-managed-db`. T1b to T1g, T2 and T3 can start.


**2026-09-27, T1 after 0143 T9 (a) merged (#1235):** `rehearse-capacity.sh` arrived on `main` with
a `compose_project()` of its own, which shadowed the one reader once `env-read.sh` carries it. It
now takes the project from `compose_project "${SCRIPT_DIR}"`, like every other compose script, and
keeps its own check that Compose reports the same project (`compose_reports_project`). The two
guards that found it, `two-stacks-on-one-box` and `pasteable-hints`, and the rehearsal's own guard
pass. Left open: `--sample` counts `runner-*` containers from `docker stats`, which lists every
container on the daemon, so with live running beside the OTA stack its task-container figures
would include live's. A filter on the stack's runner network belongs with the sitting (0143 T9).

**2026-09-27, later: the review's fixes, on the same branch, not merged.** A review of the T1 build
found two ways a script could still reach the other stack, and three sentences that said more than
the code did.

- **The smoke's runner-log watcher listed every `runner-*` container on the daemon.** Trigger.dev
  names task-run containers `runner-…`, with no project in the name. Beside live, the OTA gate's
  smoke would have copied the first 4000 bytes of each of live's task-run logs into its job log
  and its uploaded evidence, and runner debug output prints the whole task environment (§4). A live runner would also have
  satisfied the smoke's "a runner container appeared" assertion for the OTA stack. The watcher now
  asks `docker ps --filter "network=${COMPOSE_PROJECT}_ownpace-network"`: the network the stack's
  own `DOCKER_RUNNER_NETWORKS` starts its task runs on. This had to land before live's first task
  run (T1c); it lands with T1.
- **Four scripts reached a stack through Compose without asking the reader first.** `operator.sh`,
  `seed-managed.sh` and `trigger-magic-link.sh` never asked it, and `trigger-credentials.sh` asked
  only inside `--write`, after it had read the other stack's `proj_` ref and `tr_prod_` key and
  written them into this checkout's `.env`: reproduced here with a stub, and that `.env` is the
  copy the gate restores. The OTA stack's `.env` names no project, so sourcing it with `set -a`
  does not override a name the shell exported. Each now calls `compose_project` before its first
  Compose command, and before it sources `.env`. `deploy-tasks.sh`, `set-task-env.sh` and
  `ensure-env-secrets.sh` only print Compose commands and need nothing.
- **Docs.** `docs/managed-bring-up.md` and `managed.env.example` now say that every script here that
  runs Compose refuses a disagreeing shell, and a `docker compose` typed by hand does not. The
  runbook's Prerequisites say that every command in it acts on the stack whose checkout it runs
  from, and name the two checkouts. `scripts/one-stack-one-env.unit.test.ts`'s header no longer
  says the container names are fixed. The T1 row now starts with its 🔨 marker, so the index counts
  it.
- **The guards, and that they failed first.** `scripts/two-stacks-on-one-box.unit.test.ts` grew
  from 23 cases to 39. New in the first half: every `docker ps` in a compose script or workflow
  filters by a name built from the project; every compose script that runs Compose calls the
  reader on an earlier line (a small reader of shell text tells a command from a printed recipe,
  and a case checks it reaches the end of every script); and nothing writes out a name that starts
  with live's project (`ownpace-live-…`, `ownpace-live_…`). New in the second half: the smoke's
  watcher, rendered for each stack, is that stack's runner network. New at the end: `operator.sh`,
  `seed-managed.sh`, `trigger-magic-link.sh`, `trigger-credentials.sh --write` and
  `reset-trigger.sh --yes` run in the OTA stack's checkout from a shell that exports live's name,
  with a `docker` stub that answers as live would. Each must refuse before its first `docker` call
  and leave `.env` unchanged; the same runs without that name must reach the stub. On the branch's
  first commit 8 of the 16 new cases failed: the `docker ps` rule, the reader rule, the watcher for
  both stacks, and the refusal of the first four scripts. The live-prefix case passed, as it should
  have. Nine mutations each turned it red: the watcher filtering by status, the watcher on the
  status-probe network, a script writing out `ownpace-live_ownpace-network`, the reader call
  dropped from `trigger-magic-link.sh` and from `operator.sh`, `trigger-credentials.sh`'s reader
  moved back inside `--write`, a workflow running `docker ps -a`, `deploy-tasks.sh` running Compose
  without the reader, and an unclosed heredoc in `setup-zitadel.sh`. The two tests that run
  `operator.sh` and `seed-managed.sh` in a bare directory now copy the reader and `managed.yml`
  beside them.
- **Still open, and whose.** Unchanged from the entry above: the owner's T0 steps 1 and 5 on the
  machine after the first nightly run.

**2026-09-27: T3 (a), with T1f, built on branch `claude/ownpace-public-readiness-y7orc6-ports-published-on-purpose`, not merged.**
It is stacked on T1's branch and carries T1's commit, so T1 merges first. Every port both stacks
and the site publish now answers on `127.0.0.1`, and anything more is a setting.

> **MERGE PRECONDITION, the owner's, in two parts.** Each bind is the front's address, the IPv4
> address of this machine that the ingress in front of the names connects to, or its mesh address
> for a page opened from a laptop. A bind takes an IP address, never a name.
>
> 1. **The OTA stack, before the merge.** The nightly gate deploys `main` to the OTA stack by
>    itself, so this change reaches that stack on the first run after the merge. In its `.env`
>    (`~/.persistent/ownpace-managed/.env`, which the gate restores and the operator's checkout
>    links to), set `WEB_BIND` and `ZITADEL_BIND`; `STATUS_BIND` too, because the OTA status page
>    is opened over the mesh (0142 records it as reachable only there), and it is needed wherever a
>    status name is routed as well; and `TRIGGER_TLS_BIND`, the machine's mesh IP address that
>    `TRIGGER_TLS_HOST` names, if the Trigger.dev dashboard is opened from a laptop over the mesh.
>    Without them, `app.ota.ownpace.eu` and `id.ota.ownpace.eu` stop answering at that first run,
>    the API cannot reach its issuer (it asks the provider by its public name), and the status
>    page goes dark on the mesh with its lamps red. A name or `0.0.0.0` in any `*_BIND` stops
>    the bring-up in `load_env`, naming the key.
> 2. **The site, before it is next recreated.** No workflow and no script runs `www.yml`, so the
>    gate never touches the site: `ownpace-www` keeps its old publish, on every interface, and
>    `www.ota.ownpace.eu` keeps answering, until somebody recreates it. Set `WWW_BIND` in the
>    `.env` the site is brought up with (`deploy/compose/.env` in that checkout, because Compose
>    reads the `.env` beside `www.yml`), then, from that checkout updated to the merge, run
>    `docker compose -f deploy/compose/www.yml up -d`. T0 step 1 has the check. Until that run,
>    the site's exposure this change closes stays open.
>
> The running `managed.yml` and `www.yml` read none of these keys, so setting them now changes
> nothing until the change arrives. Live sets its own at T1b step 3, before its first bring-up.
> The address is written only in those `.env` files, never here: the address guard keeps mesh
> addresses out of the repository. The examples in this change are the placeholder
> `100.64.0.1`, the dashboard section's existing `10.0.0.5`, and documentation addresses
> (`192.0.2.x`, `203.0.113.x`) in the renders and the guard. `docs/managed-bring-up.md` (*Which
> address a port answers on*, and a note at the top of *Updating a running deployment*) and the
> runbook's *Upgrade* say the same.

- **The shape.** Each of the eight ports has two entries: `127.0.0.1:${<NAME>_PORT:-n}:target`,
  fixed, and `${<NAME>_BIND:-127.0.0.1}:${<NAME>_PORT:-n}:target`. `managed.yml` has
  `POSTGRES_BIND`, `API_BIND`, `TRIGGER_BIND`, `TRIGGER_TLS_BIND`, `ZITADEL_BIND`, `WEB_BIND` and
  `STATUS_BIND`; `www.yml` has `WWW_BIND`. Empty, the bind renders the same as the fixed entry and
  Compose keeps one: compose-go's `EnforceUnicity` drops a port entry that repeats another's
  address, port, target and protocol (in compose-go since v2.0.0). Set, it adds that address and
  loopback stays. `managed.env.example` lists the eight keys bare, with the rule, which ones a
  routed name needs, and `100.64.0.1` as the shape. The registry stays on its literal loopback;
  Mailpit and Nextcloud keep their single bind, which their callers follow.
- **The demo's Stalwart.** `deploy/selfhost/setup-stalwart.sh` publishes both ports on
  `STALWART_BIND`, `127.0.0.1` by default, and asks that address itself: `stalwart-cli`'s default
  URL and the printed addresses follow the bind, and so does `setup-managed-demo.sh`'s seeder.
  Everything in CI already reached it on loopback from the host or by name on the network.
  `e2e.yml`'s header said the appliance reached it through `host.docker.internal`; its mapping
  step points the mail source and target at the name `stalwart`, and the header now says so.
- **The guard, and that it failed first.** `scripts/a-port-published-on-purpose.unit.test.ts`, 13
  cases. On the unchanged code (T1's branch) 7 failed: the rule named exactly the eight entries
  (`postgres`, `trigger-api`, `trigger-tls`, `zitadel`, `api`, `web`, `gatus` in `managed.yml`,
  `www` in `www.yml`, each "no host address, so Docker publishes it on every interface"), the
  eight named binds were missing from both files and seven of them from the example, and `setup-stalwart.sh`
  had no `STALWART_BIND`, a fixed `CLI_URL` and a seeder fixed on `127.0.0.1`. Ten mutations
  each turned a guard red: the web app without its loopback entry, `API_BIND` with `-` for `:-`,
  the site back on every interface, a bare `-p` for IMAPS, `CLI_URL` fixed on loopback, the demo
  seeder fixed on loopback, `TRIGGER_TLS_BIND` gone from the example, the status page's publish
  on `WEB_BIND`, `POSTGRES_BIND` defaulting to `0.0.0.0`, and (in `identity-in-the-gate`) one
  port on two addresses counted as a clash.
- **A guard that had to follow.** `scripts/identity-in-the-gate.unit.test.ts` read only a bare
  `${X_PORT:-n}:…` publish. With an address in front it found none, and its own vacuity case
  failed with 4 of 65 red. Its parser now takes `127.0.0.1:` or a bind in front, and a port on two
  addresses counts as one port, not a clash.
- **Checked with Compose itself** (5.1.1, here), with a throwaway `.env` that fills every required
  key with a placeholder. Defaults: every service renders one publish, on `127.0.0.1`. Under
  `-p ownpace-live` with `WEB_BIND`, `ZITADEL_BIND` and `STATUS_BIND` set to `192.0.2.10` and
  `TRIGGER_TLS_BIND` to `192.0.2.20`: those four render two publishes, loopback and the set
  address, and the rest one. `www.yml` renders one publish, and two with `WWW_BIND` set.
- **Departures from §3.** Every port keeps a fixed loopback entry, not only the routed ones, and a
  bind adds an address rather than replacing loopback. §3 gave the non-routed ports the single-bind
  shape Mailpit has. But the smoke asks the dashboard on `127.0.0.1`, the deploy CLI the Trigger.dev
  API on localhost, the seed and `operator.sh` Postgres on localhost, so a bind that replaced
  loopback would break them, the failure `a-publish-that-moved-and-a-caller-that-did-not` records.
  The routed ports' second publish is the port's own `*_BIND`, one key per port, rather than a
  separate front variable, so the owner sets it only where a name is routed. `setup-stalwart.sh`'s
  callers follow its bind, which §3 did not ask for, for the same reason.
- **§1, as of this change.** The eight ports §1 lists as published on every interface, and the demo
  Stalwart's two, are on loopback unless a bind says otherwise. The appliance nightly's Stalwart
  is on loopback too, so the exposure check's note about that run (T3) now concerns its dev
  Nextcloud only.
- **Open, and whose.** The owner's: the merge precondition above; then, after the first gate run,
  `docker ps --format '{{.Names}} {{.Ports}}'` on the machine shows each OTA container on
  `127.0.0.1` and, for the routed ones, the front's address, and `app.ota.ownpace.eu` and
  `id.ota.ownpace.eu` answer (T0 step 1). Separately, the site's recreate from an updated
  checkout, after which `ownpace-www` shows `127.0.0.1` and the front's address and
  `www.ota.ownpace.eu` answers (T0 step 1). Once, after the first reboot with a bind on a mesh
  address in place, the same `docker ps` shows those containers up (T0 step 5; *Which address a
  port answers on* has why and the remedy). The machine's Compose version is not visible from
  here; one without the dedup would pass Docker the loopback entry twice, and `docker compose -f
  deploy/compose/managed.yml config` on the machine shows whether it does. T3 (b) to (d), the
  exposure check, the outside probe and the path written down, are 0131 §6 R7 step 8.

**2026-09-27, later: the review's fixes to T3 (a), on the same branch, not merged.** A review of
the build found a precondition that promised what the gate does not do, three owner steps that
were missing, a new way for a routed container not to start, and three guards that let a
regression through. The entry above is corrected in place; this says what changed.

- **The precondition, in two parts.** No workflow or script runs `www.yml`, and the site is its
  own project, so the gate neither recreates nor removes it. After the merge `ownpace-www` keeps
  its all-interfaces publish, and `www.ota.ownpace.eu` keeps answering whatever `WWW_BIND` says,
  until somebody runs `docker compose -f deploy/compose/www.yml up -d` from an updated checkout.
  So part 1 is the OTA stack's binds before the merge, and part 2 is `WWW_BIND` and that recreate,
  with T0 step 1's check. `STATUS_BIND` is no longer "if a status name is routed": 0142 records the
  OTA status page as reached over the mesh, so it is part 1. `TRIGGER_TLS_BIND` is the IP address
  `TRIGGER_TLS_HOST` names, not "the same address": a host may be a name, and a name in any bind
  fails every compose command against the file (`invalid IP address`, checked with Compose 5.1.1).
- **Live's binds.** The Status said live sets its own at T1b, and no step said so. T1b step 3 now
  asks for `WEB_BIND`, `ZITADEL_BIND` and `STATUS_BIND` (and `TRIGGER_TLS_BIND` only for a
  dashboard opened over the mesh); T1e and T0 step 4 point to it, and T0 step 5 checks live's
  publishes with `docker ps`.
- **A bind on a mesh address ties the container's start to that address.** Docker binds the
  address when it starts the container. After a reboot where Docker starts before the mesh client
  has its address, `web`, `zitadel`, `gatus`, `trigger-tls` and `www` fail with `cannot assign
  requested address`, their loopback publish with them, and a start that failed while the daemon
  restored containers is not retried. An all-interfaces publish never had that dependency.
  `docs/managed-bring-up.md`, *Which address a port answers on*, the `managed.yml` and `www.yml`
  headers and `managed.env.example` say so and name the remedy, `net.ipv4.ip_nonlocal_bind=1` in
  `/etc/sysctl.d/`, or a `docker.service` drop-in ordered after the mesh client that waits for the
  address. T0 step 5 has a check after the first reboot. Not tried on the machine; the owner's.
- **The bring-up refuses a bind that is not an address.** `refuse_a_bind_that_is_not_an_address`
  in `bootstrap-managed.sh`'s `load_env`, before `config -q`, so the gate's `--from data` run
  reaches it too. It reads every `*_BIND` key in the file, `MAILPIT_BIND`, `NEXTCLOUD_BIND` and
  `STALWART_BIND` included, the line in force, and refuses `0.0.0.0`, `::`, anything that is not
  one IPv4 address (a name, three octets, a leading zero, an octet over 255), and `KEY=   # note`,
  which Compose reads as the address. It names the key and never repeats a value that is not an
  address, since the gate's log is public. `0.0.0.0` beside the fixed loopback publish does not
  widen anything: the container cannot bind at all, with Docker's words. The site's `WWW_BIND` is
  read by `www.yml` directly, so only the docs cover it there.
- **The dashboard hint.** `phase_env`'s advice for a laptop, and the decisions a new `.env` asks
  for, name `TRIGGER_TLS_BIND`. `note_dashboard_on_this_machine_only`, also in `load_env`, notes a
  `TRIGGER_TLS_HOST` that is not `localhost` or `127.0.0.1` with an empty bind, without printing
  the host. A note, not a refusal: an SSH tunnel is a way to work.
- **The gate's own seed step** still asks the demo Stalwart on `127.0.0.1` and does not read the
  `.env`. Rather than a second reader, its comment in `e2e-managed.yml` and `setup-managed-demo.sh`'s
  `STALWART_BIND` note say so, and that the OTA `.env` leaves `STALWART_BIND` unset.
- **The guards.** `a-port-published-on-purpose` has 33 cases, up from 13 (34 after the second
  review, below). The example must list `WWW_BIND` too. The demo Stalwart's publishes are read
  inside `docker run` commands only, so a `mkdir -p` is not one: `-p` with its value apart, after
  `=` or attached, alone or after boolean short flags (`-dp V`), and `--publish` apart or after
  `=`, each quoted or not. `-P`, `--publish-all` and a literal host network are refused outright. `CLI_URL`'s host and the seeder's `SEED_IMAP_HOST` must each be a variable taken from the
  bind, which a literal `localhost` or no assignment fails. The refusal and the note have 19
  cases, most of them running the function for real against a `.env` the test writes, and the
  publish reader one of its own. `identity-in-the-gate`'s clash check now reads the
  file with YAML and keys each host port by service: one port on two addresses of one service is
  one port, and the same port under a second service is a clash, with a vacuity case (66 cases).
- **That they failed first.** Against the branch's own `bootstrap-managed.sh` and example, 19 of
  the 33 failed: every refusal and note case. Four mutations passed the old guards and turned the
  new ones red: `WWW_BIND=` removed from the example, `SEED_IMAP_HOST=localhost` in the demo, an
  unquoted `-p ${JMAP_PORT}:8081` added to the demo Stalwart's `docker run`, and the web app's
  loopback publish copied into `gatus` (the old `identity-in-the-gate` 65 of 65 green, the new
  one red).
- **Docs.** In `docs/managed-bring-up.md` the section is `###` and follows the dashboard
  paragraph, which it used to swallow, and the bring-up's phase 2 names the binds.
  *Updating a running deployment* and the runbook's *Upgrade* and TLS-front notes follow the
  two-part precondition and the IP rule. `docs/windows-appliance-runbook.md` cites 0132 T3 once.
- **Still open, and whose.** The owner's: the precondition's two parts, T0 step 1's two checks,
  and the check after the first reboot. The rest is as the entry above says.

**2026-09-27, later still: a second review of those fixes, on the same branch, not merged.** It
found the Stalwart publish reader claiming more forms than it read, and the branch no longer
merging cleanly with `main`.

- **The reader.** It needed `=` or a space after `-p`, so the attached `-p${IMAPS_PORT}:993`,
  which Docker takes, passed; and `-P` (`--publish-all`) publishes every port the image exposes
  on every interface with no value to read at all. The reader now takes the attached form, a `-p`
  after boolean short flags in one cluster (`-dp V`, `-itpV`) and single quotes, and the Stalwart
  case refuses any `docker run` carrying `-P` alone or in a cluster, `--publish-all`, or a literal
  `--network host` / `--net=host`. The vacuity cases cover each form, and the refusal leaves
  `-ePATH=…`, `--network "$NETWORK"` and `--network-alias host` alone. The comments name the forms
  read rather than *every form*. **Failed first:** the new vacuity cases failed against the old
  reader, and four mutations of `setup-stalwart.sh` (an added `-p${IMAPS_PORT}:994`, an added `-P`,
  an added `-dp ${JMAP_PORT}:8081`, `--network host` in place of `$NETWORK`) passed the old guard
  (33 of 33) and turn the new one red. 34 cases.
- **Before the merge.** `main` has moved past this branch's base, and `docs/LESSONS.md` and
  `docs/workplans/README.md`, which both regenerate, conflict. Once T1's branch has merged, `main`
  is merged into this branch (not rebased), both files are regenerated with
  `node scripts/lessons.mjs --write` and `node scripts/workplan-index.mjs --write`, and the unit
  tests are run again after `pnpm install --frozen-lockfile`. A trial merge in a scratch tree
  cleared both conflicts that way, and nothing else conflicted.

**2026-09-27: T6 (b) built, the hold covers every enqueue (0131 §6 R7 step 4).** On branch
`claude/ownpace-public-readiness-y7orc6-a-hold-that-holds-every-door`, not merged. One function,
`enqueueUnlessHeld` in `apps/api/src/enqueue-unless-held.ts`, reads the open hold. While one is
open it answers 409 `platform_held`, with the operator's sentence word for word in `message` and
`reason`, and the hold's start in `since`. Otherwise it hands back the enqueue, which holds the
only `tasks.trigger(` in `apps/api/src`. The eight doors go through it: `/sync`, `/cutover`,
`/discover` and `/start` in `routes/migrations/index.ts`, and `/verify/start`, the two applies and
`/confirm` in `operating-routes.ts`. Each door asks after its own refusals, which still stand once
the hold is lifted. The four that write before they enqueue (*Start*'s activation, the
verification's row, each apply's receipt and its audit row) ask before the first write, so a held
press changes nothing. A press the route itself joins to work already under way enqueues nothing
and is not asked: a second *Start* on an active migration, a running verification, an apply whose
receipt is still queued, a running confirmation. Discovery's join is Trigger.dev's idempotency
key, decided inside the enqueue, so while a hold is open a discovery press is refused even when it
would only have joined a count begun in the last 15 minutes. A hold that cannot be read answers
500, never "no hold" (hard rule 9). When the operator typed no sentence, the door says an English
default, as this API's other refusals are in English (since 2026-12-23 in Dutch too, 0182's
Status); the banner keeps its own default in the reader's language. The OpenAPI spec documents the
409 at all eight doors.

*The guard*, `apps/api/src/a-hold-that-holds-every-door.unit.test.ts`, 38 cases since the review
fixes below (30 at first). The sweep: the one enqueue call is in the function; no other file
reaches `getTriggerClient().tasks` or `.batch`, or imports the SDK; the function reads the hold
before it hands back the enqueue; the doors that call it are counted, four in each router, against
the table of doors. The doors, over PGlite with both
migration chains: with a Dutch sentence open, each of the eight answers 409 with that sentence,
enqueues nothing, and the four that write wrote nothing; a hold with no sentence answers the
default; a hold that cannot be read answers 500 and enqueues nothing; with no hold, each press
enqueues its task once. The spec: each door's 409 names `PlatformHeld` (and, since the review
fixes, the body each held door sends is valid against it). On `origin/main`, 14 of the
first 22 cases failed: the four sweep cases, the eight held doors, the default and the unreadable
hold. The eight presses with no hold passed, which shows the harness reaches every door. The eight
spec cases, added after, fail against `origin/main`'s spec. Mutations, each red: the confirmation
door calling `tasks.trigger(` itself (4 cases), the function never reading the hold (11), *Start*
asking after it has activated (1), the verification asking after it opened its row (1), an
unreadable hold taken for none (1), the operator's sentence replaced by the default (8), one door's
409 taken out of the spec (1).

Also in the change: four unit tests that press these doors over PGlite now apply the managed chain
too, because the hold is a managed table. Two source-reading guards follow the call's new name
(`the-press-that-answered-202-to-a-closed-ledger.unit.test.ts`,
`scripts/a-verify-that-measured-a-race.unit.test.ts`). The bring-up's *Draining first* says what
the hold now refuses. 0131 §1 and its option (a), 0139's containment step, 0142 §1 and its
incident step 3, and 0143's line on the enqueue sites said a pass started by hand is not held, and
now say it is refused.

*Departures from §3.* Two additions to *"the eight enqueue sites answer 409 with the hold's
sentence"*: a door's own refusals come first, and a door that writes asks before it writes. The
spec is held by the guard too.

*Open, and whose.*
- The appliance has its own enqueue path: `InProcessScheduler` (`schedule`, `runOnce`) in
  `apps/selfhost/src/index.ts`. It has no Trigger.dev, no operator and no `platform_pause`: the
  managed chain is not applied there, and `no-managed-leakage.unit.test.ts` forbids
  `@openmig/managed`. This plan says nothing about the appliance, and there is nothing to hold.
- Scheduled tasks other than the tick do not read the hold: `managed-group-discovery` (06:30
  UTC), `managed-drift-detect` (07:00), `managed-digest` (08:00), `managed-retention` (03:17) and
  `managed-purge-closed` (hourly at :23), by their crons, which name no time zone. A deploy in those minutes drains around them. Whether
  they should is T6's procedure to decide (this plan).
- A cutover that was already running when the hold began still enqueues its final pass
  (`triggerAndWait` in `run-cutover.ts`). That is work in flight, which a drain lets finish.
- The web. Every screen that presses a door shows the 409's sentence, the wizard's *Start*
  included since the review fixes below. The count the wizard's confirm screen starts by itself
  (`ConfirmMigration.tsx`) ignores a refused `discover` and says nothing; the banner above every
  screen carries the sentence. The banner's own line under it (`pause.hold.why`) says new copying
  starts again by itself, which is true of scheduled passes and not of a refused press, and the
  support screen's hint does not tell the operator that the sentence also answers the buttons.
  For whoever next works on those screens; no plan names them yet.

**2026-09-27, later: review fixes to T6 (b), on the same branch.** Five findings, all taken.
- *The spec.* `/start` and `/sync` documented the 409 as `oneOf: [Error, PlatformHeld]`. `Error`
  pins no value of `error`, so a held body matched both branches, and `oneOf`, which wants exactly
  one, refused the answer the door gives. Both are `anyOf` now. The guard's spec cases pressed
  nothing and only looked for the word `PlatformHeld`; each now presses its door with a hold open
  and checks the body against the door's 409, with a small checker of the spec's own words (`ajv`
  is not a dependency of `apps/api`) and two cases proving the checker keeps `oneOf` to one branch.
  Before the fix, 2 of the 8 failed, `/sync` and `/start`. Mutations, each red: `PlatformHeld`'s
  `error` pinned to another value (6 doors and both checker cases), the checker's `oneOf` taking any
  branch (1).
- *The joins.* The rule "a press that only joins work already under way is not asked" was untrue
  for discovery, whose join is Trigger.dev's, inside the enqueue. The module comment and the entry
  above now name the doors whose join the route decides, and say discovery is refused. Six new
  cases hold it: with a hold open, the five presses the route joins (a second *Start*, a running
  verification, a queued receipt for each apply, a running confirmation) answer 200 as before and
  enqueue nothing, and discovery answers 409. They passed on the branch as it was, since only the prose was wrong.
  Mutation, red: *Start* asking the hold on a migration already active (1).
- *The wizard's Start.* It showed axios's *Request failed with status code 409*. It now shows the
  body through `serverMessage`, as the other screens do, which also gives `awaiting_grant` and
  `grant_withdrawn` their sentences there. Guard: a new case in `ConfirmMigration.unit.test.tsx`,
  red before the fix (it read *Could not start it: Request failed with status code 409*).
- *What the operator writes.* The operator's sentence replaces the door's default, which said that
  nothing was started and to try again. A refused press is not remembered: a *Start* refused before
  activation leaves the migration unstarted, and a refused verification, confirmation or apply is
  never queued. So T6 step 2 and the bring-up's *Draining first* now ask for a sentence that says
  nothing starts until the hold is lifted and to press again after, with a Dutch example, and the
  bring-up no longer says nothing is owed a retry.
- *0142 §1* still said a pass started by hand is not held. It keeps that as history and adds that
  it is refused since T6 (b).


**2026-09-27, evening: the task deploy after T3 (a), repaired (M's session, at the owner's ask), on
branch `claude/mailbox-sync-errors-c2xsw2-a-build-that-reached-for-the-lan`, not merged.** E2E
(managed) #201, dispatched on a branch carrying #1236, stopped in the task image's build: the
indexer said *"Failed to fetch environment variables: Connection error"*.

- **Why.** The deploy CLI hands its image build the API origin the server advertises. Trigger.dev's
  CLI 4.5.16 rewrites an origin naming `localhost` to `host.docker.internal` and maps that name to
  the machine's first non-loopback IPv4 address (`normalizeApiUrlForBuild`, `getAddHost`). The
  API port answered there while it was published on every interface. Since T3 (a) it answers on
  loopback only, as the guide says it should.
- **The fix, which publishes nothing more.**
  - `managed.yml` advertises `http://127.0.0.1:<TRIGGER_PORT>`, which the CLI leaves alone. It is
    no longer read from `TRIGGER_API_ORIGIN`, so an existing `.env` naming `localhost` cannot put
    the failure back, and no `.env` needs editing.
  - `deploy-tasks.sh` builds with `--network host`, the CLI's own option for the network of a
    local build's RUN steps (hidden from its help in 4.5.16): the build shares the machine's
    network, where 127.0.0.1 is the API. The CLI recreates its `trigger` builder on the host
    network the first time.
  - `TRIGGER_BIND` stays empty. Setting it to the address the CLI picks would have worked, and
    would have put the API on the machine's LAN.
- **Guard:** `scripts/a-build-that-reached-for-the-lan.unit.test.ts`. It fails on `main`.
- **Docs:** the guide's origin paragraph and a failure-table row, the operator runbook's origin
  rule, and the env example.
- **Still to prove on the machine:** a task deploy with the builder on the host network. A run of
  E2E (managed) on this branch does it before the merge.

**2026-09-27, night: no address in the gate's log (T3's binds), on branch
`claude/ownpace-public-readiness-y7orc6-no-address-in-the-log`, not merged.** A read-only sweep,
each finding checked against a public run, found sixteen places where the gate's public log or its
evidence artifact carries this machine's mesh address, and one where the live-target lane would
print the `LIVE_*` credentials. T3's binds put the address in more publishes; the sweep found it
printed long before them too (E2E (managed) #77, #198, #199, #201). None of it is a secret, so
GitHub hid none of it.

- **Every run, fixed where it is printed.**
  - `e2e-managed.yml`'s last step ran `docker compose ps`, whose PORTS column names every bind. It
    prints name, image, service, age and status now (no PORTS, and no COMMAND, which carries
    zitadel's `--masterkey`); `e2e.yml`'s one `ps` too.
  - `deploy-tasks.sh`: the CLI printed its "View deployment" and "Test tasks" links on the
    dashboard's origin and appended both to `$GITHUB_ENV`, which the runner prints in the header of
    every later step (nine more copies a run). It now runs with `GITHUB_ENV` and `GITHUB_OUTPUT`
    unset, `TRIGGER_DEPLOYMENT_LINK_OUTPUT_DISABLED=1` and `--plain`, checked against 4.5.16's
    `commands/deploy.js`; `--network host` stays.
  - `bootstrap-managed.sh`'s `dashboard:` note and the account phase's "Open" line print an origin
    only when its host is loopback, and otherwise name its key (`shown_origin`).
    `setup-nextcloud-users.sh`'s "External DAV ready at" and its `000` note do the same.
- **On a failure.** `load_env`'s refusal of an unquoted value names the line and the key, never
  the value (#163's line held the address). `explain_failure` filters the container logs and the
  healthcheck's output before printing them, and `setup-zitadel.sh` its two 40-line log tails. The
  smoke filters its own stream before `tee`, so its job log and its evidence file are clean at the
  source, and waits for that filter before it returns, so its verdict is not printed after the
  caller's next line. `redact-evidence.sh` has a second pass for the artifact, which stands down to
  the range if the `.env`'s values make a program sed refuses, so the shape pass still runs. Its
  first pass now reads each value as `env-read.sh` does (a single-quoted secret, or one with a
  comment after it, was searched for as written and never found) and escapes every regex
  character. The filter is `deploy/compose/own-addresses.sh`: each `*_BIND`,
  `TRIGGER_TLS_HOST`, the hosts of `TRIGGER_APP_ORIGIN` and `TRIGGER_LOGIN_ORIGIN` and each entry of
  `NEXTCLOUD_TRUSTED_DOMAINS` becomes the key that holds it (`<MAILPIT_BIND>`), and any address in
  `100.64.0.0/10` becomes `<mesh-ip>`, which also covers another peer's address in an access log.
  Loopback, every interface, empty values and compose service names are left alone. A
  double-quoted value, the form `managed.env.example` gives `NEXTCLOUD_TRUSTED_DOMAINS`, is read
  without its quotes.
- **The mask.** A new step right after the `.env` is restored, before anything reads the stack,
  emits `::add-mask::` for the same values (`own-addresses.sh --mask`). It is the only cover for
  what no script filters: Docker's own error when an `up` cannot bind an address, and a line
  nobody has written yet. It does not reach the artifact or a log pasted from a shell by hand.
- **The credentials.** `e2e-live-target.yml` appended the persisted `LIVE_*` lines to
  `$GITHUB_ENV`, and the next step's header would have printed them, passwords included. The lane's
  one step now reads each key with `env_value`, masks the ones that look like a credential, and
  exports them to its own process. No run was armed yet (the latest said `0 LIVE_* line(s)`), so
  nothing needs rotating unless an older run's "armed from" line says otherwise. The lane still
  announces the catch-all's login and IMAP server, a provider's public host
  (`live-catchall.unit.test.ts` asks for it), and no mesh address.
- **Guards**, both failing on `origin/main` first:
  `scripts/a-public-log-that-named-the-machine-it-ran-on.unit.test.ts` (17 cases: the mask
  run against a fixture `.env`, a double-quoted one too, its place in the workflow parsed from the
  YAML (the step right after the restore), `ps` in every self-hosted job against the fields that
  name no address, the deploy invocation, `shown_origin`, `load_env`, `setup-nextcloud-users.sh`,
  `explain_failure` and `setup-zitadel.sh`'s log tail run with stubs and reaching the helper
  through each script's own source line, the smoke run from its first line through its `exec`, the
  artifact redaction with a name inside a longer one; the first 13 were red on `origin/main`, the
  four added after review red on this branch's first version, the old `ps` rule, or a script with
  its source line removed) and
  `scripts/a-credential-the-next-step-printed.unit.test.ts` (5 cases, 4 red; the fifth proves its
  own pattern is not vacuous, a path handed in through a step's `env:` included; the lane's step is
  run with a `pnpm` that reports what it was handed). `redact-evidence.unit.test.ts` has three more
  cases: a quoted secret with a comment beside another, one full of regex characters, and a `.env`
  whose addresses break the address pass.
  `smoke-managed-verdict.unit.test.ts` now accepts the smoke's `tee` behind the filter.
- **Docs:** `docs/managed-bring-up.md`, *Which address a port answers on*, says the gate's log is
  public and what keeps the binds out of it.
- **Not proved.** A gate run on this branch, its log and artifact searched for the mesh range, is
  the proof that the runner hides the values, that the CLI in `--plain` prints no link and writes
  neither file, and that `sed -u` streams. Runs already published keep the address: every run that
  reached the trigger phase printed it. The owner may delete their logs from each run's page. The
  address is also in commit messages on `main`, which only a history rewrite removes; that is the
  owner's to decide.

**2026-09-27, night: T1g's code half built, on branch
`claude/ownpace-public-readiness-y7orc6-a-gate-that-leaves-the-alpha-alone`, not merged.** The gate refuses live's `.env`, a live `.env` on the OTA
stack's project is refused, and the two documents that said CI and live never share the machine
now say what D7 decided.

- **The gate's refusal.** `deploy/compose/refuse-live-env.sh <env-file>` sources `stack-kind.sh`
  and refuses whatever `stack_may_be_live` takes for live: the marker, other quotes, case and
  spacing, a value nobody listed as not live, a line the reader cannot read. It names
  `STACK_KIND` and `MANAGED_ENV_PERSIST_DIR` and prints no value from the file. With the
  variable set, it says to point it back at the OTA stack's directory or delete it. Empty or
  unset (the workflow always exports it, empty when the repository variable is absent), the
  refused file is the workflow's own default, the OTA stack's, so it says that `.env` carries the
  line: take it out, or list the OTA stack's kind in `STACK_KINDS_NOT_LIVE` (`stack-kind.sh`).
  A missing file or no argument exits 2, not 0. `e2e-managed.yml`'s *Restore the one-time
  setup* runs it on `"${PERSIST_DIR}/.env"` under `set -e`, inside the `if` that finds the file
  and before its first `cp`. Four lines, and the comment above them no longer says the gate never
  reads live's file, in one hunk away from the masking step PR #1264 adds after the restore.
- **A departure from §3: before the copy, not after it.** §3 said *"straight after the restore"*.
  Refused before the copy, nothing of live's reaches the checkout: not the `.env`, not
  `userlist.txt`, and not the persisted CLI login, which the restore copies into the runner's own
  `~/.config/trigger`. It matters for the steps that run `if: always()`. *What state did we leave
  it in?* runs `docker compose ps` from the checkout, and with live's `.env` there (it names
  `COMPOSE_PROJECT_NAME`) that would list live's containers in the public log.
- **Live's `.env` on the OTA stack's project.** `compose_project` (`env-read.sh`) fell back to
  `managed.yml`'s `name:` when the `.env` named no project. It now refuses when the project comes
  out as that name and the `.env` carries exactly live's marker, `stack_is_live`'s rule, whether
  the name came from the fallback, from the file or from a shell that agrees. It names
  `STACK_KIND` and `COMPOSE_PROJECT_NAME=ownpace-live` (T1b), and no value. `stack-kind.sh`
  sources `env-read.sh`, so the reader reads `STACK_KIND_KEY` and `STACK_KIND_LIVE` out of
  `stack-kind.sh` with `env_value`, as data: the `stack-kind.sh` beside the reader's own real
  file (`readlink -f` of `BASH_SOURCE`), not beside the `.env`, so a directory that only links
  the reader in still tells. `stack_kind_clean` moved from `stack-kind.sh` into `env-read.sh`, so
  both compare the marker with one function; every caller of `stack-kind.sh` still has it. A
  reader with no `stack-kind.sh` beside it is refused on the OTA project rather than taking the
  project for it. Nothing else in the reader changed: a shell that disagrees is refused as
  before.
- **No workflow names `ownpace-live`.** That check was already in T1's guard
  (`two-stacks-on-one-box`, *no workflow names ownpace-live*), merged with T1 in #1233. Nothing to
  add; a mutation below shows it still bites.
- **Docs.** The runbook's CI section is now *This box also runs CI — beside live for the alpha,
  and not beyond it*: the rule stands, the alpha is the one exception by the owner's decision of
  2026-09-24, under three conditions (names per project on one Docker daemon, which is not a
  security boundary; the gate refuses live's `.env`; live moves only by hand, from a tag).
  `docs/release.md`'s checklist item says the same. `docs/managed-bring-up.md`: *Which stack a
  command reaches* names the reader's new refusal, the persisted-setup section the gate's, and
  *One stack, one `.env`* no longer says the gate never reads live's file (it reads it once, to
  refuse it). `stack-kind.sh`'s header lists both refusals as built.
- **The guards, and that they failed first.** `scripts/a-gate-that-leaves-the-alpha-alone.unit.test.ts`,
  27 cases: the script run against `.env` files the test writes (12 forms of live's marker
  refused with no value printed and nothing written, its advice with the variable set, empty and
  unset, the OTA `.env` and an empty key passed, a missing file or argument not a pass, no marker
  spelled in the script), and the gate read as YAML and run (the refusal in the restore before
  its first copy, under a `set -e` nothing switches off before the call, with no
  `continue-on-error`; the step's own `run:` block run in a temp checkout under
  `bash -eo pipefail`, which on live's `.env` and one slip of it exits non-zero and copies no
  `.env`, `userlist.txt` or CLI login, and on the OTA `.env` copies all three; no step before the
  restore writes `.env` or reads the persisted directory). Against `origin/main` 23 of the 27
  failed; the four that passed are the ones that find their landmarks or check an order `main`
  already has. `scripts/two-stacks-on-one-box.unit.test.ts` has five new reader cases (44 in
  all): live's marker on the OTA project refused in six situations, the marker with live's
  project is live, only the exact marker is refused (`prod`, empty, commented out pass), a
  missing `stack-kind.sh` is refused, and a reader linked into a directory without one reads the
  marker beside its real file. Against `origin/main` 3 of the 5 failed; the other two describe
  what `main` already did. Eleven mutations, each red: the refusal moved after the copy (1),
  `|| true` after it (1), `stack_is_live` for `stack_may_be_live` (4), the file's kind in the
  message (10), `ensure-env-secrets.sh` in a step before the restore (1), a workflow comment
  naming `ownpace-live` (T1's guard, 1), the reader's marker check removed (2), the reader
  refusing any kind (1), the reader printing the value (1), the reader taking a missing
  `stack-kind.sh` for the OTA stack (1), `set +e` before the refusal and `set -e` after it (3;
  the gate half only read the step's text before the review, and stayed green). The advice's
  two unset cases and the linked reader's case failed on the unreviewed code too. Two fixtures that run a script calling the reader in a
  bare directory (`seed-managed`, `a-recipe-the-env-file-could-not-answer`) and two in
  `two-stacks-on-one-box` copy `stack-kind.sh` beside it now.
- **Open, and whose.** The live-target lane (`e2e-live-target.yml`) reads `LIVE_*` lines from
  the same persisted directory and writes nothing; it has no refusal, and PR #1264 edits that
  step, so it is left for after that merge. T5's refusal of `--with-demo` and T6's
  `deploy-live.sh` are still 📋. On the machine: nothing to do for the OTA stack, whose `.env`
  carries no marker; live's `.env` needs `COMPOSE_PROJECT_NAME=ownpace-live` beside
  `STACK_KIND=production` from its first bring-up (T1b step 2), which the reader now enforces.
- **Beside PR #1264.** Its guard `a-public-log-that-named-the-machine-it-ran-on` runs the
  smoke's preamble in a directory that links `env-read.sh`, `own-addresses.sh` and
  `managed.yml`, and no `stack-kind.sh`. With the reader looking beside the `.env`, its case
  *the smoke filters its own stream…* was refused once both merged, though the text merged
  cleanly. The reader now looks beside its own real file, and on a trial merge of the two that
  case passes. This entry sits after the *evening* one, where #1264 also adds its entry, so the
  second of the two to merge keeps both, the first one's above.

**2026-09-28: T3 (b) and (c) built on branch `claude/ownpace-public-readiness-y7orc6-a-port-nobody-meant-to-open`, not merged.**
The exposure check on the machine, and the probe from outside, dispatch only. T3 (a), the binds,
is on `main` (#1236 and #1253, merged 2026-09-27). (d), the path a tester's request takes and the
forged `X-Forwarded-For`, waits for live to stand (T1b to T1e).

- **The check, (b).** `deploy/compose/exposure-check.sh` reads `docker ps` for every running
  container on the host, so one run covers both stacks, the site and the demo's Stalwart. It
  fails for each port published on every interface (`0.0.0.0`, `::`), whatever `EXPOSURE_ALLOW`
  says, and for each port on an address that is neither loopback (any 127.x address, `::1`) nor
  listed in `EXPOSURE_ALLOW`. It reads that list from the `.env` beside it, or `--env-file`, with
  `env_value`, never from the shell; single or double quotes around it are read too. An entry that
  is not an address, or is every interface, stops it (exit 2), naming the entry's place and not
  its value. A publish it cannot read is a finding. A container on the host's network is named as
  not checked. It prints the container and the port,
  never an address, loopback included; Docker's own error is printed with every address replaced.
  Exit 0, 1 on a finding, 2 on usage or no Docker. `--from <file>|-` reads recorded `docker ps`
  lines instead of asking Docker. `EXPOSURE_ALLOW=` is in `managed.env.example`. T6 and T7 will
  call it; nothing calls it yet.
- **The probe, (c).** `.github/workflows/exposure-probe.yml` runs on `workflow_dispatch` only (open
  question 6's proposed answer), on `ubuntu-24.04`, GitHub-hosted like the repository's other
  hosted jobs, never the self-hosted runner. Its one step runs `scripts/exposure-probe.mjs`. That
  resolves the three production names and the three OTA names, and tries every port on each
  address they resolve to, and on the machine's own address when the secret `EXPOSURE_PROBE_HOST`
  holds it. The ports come from `scripts/exposure-probe-ports.mjs`, which reads them from
  `managed.yml`, `www.yml` and `setup-managed-demo.sh` (13 today) and refuses a publish it cannot
  read, plus live's own from the repository variable `EXPOSURE_PROBE_LIVE_PORTS`, without which the
  probe does not run. It passes when 443 on each production name answers over TLS, the discovery
  document at `id.ownpace.eu` names `https://id.ownpace.eu`, and no tried port accepts a
  connection. The OTA names follow the dispatch input `ota_names` (open question 7, unanswered):
  `report`, the default, records what answered; `internet` requires TLS on 443; `mesh-only`
  requires no answer. Every address and the secret are masked before anything else is printed. A
  finding names the names and the port, the machine's own address by the secret's name, and an
  error by its code. An address the runner cannot reach (a hosted runner has no IPv6 route) is
  reported as not tried, never as closed.
  *2026-10-29:* ports the front answers by itself, from the repository variable
  `EXPOSURE_PROBE_FRONT_PORTS`, are a note on a production name's address and tried everywhere,
  with PostgreSQL's SSLRequest as their tripwire (Status, 2026-10-29).
  *2026-11-21:* a second tripwire, a TLS hello with no server name: a certificate from Caddy's
  own local CA, the Trigger.dev dashboard front's, fails (Status, 2026-11-21).
  *2026-10-31:* it asks `https://id.ownpace.eu/ui/login/register/org` and fails unless it
  answers 404 (0135 T1; Status, 2026-10-31).
- **The guards, and that they failed first.** `scripts/exposure-check.unit.test.ts`, 21 cases, all
  red on `main` (no script). `scripts/a-probe-that-knows-every-port.unit.test.ts`, 10 cases, and
  `scripts/exposure-probe.unit.test.ts`, 24 cases, did not load on `main` (neither module existed).
  The first fails when `managed.yml` or `www.yml` publishes a port the probe does not try; a
  synthetic extra port in each file proves it. Thirteen mutations each turned a guard red: a
  schedule trigger, a self-hosted runner, a port written in the workflow, the derivation without
  `www.yml`, the long syntax skipped, `::` read as an ordinary address, an address in a finding
  (in the check, and in the probe), an unreadable publish passed, `EXPOSURE_ALLOW` read from the
  shell, the masks removed, an unreachable address called closed, and the issuer ignored.
  `two-stacks-on-one-box`'s rule that every `docker ps` filters by the project now exempts
  `exposure-check.sh` by name, and fails if that file is gone.
- **Docs.** `docs/managed-bring-up.md`, *Which address a port answers on*, has a paragraph on both;
  `docs/testing.md` lists the workflow.
- **For the owner, before the first check and probe.** `EXPOSURE_ALLOW` in each stack's `.env`:
  every address any container on the machine is published on on purpose, not only that stack's,
  because the check reads the whole machine. That is both stacks' `*_BIND` values, the site's
  `WWW_BIND` and the demo's `STALWART_BIND`, separated by commas with no space; a bare space is a
  line the bring-up refuses. The repository variable `EXPOSURE_PROBE_LIVE_PORTS`: live's `*_PORT`
  values. The secret `EXPOSURE_PROBE_HOST`, if the machine has a public address of its own. Open
  questions 6 and 7 stay open: the workflow takes 6's proposed answer and leaves 7 to the input.
- **Not proved.** Neither has run on the machine or on GitHub. The probe's TLS and discovery calls
  have no test against a real server; its TCP connect is tested against a port on the test
  machine. 0135's check that the registration page answers 404 is not in the probe yet.

**2026-09-28: T6 (a), `deploy-live.sh`, built with 0146 T5 (a), on branch
`claude/ownpace-public-readiness-y7orc6-a-deploy-from-a-named-tag`, not merged.** Nothing has run
on live, which is not stood up (T1b); the script has run only against the stubs in its guard.

- **What it runs.** `deploy/compose/deploy-live.sh <tag>`, from live's checkout, runs steps 3 and 5
  to 7 of the procedure and writes step 9. It checks the drain; it does not wait for it. Then
  `git fetch --tags origin`, `git checkout --detach <tag>`, `pnpm install --frozen-lockfile`, and
  `bootstrap-managed.sh --from data`, never with `--with-demo`. The bring-up takes `GIT_SHA` from
  `git rev-parse HEAD`, which the script checks is the tag's commit before it calls it. Then the
  checks, at the origin in live's `WEB_URL` (the address browsers use for the web app, as
  `managed.env.example` says), never printed: `/api/version` names the tag's commit and its version,
  `/api/ready` answers 200, `/api/auth/mode` answers `managed`, and `exposure-check.sh --env-file
  <live's .env>` passes. It does not open the hold, take the dump of step 4, or lift the hold: step
  8 stays the owner's, after looking.
- **What it refuses**, before the checkout or the stack changes, each with its own message and
  exit 1: `--with-demo` anywhere in its arguments; a `.env` without live's marker (`stack_is_live`,
  so a slip of the marker is refused too, and its value is never printed) or without an http(s)
  `WEB_URL`; `COMPOSE_ENV_FILES` or `COMPOSE_FILE` in the shell; a project the reader refuses, or
  one Compose reports differently; a working tree that is not clean, untracked files included; a
  ref that is not a tag, a name that is no tag here or on origin, a tag not on origin
  (`git ls-remote --tags origin`), a tag here that is not origin's, a lightweight tag, a tag not
  named `v…`, and a tag whose commit's root `package.json` version is not the tag without its `v`
  (it names both); each of those says 0146's *"live runs releases: name a release tag"*. Then the
  database: an answer it cannot read, which is never taken for nothing in flight (hard rule 9); a
  role row security would bind; no open hold; a pass in flight; and a hold under five minutes old.
  Last, a deploy log it cannot append to (below).
- **The drain, read.** One `SELECT` over `docker compose exec postgres`, psql over the container's
  own socket as the owner the postgres image created, as `rehearse-capacity.sh` does. It composes
  no connection string, so `docs/rls-guide.md` §2's list, which is of scripts that do, has no row
  for it, and `a-connection-the-docs-did-not-know-about` stays as it was. The hold is the row of
  `platform_pause` with `ended_at IS NULL` (managed migration 0023); the in-flight count is the
  tick's own, `running` rows younger than `STALE_RUN_AFTER_MS`, written in the script as
  `STALE_RUN_AFTER_SECONDS=7200`, which the guard ties to the tick's constant. It also reads
  whether the role is a superuser: `run` is FORCEd, and a bound role would count 0.
- **One-way or reversible (0146 T5).** Before the checkout moves, and again at the end, it says
  whether the deploy can be undone by deploying a tag this stack has run again. It compares the
  new tag with the running tag, the one the log's last `took` line names; with every deploy since
  that did not take, whose bring-up may have run and whose API applied its migrations when it
  started; and with the checkout's `HEAD` when no line names it (with an empty log, the only one).
  One-way: against any of them, a file in `packages/ledger/migrations` or
  `packages/managed/migrations` added, changed or removed, or an `image:` line naming
  `triggerdotdev/` or `zitadel/zitadel` in `managed.yml` different at the two, or either of those
  that cannot be read. Otherwise reversible. With no deploy that took, what ran before the log's
  first line is named nowhere: when that first deploy was one-way over it, the next is one-way
  too; when it was reversible, its chains and pins were the same, and its own line stands in.
- **The log.** `${MANAGED_ENV_PERSIST_DIR:-~/.persistent/<project>}/deploys.log`, so
  `~/.persistent/ownpace-live/deploys.log` on live, T1's rule for the persisted directory. One
  tab-separated line per deploy that got as far as the checkout: the UTC date, the tag, the commit,
  `took` or `did-not-take`, `one-way` or `reversible`. A refusal is not logged. A failed
  installation, bring-up or check logs `did-not-take`, says the hold stays on, and exits 3. The
  log is checked for an append before the checkout moves. A line that still cannot be written at
  the end is printed for the owner to add by hand, after what the script says about the deploy,
  and the exit stays the deploy's, 0 or 3.
- **NODE_ENV (T4).** Not built: `managed.yml` still has `NODE_ENV: ${NODE_ENV:-development}` for
  the API, and no check reads it. The script does not invent one; it prints that NODE_ENV is not
  checked and why. *2026-10-04: built with T4. The script refuses a live `.env` whose `NODE_ENV`
  is not `production` or whose `ALERT_ENABLED` is not `true` (0142 T0), before the fetch, and asks
  the api container after the bring-up; the "not checked" line is gone.*
- **The guard, and that it failed first.** `scripts/a-deploy-from-a-named-tag.unit.test.ts`, 61
  cases as first built (83 since `--dry-run`, 84 with the one-line exit, below). Each builds a checkout of its own: a real git
  repository with a bare origin beside it, whose commits carry the script, `env-read.sh`,
  `stack-kind.sh`, the real `managed.yml`, a file in each chain, and two stand-ins committed beside
  the script, `bootstrap-managed.sh` (it records its arguments and the commit checked out when it
  ran) and `exposure-check.sh` (T3 (b), on `main` since #1271, merged 2026-09-28, with its own
  guard; the stand-in lets a case make it fail). `docker`, `psql`, `curl` and `pnpm` are stubs on
  the PATH; the `docker` stub runs the script's own psql command line against the `psql` stub, which
  answers a fixture, or, in the last block, hands the SQL to PGlite with both chains applied. It
  drives: seven ref refusals (a branch, a commit, no such tag, lightweight, not on origin, not `v…`,
  a `package.json` naming another version, both named); nineteen refusals of the stack, the checkout
  and the moment (four `.env`s without the marker, no `WEB_URL`, a changed and an untracked file,
  `--with-demo` in three places, `COMPOSE_ENV_FILES`, no hold, three in flight, a new hold, three
  unreadable answers, a bound role, a deploy log it cannot append to), each checking that the
  checkout did not move and that nothing was installed, brought up, asked, checked or logged; the
  deploy that took (detached at the tag, `pnpm` before the bring-up, `--from data` only, at the
  tag's commit, the three paths in order at `WEB_URL`'s origin, the exposure check with live's
  `.env`, only `SELECT`s sent, the hold still on, one log line of five fields, the origin never
  printed), the note when a deploy left the tree changed (and the next run's refusal of it), and a
  second deploy after the first; twelve deploys that did not take (right commit and wrong version,
  wrong commit, `unknown`, no answer, `/api/ready` 503, another auth mode, the exposure check
  failing or absent from the tag, the bring-up failing or stopping for the owner, `pnpm` failing),
  each keeping the hold, exiting non-zero and logging `did-not-take`; a log line that cannot be
  written at the end, after a deploy that took (exit 0) and one that did not (exit 3), each saying
  so and printing the line; one-way for a file in either chain and for either pin moved (on the real
  `managed.yml`), reversible for neither, the running tag taken from the log and not only from what
  a failed deploy left checked out, a deploy that did not take since compared too (A took, B with a
  migration did not, A again is one-way), every such deploy and not only the one checked out, the
  checkout's `HEAD` when no line names it, and with no deploy that took, a first deploy that was
  one-way keeping the next one-way and a first reversible one not, and that the script's chain list
  names the repository's two; and over PGlite, no hold, only a lifted hold, a lifted hold beside an
  open one two minutes old, a pass five minutes old, a `running` row three hours old not waited for
  (and the hold still open afterwards), and the staleness window. Without the script all 61 failed
  (`ENOENT` on the copy). Mutations, run against the first build's script: twenty-seven, each red:
  the lightweight check dropped (1 case), the not-on-origin refusal dropped (1), `package.json`'s
  version not compared (1), `/api/version`'s version not compared (1), an unreadable database taken
  for nothing in flight (1), an answer of another shape accepted (2), the in-flight count not
  checked (2), the hold's age not checked (1), a missing hold not checked (2), the role not checked
  (1), `--with-demo` passed through to the bring-up (3), the bring-up run with `--with-demo` (1),
  the script lifting the hold (2), one chain compared (2), the identity-provider pin not compared
  (1), the running tag taken from `HEAD` (1), `stack_may_be_live` for `stack_is_live` (2), a tree
  that is not clean accepted (3), untracked files not counted (1), the note after a deploy that
  changed the tree dropped (1), `did-not-take` logged as `took` (10), a deploy that did not take
  exiting 0 (12), the origin printed (8), a failed exposure check ignored (1), `/api/ready` not
  checked (1), the auth mode not compared (1), the staleness window mistyped (1).
- **Review, the same day: three findings, all applied.**
  - *A rollback after a deploy that did not take was called reversible.* Took A, then B with a
    migration did not take after its bring-up ran, then A: the script compared A with A alone and
    said reversible, though B's API had applied the migration and A's refuses that schema. It now
    compares with every deploy that did not take since the last that took and with the checkout's
    `HEAD`, and names each; with no deploy that took, the rule above for the log's first line.
  - *The hold's `ended_at IS NULL` was pinned by no case.* The PGlite block now has a table with
    only a lifted hold (refused: no hold is open) and one with a lifted hold beside an open one
    two minutes old (refused on its age), the state live is in after its first lift.
  - *A deploy log that could not be written made a deploy past the checkout exit 1*, which says
    refused and as it was, and hid that the deploy did not take and that the hold stays on. The
    log is checked before the checkout; the outcome is said before the line is written, and a
    line that cannot be written is printed, with the outcome's exit.
  - Mutations of the new code, eleven, ten red: deploys that did not take not compared (2
    cases), `HEAD` not compared when a deploy took (1), only the last `took` compared, the first
    build's rule (3), no rule for the log's first line (1), that rule after a reversible first
    line too (1), the awk counter left uninitialised (1), the log's check before the checkout
    dropped (1), a log that cannot be written ending the run (2), lifted holds counted as open (1),
    and in both subqueries (1). One survives: `ended_at IS NULL` dropped from the hold's age
    alone. No state the application can reach tells the two apart: 0023's partial unique index
    keeps one hold open, so every lifted hold began before it, and the newest `started_at` is the
    open one's either way.
- **Later the same day: `--dry-run`, two refusals pinned, and #1271 on `main`.** Still only
  against the guard's stubs; nothing has run on live.
  - *`--dry-run`.* `deploy-live.sh --dry-run <tag>` (the flag anywhere in the arguments, beside
    the tag) runs everything the deploy runs before the checkout: every refusal above, the
    `git fetch --tags origin` of step 5, and one-way or reversible, by the same
    `comparison_bases` and `compare_releases` over the same log and `HEAD`, comparing through
    git's objects. Then it prints `dry run: a deploy of <tag> now would be one-way|reversible.`,
    for one-way that a dump taken now, with the hold still on, is the way back that is not
    forward, and that it stopped before the checkout, and exits 0. It checks nothing out and runs
    no `pnpm install`, no bring-up and no check; it writes no line to `deploys.log` and does not
    create it or its directory: whether the log can be appended to it asks of the file, or of the
    nearest directory that exists (`log_appendable`; the deploy still makes both with an empty
    append, as before). A refusal exits 1, as in the deploy. The header, `--help` and the usage
    line say so. It is the owner's step 3 now (*Docs*, below).
  - *The one-line exit.* The script ends `main "$@"; exit $?` on one line. The checkout replaces
    `deploy-live.sh` with the tag's copy while it runs, and bash reads a script as it goes, so a
    line after `main` would be read from the tag's file. A case holds it; splitting the line fails it.
  - *Guard cases, 61 to 83.* Twenty for the dry run: on a tag that agrees, with the flag before
    and after the tag (exit 0, the verdict, the line that it stopped; `HEAD`, `git status` and the
    deploy log as they were, the log not created, and no `bootstrap`, `pnpm`, `curl` or exposure
    check called); after a deploy that took (compared with it from the log, the log byte for byte
    as it was, one bring-up in all); fourteen refusals the deploy makes, still made in a dry run,
    each exit 1 with its message and no verdict (no hold, a pass in flight, a hold under five
    minutes, an unreadable database, a bound role, a lightweight tag, a tag not on origin, another
    `package.json` version, no marker, an untracked file, `COMPOSE_FILE`, a project Compose
    reports differently, a log it cannot append to, `--with-demo`); and one-way for a tag adding a
    migration to either chain and reversible for one adding none, each followed by the real deploy,
    whose log line carries the same verdict. Two for refusals the script had and no case drove:
    `COMPOSE_FILE` in the shell, and `docker compose config` reporting `ownpace-managed` where the
    checkout chooses `ownpace-live` (refused after the one `config` call, before any `psql`).
  - *Failed first.* On the script without the flag, nineteen of the twenty-two failed (`unknown
    option '--dry-run'`, exit 2). Three passed, as they should: the two refusal cases, which pin
    refusals that were already there, and the dry run's `--with-demo`, refused before any option
    is read.
  - *Mutations, ten, each red.* A dry run that checks the tag out before it stops (6 cases), that
    skips the no-hold refusal (1), the in-flight refusal (1) or the lightweight-tag refusal (1),
    that appends a line to the log (6), that uses the deploy's log check, which creates the file
    (5), that calls the bring-up (6), that stops before the verdict (6); `COMPOSE_FILE` dropped
    from the shell refusal (2: the new case and its dry-run twin); the reported-project refusal
    dropped (2). Without either refusal the deploy went through, exit 0.
  - *#1271 merged* on 2026-09-28, so `exposure-check.sh` is on `main`; T3 (b)'s entry above says
    nothing calls it yet, and on this branch `deploy-live.sh` does, after every deploy. What is
    left before it can pass on live is the owner's (*Open*, below).
- **Departures from §3.**
  - `pnpm install --frozen-lockfile` before the bring-up. Step 6 does not name it, and
    `--from data` skips the preflight; the task deploy builds from the checkout's `node_modules`,
    and `deploy-tasks.sh` refuses only an SDK that differs from the pin.
  - A hold under five minutes old is refused (`DEPLOY_LIVE_QUIET_MINUTES`). The tick enqueues a
    pass without writing a row, so a pass queued just before the hold is in no count until it
    starts (the same finding as `rehearse-capacity.sh`'s).
  - It also refuses what §3 did not list: `COMPOSE_ENV_FILES` and `COMPOSE_FILE` in the shell, a
    tag here that is not origin's, a role row security would bind, and an answer it cannot read.
  - A changed or removed migration file counts as one-way, not only an added one, and so does a
    running commit or a pin that cannot be read: the error errs towards no way back.
  - git in the guard is real, against a temporary repository and a bare origin, not a stub, so
    tags, `ls-remote` and the diff behave as on the machine.
  - The whole run is one function, read before it starts: the checkout replaces the script's own
    file with the tag's copy.
  - The checks ask the origin in live's `WEB_URL`, not the name step 7 writes out; on live that
    is `https://app.ownpace.eu` (T1e).
  - `--dry-run` is not in §3: step 4's dump is the owner's call, and the verdict it depends on was
    otherwise printed only by the run that moves the checkout.
- **Docs.** `docs/managed-bring-up.md`, *Updating a running deployment*, opens with *`ownpace-live`:
  a release tag, with `deploy-live.sh`* (the owner's five steps, what the script refuses and
  checks, one-way or reversible, the log), and the pull that follows is now *The OTA stack: the
  nightly gate, or a pull*. `docs/release.md` has a §5, *Deploying a release to ownpace-live*. The
  runbook's *Upgrade* says which stack is deployed how, points to both, and no longer promises a
  gated migration step or a backup nobody takes. The architecture document's managed release
  controls say staged rollout and a backup before migrating are not built, as
  `docs/deployment.md` does (this task's first paragraph), and that the migrations run when the
  API starts. `stack-kind.sh`'s header lists the script as built. Since `--dry-run`: the live
  subsection's step 3 is the dry run, then a dump if it says one-way; *Draining first, and telling
  customers why* says its step 3 on live is `deploy-live.sh` with a release tag, never a pull; the
  live subsection says what the exposure check needs (`EXPOSURE_ALLOW`, a tag that has the
  script) and what `--dry-run` does; *Which address a port answers on* says `deploy-live.sh` runs
  the check; `docs/release.md` §5 has both as checklist items; the runbook's *Upgrade* names the
  dry run.
- **Open, and whose.** The owner's, before the first deploy: live stood up (T0, T1b to T1e), the
  first release tag (0146 T0, T2), and `EXPOSURE_ALLOW` in live's `.env`. The exposure check is on
  `main` since #1271 (merged 2026-09-28); it reads the whole machine, so the list is every address
  other than loopback that any container on it is published on on purpose, or the check fails
  for each. The tag must be cut from a commit that has `exposure-check.sh`: the script runs the
  tag's own copy, and a tag without one cannot pass. Then, per deploy: the hold, the drain,
  `--dry-run`, a dump if it says one-way and a way back is wanted, the script, the look, the
  lift. Deferred to 0146's open question 6: `--external-id <tag>`
  on the task deploy (0146's entry says why). T5's own refusal of `--with-demo` inside
  `bootstrap-managed.sh` is still 📋; this script refuses it only in its own arguments. A run of
  `deploy-tasks.sh` strips `apps/worker/package.json`'s last newline (its own NOTE), which would
  make the next deploy refuse a tree that is not clean; the script says so after a deploy that
  left the tree changed, and names the file in its refusal. Unchecked: that the machine reaches
  its own public name for the checks (they ask `https://app.ownpace.eu` from the machine, through
  the front T1e routes). If it does not, every check fails and the script says which.

**2026-09-28: T7 built on branch `claude/ownpace-public-readiness-y7orc6-a-duty-the-gate-used-to-do`, not merged.**
What the gate does for the OTA stack now has a script that does it for live, and a timer to run it.
Nothing has run on the machine, and live does not stand yet. Rebased onto `main` after #1271 (T3 (b)
and (c), the entry above) merged, with a review's five findings taken (the last bullet).

- **`setup-zitadel.sh --token-only`.** The provisioning token's clock and nothing else: it waits for
  the provider, reads the token, asks when it dies, replaces it in its last three of seven days
  (mint, prove, land, read back, delete, as before), writes `ZITADEL_PAT_EXPIRY`, and stops. It does
  not run `ensure-env-secrets.sh`, the network alias or `up -d zitadel`, and nothing after the
  clock. The clock was already one straight run in the script, so the change is three `if [ -z
  "$ONLY" ]` guards and one stop, not a new function.
- **`setup-zitadel.sh --count-organisations`.** 0135 T3 (a) (#1272) built the count as two functions
  inside the full run, not a mode, so this is that code exposed: the two functions moved above the
  clock, unchanged, and the mode stops there. Read-only: it asks who the token belongs to and `POST
  /admin/v1/orgs/_search`, writes nothing, not even the token's note, and exits non-zero unless the
  count is one. That is stricter than T7's "above one": zero (proto3 leaves a zero out) and a
  refused search fail too. The full run still warns and goes on.
- **The default run is unchanged.** Main's `setup-zitadel.sh` and this one, run side by side against
  the same stand-in provider in six situations (token within policy, token due, one, two and no
  organisations, and the organisation search refused; four of them to the end of the script),
  printed the same stdout and stderr, made the same API and Docker calls, and left the same `.env`
  and token, once dates and generated secrets are normalised. The only other change a caller can see
  is the unknown-argument message, which now lists the two modes. The existing guards on the script
  pass.
- **`deploy/compose/box-duties.sh`.** Four duties, each run whatever the one before did: `token`
  (`setup-zitadel.sh --token-only`), `drill` (`trigger-version.sh drill`), `exposure`
  (`exposure-check.sh`, T3 (b)) and `organisations` (`setup-zitadel.sh --count-organisations`). The
  token goes first so the count asks with a live token. A duty that fails, is missing from the
  checkout or runs past 20 minutes (`BOX_DUTY_TIMEOUT`) is recorded; the script exits 1 naming every
  failed duty, 0 when all pass, and 2 when it refused before any ran. It refuses a `.env` without
  live's exact marker (`stack_is_live`): the OTA stack's duties are the gate's, a second drill there
  would write a second set of secret-bearing dumps, and on the OTA instance 0135 T3 makes the count
  a warning, not a failure. It also refuses when `compose_project` does, and any argument. It unsets
  `MANAGED_BACKUP_DIR`, `MANAGED_ENV_PERSIST_DIR` and `TRIGGER_DB_CONTAINER`, so the dumps go to
  `~/.persistent/ownpace-live/trigger-backups` whatever a shell exported, and sets `umask 077`: the
  dumps carry the plane's API keys and the encrypted task environment, and it never prints them.
  Every duty's stdout and stderr go through `own_address_redact`, by a named pipe. It writes plain
  stdout and stderr, which the service hands to the journal (`SyslogIdentifier=ownpace-box-duties`),
  with a failure line at the error priority when stderr is the stream `JOURNAL_STREAM` names, rather
  than `logger`, so a run by hand prints the same lines. Ctrl-C or a SIGTERM stops the running duty
  (SIGTERM to the process group `timeout` puts it in, and SIGKILL ten seconds later), prints what it
  said to the end, names it, starts no other and exits 130 or 143.
- **The timer.** `deploy/compose/systemd/ownpace-box-duties.service` and `.timer`, a user unit pair
  (`systemctl --user`, `loginctl enable-linger` once), `WorkingDirectory=%h/ownpace-live`, daily at
  13:17 UTC with `Persistent=true`. The appliance nightly fires at 23:30 and 01:30 UTC (`e2e.yml`)
  and GitHub has dispatched it up to five hours late, so 13:17 leaves more than seven hours (five
  late, two for a run) after the latest it has started, and a run as long as `TimeoutStartSec` (90
  minutes) ends more than eight hours before the next firing. `docs/managed-bring-up.md`, *Live's
  daily duties*, carries both units word for word, the install steps, how to read the journal, and
  T7's interim, now `setup-zitadel.sh --token-only` at least every three days. `systemd-analyze
  verify` accepts both units here (system mode, with the path filled in; a user manager is not
  available here).
- **The guard, and that it failed first.** `scripts/a-duty-the-gate-used-to-do.unit.test.ts`, 44
  cases; on `main`'s code (after #1271) 37 fail and 7 pass (the rule's five, a baseline that the
  default run reaches the project, and the time-span reader). The rule reads every `run:` block of
  `e2e-managed.yml` for the scripts under `deploy/compose/` in command position, with the first bare
  word as a subcommand, and classifies each in a closed table. Maintenance is what a stack whose
  code never changed would still need: `setup-zitadel.sh` (its form for live, `--token-only`) and
  `trigger-version.sh drill`. Not maintenance: `env-read.sh`, `refuse-live-env.sh`,
  `own-addresses.sh`, `ensure-env-secrets.sh`, `env-upsert.sh`, `bootstrap-managed.sh`,
  `smoke-managed.sh` and `redact-evidence.sh`. An unclassified command and a stale entry both fail.
  It does not see a duty written inline in a `run:` block. Then `box-duties.sh` in a staged checkout
  with stubs beside it, both new modes against a stand-in provider (`curl` and `docker` on PATH),
  the count end to end through `box-duties.sh` with the real `setup-zitadel.sh`, and the units
  against the doc and `e2e.yml`'s crons. Twenty-three mutations each turned it red: stopping at the
  first failure, the full script for `token`, naming only the last failure, no marker refusal,
  `stack_may_be_live` for it, the drill taking the shell's directory, no address filter, no umask,
  no journal priority, the priority on `JOURNAL_STREAM` alone, a missing script passing, the count
  before the token, `--token-only` going past the clock, generating secrets or starting the
  provider, the count passing above one or on a refused search, the count after the clock, the timer
  at 03:17, the timer not persistent, a unit drifting from the doc, the gate gaining an unclassified
  command, and the gate losing the drill. After the review, twelve more: no signal trap, a filter a
  Ctrl-C kills, a handler that does not stop the duty or goes on to the next, a duty's stderr not
  filtered or dropped, `timeout --foreground`, the timer at 23:25, `TimeoutStartSec` of 12 hours or
  `infinity`, and, rerun on the reworked script, no address filter and stopping at the first
  failure.
- **Found, and left as it is.** In a full run, `count_organisations` reads the search through a
  here-string, so a refused search prints `FATAL` and the run goes on and exits 0 with an empty
  count: `THIS INSTANCE HOLDS  ORGANISATIONS`, and `organisations  (one is right…)` in the summary
  (seen on `main`'s script with the stand-in answering 403). The mode above fails on it; the full
  run is left as it is, because this change keeps the default run byte for byte. 0135 T3 has the
  note.
- **Waits for.** Live standing (T1b to T1e), deployed from 0146 T0's tag, and the owner installing
  the timer (the bring-up's steps), then one `systemctl --user start ownpace-box-duties.service`
  read back in the journal. `exposure-check.sh` is on `main` (#1271); `EXPOSURE_ALLOW` in live's
  `.env` is the owner's step, and without it `exposure` fails by name. Nobody is told when a duty
  fails; 0142 is where that changes. A run of `deploy-live.sh` (T6, not built) and a drill at the
  same moment are not kept apart.
- **The review's findings, all five taken.** (1) A Ctrl-C in a run by hand stopped nothing: the duty
  sat in `timeout`'s own process group, ran on, and the next duties started, the drill on live's
  database among them; now the script stops it, as above. (2) The guard could not see a duty's
  stderr skip the filter; the stub now says an address on each stream. (3) The timer check measured
  only the gap after each nightly firing; it now also requires a whole run (`TimeoutStartSec`, read
  from the unit) to end before the next one. (4) This rebase. (5) The daily drill changes what
  `trigger-version.sh restore --latest` restores after an upgrade: the first drill after it dumps
  the migrated schema, and pruning to seven removes a labelled `before-` backup after seven days.
  The bring-up now says, in *Live's daily duties* and beside the upgrade commands, to restore that
  backup by its file name and to copy it aside before the upgrade, and T6's step 4 says the same.
  `trigger-version.sh` is unchanged: the OTA stack's gate drills nightly already.

**2026-09-28: live's first bring-up as a script, with T5's refusal and T2's `trigger-db` part,
built on branch `claude/ownpace-public-readiness-y7orc6-a-first-bring-up-of-live`, not merged.**
The owner asked for a script to follow for T1b to T1e, which is also the managed edition's first
clean deployment. Nothing has run on live, which is not stood up. The scripts have run only
against the stubs in their guards.

- **`deploy/compose/stand-up-live.sh`.** Run from `~/ownpace-live`, parked on the release tag,
  with `deploy/compose/.env` a link to `~/.persistent/ownpace-live/.env`. It refuses before
  anything changes, each with its own message and exit 1, naming a key and never a value:
  `--with-demo`; a shell started with tracing on, or with `COMPOSE_FILE`, `COMPOSE_ENV_FILES`, a
  `COMPOSE_PROJECT_NAME` the checkout does not choose, or `MANAGED_ENV_PERSIST_DIR` elsewhere; a
  checkout that is not `~/ownpace-live`; a `.env` that is not that link, or its file missing, or
  without live's exact marker or `COMPOSE_PROJECT_NAME=ownpace-live`; a `HEAD` on a branch, at no
  `v…` tag, or at a tag that is not a release; a tag without `deploy-live.sh`,
  `exposure-check.sh`, `box-duties.sh` and `stack-kind.sh`; a working tree that is not clean; a
  deploy log with a line in it; `<project>_postgres_data` already there without `--resume`; a
  daemon that cannot list the volumes. Then, all listed at once: a line of live's `.env` that
  sets a key in a form Compose reads and `env_value` does not (indented, a space before `=`, or
  `:`), so that no check reads a `POSTGRES_BIND` or `OWNPACE_REACHABLE_HOSTS` as empty that
  Compose sets; each setting of live's `.env` that is wrong for live (the binds, the nine ports with `MAILPIT_PORT`, the Trigger.dev origins
  and CLI profile, `EXPOSURE_ALLOW` against both stacks' binds, the production names and the
  provider's shape, `NODE_ENV`, the alpha's `BACKUP_RETENTION_DAYS`,
  `OWNPACE_REACHABLE_HOSTS`, `APP_DB_USER`, the gate's placeholder clients, a relay with a
  `.invalid` sender, a password a URL cannot carry, a published password whose volume exists); a
  port that is any of the OTA stack's under whatever key (every `*_PORT` its persisted `.env`
  sets, and live's nine, `NEXTCLOUD_PORT` and the site's `WWW_PORT` at the compose files'
  default where it sets none), whether or not the OTA stack is up, or, on a first run, one in use
  (`ss`); and a production name that does not resolve (`getent`).
- **What it does.** It generates `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `CLICKHOUSE_PASSWORD`,
  `MINIO_ROOT_PASSWORD` and `TRIGGER_DB_PASSWORD` with `openssl rand -hex 24`, each one empty or
  published whose volume does not exist yet, through `env-upsert.sh --stdin`. It keeps what the
  owner set. Then it runs `bootstrap-managed.sh --only preflight` and `--only env`, checks the
  rendered `DOCKER_RUNNER_NETWORKS`, and runs `--only data`. It creates `app_user` from
  `APP_DB_PASSWORD` on psql's stdin, with `log_min_error_statement = panic`. It runs T2 step 2's
  check over live's network: both controls open, and the three published values are refused for
  the owner, `openmigrate` and `app_user`. Then `--from trigger`. After the app and the tasks it
  puts back `apps/worker/package.json` when only its newline changed, and runs every check:
  `/api/version` (commit and version), `/api/ready`, `/api/auth/mode`, `NODE_ENV` in the api
  container, the issuer at `id.ownpace.eu`, live's two networks and the OTA stack's (D9), and
  `exposure-check.sh`. It appends the first `deploys.log` line (`took`, `one-way`), copies the
  timer's two units and runs `systemctl --user daemon-reload`, and prints what is left: sign-up,
  `operator.sh add`, `enable-linger` and enabling the timer, the hold and
  `deploy-live.sh --dry-run` rehearsal, `EXPOSURE_PROBE_LIVE_PORTS`, and this block's record.
  Exit 0 stands, 1 refused, 2 your turn, 3 a step after the start failed (nothing logged).
- **Resumable without a state file.** The two stops (the dashboard account, the CLI login) exit 2
  and say what to do, the SSH tunnel's form among it, and to run `stand-up-live.sh --resume`, not
  the bring-up's own resume line. `--resume` is also what it asks for once live's database volume
  exists, so it never stands a second live up over a running one; a deploy log with a line refuses
  even that. On a resume each step asks whether it is done: no password is generated twice,
  `app_user` is not created twice, and each bring-up phase skips what it finds done.
- **`deploy/compose/release-tag.sh`.** deploy-live.sh's rule for a release tag, as two sourced
  functions with its own words: the origin half, then (for deploy-live.sh) its fetch, then the half
  that asks this clone. `stand-up-live.sh` uses it without a fetch. `deploy-live.sh` is not changed
  here, because another branch edits it; a follow-up makes it source the library.
- **`env-upsert.sh --stdin`.** Pairs on stdin, one per line, held to the same rules as arguments.
  A value on its command line is visible to every account on the machine in `ps` while it runs.
- **T5, the refusal of `--with-demo` on live.** `bootstrap-managed.sh` refuses it, before anything
  runs, on a `.env` for which `stack_may_be_live` is true, naming the key and never the value. The
  OTA stack's `.env` carries no marker, so the gate's `--with-demo` goes on. `stack-kind.sh`'s list
  says so. The owner's ask called this "T5 (a)"; this plan's (a) and (b) are the OTA stack's two
  routes, so here it is "T5's refusal".
- **T2, `trigger-db`'s part.** `managed.yml` reads `TRIGGER_DB_PASSWORD` in `trigger-db`'s
  `POSTGRES_PASSWORD` and `trigger-api`'s `DATABASE_URL` and `DIRECT_URL`, with today's literal as
  the fallback: the OTA stack's volume keeps it, and anything else would lock its `trigger-api` out
  at the next gate run. `ensure-env-secrets.sh` never writes the key, and says why.
  `managed.env.example` names it, empty. The OTA stack stays on the literal until T2's rest.
- **Docs.** `docs/managed-bring-up.md` has *Standing up ownpace-live*: the owner's steps before the
  script (the machine with `net.ipv4.ip_nonlocal_bind`, nine ports with `MAILPIT_PORT`, the routes
  before the bring-up, the checkout, the `.env`, the settings), the script, and the steps after it.
  The demo phase says `--with-demo` is refused on live, and the deploy section points at the first
  time. Three passages the research found out of date are fixed: they still said `managed.yml`
  had fixed container names, that the runner network was the OTA stack's by name, and that the
  catcher's gating (0133 T3 (b)) was not built. In this plan, T0 steps 3 and 4 (routes first),
  T1b steps 2, 3, 5 and 6, T1e, T2 and T5 follow.
- **The guards, and that they failed first.** `scripts/a-first-bring-up-of-live.unit.test.ts`, 96
  cases, in real git repositories with a bare origin and stubbed `docker`, `psql`, `curl`,
  `openssl`, `getent`, `ss`, `systemctl`, `pnpm` and `npx`; without the script 92 fail, and the
  other four (`--stdin`) fail on `main`'s `env-upsert.sh`. Every stub logs its argv, and a
  generated password is on none and in nothing printed; neither is a bind address or a port.
  `scripts/one-rule-for-a-release-tag.unit.test.ts`, 13 cases: `deploy-live.sh --dry-run` and the
  library on the same eleven tags, the same verdicts and the same first sentence; all fail without
  the library. `scripts/a-demo-on-a-real-address.unit.test.ts`, 9 cases; on `main` 6 fail and the
  3 that must go on pass. `scripts/a-password-the-repository-knows.unit.test.ts`, 10 cases; on
  `main` 5 fail, and the 5 that hold `ensure-env-secrets.sh` to never writing the key pass, as
  they must. Twenty-five mutations each turned a guard red: the passwords on `env-upsert.sh`'s
  argv, no `--with-demo` refusal, no refusal of an existing database, `app_user` and the check
  moved after `--from trigger`, the newline not put back, the first line logged reversible, a port
  printed, the OTA stack's ports not compared, its binds not held to `EXPOSURE_ALLOW`, a failed
  check still logging, the check asking over the socket, a published password over an existing
  volume overwritten; the library taking a lightweight tag, wording a refusal its own way, or
  comparing the version with its `v`; the refusal keyed on the exact marker, on any stack, or on
  `WEB_URL`; `ensure-env-secrets.sh` generating the key, another fallback, `DIRECT_URL` left
  literal; and `--stdin` reading nothing.
- **Where it departs from the research.** Resuming is an explicit `--resume`, not a guess from the
  volume. A password is judged against its own volume (`postgres_data`, `clickhouse_data_v2`,
  `minio_data`, `trigger_db_data`). `EXPOSURE_ALLOW` is held to the OTA stack's binds too, which
  the check reads anyway. The ports-in-use check runs on a first run only, since on a resume the
  ports are live's own. The password check asks every pair before its verdict.
  `ensure-env-secrets.sh` never writes `TRIGGER_DB_PASSWORD`, rather than refusing when the volume
  exists: the gate restores only what it persists, so a generated value could be lost while the
  volume keeps it.
- **Waits for.** The merge. Then 0146 T0's name, the version bump, a green gate run on it, and the
  tag cut from a commit that carries this script (live runs from the tag, so the script has to be
  in it). Then the owner's steps before the script, the stand-up, the steps after it, and T0 steps
  5 and 6 recorded here. `ensure-env-secrets.sh` still passes the secrets it generates on
  `env-upsert.sh`'s command line; T2's rest can move it to `--stdin`.

**2026-09-28, later: the owner's answers of 28 September in the stand-up script, and the
review's two nits, on the same branch, not merged.** Nothing has run on live.

- **Live's ports and the kernel's ephemeral range.** The owner chose live's ports inside Linux's
  ephemeral range and reserved them with `net.ipv4.ip_local_reserved_ports`. `stand-up-live.sh`
  now refuses, on a first run and on a resume, every port live publishes that lies in
  `ip_local_port_range` and is not covered by `ip_local_reserved_ports` (single ports and
  ranges, in a list): the nine, `WWW_PORT` while `WWW_LIVE=true` (0139 T10's switch, on its own
  branch; until it lands no script here reads `WWW_LIVE`), and any other `*_PORT` a `ports:`
  entry of `managed.yml` names, the demo's `NEXTCLOUD_PORT` aside. Why, in the script: an outgoing connection can take such a port as its
  source port at the moment Docker binds it, and the container then fails to start with *address
  already in use*. The refusal names the key and the port, the one place the script prints a
  port, and prints the fix: a file in `/etc/sysctl.d` whose `net.ipv4.ip_local_reserved_ports`
  keeps what is reserved now and adds the ports, then `sudo sysctl --system`. It reads the two
  files under `STAND_UP_LIVE_PROC_NET_DIR` (default `/proc/sys/net/ipv4`), and one it cannot read
  is refused, never taken for a port outside the range. The guide's step 2 says it, with example
  ports.
- **`BACKUP_RETENTION_DAYS` is 7 on live (0134 open question 1 (b), *"7 days is ok"*).** The
  script refused anything but `0` on the alpha; it now refuses an empty value, `0`, or anything
  but a whole number above 0, whatever `OWNPACE_STAGE` says, and says the number is the most days
  a dump taken before a deploy is kept, and that taking and deleting the dump are the owner's
  (below). §8g, the guide's step 6 and its *What this does not cover*, the operator runbook's two
  places and `managed.env.example`'s two comments said live sets `0`; they say `7` now. Three
  more places said `0` and were missed here at first (the review below): they say `7` now too.
- **Mail: a real relay from the first day, no catcher (0133).** The script refuses an
  `SMTP_HOST` that is empty or `mailpit`, an `SMTP_PORT` that is empty or not a port
  (`setup-zitadel.sh` takes 1025 when it is empty), and a `NOTIFY_FROM` or `NOTIFY_TO` that is
  empty or has an address ending in `.invalid`, bare or as `Name <address>`, in a list too. The
  guide's step 6 names the relay's values in general terms, with Proton Mail's submission host as
  an example, and puts the token in on stdin; the sign-up step no longer sends you to a Mailpit.
  `MAILPIT_PORT` stays among the nine, for the reason the review below gives.
- **Nit: `EXPOSURE_ALLOW` read as `exposure-check.sh` reads it.** The script's own reading
  refused a list in double quotes or with a space after a comma, which `exposure-check.sh`
  takes, demanded a loopback bind in the list, which it never needs, and passed a list it
  refuses (a name, every interface), which would have stopped the bring-up at its last step. It
  now hands each bind's address to the tag's `exposure-check.sh --from -` as one recorded line,
  so the check that decides reads the list.
- **Nit: `release-tag.sh`'s one refusal in its own words.** *"on origin but not in this clone"*,
  with a second line, is now `deploy-live.sh`'s *"the tag '…' is on origin but not here after the
  fetch."*, word for word. `deploy-live.sh` is not changed. The guard compared first lines only;
  it compares every line now.
- **The guards, and that they fail first.** `scripts/a-first-bring-up-of-live.unit.test.ts` has
  39 new cases (retention 9, mail 11, `EXPOSURE_ALLOW` 6, the ephemeral range 13); all 39 fail
  against the committed script. Its fixture sends mail to a relay, sets 7, reserves live's ports
  in a fixture range, and runs the real `exposure-check.sh` for recorded lines.
  `scripts/one-rule-for-a-release-tag.unit.test.ts` has one new case, a tag origin has and the
  fetch does not bring, which fails on the old words. Twenty-two mutations each turned the cases
  they aim at red, and were put back: no ephemeral check, ranges ignored, the first entry only,
  no lower bound, the site's switch ignored or always on, the demo's port asked, `managed.yml`'s
  ports not read, the fix dropping what is reserved, the check on a first run only, an unreadable
  range taken as none; `0` taken, the catcher taken, `SMTP_PORT` unchecked, an empty sender
  taken, a list's second address or a named address missed; a refused list ignored, the old
  reading of the list; and in `release-tag.sh` the old words, an extra line, and a second line
  reworded.
- **Review of this entry, the same day: one blocking finding and five minor ones, all taken.**
  - *The dump before a deploy is not built.* This entry, the guide, the runbook,
    `managed.env.example` and the script's refusal said live *takes* a copy before each deploy
    and keeps it at most 7 days. Nothing does: `deploy-live.sh` leaves the dump to the owner
    (T6 step 4, before it), and nothing deletes one. Each place now says the decision (0134 open
    question 1 (b), 7 days) and the procedure: the owner dumps before each deploy and deletes
    each dump by its seventh day, and the automatic copy and its deletion are not built yet. The
    refusal says so, and its guard reads `deploy-live.sh`'s own *"It does not … dump the
    database (step 4)"*, so it fails the day a script takes the dump.
  - *Three more places said live sets `0`.* `managed.yml`'s comment on the api's
    `BACKUP_RETENTION_DAYS`, `erasure-timeline.ts`'s two comments and the api's alpha refusal in
    `config-guards.ts` (*"Set it to 0 … as during the alpha"*) say `7` now; the refusal names
    *"7 on ownpace-live, the most days a dump of its databases taken before a deploy is kept"*.
    This is 0134's *Still to change, now that N is set*, recorded on main the same day.
  - *Before a relay: passing mail on by hand* opens with the owner's answer (the relay from day
    one, not used on live), and its *Where it applies* says why it never does, since the script
    refuses `SMTP_HOST=mailpit`. It no longer calls 0133's open question 5 unanswered.
  - *Double quotes.* `env_value` takes off single quotes and not double ones, so `NOTIFY_TO=""`
    passed the empty check as two characters while Compose hands the api nothing, and
    `SMTP_HOST="mailpit"` passed as a relay. Taking the quotes off here would not do:
    `setup-zitadel.sh` reads `SMTP_HOST`, `SMTP_PORT` and `NOTIFY_FROM` with `env_value`, so even a
    real relay in double quotes would reach the identity provider with them. The script refuses
    those three and `NOTIFY_TO` in double quotes, once per key, and says to write it bare or in
    single quotes.
  - *One reason for `MAILPIT_PORT`, and none for `NEXTCLOUD_PORT`.* The bare `docker compose up`
    reason held for Nextcloud too, and `bootstrap-managed.sh` never runs one: it names its
    services. The rule now is that a port is live's when the bring-up starts its service for a
    setting live's `.env` can hold. The catcher starts whenever `SMTP_HOST` is `mailpit`, which
    `deploy-live.sh` does not check, and its default is the OTA stack's; Nextcloud starts only with
    `--with-demo`, which both scripts refuse. A guard reads those premises in the two scripts.
  - *`WWW_LIVE` is 0139 T10's, on its own branch.* The script's comment and the guide now say the
    switch applies once that lands. A guard compares the key and its `true` with `www-live.sh`'s
    `www_live_switch` once a script here reads `WWW_LIVE`; on this branch it is skipped.
  - *The guards.* `a-first-bring-up-of-live` has ten new cases: the refusal's owner's steps, six
    keys in double quotes refused and a relay in single quotes taken, the rule for the ports, and
    the site's switch (skipped here). `a-retention-somebody-stated` has one: the alpha refusal
    names 7 and not *"as during the alpha"*. Thirteen mutations turned the cases they aim at red,
    and were put back: the refusal's old words; `deploy-live.sh`'s header saying it dumps; no
    double-quote check; the quotes taken off instead; a quoted key still asked the checks after
    it; any quote on the raw line refused; Nextcloud started without `--with-demo`; the catcher
    for the demo only; `MAILPIT_PORT` exempted like the demo's; `deploy-live.sh` taking
    `--with-demo`; the switch under another name, or on for another value (with the site branch's
    `www-live.sh` in place, and with a script reading `WWW_LIVE` and no `www-live.sh`); and the
    api's old refusal.

**2026-09-28: T6 (a) and T7 serve and watch the production site (0139 T10)**, built on branch
`claude/ownpace-public-readiness-y7orc6-the-site-deployed-with-live`, not merged. Nothing has run
on the machine. With `WWW_LIVE=true` in live's `.env`, `deploy-live.sh` builds the tag's site and
brings it up as `ownpace-live-www`, after the bring-up and before the exposure check. A site that
does not come up healthy and indexable is a deploy that did not take. Before the checkout, and in a
dry run, it refuses a `www` service in live's project, a missing `WWW_PORT` or `WWW_BIND`, a tag
whose site still has placeholders, and a tag whose full `--public` build refuses for any other
reason (it runs that build on the tag's `site/` in a directory of its own). Without the switch the
deploy is what it was. `box-duties.sh` has a fifth duty, `site` (`www-live.sh check`), and the
service's `TimeoutStartSec` is 110 minutes. T3 (c): `scripts/exposure-probe.mjs` tries
`www.ownpace.eu` only on live's front (an address a production name or `EXPOSURE_PROBE_HOST`
resolves to), never on the host it points at before it is routed, and the new dispatch input
`site_name` (`report` by default, `required` once routed) says whether it must answer. So a
dispatch during live's stand-up is not red for the site. 0139's Status block has the detail.
After a review, on the same branch: T1e's routes gain `www.ownpace.eu` to live's `WWW_PORT`,
which the site step needs and T1e did not list. And live's `WWW_LIVE` stays `false` until the
legal texts are final: with it `true`, a deploy refuses before the checkout while the tag's texts
have placeholders, or, once 0139 T2's #1293 is merged, a version line that says draft, which
every legal text's does today. The app does not move either.

**2026-09-28: the web after T6 (b), built on branch
`claude/ownpace-public-readiness-y7orc6-a-hold-that-says-what-it-did`, not merged.** The T6 (b)
entry left three gaps on the screens "for whoever next works on those screens" (*Open, and
whose*, the web). The owner asked for them to be built.

- **The count the confirm screen starts.** `ConfirmMigration.tsx` started discovery on mount and
  dropped the answer. While a hold is open that answer is the 409 with the operator's sentence,
  and nothing is counting, but the screen went on saying *Scanning your source*. It now keeps a
  refusal and shows it through `serverMessage`, as its refused *Start* does, after *Counting did
  not start:* (`confirm.countError`, EN and NL). Any other refusal of the count shows its own words
  the same way. Under a refusal, with no rows landed, the scanning line is not shown. A count begun
  before the hold still lands, and its rows show above the refusal.
- **The banner's fold.** `pause.hold.why` said new copying starts again by itself once the update
  is done. That is true of the scheduled passes, not of a press the hold refused, which is not
  remembered. It now says scheduled copying starts again by itself, and that anything started
  while copying was paused did not start and must be started again after the update. EN and NL.
- **The operator's hint.** `support.hold.hint` now says the buttons are held too. Its fold,
  `support.hold.hint.why`, says the message is also the answer, word for word, to every button a
  customer presses while the hold is on, and that nothing started that way is remembered. So it
  asks for when copying resumes and to try again after, with step 2's example: the Dutch one in
  NL, the same in English in EN.
- **Comments.** `enqueue-unless-held.ts` said the confirm screen ignores the refusal. It now says
  the screen shows it. `PausedBecause.tsx` says why the hold's fold names a second press.
- **Guards**, in the existing web tests. `ConfirmMigration.unit.test.tsx`, three cases: the
  sentence shows when `discover` answers 409, the scanning line is gone when nothing landed, a
  count that lands still shows. `PausedBecause.unit.test.tsx`, two per language: *by itself* is
  said only of scheduled copying, and the fold says a press made during the hold did not start and
  must be made again. `Support.unit.test.tsx`, three per language: the visible hint names the
  buttons, the fold says the sentence answers them word for word, and it asks for when copying
  resumes and to try again. All 13 were red before the change. Mutations, each red: the count's
  refusal shown as axios's text (1), the refusal swallowed again (3), the scanning line kept over
  a refusal (1), rows hidden behind a refusal (1), the EN fold back to *new copying* (1), the NL
  fold without its second press (1), the NL operator fold without *woord voor woord* (1), the EN
  visible hint back to what it was (1).
- **Not changed.** The box's placeholder, *Back in about an hour.*, still names no retry. The
  bring-up's *Draining first* already asks for the sentence the fold now asks for.

**2026-09-28, later: review fixes to the web after T6 (b), on the same branch.** Four findings,
all taken.
- *The count, once the hold lifts.* The refused count's line stayed after the hold was lifted, and
  nothing on the screen could count again: the count has no button, and *Start* with no rows
  landed skips the refused-files tick (`needsAcknowledgement([])` is false). Only a reload counted
  again. While a count stands refused the screen now reads the hold the banner reads (the same
  `['platform-pause']` query and cache). When a hold it saw open is lifted, it clears the line,
  counts again and starts the polling's five minutes afresh. While the hold is still on, the line
  adds *This screen counts again by itself once copying resumes.* (`confirm.countAgain`, EN and
  NL). A refusal with no hold open (a server fault, a migration not found) is not asked again and
  makes no such promise.
- *Every button, which it was not.* The operator's fold said the message answers every button a
  customer presses while the hold is on. Pausing a migration (`PUT /:mappingId`) and adding a data
  type (`POST /:mappingId/domains`, which enqueues nothing) are not refused, and the count is
  started by the screen, not by a button. The fold now says every button that would start work,
  as step 2 does, and names *Trigger sync*, *Start migration* and a check (NL *Synchroniseer nu*,
  *Start migratie*, een controle), without the count. The banner's second sentence is narrowed the
  same way: *Any copying you tried to start during the pause did not start: start it again after
  the update.* (NL *Kopiëren dat u tijdens de pauze probeerde te starten, is niet gestart: start
  het na de update opnieuw.*).
- *Guards that passed the opposite.* The banner's guard checked fragments, so a line saying a
  refused press starts again by itself passed it. The operator hint's guard checked keywords, so a
  fold denying both claims passed it. Both now pin the sentences word for word in EN and NL: the
  banner's two sentences, and the hint, the sentence about the buttons and the example (in NL,
  step 2's verbatim). A third banner case keeps *by itself* to the scheduled sentence, and a
  third hint case checks the named buttons are the labels the hold refuses. Both opposite-meaning
  lines from the review are now red, as are *every button a customer presses* and the count back
  in the list. `ConfirmMigration.unit.test.tsx` gains two cases: the screen counts again when the
  hold it saw lifts and says so while it is on, and with no hold open it neither promises nor asks
  again. Mutations, each red: no count on the lift, the promise shown without a hold, the promise
  never shown, a count again on any *not held*.
- *Step 2* below said the count the confirm screen starts is refused without a word. It now says
  the screen shows the sentence and counts again when the hold lifts.
- **Still open.** The screen learns of the lift from the banner's read, once a minute, so a *Start*
  pressed in that minute can still go ahead with no rows counted. A count refused for any reason
  other than a hold still needs a reload.

**2026-09-28: T2's rotation script built on branch
`claude/ownpace-public-readiness-y7orc6-passwords-the-repository-no-longer-knows`, not merged.**
The owner asked for T0 step 2 as a script. Nothing has run on the machine; the script has run only
against the stubs in its guard. T0 step 2 is still the owner's.

- **What it does.** `deploy/compose/rotate-db-passwords.sh` has three modes. `--check`, the
  default, changes nothing. It lists the login roles over the socket, names and flags only. It asks
  the controls, `.env`'s own values, over the stack's network and through PgBouncer. It tries the
  three shipped Postgres values against every login role among the owner, by its real name (D2),
  `app_user`, `openmigrate` and `APP_DB_USER`, and does not ask a name that is not a login role.
  It tries ClickHouse's two shipped values with `clickhouse-client` and MinIO's two with `mc`, in
  their own containers, after a control each. It reports `trigger-db`'s value as waiting for T2's
  code, uncounted. Exit 0, 1 when a shipped value opens, 2 when nothing is established. `--sync`
  sets `app_user` and the owner to `.env`'s values in one transaction over the socket, then proves
  both over the network and through the pooler. `--rotate [--with-trigger-stores]` keeps a copy of
  `.env` (mode 0600), makes new values with `openssl rand -hex 24`, writes them with
  `env-upsert.sh --from-env`, sets the roles, proves them and checks that no shipped value opens.
  On a failure after the write, or an interrupt, it copies the kept content back through the link,
  sets the roles back, proves that, and names the step. On success it deletes the copy, says the
  OTA app cannot open new database connections until the containers are recreated, dispatches
  E2E (managed) on `main` when `gh` is signed in (or says to), and prints the line for T0's record.
- **What it refuses.** `--rotate` refuses xtrace, live's marker or a slip of it
  (`stack_may_be_live`), `CI` or `GITHUB_ACTIONS`, a `.env` that is not
  `${MANAGED_ENV_PERSIST_DIR:-~/.persistent/<project>}/.env` (naming both paths and the keys that
  differ), a running `Runner.Worker`, an E2E (managed) run queued or in progress when `gh` is signed
  in, no `env-upsert.sh` or `openssl`, an unhealthy postgres, a control that does not open (it
  points to `--sync`), an owner that is not a login superuser, an `APP_DB_USER` other than
  `app_user`, a login role it does not change that a shipped value still opens (the owner's old
  name after a rename: its own last check would fail every time, so it names the role and step 5
  below, `ALTER ROLE <name> NOLOGIN`, never `DROP`; `--check` gives the same advice for it, not
  `--rotate`), and anything but the project name typed back. `--sync` refuses live too; `--check`
  may run there, for T0 step 5. While it puts things back it ignores INT, TERM and HUP, so a second
  Ctrl-C cannot leave both roles on values stored nowhere; if the putting back cannot complete, it
  keeps the old `.env` (mode 0600) and prints the three steps.
- **How a value travels.** Never as an argument. `docker`, `psql` and `env-upsert.sh` get each
  value in their environment, by name (`-e PGPASSWORD`, `-e DB_ROLES_NEW_…`), and the `ALTER`
  reads it in the container with psql's `\set` and `printf`, with `log_statement` off and
  `log_min_error_statement` at panic. Nothing prints a value or an address.
- **The helper.** `deploy/compose/db-roles.sh`: `db_roles_init`, `_list`, `_ask`, `_set` and
  `_prove`. T2 (b)'s `data` phase is to call the same functions. `bootstrap-managed.sh` is not
  changed here: its `setup-auth.sql` call still puts `PGOPTIONS`' value on argv, and its
  shipped-value note still misses empty values; both are T2 (b)'s.
- **The small fixes.** `zitadel-db-password.sh` passes both passwords by name, not
  `-e PGPASSWORD="$2"`. `seed-managed.sh`'s remedy for a refused owner was a recipe with
  `-U openmigrate` and `ALTER ROLE openmigrate` whatever the owner was called; it now names
  `rotate-db-passwords.sh --sync` and the owner's real name. `env-upsert.sh` takes
  `--from-env <file> KEY …`. `docs/managed-bring-up.md`: *Rotating a secret* says a database
  password needs the role told too, and a new section, *Changing the database passwords*, has the
  owner's procedure. `docs/rls-guide.md` §2 has a row for the script, which acts as the owner
  without composing a URL. `docs/operator-runbook.md` points to it.
- **The guard, and that it failed first.** `scripts/rotate-db-passwords.unit.test.ts`, 37 cases,
  with stubbed `docker`, `pgrep`, `openssl`, `gh` and `pnpm` that record argv and environment, and
  a `docker` stub that keeps each role's password and can stop at a step so a case can signal the
  script there. `pgrep` answers from a process table with the runner's listener in it, and `gh`
  answers only the exact filter for runs that are not completed. On `main` 29 of the first 30
  failed; the one that passed is a text rule with no script to read. Twelve mutations each turned it
  red: the network ask on the loopback (also red in `the-check-postgres-never-made`), the pooler's
  password on argv, no live refusal, a restore that leaves the roles, the shipped values tried
  against `openmigrate` only, no xtrace refusal, the new values to `env-upsert.sh` as `KEY=VALUE`,
  no runner check, no persisted file check, no CI refusal, `zitadel-db-password.sh` back to a value
  on argv, and an `ALTER` without `log_min_error_statement`. The seven cases added after review
  were red first where the script was wrong (the leftover role in `--check` and `--rotate`, a second
  interrupt while putting back). Each of these mutations then turned the guard red: no health
  refusal, the kept copy made mode 644, no INT/TERM/HUP trap, the `gh` filter inverted or narrowed
  to `in_progress`, a `pgrep` pattern that matches the listener or nothing, the restore's traps set
  back to the default, no leftover-role refusal, `--check` sending the leftover role to `--rotate`,
  and the owner counted as a role `--rotate` does not change. `seed-managed.unit.test.ts` now
  expects the new remedy.
- **Not done here.** `trigger-db` is not touched: another change makes it `TRIGGER_DB_PASSWORD`,
  and until then it waits for T2's code. T2 (b), the refusals of shipped values and
  `ensure-env-secrets.sh`'s five stay 📋. Whether the MinIO image carries `mc` was not checked
  (no Docker here); without it, `--check` says so and exits 2.
- **For the owner (T0 step 2).** From `~/ownpace-managed`, once this is merged: `--check`; at a
  quiet time, `--rotate --with-trigger-stores`; dispatch E2E (managed) if the script did not;
  `--check` again after that run; the date and "refused" into T0.

**2026-09-28, later: review nits to the rotation script, on the same branch, not merged.** Two,
both taken, the owner's answer, and a second review's four, all taken.

- **`--check` on live, said outright.** It changes nothing, and T0 step 5 runs it on live (T2's
  step 2 against live), so it runs on any stack; `--sync` and `--rotate` refuse a stack that may
  be live (`stack_may_be_live`) before they ask it anything. Nothing in T0 or T2 says the script
  must refuse live entirely, so the behaviour is unchanged. The header, which is also `--help`,
  now says so in a paragraph of its own (*Which stack*), and `docs/managed-bring-up.md` says it in
  the table and under the procedure.
- **The gate asked again after the prompt.** The `Runner.Worker` and E2E (managed) questions were
  asked only before the prompt, which waits for as long as nobody types. They are one function
  now, `refuse_a_busy_gate`, asked again once the project name is typed and before anything is
  written (the kept copy, the new values, `.env`). A run that started meanwhile is refused, and
  the refusal says it was not there before the prompt. GitHub is asked the second time only when
  `gh` was signed in the first.
- **The guard.** `scripts/rotate-db-passwords.unit.test.ts`, 39 cases. New: *--check runs on
  live's .env and changes nothing, --sync on the same .env refuses, and --help says both*, and *a
  CI job or an E2E (managed) run that starts while the prompt waits, refused once the name is
  typed*, where the stubs' answer changes only once the prompt is on screen. The case that
  dispatches E2E (managed) now expects GitHub asked twice. Against the committed script those
  three were red. Each of these mutations then turned the guard red: `--check` refused on live
  (only the new case caught it), `--sync` let through on live, the *Which stack* paragraph
  removed, the second ask removed, the second ask moved before the prompt, the second ask
  skipping GitHub, and the second ask skipping `pgrep`.
- **The owner's answer.** The owner said *"7: ok"* on 2026-09-28: item 7 of the list they were
  sent that day, which was this script. It is not this plan's open question 7 (*The OTA names*),
  which stays open, and `ota_names` and T3's pass condition stay as they are. T0 step 2, running
  the script on the OTA stack, is the owner's, after this merges (*For the owner*, above).
- **The second review.** Four, all taken. The owner's answer above now says what "7" numbered.
  `docs/managed-bring-up.md`'s `--sync` row says it refuses a stack that may be live; only the
  paragraph under the procedure said so, so the table now says it for all three modes. The three
  cases about live moved out of *--rotate refuses, before anything changes* into a describe of
  their own, *which stack: --check on any, --sync and --rotate never on live*, so a case where
  `--check` runs is no longer reported under `--rotate`'s refusals; the `--rotate` and `--sync`
  ones are renamed to say which mode refuses, and none changed otherwise (still 39 cases).
  `deploy/compose/stack-kind.sh` names `rotate-db-passwords.sh` among the scripts that tell the
  stacks apart and among `stack_may_be_live`'s refusals, which it did not.

**2026-09-28: T3 (d)'s code half, and (c) asks for NetBird's sign-in (0139's work list)**, built on
branch `claude/ownpace-public-readiness-y7orc6-the-visitors-address-from-netbird`, not merged, from
`main` at `96e737df`. Three items of `site/legal/README.md`'s *To build or to do* (#1317, merged to
`main` after this branch's base): *"Visitors' IP addresses in our own logs (privacy §4.5;
ops-trust-proxy (b)): `TRUST_PROXY` in live's `.env`, and both nginx configurations
(`apps/web/nginx.conf.template`, `deploy/compose/www-nginx.conf`) recording the address NetBird
passes on."*; *"Server logs until the part that wrote them is replaced (privacy §9;
ops-log-driver (a), the owner: "needs checking"): the owner runs `docker info --format
'{{.LoggingDriver}}'` on the machine and undoes a journald setting if there is one; the journald
step comes out of `docs/managed-bring-up.md`."*; and *No NetBird sign-in in front of the
service*: *"To check: from outside the NetBird network, a request to each of the four hosts is
answered by the app, the sign-in service, the status page or the website itself, not by NetBird's
sign-in page."* Nothing has run on the machine, and live does not stand.

- **What NetBird does, from its source.** Its reverse proxy ends TLS and connects to the machine
  through the tunnel from its own mesh address (`netbirdio/docs` at `33d1b212`,
  `manage/reverse-proxy/service-configuration.mdx`). Unless the connection it received came from a
  proxy it trusts itself, it drops the visitor's `X-Forwarded-For` and sets it, and `X-Real-IP`, to
  the address the visitor connected from (`netbirdio/netbird` at `002755c4`,
  `proxy/internal/proxy/reverseproxy.go`, `setUntrustedForwardingHeaders`). With SSO its only
  method, a visitor gets a 302 to the identity provider; with a password or a PIN, NetBird's own
  page with 401, whose assets are under `/__netbird__/` (`proxy/internal/auth/middleware.go`,
  `authenticateWithSchemes`; `proxy/web/web.go`). A request over the tunnel from a peer of the
  account may pass SSO with no page at all (`forwardWithTunnelPeer`).
- **Both nginx logs.** The app's `ownpace_combined` gains `"$http_x_forwarded_for"` as its last
  field, after `combined`'s, which keep their places. The website's `www-nginx.conf` had no
  `access_log` or `log_format`, so the image's default applied; it now names `ownpace_site`,
  `combined` with the same last field, on `/var/log/nginx/access.log`, the image's link to the
  container's output. The header is recorded, not believed: no `set_real_ip_from`, whose range
  would be written in the repository. Run on nginx 1.24 here with both files as the image includes
  them: `nginx -t` passes for each, a request carrying `X-Forwarded-For` logs it last on each, the
  app's line still reads `/grant/:link?...`, and the image-style `main` log above them got nothing.
- **`TRUST_PROXY=2` for live.** NetBird's proxy and the web container's nginx, which appends
  NetBird's address. `docs/managed-bring-up.md`'s live settings (step 6) set it and say why;
  `managed.env.example` and `managed.yml` say it beside the key; `stand-up-live.sh` refuses live's
  `.env` without a count of at least 2 (empty names the web container for everybody, 1 NetBird,
  `true` believes any caller). The example keeps it empty, as `a-limit-the-api-was-never-handed`
  requires, and the OTA stack's is not changed.
- **(d)'s check, written.** *One log line of each on live*: from outside the NetBird network, one
  request to `https://app.ownpace.eu/api/version` with `X-Forwarded-For: 192.0.2.1` and one to the
  site, then the API's, the web's and the site's line: the address the request came from first in
  the API's and last in both nginx lines, `192.0.2.1` nowhere. Another of NetBird's addresses in the
  API's line means 3; `192.0.2.1` anywhere means no count is right, written here before the first
  invitation. `docs/managed-bring-up.md`, *After the script*, step 6, with the commands; the stand-up
  script's closing list names it; T3's *The path, written down* has the source. *(Read apart since
  2026-09-29, the entry below: the forged value in nginx's field alone means NetBird appends, and
  2 is still right.)*
- **(c) asks for NetBird's sign-in.** `scripts/exposure-probe.mjs` asks `app.`, `id.`, `status.`
  and `www.ownpace.eu` for the page a visitor asks first (`/`, and the discovery document for
  `id.`), without following a redirect. It passes a 2xx or a redirect that stays on the name, and
  fails a redirect to another host (named by its host, never its query, never when an address),
  NetBird's own page, a 401, 403 or other status, and no answer. `www.` only on live's front, and
  its silence fails only with `site_name` `required`; NetBird's sign-in fails there either way. The
  bring-up's owner's steps (step 5) and the stand-up script's closing list say to switch the
  sign-in off on all four before the first invitation.
- **The journald step out.** `docs/managed-bring-up.md` told the operator to set
  `{"log-driver": "journald"}` and `MaxRetentionSec=1month`, and listed *"the journald log
  driver"* in live's owner's steps. Both now say Docker's default (`json-file`, or `local`), which
  removes a container's output with the container, give `docker info --format
  '{{.LoggingDriver}}'`, and say how to undo a journald setting. `docs/operator-runbook.md` gains
  *Whose address a log line names, and how long it stays*. The appliance's guide keeps its month.
- **Guards, and how they failed first.** Written before the change and run on `96e737df`'s code:
  `scripts/a-sign-in-in-front-of-the-front-door.unit.test.ts`, 24 cases, all 24 red (the probe had
  no `SIGN_IN_PAGES` and no `page`); `scripts/a-visitor-every-log-called-netbird.unit.test.ts`, 11
  cases, 7 red (the four that passed: the app already wrote to the container's output in its own
  format, neither file trusted a range, and Express's own answer for 1 and 0);
  `scripts/a-journal-that-outlived-the-container.unit.test.ts`, 54 cases, 4 red (the bring-up's
  sweep and its three checks; the other docs and both compose files were already clean); three new
  cases in `a-first-bring-up-of-live` (`TRUST_PROXY` empty, 1, `true`), all red. That guard's
  full bring-up case also expects the two new closing steps, red without either sentence (M20,
  M21 below). `a-month-of-container-output` keeps the appliance's half; `exposure-probe`'s fake
  network answers `page`. `scripts/lessons.mjs` indexes `.conf` files, so `www-nginx.conf` has an
  entry in `docs/LESSONS.md`.
- **Twenty-one mutations, each red, each restored.** The app's field removed; the site's
  `access_log` removed; the site's field removed; a `set_real_ip_from` with a range; the bring-up's
  `TRUST_PROXY=1`; an off-host redirect taken for the service; NetBird's page marker ignored;
  `www.` never asked; `www.` asked wherever it points; the whole Location printed; the real
  network following redirects; `www.`'s silence failed whatever `site_name` says; no answer
  passed; a 401 passed; the journald step back; the owner's steps without the check; a journald
  `logging` block on the API in `managed.yml`; the stand-up letting 1 through; the stand-up not
  checking `TRUST_PROXY`; the closing list without NetBird's sign-in (M20, which first survived a
  test filter that ran the wrong cases and went red with the right one); without the log check
  (M21).
- **For the owner, before the first invitation.** In NetBird, no SSO, password, PIN or header
  authentication and no NetBird-Only Access on `app.`, `id.`, `status.` and `www.ownpace.eu`;
  then the probe, dispatched, passes them (0139, item 8). On the machine, `docker info --format
  '{{.LoggingDriver}}'` prints `json-file` or `local`. `TRUST_PROXY=2` in live's `.env`, and (d)'s
  check once live stands.
- **Not in this change.** The comment beside privacy §4.5 on `main` (#1317) says the app's nginx
  *"takes the real client address from NetBird's header"*; it records the header as a field of its
  own instead, and that comment follows when this merges with `main`. The sign-in service's and the
  status page's own logs are not in the README's item and are not changed. The OTA stack keeps an
  empty `TRUST_PROXY`.

**2026-09-29: review fixes to T3 (d)'s code half and (c)'s sign-in check, on the same branch, not
merged.** Eleven findings, three major and eight minor, all taken. `main` was merged into the branch
first (`b8629512`), because #1317 had merged after the branch's base and 0139's Status block
conflicted: both new entries kept. Nothing has run on the machine, and live does not stand.

- **The API names the visitor only because the app's nginx appends to the header, and nothing
  held that line** (major). `location /api/`'s `proxy_set_header X-Forwarded-For
  $proxy_add_x_forwarded_for;` could become `$remote_addr`, which hands the API NetBird's address
  alone, so with 2 it names NetBird for every visitor, and every guard stayed green: the Express
  check ran on a hand-written header. `a-visitor-every-log-called-netbird` now reads the block,
  asserts that one directive, and builds the header Express is given from it.
- **A visitor's public address in the gate's public job log** (major). Both nginx lines end with
  the visitor's own address now, and `bootstrap-managed.sh`'s `explain_failure` prints the web
  container's first and last lines on a failure, through `own_address_redact`, which hid only this
  machine's addresses and the mesh's range. `own-addresses.sh`'s program now also replaces an
  access line's last field with `<client-ip>`, whatever it holds but the `-` of a request without
  the header, IPv4, IPv6 or a chain; `redact-evidence.sh` uses the same program. Only that field: a
  public-looking address elsewhere, such as a browser's version, is left. The visitor guard makes
  a line from each file's own `log_format` and holds it to the filter; the public-log guard and the
  redactor's own test carry access lines.
- **The journal still read as a source of container output** (major). The breach procedure's step
  2 copied the containers' output with `journalctl`, and the bring-up's audit section pointed a
  collector at the journal; with Docker's default the journal holds none of it, so a responder
  copied nothing and lost the evidence at the next deploy. Step 2 now copies each stack's output
  with `docker compose ... logs --no-color --timestamps` first, before any deploy, restart or
  recreate; the audit section says a collector reads Docker's output, and a task run's goes with
  its container; `docs/operator-runbook.md` says how to keep a container's output past a deploy.
- **The journald sweep, widened** (minor). It matched three phrases in `docs/*.md`; `sudo dockerd
  --log-driver=journald`, *"Set the daemon log-driver to journald"* and `{"log-driver":
  "journald"}` in the stand-up's closing list all passed. It now takes each sentence, whitespace
  folded, and fails one that names journald and the log driver together unless it says to take the
  `"log-driver"` line out, in the managed guides and in `deploy/compose/*.sh`; and it fails a
  `journalctl` in a managed guide that asks for no unit or identifier of its own, or for a
  container's field. **`stand-up-live.sh` now asks the machine**: `docker info --format
  '{{.LoggingDriver}}'` must print `json-file` or `local`, before anything changes, with the way
  to undo it in the refusal; a daemon that does not say is refused too.
- **0129 still said managed container output is kept 30 days** (minor). A dated entry in 0129's
  Status, its T3 row and a note in its §1: the managed half withdrawn, the appliance keeps its
  month.
- **`local` is not Docker's default, and it has a size limit** (minor). The bring-up, the runbook
  and 0139's row say `json-file` is the default, with no limit of age or size, and that `local`
  rotates by size (about 100 MB per container by default), so lines can go sooner, never later.
- **(d)'s reading rule went further than Express** (minor). The forged value in nginx's last field
  alone means NetBird appends to the header, and 2 is still right; the API's line and the nginx
  lines are now read apart, in the guide's step 6 and in T3 below, and the website's request
  carries the forged header too, which the visitor guard checks.
- **`TRUST_PROXY` had no upper limit** (minor). A count above the proxies there believes the
  leftmost entry, which the caller writes. `stand-up-live.sh` takes 2 or 3 and nothing else.
- **The sign-in guard has 24 cases, not 25** (minor). Corrected in the entry above and in 0139's.
- **Two edges of the sign-in check** (minor). A redirect on the same name into `/__netbird__/`
  failed, but its words said *"to another host"* and no case held it (removing the check left
  every guard green); it now fails as NetBird's own page. A redirect with no `Location` was taken
  for the service answering itself; it now fails as not the service.
- **The legal texts, after the merge** (minor). The comment beside privacy §4.5, in both files,
  says what is built instead of *"takes the real client address from NetBird's header"*; §9's
  comment on server logs and `site/legal/README.md`'s *«LOG_RETENTION»* row say the step is out;
  the README's three items and 0139's item 8 say what is built and what is still the owner's.
- **Guards, and how they failed first.** Written before the fix and run on the branch after the
  merge: `a-visitor-every-log-called-netbird` 21 cases, 7 red (the six lines through the filter,
  and the website's request without the forged header);
  `a-public-log-that-named-the-machine-it-ran-on` 18 cases, 5 red (every path a filtered log
  takes); `redact-evidence` 12 cases, 1 red;
  `a-journal-that-outlived-the-container` 142 cases, 6 red (the two `journalctl`s, the owner's
  step that no longer fits the stricter sweep, the breach procedure's and the audit section's
  sources, `json-file` named the default); `a-sign-in-in-front-of-the-front-door` 27 cases, 3 red;
  `a-first-bring-up-of-live` 167 cases, 6 red (three drivers, a daemon that does not say, and
  `TRUST_PROXY` 4 and 22). 28 of 387 red. The `/api/` directive's case passed, since the line was
  right; each guard gap was shown the other way: the review's regression applied, the old guard
  green and the new one red, eleven times (the `/api/` header as `$remote_addr`, 11 of 11 green
  and 3 of 21 red; the visitor rule left out, 18 of 18 and 11 of 11 green, 5 of 18 and 1 of 12
  red; the breach procedure's `journalctl` back, and the audit section's; J1, J2 and J3, each 54
  of 54 green and red on the new; the same-name redirect into `/__netbird__/` taken for the
  service, 24 of 24 green and 2 of 27 red, and no `Location` taken for it; the website's request
  without the forged header).
- **Eighteen mutations, each red, each restored.** The visitor rule left out (12 red); the rule
  IPv4 only (8); `/api/`'s header as `$remote_addr` (3) and as `$http_x_forwarded_for`, which
  Express alone would have passed (3); the stand-up taking any count of 2 or more (2), journald (1),
  and a daemon that does not say (1); a 3xx with no `Location` passed (1); a same-name redirect
  into `/__netbird__/` passed (2); its old words (2); the breach procedure's `journalctl` back (1);
  the breach procedure without the website's output (1); the audit section's `journalctl` back (2);
  J1, J2, J3 (1 each); the website's request without the forged header (1); `local` called a
  default again (1).
- **Still the owner's, unchanged:** NetBird's sign-in off on the four names, then a dispatch of the
  probe that passes; `docker info --format '{{.LoggingDriver}}'` on the machine; and (d)'s check
  once live stands.


| Task | Status | Notes |
|---|---|---|
| T0 The steps on the reference machine, before the first invitation | ⏳ **Owner**; step 2 ✅ **done by the owner 2026-10-05**: *"2026-10-05: the OTA stack's database passwords changed; the shipped values refused."*; step 2's `trigger-db` part ✅ **done by the owner 2026-10-05**: *"2026-10-05: the OTA stack's database passwords changed, trigger-db's with them; the shipped values refused."* | §3. In order: T1 in place, the OTA stack's passwords changed, live stood up without the demo (its database passwords set by the owner, D8), the production names routed, the checks run (live's networks among them, D9), the exposure probe from off the mesh. The outcome is written in this block. |
| T1 Container names, networks and scripts take the stack from the project name | ✅ **done** in #1233, merged 2026-09-27 (`8272c483`) — *was:* 🔨 **Built on branch `claude/ownpace-public-readiness-y7orc6-a-stack-named-by-its-project`, not merged** (2026-09-27); 📋 Decided 2026-09-24 (D7, D9) | §3. **The first task; nothing below can start before it.** 17 fixed `container_name` values, one network literal in `managed.yml` (`DOCKER_RUNNER_NETWORKS`, the network task runs join), `ownpace-db` in 7 scripts, `trigger-api` in 8 and the project name in 9, and `ownpace-managed_` volume or network names on 13 lines in six files (that network literal and `reset-trigger.sh`'s volume among them). Compose's own two networks already follow the project (D9). A guard fails on a fixed stack name and on any hard-coded `ownpace-managed_` name. The old options A, B and C are ⛔ superseded and kept in §3. |
| T1b `ownpace-live`: its own checkout, `.env` and ports, and no demo | ✅ **The stand-up script merged** in #1309 on 2026-09-28 (`4991094a`): `deploy/compose/stand-up-live.sh`, T1b to T1e's first bring-up; the stand-up itself ⏳ the owner's, from 0146 T0's tag — *was:* 🔨 built on branch `claude/ownpace-public-readiness-y7orc6-a-first-bring-up-of-live`, not merged (2026-09-28); *earlier:* 📋 **Decided 2026-09-24** (D7, D8) | §3. `~/.persistent/ownpace-live/.env`, fresh secrets from its first bring-up, its own `*_PORT` values (`MAILPIT_PORT` among them), never `--with-demo`. The four database passwords and `TRIGGER_DB_PASSWORD` are set before the first bring-up (D8): by the owner, or generated on the machine by the stand-up script, which keeps what the owner set. *2026-10-05: T2's code (#1504, merged 2026-10-05) makes `ensure-env-secrets.sh` generate the four while their volumes are new; since step B (built 2026-10-05, not merged) `TRIGGER_DB_PASSWORD` too, while `trigger_db_data` is new. `stand-up-live.sh` keeps its own list of the same five.* |
| T1c Its own Trigger.dev plane | ✅ **Its steps in the stand-up script**, merged in #1309 on 2026-09-28 (`4991094a`) — *was:* 🔨 built on branch `claude/ownpace-public-readiness-y7orc6-a-first-bring-up-of-live`, not merged (2026-09-28): the refusals of a shared port, profile or API origin, and the two stops; the account, organisation and project are the owner's, at the stand-up; *earlier:* 📋 **Decided 2026-09-24** (D7) | §3. Its own account, organisation and project, CLI profile, access token and `REGISTRY_PORT`. Never the OTA plane, which the nightly gate restarts. |
| T1d Its own identity provider at `id.ownpace.eu` | ✅ **Checked by the stand-up script**, merged in #1309 on 2026-09-28 (`4991094a`) — *was:* 🔨 built on branch `claude/ownpace-public-readiness-y7orc6-a-first-bring-up-of-live`, not merged (2026-09-28): it refuses a provider not at `id.ownpace.eu` on 443, secure, TLS ended in front, and asks the issuer after the bring-up; the provider comes up at the stand-up; *earlier:* 📋 **Decided 2026-09-24** (D7) | §3. Its own masterkey and mail relay (0133). The web image is built with live's issuer, which is a build-time value. |
| T1e The production names routed to live | ✅ **done by the owner**, `www.ownpace.eu` last, on 2026-10-28, once the domain registrar's web redirect for `www` was removed. The outside probe of 2026-10-29 reads 443 over TLS on all four names and `https://id.ownpace.eu` as the issuer (Status, 2026-10-29) — *was:* ⏳ **Owner** (D7), and now **before** the bring-up (2026-09-28): it reaches `id.ownpace.eu` by its name, and the stand-up script refuses while the three names do not resolve from the machine — *was:* ⏳ **Owner** (D7), after live was stood up (T0 step 4) | §3. NetBird routes from `app.ownpace.eu`, `id.ownpace.eu` and `status.ownpace.eu` to live's ports, and from `www.ownpace.eu` to live's `WWW_PORT` once live serves the site (0139 T10). This answers 0091 T4. |
| T1f Every port that need not be reachable bound to 127.0.0.1, in both stacks | ✅ **done** in #1236, merged 2026-09-27 (`528d1308`), with T3 (a); the task build's way to the API on loopback followed in #1253 (`5ee41045`) — *was:* 🔨 **Built on branch `claude/ownpace-public-readiness-y7orc6-ports-published-on-purpose`, not merged** (2026-09-27), with T3 (a); 📋 **Decided 2026-09-24** (D7) | §3, T3. Containers reach ports the host publishes through the Docker gateway, so each stack can reach the other's. **Merge precondition in the Status block: the OTA stack's binds are set first, and the site is recreated by hand after.** |
| T1g Live is deployed by hand from a tag; CI never touches it | The code half ✅ **done** in #1265, merged 2026-09-28 (`c292fffb`); live's own deploys are T6 (a) — *was:* 🔨 the code half built on branch `claude/ownpace-public-readiness-y7orc6-a-gate-that-leaves-the-alpha-alone`, not merged (2026-09-27); 📋 **Decided 2026-09-24** (D7); the code 📋 **Proposed** | §3. The OTA stack keeps following `main` nightly. The procedure is T6; tags are 0146's. The marker's name, `STACK_KIND=production`, is defined once in `deploy/compose/stack-kind.sh` (2026-09-27, with 0143 T9's script), and this task's refusals source it. Built: the gate's refusal (`refuse-live-env.sh`, in the restore, before its first copy), the reader's refusal of live's marker on the OTA project, and the runbook's and release checklist's wording; the Status block says how. |
| T2 Database passwords the repository does not contain | ✅ **done**: step B, T2's last code, in #1527, merged 2026-10-05 (`e1e2b22a`): `TRIGGER_DB_PASSWORD` refused on a real address like the four, noted on localhost, generated while `trigger_db_data` is new, and `managed.yml`'s fallback kept as the four keep compose's defaults. With it T2 is done, for the five keys; nothing for the owner to do on the OTA stack, whose `.env` holds the value the rotation wrote — *was:* step B 🔨 built on branch `claude/ownpace-public-readiness-y7orc6-the-tasks-database-key-is-required`, not merged (2026-10-05); *earlier:* Step B ⏳ (the key required, generated while `trigger_db_data` is new, and refused on a real address like the four), after the `trigger-db` second half's step A (the rotation learns it, `--with-trigger-stores`, and the bring-up's trigger phase holds its role to `.env`), ✅ **done** in #1521, merged 2026-10-05 (`e8b01259`), and the owner's run of it on the OTA stack, ✅ **done 2026-10-05** (E2E (managed) #242 green, `--check` exits 0). The bring-up's code, (b) and the refusals of shipped values, for the four keys, ✅ **done** in #1504, merged 2026-10-05 (`5e2e32eb`); the E2E (managed) run the owner's rotation dispatched was green (#237). The OTA stack's change (T0 step 2) ✅ **done by the owner 2026-10-05**. The rotation script ✅ **done** in #1307, merged 2026-09-28 (`83eb73ed`). The `trigger-db` first half ✅ **done** in #1309, merged 2026-09-28 (`4991094a`): `TRIGGER_DB_PASSWORD`, falling back to today's literal — *was:* the bring-up's code 🔨 built on branch `claude/ownpace-public-readiness-y7orc6-a-password-the-repository-knows`, not merged (2026-10-05); the `trigger-db` second half ⏳ split off 2026-10-05 (the session's call, to keep the gate running); the code 📋 **Proposed**; 🔨 the `trigger-db` part built on branch `claude/ownpace-public-readiness-y7orc6-a-first-bring-up-of-live` (2026-09-28); 📋 **Decided 2026-09-24** (D2, D3) on the machine | §3. The OTA stack's roles held the shipped values until the owner changed them on 2026-10-05 (T0 step 2), with `ALTER ROLE`, because `.env` does not reach a role that already exists. On live the owner sets them in its `.env` before its first bring-up (D8, T1b). The bring-up sets the roles from `.env`, and refuses shipped values on a real address. |
| T3 "Not reachable from the internet", checked | (b) the exposure check and (c) the outside probe ✅ **done** in #1271, merged 2026-09-28 (`6088f469`); (b) runs with each `deploy-live.sh` on live since 2026-10-27/28, and (c) has been dispatched since 2026-10-28. (c) passes since 2026-10-29 (runs 40833492206 and 40835664486, and run 42448301600 of 2026-11-08, dispatched by the owner on `200185fd` with `ota_names=report` and `site_name=required`): the front's own port 5432 is a note behind PostgreSQL's handshake, ✅ **done** in #1730, merged 2026-10-29 (`e8dd2c1e`), and the owner set `EXPOSURE_PROBE_FRONT_PORTS=5432` (Status, 2026-10-29); on 2026-11-21 five more ports, which NetBird's shared proxy holds for someone else, failed it, and the owner listed them, with the Trigger.dev dashboard's certificate as a second tripwire, ✅ **merged** the same day as #2020 (`4c5384dd`) (Status, 2026-11-21); (c) asks live's form that founds an organisation for 404 (0135 T1's ask) ✅ **merged** as #1753 on 2026-10-31 (`d669141d`), and holds the app's headers through the front to the template at live's commit (0158 T4) ✅ **merged** as #1845 on 2026-11-08 (`0536708e`): both first asked, and passed, in run 42448301600, which recorded the OTA names in report mode, as the owner chose (open question 7), and held `www.ownpace.eu` to live's front (Status, 2026-11-08, later still; *was:* the form not yet dispatched since #1753 (Status, 2026-11-01, later); *earlier:* 🔨 built 2026-10-31 on branch `claude/ownpace-public-readiness-y7orc6-exposure-probe-registration`, not merged); (a) the binds ✅ **done** in #1236, merged 2026-09-27, with #1253; (d) the path a tester's request takes, **its code half** ✅ **done** in #1362, merged 2026-09-29 (`bfdfbf66`), with its review's fixes: live's `TRUST_PROXY=2` (the stand-up takes 2 or 3 and nothing else), both nginx logs record the address NetBird passes on, the gate's public log filters it out, and the check *one log line of each on live* written, its lines read apart; the check itself waits for live to stand (T1b to T1e); (c) asks the four names for NetBird's sign-in, in the same merge (0139, item 8); (b) accepts the owner's containers that are not Ownpace's by name, in #1534 and #1538, merged 2026-10-06 and 2026-10-07 — *was:* (b) and (c) not yet run on the machine or dispatched; (d)'s code half 🔨 built on branch `claude/ownpace-public-readiness-y7orc6-the-visitors-address-from-netbird`, not merged (2026-09-28, review fixes 2026-09-29); *earlier:* (d) 📋 **Proposed**, waits for live to stand (T1b to T1e); *earlier:* (b) and (c) 🔨 built on branch `claude/ownpace-public-readiness-y7orc6-a-port-nobody-meant-to-open`, not merged (2026-09-28); 📋 **Proposed** (D2, D4, D7); (a) the binds 🔨 **Built on branch `claude/ownpace-public-readiness-y7orc6-ports-published-on-purpose`, not merged** (2026-09-27) | §3. A loopback default for the eight ports published on all interfaces (seven in `managed.yml`, the site's one), in both stacks (T1f). A check on the machine after every deploy, a probe from outside that includes the production names, and the path a tester's request takes, written down. Before the first check and probe the owner sets `EXPOSURE_ALLOW` in each stack's `.env` to every address any container on the machine is published on (both stacks' `*_BIND` values, the site's `WWW_BIND`, the demo's `STALWART_BIND`; commas, no space), and the repository variable `EXPOSURE_PROBE_LIVE_PORTS`. |
| T4 A stack that does not say it is production does not start | ✅ **done** in #1472, merged 2026-10-04 (`fb5a1336`); 📋 **Decided 2026-10-04** by the owner: every stack names its mode, the OTA stack runs *"Development, said explicitly"*, and a live `.env` without `ALERT_ENABLED=true` is refused (*"Refuse to deploy"*, 0142 T0); rejected: *"Production on both"* (the first proposal), *"Warn only"*, *"Leave as is"* — *was:* 🔨 **Built** on branch `claude/ownpace-public-readiness-y7orc6-a-stack-that-names-its-mode`, not merged (2026-10-04); 📋 **Proposed** (production on both) | §3. `managed.yml` takes `${NODE_ENV:?…}`, no default. The example keeps `production`. The gate writes `development` into the OTA stack's `.env` when it gives no value, before its backfill. `stand-up-live.sh` and `deploy-live.sh` refuse a live `.env` whose `NODE_ENV` is not `production` or whose `ALERT_ENABLED` is not `true`, and a line either does not read; `deploy-live.sh` also asks the api container. |
| T4b An issuer without an audience does not start (added 2026-10-04; no workplan owned it) | ✅ **done** in #1472, merged 2026-10-04 (`fb5a1336`), with T4; stated in the plan, no owner decision needed — *was:* 🔨 **Built** on branch `claude/ownpace-public-readiness-y7orc6-a-stack-that-names-its-mode`, not merged (2026-10-04) | §3. The API refuses to start when `JWT_ISSUER` is set and `JWT_AUDIENCE` is empty, on every stack and whatever `NODE_ENV` says, and its verifier never passes an empty audience. Both stacks get `JWT_AUDIENCE` from `setup-zitadel.sh`, so nothing changes there. |
| T5 No demo in the alpha, and the values that left the machine replaced | ✅ **Closed for live 2026-09-24** (D7), and the refusal of `--with-demo` on live ✅ **done** in #1309, merged 2026-09-28 (`4991094a`) (*was:* 🔨 built on branch `claude/ownpace-public-readiness-y7orc6-a-first-bring-up-of-live`, not merged); 🅿️ **Parked for the OTA stack (trigger: 0026 row 24's own, the OTA stack stops being a demo)** — *was:* the refusal 📋 **Proposed** | §3 and §4. Live never had the demo or its values, so there is nothing to replace. `bootstrap-managed.sh` refuses `--with-demo` on a `.env` that is, or could be, live's (`stack_may_be_live`). Routes (a) and (b) are kept for the OTA stack. |
| T6 One way to deploy live, from a tag | Step 4, the copy before the update, ✅ **done** in #1361, merged 2026-09-29 (`b65da810`): `deploy-live.sh` takes it with `copy-before-update.sh` (0139, rec-copies (a)), with the review's fixes of 2026-09-29 (a tag without the scripts live is kept by refused, the rollback's `since`); (a) `deploy-live.sh` ✅ **done** in #1277, merged 2026-09-28 (`2cfe7cd6`), with 0146 T5 (a), first run on live 2026-10-27/28 for `v0.2.0-alpha.2`, with the rollback by day 6 rehearsed to `v0.2.0-alpha.1` and alpha.2 deployed again (Status, 2026-10-29), and on 2026-10-30 for `v0.2.0-alpha.3`, in two runs, took at 23:44:35 UTC (Status, 2026-10-31); (b) ✅ **done** in #1232, merged 2026-09-27: every enqueue in the API goes through one function that answers 409 with the hold's sentence; the three web gaps (b) left ✅ **done** in #1284, merged 2026-09-28 (`f7a7a270`); the images a tag builds on the machine, built among the script's refusals before anything moves, ✅ **done** in #2413, merged 2026-12-19 (`95f156b2`), for alpha.34, from the deploy after the one that moves live onto the first release that carries it (Status, 2026-12-19). The procedure's steps on the machine are the owner's, once live stands (T1b) and 0146 has cut a release tag — *was:* step 4 🔨 built 2026-09-28 on branch `claude/ownpace-public-readiness-y7orc6-one-copy-before-each-update`, not merged; (a) 🔨 built on branch `claude/ownpace-public-readiness-y7orc6-a-deploy-from-a-named-tag`, not merged (2026-09-28); (b) ✅ **done** in #1232, merged 2026-09-27; the procedure and (a), `deploy-live.sh`, 📋 **Proposed** (D1, D5, D7) | §3. Hold, drain, a tag, bring-up without the demo, checks, lift. Replaces three procedures that disagree. With 0146. (a) is the deploy script, (b) the hold at every door. The Status block (2026-09-28) says how (a) was built. |
| T7 What the gate does for the OTA stack, done for live | The drill off live, its duty replaced by the copy's backstop `copies`, ✅ **done** in #1361, merged 2026-09-29 (`b65da810`) (0139, rec-drill (a)), with the review's fixes of 2026-09-29 (6 days less an hour, each file by its own age); ✅ **done** in #1276, merged 2026-09-28 (`b2e63ab0`): `box-duties.sh`, `setup-zitadel.sh --token-only` and `--count-organisations`, and a user timer in the bring-up; waits for live to stand (T1b to T1e, from 0146 T0's tag) and for the owner to install the timer; ✅ **done** in #1664, merged 2026-10-21 (`6bd020f6`): a failed run mails the owner (`OnFailure=`, 0142 T3), and each run leaves a record the box checks read; live takes it with its next tag — *was:* a failed run's mail 🔨 built 2026-10-21 on branch `claude/ownpace-public-readiness-y7orc6-owner-told`, not merged; the drill off live 🔨 built 2026-09-28 on branch `claude/ownpace-public-readiness-y7orc6-one-copy-before-each-update`, not merged; 🔨 built on branch `claude/ownpace-public-readiness-y7orc6-a-duty-the-gate-used-to-do`, not merged (2026-09-28); 📋 **Proposed**, with T1b | §3. The identity provider's provisioning token, the Trigger.dev database drill (until 2026-09-28; since then the copy's backstop, 0139), T3's check and 0135's organisation count, on a timer on the machine, for live. |
| T8 The gate gets a stack of its own on the same machine | ⛔ **Superseded 2026-09-24** by D7 | §3. The second stack is live, not the gate's. Its parts moved to T1, T1b and 0143. |
| T9 An update proven without the owner's wait (added 2026-10-27; the owner, 2026-10-28: *build both*, one draft PR for alpha.3, merged only after live runs `v0.2.0-alpha.2`) | ✅ **done** in #1724, merged 2026-10-28 (`24864dcc`), after E2E (managed) run 40691667564 and E2E (self-hosted) run 40695344152; it reached live with the alpha.3 tag on 2026-10-30 (Status, 2026-10-31): of the steps in the entry of 2026-10-27, 2 and 4 done; 1 replaced, the copy before alpha.2 removed by hand before the deploy; 5 and 6 do not apply, since no migration has run on live and both copies were removed by hand; 3 not done, and nothing owed: the owner read no `LIVE_PASS_CHECK_MIGRATION` line in live's `.env` (2026-10-31/11-01), so `live-pass-check.sh` refuses before it asks Docker (exit 2, `deploy/compose/live-pass-check.sh`:116-119) and nothing else reads the key (Status, 2026-11-01; *was:* 3 not recorded); `COPY_DELETE_WHEN_PROVEN` is `true` again *(2026-11-08: `false` from alpha.4's deploy of 2026-11-04 until the owner removed both of its copies on 2026-11-08, and `true` since; Status, 2026-11-05 and 2026-11-08)* — *was:* it reaches live with the alpha.3 tag, then ⏳ **Owner**: the steps in the entry of 2026-10-27; 🔨 **Built** on branch `claude/ownpace-public-readiness-y7orc6-live-pass-check`, not merged (2026-10-27); merges only after live runs `v0.2.0-alpha.2` | §3 T6 steps 8 and 9, with 0139 rec-copies (a) and 0142 T3. (a) Live's box checks run `copy-before-update.sh delete-if-proven` every ten minutes: `delete`'s own rule, and stricter: no hold on, the checkout at the commit that took, a data type of a proving pass's migration completed, an hour after the hold was last lifted, nothing outside the copy's note, and `COPY_DELETE_WHEN_PROVEN` not false. They delete as `delete` does and mail *Update proven* once. (b) `deploy/compose/live-pass-check.sh` starts one pass on `LIVE_PASS_CHECK_MIGRATION` through *Sync now*'s own gates and enqueue (`pressSyncNow`, moved to `routes/migrations/sync-now.ts`), refuses while the hold is on or the tick's caps are full, and says within 15 minutes how it ended. |

## 1. What there is today

**One stack, two writers.** `deploy/compose/managed.yml` pins the project name
(`name: ownpace-managed`) and gives 17 services a fixed `container_name`. So the operator's
checkout (`~/ownpace-managed`, AGENTS.md) and the gate's checkout on the self-hosted runner drive
the same containers and volumes. The documented arrangement also gives them one `.env`: the gate
restores `~/.persistent/ownpace-managed/.env` into its checkout on every run and copies it back
once it has filled it in, before the bring-up, and the operator's checkout is a symlink to that
file (`docs/managed-bring-up.md`, *One box, one stack, one `.env`*). E2E (managed) #195 most
likely shows the two writers meeting. On 2026-09-23, at 08:56 UTC, something outside the run
recreated the API container mid-run, *"most likely a deploy on the same box"* (commit 7eeaeee).
The gate is scheduled for 03:30 UTC, and GitHub has started it hours late. D7 leaves this as it is
for the OTA stack, and keeps testers off that stack.

**What the nightly gate does to that stack.** `.github/workflows/e2e-managed.yml` runs on
`cron: '30 3 * * *'` and `runs-on: [self-hosted, linux, arm64]`. In order:

1. It restores the shared `.env` and runs `ensure-env-secrets.sh`. It then fills any key
   `managed.yml` marks required that the file still lacks, from `managed.env.example`. It adds a
   placeholder client pair for Google, Dropbox, Microsoft and the Google sign-in provider wherever
   the file has none (`env-upsert.sh --if-absent` fills a key that is missing *or empty*). Then it
   copies the file back. The product reads a pair with both halves set as a configured deployment client
   (`microsoftDeploymentClient` returns a client whenever both are non-empty), and
   `setup-zitadel.sh` adds a Google sign-in provider when `IDP_GOOGLE_CLIENT_ID` and its secret
   are set. So a provider the owner has not configured ends up carrying the gate's placeholder, in
   the stack the gate restores. Whether the OTA stack's file holds any of these cannot be seen
   from here. Live's `.env` is never restored by the gate (T1g), so it never gets them.
2. It runs `bootstrap-managed.sh --from data --with-demo --no-smoke`:
   - The `demo` phase starts the demo Stalwart and Nextcloud and seeds the two demo tenants. They
     have fixed ids, and their credentials are in this repository. The bring-up says of
     `--with-demo`: *"A real deployment must not use it"*.
   - The `trigger` phase brings Trigger.dev up at the checkout's tag.
   - The `app` phase runs `setup-zitadel.sh` against the stack's identity provider. It then runs
     `up -d --build --wait` for the API and web app from the checkout. The API runs both
     migration chains at boot.
   - The `tasks` phase re-uploads the task environment and deploys the checkout's task bundle.
3. It runs `setup-zitadel.sh` a second time, seeds the demo IMAP source and checks the pooler.
4. It runs `trigger-version.sh drill`, which dumps `triggerdb`, restores the dump into a throwaway
   database and compares the two. This is the only dump the run takes, and it comes after the
   redeploy.
5. It runs the acceptance smoke. The smoke creates four people and a throwaway sign-in
   application in the identity provider. It grants `IAM_LOGIN_CLIENT` to the provisioning user,
   which the smoke's own comment calls *"the right to impersonate"*. It appoints one of the four
   operator for part of the run, a row its own comment calls *"a standing reader of every
   tenant's metadata"* if it outlives the run. It files access requests and grants one, which
   creates an organisation and an owner invitation. It drives verify and apply on the demo
   tenants, then takes all of it back. If a run dies before the take-back, what it created stays
   until the next run's sweep.

The run has no hold, no drain and no dump of the application database. It does not `down -v`, so
tenant data is not wiped. So, stated exactly: yes, the gate rebuilds and redeploys the same
compose project from `main`, with `--with-demo`, and without a drain or a backup. Image bumps on
`main` reach the same planes. The identity provider *"migrates its schema on boot on the
persistent stack"* (0119), and a Trigger.dev version bump is one way, as the drill's own comment
says. Under D7 that is acceptable for a demo stack, and it is the reason testers are not on it.

**The repository's own rule.** The runbook says *"before the first non-demo tenant is onboarded,
CI and production must not share this machine"* (*This box also runs CI*), and
`docs/release.md` carries the same checklist item. A tester is a non-demo tenant. (Since T1g's
code half, 2026-09-27, both name the alpha as the one exception, under D7's conditions.) The runbook
names the class of problem as *"CI and production share a Docker daemon"*, and D7 keeps them on
one daemon: live, the OTA stack and the runner. SECURITY.md says of the runner: *"trusted
workflows only (docker socket + root = RCE risk)"*. Pull requests run on GitHub-hosted runners,
and a push to `main` runs `ci.yml`'s jobs and `security-scan.yml`'s on the self-hosted one.
*2026-11-08: not during the alpha. They run on GitHub's hosted arm64 runner, and the repository
variable `CI_PUSH_ON_SELF_HOSTED`, set to `true`, sends them back (open question 1).*
`ci.yml` does not reference `managed.yml`. `e2e.yml` brings up the appliance's stack, whose own
port defaults to loopback (`SELFHOST_BIND`). The dev Stalwart and Nextcloud it starts beside the
appliance are published on every interface, on free ports it picks, until its cleanup step
removes them.

**What is published, and on which interfaces.** Seven ports in `managed.yml` have no host
address, so Docker publishes them on every interface:

- Postgres, on `POSTGRES_PORT` (5432 by default; the reference machine uses 55432, according to
  `seed-managed.sh`);
- the Trigger.dev API, on 3090, over plain HTTP;
- the Trigger.dev dashboard, on 3443;
- the identity provider, on 3126, over plain HTTP;
- the API, on 3001, which also serves an unauthenticated `/metrics`;
- the web app, on 3123;
- the status page, on 3124.

The public site is a separate stack on the same machine, and it does the same:
`deploy/compose/www.yml` publishes `WWW_PORT` (3125) on every interface, and serves
`www.ota.ownpace.eu`.

The registry, Mailpit and Nextcloud are bound to loopback. Mailpit and Nextcloud do it through
`MAILPIT_BIND` and `NEXTCLOUD_BIND`, and two guards refuse an all-interfaces default for them
(`the-mail-the-issuer-could-not-send`, `a-publish-that-moved-and-a-caller-that-did-not`). The demo
Stalwart sits outside `managed.yml`. It is started with `docker run -p` on 18081 (JMAP) and 1994
(IMAPS), on every interface, with the passwords `setup-stalwart.sh` prints. Docker writes its own
firewall rules for published ports, so a host firewall's ordinary input rules do not close them.
That is Docker's documented behaviour, and it is why T3 probes the ports instead of reading
rules. When this plan was opened, the bring-up's ports table had seven rows and left out the
identity provider, the status page and Mailpit. #1137 (merged 2026-09-24) added those rows, a
sentence that every port not marked loopback is published on every interface, and a note that
`/metrics` must stay off any public interface.

**A second stack beside it.** Checked in `managed.yml` and the scripts on `main` on 2026-09-24.

- **What the project name already separates.** `name: ownpace-managed` sits at the top of
  `managed.yml`. Compose's `-p` flag and `COMPOSE_PROJECT_NAME` both override a top-level `name:`,
  so the pin is a default, not a limit. Volumes and networks carry no `name:` of their own, so
  Compose prefixes them with the project name. The API and the web app are `build:` with no
  `image:`, so their images are named after the project too. Every published port is a variable:
  `POSTGRES_PORT`, `TRIGGER_PORT`, `TRIGGER_TLS_PORT`, `ZITADEL_PORT`, `API_PORT`, `WEB_PORT`,
  `STATUS_PORT` and `REGISTRY_PORT` (the registry is bound to 127.0.0.1), and Mailpit's and
  Nextcloud's, which are bound to loopback.
- **What it does not.** 17 services have a fixed `container_name`: `ownpace-db`,
  `ownpace-pgbouncer`, `trigger-db`, `trigger-redis`, `trigger-api`, `trigger-clickhouse`,
  `trigger-registry`, `trigger-docker-proxy`, `trigger-supervisor`, `trigger-minio`,
  `trigger-tls`, `ownpace-idp`, `ownpace-api`, `ownpace-web`, `ownpace-status`,
  `ownpace-mailpit` and `ownpace-nextcloud`. `docker compose -p` does not namespace
  `container_name`, so a second project cannot start while those containers exist. The runbook's
  first example is the appliance's upgrade drill, which nearly took a live appliance down this way.
- **One literal inside `managed.yml`.** The supervisor starts every task run on the network
  `DOCKER_RUNNER_NETWORKS: ownpace-managed_ownpace-network`, written out in full. Under another
  project name, that stack's task runs would join the OTA stack's network, where `postgres` is
  the OTA stack's database.
- **The scripts.** Among the shell scripts under `deploy/compose/`, `ownpace-db` appears in 7,
  `trigger-api` in 8 and the project name in 9. Guards under `scripts/` pin some of them. For
  example, `reset-trigger.sh` removes the volume `ownpace-managed_trigger_db_data` by name. Run
  from another stack's checkout, it would stop that stack's Trigger.dev containers and then try
  to remove the OTA stack's Trigger.dev database. The persisted `.env` and the Trigger.dev dump
  directory default to `~/.persistent/ownpace-managed` (`bootstrap-managed.sh`,
  `trigger-credentials.sh`, `trigger-version.sh`). So do `e2e-managed.yml` and
  `e2e-live-target.yml`, the two workflows that read a persisted `.env`.
- **What leaving out the demo leaves out.** Without `--with-demo`, the bring-up skips the demo
  tenants, the demo Stalwart and Nextcloud. The `app` phase starts Mailpit either way: it is in
  `phase_app`'s service list.
- **One Docker daemon.** Each stack's supervisor reaches Docker through its own
  `trigger-docker-proxy`, which holds the host's socket and allows creating and managing
  containers, networks and volumes (`CONTAINERS`, `NETWORKS`, `VOLUMES`, `POST`). The proxy is not
  limited to its own project. So either stack's orchestration plane can start a container on any
  network, or with any volume, on the machine, the other stack's included. Two stacks on one
  daemon are kept apart by names. That is not a boundary.
- **Ports seen from a container.** A container reaches ports the host publishes through its
  network's gateway address. A port published on every interface can therefore be reached from
  the other stack's containers. A port bound to 127.0.0.1 cannot.

**Passwords the repository knows.**

- `packages/ledger/migrations/0001_baseline.sql` creates `app_user` with
  `PASSWORD 'app_password'` if the role does not exist. Nothing in `deploy/`, `scripts/` or
  `packages/` runs `ALTER ROLE app_user`. The runbook says to do it by hand: *"rotate it in the
  DB (`ALTER ROLE app_user PASSWORD …`) to match"*. Changing `APP_DB_PASSWORD` in `.env` changes
  what the API presents. It does not change what the role accepts. This holds for every new
  stack, live included.
- `POSTGRES_USER` and `POSTGRES_PASSWORD` take effect only when the volume is first initialised.
  After that they change what clients present, not the role. `managed.yml` defaults them to
  `openmigrate` and `openmigrate_password`, and the example ships `change-me-openmigrate`.
- `APP_DB_USER` is a variable in the connection strings. The name `app_user`, however, is the one
  the migrations grant to: `TO app_user` appears in 8 ledger migration files and 15 managed ones.
  A role with another name gets none of those grants unless it is a member of `app_user`.
- `trigger-db`'s password is a literal in `managed.yml`: `POSTGRES_PASSWORD: trigger_password`,
  and the same value in both connection strings. ClickHouse defaults to `password` and MinIO to
  `very-safe-password`. None of the three is published on the host, but all three share one
  compose network with the API and the tasks.
- `ensure-env-secrets.sh` generates `JWT_SECRET`, `SECRET_ENCRYPTION_KEY`, the five Trigger.dev
  secrets, `PGBOUNCER_AUTH_PASSWORD` and the identity provider's three values. It does not
  generate `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `CLICKHOUSE_PASSWORD` or
  `MINIO_ROOT_PASSWORD`. *2026-10-05: T2's code (#1504, merged 2026-10-05) makes it generate
  the four while their volumes are new.*
- `bootstrap-managed.sh` notes shipped values but does not refuse them: *"Left as shipped they
  are not broken — a localhost-only demo box works — so this reports rather than refuses."* The
  note is in the `env` phase, which the gate's `--from data` skips. *2026-10-05: T2's code
  (#1504, merged 2026-10-05) refuses them on a real address in every phase from `data` on, and
  notes them on localhost.*
- Row security keys on a setting the session sets itself (`current_setting('app.current_tenant')`).
  So anyone who logs in directly as `app_user` can read any tenant's rows by setting it. The owner
  role is a superuser and bypasses row security altogether.

**`NODE_ENV`.** `managed.yml` gives the API `NODE_ENV: ${NODE_ENV:-development}`, and the
example sets `production`. Several refusals apply only in production:

- the placeholder `JWT_SECRET` check (`assertProductionAuthConfig`);
- the localhost URL checks (`config-guards.ts`);
- the self-signed SMTP refusal (`notifications.ts`);
- hiding the development-only Mollie test route.

The gate's backfill from the example covers only the keys `managed.yml` marks required, and
`NODE_ENV` is not one of them. So a `.env` without it runs in development. What the OTA stack's
API has cannot be seen from here; T0 asks it. *(2026-10-04: no longer; `managed.yml` takes
`${NODE_ENV:?…}`, and the gate writes development on the OTA stack when its `.env` gives no value
(T4).)*

**Values that left the machine.** 0020 records that the stack's generated values (*"DB password,
`SECRET_ENCRYPTION_KEY`, `tr_prod_` key"*) *"have appeared in pasted logs"*. It also records that
runner debug output prints the whole task environment. This plan could not check which logs those
were, or whether any reached a public job log. 0026 row 24 keeps the rotation parked until the
stack stops being a demo, and records the procedure as *"re-running `ensure-env-secrets.sh`"*.
That procedure rotates nothing: the script fills a blank and replaces a shipped placeholder, and
its own header says *"values already set in .env are never touched, so re-running it never
rotates anything"*. These are the OTA stack's values. Live's are its own: generated at its first
bring-up or, for the database passwords, set by the owner before it (D8). They have been in no
log (T5). Two more facts decide when to replace what:

- Stored mailbox credentials are encrypted under `SECRET_ENCRYPTION_KEY`, and
  `packages/core/src/secrets.ts` decrypts only its version 1. So a new key strands every stored
  credential, as the bring-up says.
- With `JWT_ISSUER` set, the API verifies sign-ins against the identity provider and does not use
  `JWT_SECRET` at all (`selectAuthMode`).

**Three deploy procedures.**

- The runbook's *Upgrade* backs up first and runs migrations *"as a **gated step**"*.
- The bring-up's *Updating a running deployment* is `git pull`, `up -d --build --wait api web`
  and `deploy-tasks.sh`, with no backup. The API migrates at boot, so there is no separate gated
  step. The next section, *Draining first*, adds the hold.
- The architecture document promises a staged or canary rollout with a backup before migrating.
  Neither exists. `docs/deployment.md` promised the same until #1137 (merged 2026-09-24), which
  now says both are not built. #1137 did not touch the architecture document's sentence.

A managed deploy is a source build of whatever is checked out. `migrate.ts` refuses a build that
is older than the schema, so without a dump there is no way back.

**What rides on the gate.** Two duties run only because the gate runs, and only for the OTA
stack. The first is the identity provider's provisioning token. It lives
`ZITADEL_PAT_LIFETIME_DAYS` (7) days, and `setup-zitadel.sh` replaces it during the last
`ZITADEL_PAT_ROTATE_BELOW_DAYS` (3). If a token expires without a replacement, someone has to
mint one by hand in the console (the bring-up's failure table). The second is
`trigger-version.sh drill`, which has no other schedule. Nothing does either for live yet (T7).

**The hold.** The operator's first support screen has *Hold new passes* (managed migration 0023,
`apps/api/src/routes/platform-pause.ts`). It stops the sync tick from starting new passes, and it
shows customers the operator's sentence word for word. Of the code that starts work, only the
tick reads it (`readOpenPause` in `managed-sync-tick.ts`); the API reads it only to show the note.
The eight places in the API that enqueue a task on a person's request, in
`routes/migrations/index.ts` and `operating-routes.ts`, do not read it. *(2026-09-27: they do
now, through one function, T6 (b); see the Status block.)*

## 2. The owner's decisions (2026-09-24)

- **D1, where the alpha runs.** Asked where testers run, and under which host names: *"This
  machine, ci states. The OTA address. It's all controlled by me and invite only."* ("ci states"
  is read as "CI stays", as 0131 reads it.) Asked about the blocker that called for a tester stack
  separate from CI and the nightly gate: *"Yes, but its a controlled rest. I Let people in and
  support them. Max 10/20 people"*. So the alpha runs on the reference machine, at
  `app.ota.ownpace.eu` and `id.ota.ownpace.eu`, and CI stays on that machine. That departs from
  the runbook's rule, and this plan records the conditions. **D7 changes the address:** testers
  use the production names, on `ownpace-live`. The machine, and CI on it, stand. *2026-11-08:
  CI's push jobs leave the machine for the alpha's weeks, and its nightlies stay (open question
  1).*
- **D2, what is reachable today.** Asked whether ports 5432, 3001, 3090, 3443 and 3126 are
  reachable from outside, whether the database passwords were changed, and whether the live
  identity provider holds other organisations: *"No, these ports are not reachable outside of
  private network/NetBird. Usernamea changed. No other organisations are hosted."*
- **D3, the database password the repository contains.** Asked about the blocker that Postgres is
  published with the `app_user` password the repository contains: *"Ill change user and pass. But
  not reached from internet."*
- **D4, the demo secrets.** Asked about the blocker to rotate the demo secrets if the current
  stack is reused: *"Who would need/het credentials? I aupporrthe test. No one will be added to
  NetBird network. Devs need to setup own private test/dev environments. GitHub PRs and git is the
  bridge."* ("het" is read as "get", and "aupporrthe" as "support the", as 0131 reads them.) §4
  answers the question in it. Under D7 the current stack is not reused for testers.
- **D5, backups and obligations.** Asked how much may be lost, how fast it must come back, and
  where backups are kept: *"None during the test"*. Asked about the blocker that nothing backs up
  the application database: *"No obligations during controlled test"*. 0134 carries this. Here it
  means a deploy has no way back unless the owner adds one (T6, open question 4).
- **D6, the size and length of the alpha.** Asked whether it is free or paid, how many people, for
  how long and in which language: *"Free and invite only. 10 to 20 people max. Dutch."* On the
  test posture: *"Free. A few weeks. No obligations both sides."* The owner also asked that the
  test be called an alpha.
- **D7, `ownpace-live` beside `ownpace-managed` (cited in the sibling plans as 0132 D-new).** The
  owner asked: *"check, can't i just (as a start) host a 'ownpace-live' as production, next to the
  current 'ownpace-managed' on OTA-domain? What would i need to do to keep alle seperate from each
  other?"* ("alle seperate" is read as "all separate".) The proposal put back to the owner: make
  "ownpace-live beside ownpace-managed" the decision in this plan, with the container-name
  parameterisation as its first task, and testers on `ownpace-live`. The owner's answer: *"Yes!
  [The machine] has a lot free memory and disk, it will fit."* So:
  - A second compose project, `ownpace-live`, runs on the reference machine beside
    `ownpace-managed`.
  - `ownpace-live` is production for the alpha. Testers use it, on the production names from
    0091: `app.ownpace.eu`, `id.ownpace.eu` and the status page's `status.ownpace.eu`. 0091 T4,
    *"`app` stays dark until it means production"*, is answered: it now means production.
  - `ownpace-managed` stays the OTA stack at `app.ota.ownpace.eu`: the nightly gate's target and
    the demo. CI never touches `ownpace-live`.
  - The separation is logical, on one Docker daemon. It is not a security boundary: both
    Trigger.dev planes hold rights on the Docker socket through their proxies (§1). That is
    accepted for a hand-picked alpha. If isolation has to be a boundary, the next step is a VM, or
    a rootless Docker daemon per stack.
  - The owner reports that the machine has the headroom. 0143's rehearsal records what both
    stacks use.
  - D7 supersedes T1's options A, B and C, and T8 with them. The nightly gate no longer threatens
    testers' data, because it never rebuilds, reseeds or restores the stack they use.
  - What "keep all separate" takes, in the order it has to happen: T1, then T1b to T1g, and T3
    (§3).
- **D8, live's database passwords (later on 2026-09-24).** The owner came back with
  *"Three things i needed to check"* on the machine. This is the second: *"2) database passwords:
  ill set them in .env for the ownpace-live before bringup."* ("ill" is read as "I'll".) So:
  - The owner sets `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `CLICKHOUSE_PASSWORD` and
    `MINIO_ROOT_PASSWORD` in `~/.persistent/ownpace-live/.env` before live's first bring-up (T1b
    step 5). The owner's words name the passwords; T1b step 5 sets `POSTGRES_USER` in the same
    step, as D3 had it for the OTA stack (*"Ill change user and pass"*). T0 step 3 is where it is
    done, and T1b step 7 checks it.
  - This is the owner's step on the machine. It does not close the gap in the code, which stays
    documented: `ensure-env-secrets.sh` does not generate the four (§1), `managed.env.example`
    ships `change-me-…` values and `APP_DB_PASSWORD=app_password`, and `managed.yml` falls back to
    compose's defaults when a key is empty. `trigger-db`'s password is a literal in `managed.yml`,
    `POSTGRES_PASSWORD: trigger_password`, so no `.env` reaches it until T2's code makes it
    `TRIGGER_DB_PASSWORD`. *2026-10-05: the example ships the four empty and `ensure-env-secrets.sh`
    generates them while their volumes are new (T2's code, #1504, merged 2026-10-05);
    `TRIGGER_DB_PASSWORD` exists since #1309.*
  - The first answer is about the Google client's redirect URIs, and ends *"I'll need to add one
    for app.ownpace.eu or create a new oauth-client"*. It is 0140's: its T11 answers it with a new
    client for live, carrying live's consent address, and live's sign-in address only if 0140 T10
    keeps a Google sign-in (T1e here). The third answer is D9.
- **D9, live's networks (later on 2026-09-24).** The third answer: *"3) all need to land in their
  own seperate docker network, with names corresponding with 'ownpace-live'."* ("seperate" is read
  as "separate". "all" is read as everything live runs, and "names" as the networks' names. The
  containers' and volumes' names follow the project too: volumes already do, and containers do
  once T1 lands.) So:
  - Every Docker network that live's containers join belongs to live, and its name starts with
    `ownpace-live`. That includes the network Trigger.dev starts live's task runs on. The
    supervisor sets that one on its own (`DOCKER_RUNNER_NETWORKS`, §1), not through Compose.
  - No container of live's joins a network of the OTA stack's. No container of the OTA stack's
    joins one of live's.
  - What this takes is in T1. Compose already names live's two networks after the project. The
    task-run network and the scripts' volume and network names do not follow the project yet.
  - D9 is still separation by name on one Docker daemon. Each stack's `trigger-docker-proxy` can
    still attach a container to any network on the machine (§1). D9 does not change what D7 says
    about that.

## 3. What each task does

### T0 — on the reference machine, before the first invitation (owner)

Do these in order, because each step assumes the one before. (Before D7, the first step was
switching the gate off. D7 drops it: the gate keeps running, on the OTA stack.)

1. **T1 in place.** Once T1 is merged, the next gate run, or
   `./deploy/compose/bootstrap-managed.sh --from data --with-demo` from `~/ownpace-managed`,
   brings the OTA stack up under T1's names. Its volumes keep their names, because they are named
   after the project and the project does not change. Check with `docker ps`.
   **Before T3 (a) merges**, set the OTA stack's binds (the merge precondition in the Status
   block, part 1), or `app.ota.ownpace.eu` and `id.ota.ownpace.eu` stop answering at the next gate
   run. After that run, `docker ps --format '{{.Names}} {{.Ports}}'` shows every OTA container on
   `127.0.0.1`, and the front's address on the routed ones.
   **The site is a separate step**, because no gate run recreates it (part 2). Set `WWW_BIND` in
   the `.env` beside `www.yml` in the site's checkout, update that checkout to the merge, and run
   `docker compose -f deploy/compose/www.yml up -d` there. Then the same `docker ps` shows
   `ownpace-www` on `127.0.0.1` and the front's address, and `www.ota.ownpace.eu` answers. Before
   that run the site still publishes on every interface, whatever `WWW_BIND` says.
2. **Change the OTA stack's passwords (T2)**, with the steps given there.
   *Done by the owner, 2026-10-05: "2026-10-05: the OTA stack's database passwords changed; the
   shipped values refused." On the OTA stack: `rotate-db-passwords.sh --check` opened three
   shipped values (`app_user` on the migration's default, ClickHouse and MinIO on compose's
   defaults). `--rotate --with-trigger-stores` wrote new `APP_DB_PASSWORD`, `POSTGRES_PASSWORD`,
   `CLICKHOUSE_PASSWORD` and `MINIO_ROOT_PASSWORD` to the persisted `.env`, set the roles `app_user`
   and `openmigrate`, and dispatched one E2E (managed) run to recreate the containers. `--check`
   again: "both controls open, and no shipped value opens anything asked". `trigger-db`'s literal
   still opens, uncounted: T2's split-off second half. That E2E run, #237, was green the same
   day. Step A of that half, #1521, counts the literal and changes it with
   `--rotate --with-trigger-stores`. The owner ran it here the same day: "2026-10-05: the OTA
   stack's database passwords changed, trigger-db's with them; the shipped values refused."
   Step B followed the same day (built, not merged): the bring-up refuses the literal on a real
   address.*
3. **Stand live up (T1b to T1d)**: its checkout at a tag, its `.env`, its ports, its database
   passwords set in that `.env` before the first bring-up (D8), the bring-up without the demo, the
   one human step on its own Trigger.dev dashboard, its identity provider at `id.ownpace.eu`, and
   the owner's own account on it, appointed operator with `operator.sh add`. Since 2026-09-28
   `deploy/compose/stand-up-live.sh` runs it (`docs/managed-bring-up.md`, *Standing up
   ownpace-live*), once it is in the tag live runs.
4. **Route the production names to it (T1e), before step 3's bring-up.** The bring-up reaches
   `id.ownpace.eu` by its name (`setup-zitadel.sh`), so the routes come first, and the stand-up
   script refuses while the names do not resolve. The routes connect to the front's address, so
   live's `.env` carries `WEB_BIND`, `ZITADEL_BIND` and `STATUS_BIND` (T1b step 3); a route to a
   port nothing answers on yet costs nothing.
5. **Run the checks.** From `~/ownpace-live`:
   - `docker ps --filter name=ownpace-live --format '{{.Names}} {{.Ports}}'` shows live's
     containers on `127.0.0.1`, and `web`, `zitadel` and `gatus` on the front's address as well.
     Nothing is on `0.0.0.0`.
   - **Once, after a reboot**, the same command shows every container with a bind on a mesh
     address up. Such a bind ties the container's start to that address existing, and a
     container that failed to start while Docker restored it is not retried
     (`docs/managed-bring-up.md`, *Which address a port answers on*, has the remedy). Do this on
     the first reboot after T3 (a) is on the machine, for both stacks and the site.
   - `docker container inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$(docker
     compose -f deploy/compose/managed.yml ps -q api)" | grep '^NODE_ENV='` prints
     `NODE_ENV=production` (T4). Run the same from `~/ownpace-managed` for the OTA stack.
     *2026-11-05: this line said `exec -T api printenv NODE_ENV`, which the distroless API, live's
     since alpha.3 and the OTA stack's since #1709, cannot answer: it has no `printenv`. The form
     above is the bring-up guide's.*
     *2026-10-04: there it prints `development`, the owner's answer to T4, once that `.env` says
     so. The gate writes it when the `.env` gives no value, and keeps a value that is there: if
     its log says it kept `production`, set development in the persisted file (T4).*
   - `curl -s https://app.ownpace.eu/api/auth/mode` answers `managed`.
   - `curl -s https://id.ownpace.eu/.well-known/openid-configuration` names
     `https://id.ownpace.eu` as its `issuer`, and the sign-in button on `app.ownpace.eu` leads
     there, not to `id.ota.ownpace.eu`.
   - `./deploy/compose/operator.sh list` names the owner and nobody else.
   - Live's networks are its own (D9):
     - `docker network ls --filter name=ownpace-live` lists `ownpace-live_ownpace-network` and
       `ownpace-live_status-probe`.
     - `docker compose -f deploy/compose/managed.yml config | grep DOCKER_RUNNER_NETWORKS` names
       `ownpace-live_ownpace-network`. It prints that one line and no value from `.env`.
     - `docker network inspect ownpace-managed_ownpace-network --format '{{range .Containers}}{{.Name}} {{end}}'`
       names none of live's containers, and the same command on `ownpace-live_ownpace-network`
       names none of the OTA stack's. A task run's container exists only while it runs, so this
       sees the services; the rendered `DOCKER_RUNNER_NETWORKS` above covers the task runs.
   - T2's step 2, run against live, refuses the three shipped pairs.
   - The exposure check and the outside probe pass (T3). Until T3 is built, the owner tries every
     port both stacks publish, the site's 3125 and the demo's two, from a machine that is not on
     the mesh or the private network.
6. **Write it down in this block:** the date of each step, the tag live runs, and the outcome of
   each check. Never a value.

### T1 — container names, networks and scripts take the stack from the project name (decided, D7, D9)

**Nothing else in D7 can start before this.** A second project cannot start while the 17 fixed
container names exist (§1), and the scripts would reach the OTA stack from live's checkout.

- **The names.** `managed.yml`'s 17 `container_name` values stop being fixed strings. Each is
  either derived from the project name or dropped, so that Compose names the container after the
  project. `name: ownpace-managed` stays as the default, so the OTA stack keeps its project, its
  volumes and its networks. The supervisor's `DOCKER_RUNNER_NETWORKS` is derived from the project
  name in the same way (below).
- **The networks (D9).** Every network live's containers join, task runs included, is named
  after `ownpace-live`. Checked on this branch on 2026-09-24:
  - **What Compose already does.** `managed.yml` declares two networks, `ownpace-network` and
    `status-probe`. Neither has a `name:` or `external:`. Every service lists the networks it
    joins, so Compose creates no default network. Compose names both after the project.
    `docker compose -p ownpace-live -f deploy/compose/managed.yml config --no-interpolate`
    renders them as `ownpace-live_ownpace-network` and `ownpace-live_status-probe`, and live's
    volumes as `ownpace-live_…`. These two networks need no change.
  - **What does not follow.** The same rendering still gives the supervisor
    `DOCKER_RUNNER_NETWORKS: ownpace-managed_ownpace-network`, the literal in `managed.yml`'s
    `trigger-supervisor` block. The comment above it says why it is written out: *"The value is
    the REAL network name — compose prefixes the pinned project name."* That is the network every
    task run is started on. So live's task runs would join the OTA stack's network, where
    `postgres` is the OTA stack's database (§1). The value becomes
    `${COMPOSE_PROJECT_NAME}_ownpace-network`, which leaves the OTA stack's value as it is.
  - **Where the value comes from.** Compose makes the project name available for interpolation
    as `COMPOSE_PROJECT_NAME`. On a small test file on 2026-09-24, with Compose 5.1.1,
    `docker compose config` rendered `${COMPOSE_PROJECT_NAME}_ownpace-network` as
    `ownpace-managed_ownpace-network` from the pinned `name:`, and also with an empty
    `COMPOSE_PROJECT_NAME=` in the `.env`. It rendered it as `ownpace-live_ownpace-network` under
    `-p ownpace-live`, under the environment variable, and under a
    `COMPOSE_PROJECT_NAME=ownpace-live` line in the `.env` beside the file, read from another
    working directory too. The reference machine's Compose version was not checked from here, so
    T0 step 5 checks the rendered value there.
  - **The demo's network.** `setup-managed-demo.sh` defaults `MANAGED_NETWORK`, the network the
    demo Stalwart joins, to `ownpace-managed_ownpace-network`. Live runs no demo, but the default
    follows the project anyway. T2's step 2 already builds the network name from the project.
  - **What it does not change.** Each stack's `trigger-docker-proxy` still allows creating
    networks and attaching containers to any network on the daemon (§1). A network of live's own
    keeps live's task runs off the OTA stack's network by configuration, not by enforcement (D7).
- **The volume names.** `reset-trigger.sh` sets `VOLUME="ownpace-managed_trigger_db_data"`. It
  stops and removes `trigger-supervisor`, `trigger-api` and `trigger-db` through `docker compose`,
  which is scoped to the project, and then removes that volume by name. Left as it is, and run from
  live's checkout once live exists, it would stop and remove those three of live's and then try to remove the OTA stack's
  Trigger.dev database. Docker refuses to remove a volume that any container, running or stopped,
  still uses, so while the OTA stack's `trigger-db` container exists the removal fails, the script
  exits, and live's three are left down. If that container has been removed, the OTA stack's
  Trigger.dev database goes. With T1, the script takes the name from the project its own
  `docker compose` resolves. One way is `volumes.trigger_db_data.name` in
  `docker compose … config --format json`, which is `ownpace-live_trigger_db_data` under live's
  project (checked with `--no-interpolate`). The same applies to three more places:
  - `smoke-managed.sh`'s `idp_pat` reads the provisioning token off
    `ownpace-managed_zitadel_machinekey`.
  - Recipes printed for an operator to paste name `ownpace-managed_` volumes: two in
    `setup-zitadel.sh`, two in `bootstrap-managed.sh` and one in `smoke-managed.sh`. Printed on
    live, each would name the OTA stack's volume. With T1, they are printed with the stack's own
    project name filled in.
  - Two guards pin those literals. `scripts/idp-wiring.unit.test.ts` expects
    `docker run --rm -v ownpace-managed_zitadel_machinekey` in `bootstrap-managed.sh`'s refusal.
    `scripts/pasteable-hints.unit.test.ts` requires at least one literal `docker volume rm` line
    to check. Both are rewritten with T1 to check the derived name.
- **The scripts.** A script reaches a service through `docker compose exec <service>`, which
  Compose scopes to the project, or through a name derived from `COMPOSE_PROJECT_NAME`. It never
  uses a fixed name such as `docker exec ownpace-db`. The volume names in `reset-trigger.sh`,
  `setup-zitadel.sh`, `bootstrap-managed.sh` and `smoke-managed.sh`, and the network name in
  `setup-managed-demo.sh`, are derived from the project name (above). The persisted `.env` and
  the dump directory default to `~/.persistent/<project>`.
- **Where the name comes from.** Each stack's `.env` sets `COMPOSE_PROJECT_NAME`. Live's names
  `ownpace-live`; the OTA stack's is left empty or names `ownpace-managed`. The scripts run
  `docker compose -f deploy/compose/managed.yml`, so Compose reads the `.env` beside
  `managed.yml`, and the scripts already load the same file. One key then selects the stack for
  both.
- **The docs.** The bring-up, the runbook and `docs/dav-sync.md` name containers in `docker exec`,
  `docker logs` and `docker inspect` commands, and they follow the code. So do the
  `ownpace-managed_` volume names in the bring-up's `docker volume` and `docker run -v` commands
  (D9). The bring-up's *One box, one stack, one `.env`* becomes *One stack, one `.env`*. The
  operator's checkout of the OTA stack and the gate's still share one file; live has its own
  (T1b). The warning against a fresh bring-up in the gate's checkout stays, for the OTA stack.
- **The guard.** `scripts/two-stacks-on-one-box.unit.test.ts`, which was T8's guard, moves here.
  It has two halves.
  - **The first half** fails on a fixed stack name in `managed.yml`, in the shell scripts under
    `deploy/compose/`, and in `.github/workflows/`. That covers any of the 17 container names used
    as a container, and `ownpace-managed` anywhere except as the one default of the variable that
    selects the stack. It also fails if any workflow names `ownpace-live` (T1g).
  - **Hard-coded network and volume names (D9).** The first half fails on the string
    `ownpace-managed_` anywhere in those files: in code, in a printed recipe, and in a comment,
    because a comment's command gets pasted too. A network or volume name is always built from
    the project. On this branch that is 13 lines in six files: `managed.yml` (the
    `DOCKER_RUNNER_NETWORKS` value, and one commented `docker volume rm`), `reset-trigger.sh` (1),
    `setup-managed-demo.sh` (the `MANAGED_NETWORK` default and two comments), `setup-zitadel.sh`
    (two printed recipes and one comment), `bootstrap-managed.sh` (2) and `smoke-managed.sh` (2).
    No workflow names one today.
  - **The second half** sets two project names and two sets of port values, and checks that the
    two stacks share no container name, volume, network or host port. It also checks that every
    network a stack's services or task runs join, `DOCKER_RUNNER_NETWORKS` included, starts with
    that stack's project name.
  - It fails today on the 17 names, on the network literal, on the 13 `ownpace-managed_` lines,
    and on every script §1 counts.

**What it costs the OTA stack.** If the container names change, the next bring-up recreates the
OTA containers under the new names. The volumes stay. Any command that says
`docker exec ownpace-db` changes with it, in the docs and in the owner's habits.

#### Before D7: the three options (⛔ superseded 2026-09-24)

Kept as the record of what was weighed. D7 answers the question differently: the gate keeps the
OTA stack, and testers get a stack of their own. What A would have cost, no managed proof of
`main` during the alpha, does not arise. What C found wrong stays true of the OTA stack, which is
why testers are not on it. B's shape is what D7 builds, with the roles swapped.

There are three options.

**(A) Switch the scheduled gate off for the alpha, and deploy the alpha by hand.** *Recommended
for the alpha's few weeks (D6).*

- **The switch.** The owner disables the workflow in GitHub. That stops the schedule and a hand
  dispatch alike, and `gh workflow enable` undoes it. From then on the alpha is deployed only by
  T6, from a commit the owner names.
- **The code half makes an accident harmless.** Straight after the restore, a new first step in
  the gate refuses when the restored `.env`'s `WEB_URL` is an `https` address that is not
  localhost: *"this is a stack people use; the gate needs one of its own (0132 T8)"*. It refuses
  before `ensure-env-secrets.sh`, the backfill or the copy-back can write anything. T5's
  bring-up refusal is a second layer.
- **The docs.** The runbook's CI section and the release checklist item say that the alpha runs
  on the reference machine by the owner's decision of 2026-09-24, under this plan's conditions,
  and that the rule still stands for anything beyond the alpha. The header of `e2e-managed.yml`
  says the gate is off and why.
- **The guard.** `scripts/a-gate-that-leaves-the-alpha-alone.unit.test.ts` finds that refusal in
  `e2e-managed.yml`, ahead of the first write to `.env`. It fails today: after the restore, the
  first steps are the early refusal for the two Trigger.dev values and then
  `ensure-env-secrets.sh`.

What A costs: for the alpha's weeks, nothing proves `main` on a managed stack. The first deploy
can still use a commit the gate ran green. 0131 asks for N green scheduled runs of the deployed
commit, so pick it from the last runs before the switch-off. The review of 2026-09-23 found the
three scheduled runs before it (#193 to #195) red, a dispatched run after them (#196) green, and
the last green scheduled run to be #191, on 2026-09-20; this plan did not re-check the run list.
A fix deployed later has CI behind it but not the managed gate. The appliance's nightly
(`e2e.yml`) keeps running, and so does the live-target lane. Neither rebuilds or seeds the
managed stack. The appliance's nightly does bring a full stack up beside the alpha twice a night
(23:30 and 01:30 UTC), which is load on the machine rather than a second writer. The live-target
lane, when it is armed (0105 T3's supervised sitting, which arms it, still waits for the owner),
asks the API named in the persisted `.env` for passes on the persistent tenant 0105 T1
configures.

**(B) Give the gate a stack of its own on the same machine.** It would have its own compose
project, volumes, ports and `.env`, a Trigger.dev project it does not share, localhost addresses,
and the demo tenants there and nowhere else. This is T8. It is the right shape after the alpha,
but it is more work than a few weeks justify:

- `managed.yml`'s 17 fixed container names collide under any project name. `docker compose -p`
  does not namespace `container_name`, which is how the appliance's upgrade drill nearly took a
  live appliance down (the runbook's first example).
- The scripts name containers directly.
- The bring-up tells operators *not* to run a fresh bring-up in the gate's checkout, because it
  would *"generate different random secrets for the same, pinned-name containers"*.
- Its Trigger.dev half needs the one human step again.

B keeps what `scripts/one-stack-one-env.unit.test.ts` and *One box, one stack, one `.env`*
protect: one canonical `.env` per stack, written through its link. Two stacks would have one
`.env` each. What B changes is the first clause of that heading.

**(C) Keep it as it is.** This is not safe, and §1 shows why:

- Every night, the stack testers use is rebuilt from a commit nobody chose for it, at an hour
  GitHub chooses, with no hold and no dump.
- Demo tenants, and demo mail servers with published passwords, are put back into it.
- The identity provider testers sign in to has four people, an application and an impersonation
  role added and removed again. The stack itself gets a temporary operator, and an organisation
  granted through the access queue and removed again.
- The shared `.env` gets placeholder client pairs for any provider left empty.
- Image bumps migrate the identity provider's and Trigger.dev's schemas one way.
- #195 most likely shows the gate and a hand deploy already meeting on the same containers.

The recommendation was A now, and B (T8) when the alpha ends or grows. This answered 0131's open
question 2. D7 answers it again: the gate is not paused; it keeps the OTA stack.

### T1b — `ownpace-live`: its own checkout, `.env` and ports, and no demo

1. **A checkout of its own.** Clone the repository to `~/ownpace-live` and check out a tag
   (T6, step 1).
2. **A `.env` of its own.** Seed `~/.persistent/ownpace-live/.env` from `managed.env.example` and
   link it: `ln -sfn ~/.persistent/ownpace-live/.env deploy/compose/.env`. Set
   `COMPOSE_PROJECT_NAME=ownpace-live` (T1), and `STACK_KIND=production`, live's marker (T1g,
   named in `deploy/compose/stack-kind.sh`). The rehearsal script (0143 T9) refuses a `.env` that
   carries the marker, so the line has to be there from the first bring-up. Copy first, link
   after: the bring-up creates a `.env` only where there is none, and GNU `cp` does not write
   through a link to a missing file. (`MANAGED_ENV_PERSIST_DIR` is not needed since T1 merged:
   every script defaults to `~/.persistent/<project>`. The stand-up script refuses it set to
   another directory.)
3. **Ports of its own.** Every `*_PORT` variable gets a value the OTA stack does not use:
   `POSTGRES_PORT`, `TRIGGER_PORT`, `TRIGGER_TLS_PORT`, `ZITADEL_PORT`, `API_PORT`, `WEB_PORT`,
   `STATUS_PORT` and `REGISTRY_PORT` (T1c), and `MAILPIT_PORT`: live starts a Mailpit of its own
   while `SMTP_HOST=mailpit`, and the default is the OTA stack's (added 2026-09-28; later that day
   live has a relay from its first bring-up and no catcher, 0133, and the key stays, since the
   bring-up starts a catcher whenever `SMTP_HOST` is `mailpit`, which `deploy-live.sh` does not
   check). A port inside the kernel's ephemeral range is reserved with
   `net.ipv4.ip_local_reserved_ports` first, and the stand-up script refuses one that is not
   (2026-09-28). **And the
   addresses the routed ones answer on.**
   Every port answers on `127.0.0.1` only unless its bind adds an address (T3 (a)), so live's
   `.env` also gets the front's address as `WEB_BIND`, `ZITADEL_BIND` and `STATUS_BIND`, and
   `TRIGGER_TLS_BIND` only if live's dashboard is opened over the mesh (T1c opens it on
   `localhost`). Without them the production names do not answer (T1e). Each is an IPv4 address,
   never a name; `POSTGRES_BIND`, `API_BIND` and `TRIGGER_BIND` stay empty.
4. **The production names.** The browser-visible addresses that 0091 T1 lists name
   `https://app.ownpace.eu`. The identity provider's `ZITADEL_EXTERNALDOMAIN` is `id.ownpace.eu`,
   with port 443, secure, and TLS terminated in front, in the shape `managed.env.example` shows
   for the OTA names (T1d). The status page's probes default to `WEB_URL` and to the provider's
   own domain, so they follow without a setting of their own. `NODE_ENV=production` (T4).
   *2026-10-04:* and `ALERT_ENABLED=true` (0142 T0); `stand-up-live.sh` refuses live without
   either. *2026-11-20:* `API_URL`, one of 0091 T1's list, was the one the stand-up did not ask:
   it kept `managed.env.example`'s localhost until the owner set it, after Google refused live's
   first connect (0140's Status, 2026-11-20). `stand-up-live.sh` refuses it now as it refuses
   `WEB_URL` and `CORS_ORIGIN`, and `deploy-live.sh` refuses any of the three that is not live's
   own https address (Status, 2026-11-20, later).
5. **Passwords before the first bring-up (D8).** `ensure-env-secrets.sh` is the right tool for a
   new stack: every secret it knows is blank or a shipped placeholder, and the `env` phase fills
   each one with a fresh value.
   The bring-up's own rule, *"only generate fresh secrets when there is no working stack yet at
   all"*, is live's case.
   - **The owner's step.** `ensure-env-secrets.sh` does not generate `POSTGRES_PASSWORD`,
     `APP_DB_PASSWORD`, `CLICKHOUSE_PASSWORD` or `MINIO_ROOT_PASSWORD` (§1). The owner sets those
     four, and `POSTGRES_USER`, in `~/.persistent/ownpace-live/.env` before the `data` phase. The
     owner's words: *"ill set them in .env for the ownpace-live before bringup"*.
     *2026-10-05: T2's code (#1504, merged 2026-10-05) makes the `env` phase generate the four
     while their volumes are new. A value the owner sets is kept.*
   - **The step is not optional.** Seeded from the example (step 2), the file holds `change-me-…`
     values and `APP_DB_PASSWORD=app_password` until the owner replaces them. An empty key falls
     back to compose's default. *2026-10-05: the example ships the four empty, and the `env` phase
     generates them (T2's code, #1504, merged 2026-10-05).*
   - **How to set them.** The form T2's step 3 uses, `openssl rand -hex 24` written with
     `env-upsert.sh`, generates each value on the machine, so no value is typed, pasted or printed.
     It takes all four in one call.
   - **When they take effect.** A new volume takes them at first initialisation, and step 7
     checks that it did.
   - **What the code does now (2026-09-28, on branch `claude/ownpace-public-readiness-y7orc6-a-first-bring-up-of-live`, not merged).**
     `trigger-db`'s password is `TRIGGER_DB_PASSWORD` in `.env` (T2). `stand-up-live.sh` generates
     the four and it with `openssl rand -hex 24`, through `env-upsert.sh --stdin`, each one that is
     empty or published while its volume does not exist yet, and keeps what the owner set. Nothing
     yet refuses a shipped value on a real address; that stays T2's.
6. **The bring-up, without the demo.** `stand-up-live.sh` runs this step and step 7 (2026-09-28).
   `bootstrap-managed.sh --only preflight`, then `--only env`,
   then `--only data`. Then create `app_user` with `APP_DB_PASSWORD` before anything migrates,
   because the baseline creates it with `app_password` only when it does not exist. This is T2's
   step 4 with `CREATE ROLE app_user LOGIN PASSWORD …` instead of `ALTER`. Then run
   `--from trigger`, which stops at the one human step on live's own dashboard (T1c). Never pass
   `--with-demo`: there are no demo tenants, no demo Stalwart and no Nextcloud on live. Mailpit
   starts anyway (§1). Once `SMTP_HOST` names 0133's relay it catches nothing, and whether live
   runs it at all is 0133 T3's decision. *(2026-09-28: the relay from the first bring-up, and no
   catcher on live, 0133; `stand-up-live.sh` refuses `SMTP_HOST=mailpit`.)*
7. **Check the passwords.** Run T2's step 2 against live, on `ownpace-live_ownpace-network`. The
   control opens and the shipped pairs are refused.

### T1c — its own Trigger.dev plane

- **Its own instance.** Live's `trigger-*` services, with their own database, Redis, ClickHouse,
  MinIO, registry and supervisor, come up in live's project (T1). They get their own account,
  organisation and project through the one human step, on live's dashboard at
  `https://localhost:<TRIGGER_TLS_PORT>`. `trigger-credentials.sh` reads the `proj_` ref and the
  `tr_prod_` key into live's `.env`. Its supervisor starts live's task runs on
  `ownpace-live_ownpace-network`, once T1 derives `DOCKER_RUNNER_NETWORKS` (D9).
- **Its own CLI login.** Live's `.env` names a `TRIGGER_CLI_PROFILE` of its own, so a login to
  one plane is never used against the other when both checkouts run as the same user on the
  machine. If a `TRIGGER_ACCESS_TOKEN` is used, it is live's own, never the repository secret CI
  uses.
- **Its own registry port.** The supervisor pulls task images from
  `localhost:${REGISTRY_PORT}`, so the two planes need two registry ports.
- **Its own API origin.** `TRIGGER_API_ORIGIN` names live's own `TRIGGER_PORT`.
  `managed.env.example` gives `http://localhost:3090`, the default `TRIGGER_PORT`, and nothing
  derives one from the other. `set-task-env.sh` uploads the task environment to that origin and
  `deploy-tasks.sh` deploys to it, so a live `.env` that moved only the port would send live's
  settings and tasks to whichever plane answers on 3090, the OTA plane while it keeps the default
  (0133 T3 checks it before the upload).
- **Never the OTA plane.** The nightly gate restarts the OTA plane and brings it to `main`'s tag.
  0091 T4 weighed one Trigger.dev instance with two environments. Its own third point settles it:
  on one instance, a Trigger.dev upgrade cannot be proven on the OTA stack while live stays put.
  Two planes let the gate prove a version bump before a tag carries it to live.
- **The cost.** A second ClickHouse, Redis, MinIO, registry and supervisor on the machine. 0143
  sizes both stacks together, and the owner says the machine has room for it (D7).

### T1d — its own identity provider at `id.ownpace.eu`

- **Its own instance.** Live's `zitadel` service keeps its database in live's Postgres, and its
  provisioning token on live's own `zitadel_machinekey` volume. `ZITADEL_MASTERKEY` is generated
  at live's first bring-up. `ZITADEL_EXTERNALDOMAIN` must be `id.ownpace.eu` at first
  initialisation. `managed.yml` explains why: the address goes into every token's `iss`, and it
  cannot be corrected afterwards.
- **Its own mail.** Live's identity provider sends through the relay 0133 sets up, with a login.
- **A web image built for it.** `VITE_OIDC_ISSUER` and `VITE_OIDC_CLIENT_ID` are build arguments
  of the web image. `setup-zitadel.sh` writes them into the stack's `.env`, and the `app` phase
  builds after it. A web image built in the OTA checkout carries the OTA issuer, so live's image
  is built in live's checkout only. The images are named after the project, so the two cannot be
  swapped by accident.
- **What the bring-up already expected.** Its *One issuer or two?* says production gets *"a
  separate provider on the production box, not a second name for this one"*. The provider is
  separate as planned, and it runs on the same machine, in a second project. Accounts do not
  travel: the owner signs up on live, and testers only ever have accounts there.
- **The hardening.** 0135 applies to live's instance, and to the OTA stack's too.

### T1e — the production names routed to live (owner)

- **The routes, before the bring-up.** In NetBird: `app.ownpace.eu` to live's `WEB_PORT`,
  `id.ownpace.eu` to live's `ZITADEL_PORT`, `status.ownpace.eu` to live's `STATUS_PORT`, and
  `www.ownpace.eu` to live's `WWW_PORT`, the port of live's copy of the site (0139 T10, which
  `deploy-live.sh` serves as `ownpace-live-www` once live's `.env` says `WWW_LIVE=true`). The
  bring-up's sign-in setup reaches `id.ownpace.eu` by that name, so they come first (2026-09-28;
  T0 had them after). External names stay on 443, as
  0091 records, so the local port numbers appear nowhere a browser or Google sees. Those ports
  answer on the front's address only through live's `WEB_BIND`, `ZITADEL_BIND`, `STATUS_BIND`
  and `WWW_BIND` (T1b step 3; `WWW_BIND` with the site's switch, 0139 T10); without them a route
  reaches nothing. The site's route waits for the site, and the site for final legal texts:
  `WWW_LIVE` stays `false` until then. Until the route, `www.ownpace.eu` points at another host
  (`docs/managed-bring-up.md`, *`www.ownpace.eu`: live's copy*, step 4).
- **0091 T4 is answered.** `app.` now means production, so the production names lead to the
  machine on purpose. What remains of 0091's concern is the route: a production name must reach
  live's ports, never the OTA stack's. The check below confirms it.
- **Google.** 0091 §1 lists `https://app.ownpace.eu/oauth/google/callback` as the production
  redirect URI. That is the planned path; the shipped route is `/api/migrations/google/callback`
  (`docs/google-oauth-verification.md`), so live needs
  `https://app.ownpace.eu/api/migrations/google/callback` on the client it uses, and
  `https://id.ownpace.eu/ui/login/login/externalidp/callback` if live's identity provider offers
  sign-in with Google (0140 T10). The owner read the client on 2026-09-24: it holds the OTA
  stack's two addresses, and *"I'll need to add one for app.ownpace.eu or create a new
  oauth-client"*. Which client, and its registration, are 0140's: its T11 advises a new client
  for live with live's consent address, and the sign-in address only if 0140 T10 keeps a Google
  sign-in.
- **The check** is in T0 step 5: `id.ownpace.eu` names itself as the issuer, and the sign-in
  button on `app.ownpace.eu` leads there. T6 step 7 checks that `/api/version` on
  `app.ownpace.eu` names the commit of live's tag.

### T1f — every port that need not be reachable bound to 127.0.0.1, in both stacks

Carried by T3. §1 says why both: a container reaches ports the host publishes through its
network's gateway, so a port published on every interface by either stack can be reached from
the other stack's containers.

### T1g — live is deployed by hand from a tag; CI never touches it

- **The OTA stack keeps following `main`.** The nightly gate runs on it every night, with the
  demo, as §1 describes. That is what proves a commit before live gets it. Since 2026-12-30 its site
  goes with it (`www-ota.sh`).
- **Live moves only by hand, from a tag.** T6 is the procedure, and 0146 decides how tags are
  cut. Nothing scheduled deploys live.
- **The marker is defined once (2026-09-27).** `deploy/compose/stack-kind.sh` holds
  `STACK_KIND_KEY=STACK_KIND` and `STACK_KIND_LIVE=production`. It was built with 0143 T9's
  script, `rehearse-capacity.sh`, which already refuses live's `.env` with it (0143, Status
  2026-09-27). The gate's refusal below, T5's refusal of `--with-demo` and T6's `deploy-live.sh`
  source that file rather than spelling the marker out. A shell step in a workflow sources it the
  same way, from the checkout. It holds two predicates. Both read the file with `env_value`, and
  surrounding whitespace, quotes and case make no difference.
  - `stack_may_be_live <env-file>` is for the refusals: the gate's and T5's. It is true for live's
    marker and for anything that could be a slip of it: any value not listed in
    `STACK_KINDS_NOT_LIVE` (empty today, because the OTA stack's `.env` does not carry the key),
    and a line naming the key that `env_value` cannot read. If the OTA stack is ever given a kind
    of its own, it goes in that list first.
  - `stack_is_live <env-file>` is exactly live's marker. It is for T6's `deploy-live.sh`, which
    refuses a `.env` that does NOT carry it.
- **The code half makes an accident harmless.** Live's `.env` carries a marker saying that the
  stack holds people's data (`STACK_KIND=production`, above). In the restore, before it copies
  anything out of the persisted directory, the gate refuses a `.env` that carries the marker, so
  `ensure-env-secrets.sh`, the backfill and the copy-back never see it. So a
  `MANAGED_ENV_PERSIST_DIR` pointed at live's directory by mistake stops at once. This is option
  A's code half, kept, and keyed on the marker instead of `WEB_URL`, because the OTA stack's
  `WEB_URL` is a real https address too. **Built 2026-09-27** (`deploy/compose/refuse-live-env.sh`,
  not merged); the Status block says how.
- **Live's `.env` on the OTA project is refused too (with T1b).** `compose_project` falls back to
  `managed.yml`'s `name:` when the `.env` names no project, so a live checkout whose `.env` forgot
  `COMPOSE_PROJECT_NAME=ownpace-live` would drive the OTA stack with live's `.env`. The reader now
  refuses live's exact marker on that project. **Built 2026-09-27**, not merged.
- **The guard.** `scripts/a-gate-that-leaves-the-alpha-alone.unit.test.ts` finds that refusal in
  `e2e-managed.yml`, ahead of the first write to `.env`. T1's guard fails if any workflow names
  `ownpace-live`.
- **The live-target lane.** `e2e-live-target.yml` reads the OTA stack's persisted `.env`, and it
  stays there. Proofs on live are 0141's.
- **The docs.** The runbook's CI section and the release checklist item say that live runs on the
  reference machine beside the OTA stack and CI, by the owner's decision of 2026-09-24, under this
  plan's conditions. They say that the rule still stands for anything beyond the alpha, and that
  the separation is by names on one Docker daemon (D7). **Done 2026-09-27**, with the code half.

### T2 — database passwords the repository does not contain

D3 decides the change. **Under D7 it is chiefly the OTA stack's.** That stack's roles were created
with the values this repository contains, and the steps below are T0's second step. On live the
owner sets the values in its `.env` before the first bring-up (D8), and the role is created with
them (T1b), so only step 2's check runs there. The code stops the change from being undone later,
on both stacks.

The commands reach Postgres through `docker compose exec`. Compose scopes that to the stack whose
`.env` sits beside `managed.yml`, so the commands work before and after T1, in either checkout.

**On the OTA stack**, from `~/ownpace-managed`, at a time the gate is not running (§1: it is
scheduled for 03:30 UTC, and GitHub has started it hours late). The stack has no testers, so no
hold is needed.

**As a script (✅ #1307, merged 2026-09-28; the Status block says how).**
`./deploy/compose/rotate-db-passwords.sh --check` is steps 1 and 2, with the owner tried by its
real name. `--rotate --with-trigger-stores` is steps 3 and 4 and the ClickHouse and MinIO values
below, refused in CI, on live, under `set -x`, while a CI job runs, and when `.env` is not the
persisted file, and put back on any failure. Step 6 is one dispatched E2E (managed) run; step 7 is
`--check` again. `docs/managed-bring-up.md`, *Changing the database passwords*, is the procedure.
The steps below stay as the way by hand.

1. Look at the database, not at `.env`:

   ```bash
   dc() { docker compose -f deploy/compose/managed.yml "$@"; }
   dc exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc \
     "SELECT rolname, rolsuper, rolcanlogin FROM pg_roles WHERE rolcanlogin ORDER BY 1"'
   ```

   If this answers `role … does not exist`, the name in `.env` was changed after the volume was
   created, and it is not a role in this database: `POSTGRES_USER` only applies at first
   initialisation. Ask again with the old name (`-U openmigrate`). Use the owner role this step
   finds for `<owner-role>` in step 4, and connect as it there too (`-U <owner-role>` in place of
   `-U "$POSTGRES_USER"`).

2. Try the passwords this repository publishes, and try them over the network, the way the
   database checks every other container. Inside the container, the socket and loopback are
   trusted without a password (which is why `zitadel-db-password.sh` asks over the container's
   network address), so a check through `exec psql` cannot fail. The first line is the control:
   if it does not open, the rest tells you nothing. The password travels in `PGPASSWORD`, passed
   through by name, so it is not on the `docker run` command line. The network is the stack's own:
   `ownpace-managed_ownpace-network` for the OTA stack, `ownpace-live_ownpace-network` for live.

   ```bash
   project=ownpace-managed   # the stack you are checking: ownpace-live for live
   set -a; . deploy/compose/.env; set +a
   net="${project}_ownpace-network"
   ask() { PGPASSWORD="$2" docker run --rm -e PGPASSWORD --network "$net" \
     postgres:18-alpine psql -h postgres -U "$1" -d "${POSTGRES_DB:-openmigrate}" -tAc 'SELECT 1' >/dev/null 2>&1; }
   ask "${APP_DB_USER:-app_user}" "$APP_DB_PASSWORD" && echo "control: opens" || echo "CONTROL FAILED"
   ask app_user app_password && echo "OPENS: app_user, the migration's password" || echo "refused"
   ask openmigrate openmigrate_password && echo "OPENS: openmigrate, compose's default" || echo "refused"
   ask openmigrate change-me-openmigrate && echo "OPENS: openmigrate, the example's value" || echo "refused"
   ```

3. Put new values into `.env`. They are generated on the machine, and never typed, pasted or
   printed:

   ```bash
   ./deploy/compose/env-upsert.sh deploy/compose/.env \
     "APP_DB_PASSWORD=$(openssl rand -hex 24)" "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
   set -a; . deploy/compose/.env; set +a
   ```

4. Set the roles to those values. `printf` is a shell builtin, so the value appears on no command
   line. Replace `<owner-role>` with the name step 1 found:

   ```bash
   printf "ALTER ROLE app_user PASSWORD '%s';\n" "$APP_DB_PASSWORD" |
     dc exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1'
   printf "ALTER ROLE \"%s\" PASSWORD '%s';\n" "<owner-role>" "$POSTGRES_PASSWORD" |
     dc exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1'
   ```

5. Sort out the names. Keep `app_user` as the application role's name. The migrations grant to
   that name, and the name protects nothing; the password does. If `APP_DB_USER` names another
   role, set it back to `app_user` and give the other role `NOLOGIN`. If the owner role was
   renamed, the old one must not keep `LOGIN` with a known password. Run
   `ALTER ROLE openmigrate NOLOGIN`, and never `DROP` it, because it owns the schema. If a second
   name for the application role is wanted anyway, the shape is `GRANT app_user TO <name>` plus
   `ALTER ROLE app_user NOLOGIN`, but no test in this repository exercises it.
6. Make everything that presents these values pick them up. On the OTA stack that is
   `./deploy/compose/bootstrap-managed.sh --from data --with-demo` (the stack is the demo), or the
   next gate run, which does the same with the file the operator's checkout links to. It recreates
   the containers whose environment changed: Postgres's (the volume stays), the API's and the
   identity provider's, which uses the owner role for its admin connection. It re-uploads the
   tasks' `DATABASE_URL` and `APP_DATABASE_URL`, and redeploys the tasks. On live, T6 does this.
7. Run step 2 again. The control opens and the three shipped pairs are refused. Write it in T0 as
   "refused", with the date.

**ClickHouse and MinIO.** On the OTA stack, generate `CLICKHOUSE_PASSWORD` and
`MINIO_ROOT_PASSWORD` the same way, then run
`docker compose -f deploy/compose/managed.yml up -d clickhouse minio trigger-api`. `trigger-api`
reads both pairs. The ClickHouse healthcheck logs in with the configured password, so a container
that did not take the new one shows as unhealthy. MinIO keeps the packets store. If MinIO refuses
the new pair on its old volume, the bring-up already says what the store costs to lose: historical
large run payloads, not deployments. `trigger-db`'s password is `TRIGGER_DB_PASSWORD` since the
code below (2026-09-28); on the OTA stack it was the literal, which its volume kept, until the
owner's rotation of 2026-10-05 (step A, below).
Live's first bring-up gives it a new volume, and a new volume is where a new password costs
nothing (T1b).

**The code (✅ merged in #1504 on 2026-10-05, `5e2e32eb`; trigger-db split off: its step A merged in #1521, step B built 2026-10-05, not merged).** The Status
block's entry of that date says what proved it. Where it departs from the proposal below, the
bullet says so.

- **The `data` phase makes both roles match `.env` on every run.** *Built.* It calls
  `db-roles.sh`'s `db_roles_set`, the function `rotate-db-passwords.sh --sync` uses, which now
  creates the application role with `LOGIN` when it does not exist. It does not pass the two
  values as session settings: that file, built after this was written, passes each by name from
  the environment and reads it in the container with a psql variable, so it is on no command line
  and in no SQL text a container is given. The owner's rotation ran on it. `setup-auth.sql`'s
  `PGOPTIONS` now goes by name. After the pooler is up, both roles are proven over the stack's
  network and through PgBouncer. The proposal: It creates `app_user` from
  `APP_DB_PASSWORD` before the first migration can, since 0001 creates the role only when it does
  not exist. If the role exists, the phase sets its password, and it sets the owner role's
  password the same way. It connects over the socket, as the owner, and passes each value as a
  session setting, the way `setup-auth.sql` already receives `pgbouncer_auth`'s (`PGOPTIONS`), so
  the value is never part of the SQL text. Today that setting reaches `docker compose exec` as an
  argument (`-e PGOPTIONS="-c my.pw=…"`); the new code passes it by name from the environment, so
  it is on no command line either. With this in place, T1b's `CREATE ROLE` by hand is no longer
  needed.
- **`load_env` refuses shipped values on a real address.** *Built, for four keys, not
  `TRIGGER_DB_PASSWORD` (split off: the OTA stack's `trigger_db_data` held the literal then, and
  a refusal would have stopped the gate). Step B (built 2026-10-05, after the owner's run) adds
  `TRIGGER_DB_PASSWORD`. The values are named once, in `shipped-passwords.sh`, with
  `--check`'s lists. It also refuses an `APP_DB_USER` that is not `app_user` there: 0001 would make
  `app_user` with its published password beside it.* Every phase from `data` on passes
  through `load_env`, including the gate's `--from data`. A real address means `WEB_URL` is
  `https` and not localhost, the same test `note_mail_goes_nowhere_real` uses. On such an address, the phase
  refuses if `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `CLICKHOUSE_PASSWORD`, `MINIO_ROOT_PASSWORD`
  or `TRIGGER_DB_PASSWORD` is empty (compose's default then applies), a `change-me…` value, or
  one of compose's defaults. On localhost it keeps today's note. A developer's own stack (D4) is
  where the shipped values are right, as `--accept-defaults` already says. The OTA stack's
  `WEB_URL` is a real address, so this refusal would stop the nightly gate until the steps above
  are done there: the steps come first, then the code.
- **`ensure-env-secrets.sh` generates the five when they are absent.** *Built for four, and the
  fifth with step B (2026-10-05), judged
  each by its own volume: it generates or replaces a published value while the volume does not
  exist, writes nothing once it does, and never asks docker when the value is not published. Its
  generated secrets go to `env-upsert.sh --stdin` now, never on its command line.* The example ships them
  empty, as it already does `ZITADEL_ADMIN_PASSWORD`; today it ships `change-me-…` values and
  `APP_DB_PASSWORD=app_password`. If a stack whose volume already exists has a placeholder, the
  script refuses and points to these steps, the way it handles `TRIGGER_ENCRYPTION_KEY`, because
  Postgres keeps the password it was initialised with.
- **`trigger-db`'s password becomes `TRIGGER_DB_PASSWORD`**, and it is required. *The second
  half is split off (2026-10-05). Step A, built the same day on branch
  `claude/ownpace-public-readiness-y7orc6-the-tasks-database-rotates`, merged in #1521 (`e8b01259`):
  `rotate-db-passwords.sh --rotate --with-trigger-stores` sets `trigger-db`'s role, and `--check`
  counts its literal. The owner runs it once on the OTA stack. Step B follows that run: the key
  is required, generated and refused like the four. The owner ran it on 2026-10-05, and step B
  was built the same day; "required" is the four's sense, refused by the bring-up, and
  `managed.yml` keeps its fallback as it keeps theirs.* **Built
  2026-09-28, the first half** (#1309, merged 2026-09-28): `trigger-db`'s `POSTGRES_PASSWORD` and `trigger-api`'s `DATABASE_URL` and
  `DIRECT_URL` read it, with today's literal as the fallback, because the OTA stack's volume kept
  that literal and anything else would have locked its `trigger-api` out at the next gate run.
  `ensure-env-secrets.sh`, which the gate runs, did not write it then; `stand-up-live.sh` sets it
  on live's new volume. It became required, and was changed on the OTA stack, in the split-off
  steps above, not with the rest of this code. The guard is `scripts/a-password-the-repository-knows.unit.test.ts`, holding this part.
- **The docs agree.** The bring-up's phase-2 advice and the runbook's section on the two roles
  say the same thing. The bring-up's sentence that a changed `APP_DB_PASSWORD` must also reach
  the role is on `main` since #1137 (merged 2026-09-24); the rest follows the code.
- **The guard.** *Built: 67 cases; the Status block of 2026-10-05 says what they hold.* `scripts/a-password-the-repository-knows.unit.test.ts` drives the scripts with a
  stubbed `docker`, as `the-mail-nobody-should-get` already does. It checks four things:
  - `WEB_URL=https://app.example.test` with `APP_DB_PASSWORD=app_password` exits 1, naming the
    key and no value;
  - the same values on `http://localhost:3123` exit 0 with the note;
  - the `data` phase issues the `app_user` statement with the value from `.env` and prints no
    value;
  - `managed.yml` contains no literal `trigger_password`.

  It fails today on the first, third and fourth.

### T3 — "not reachable from the internet", checked

D2 says the ports cannot be reached from outside the private network and the mesh. Testers are not
on the mesh (D4), so live's production names, and the site's, must answer from the internet, and
nothing else may. This task has three parts, and one fact to write down. It also carries T1f.

**Binds with a loopback default, in both stacks (T1f).** Each of the seven ports gets a bind
variable with a loopback default, the shape `MAILPIT_BIND` and `NEXTCLOUD_BIND` already have:
`POSTGRES_BIND`, `API_BIND`, `TRIGGER_BIND`, `TRIGGER_TLS_BIND`, `ZITADEL_BIND`, `WEB_BIND` and
`STATUS_BIND`. `www.yml`'s port gets `WWW_BIND`. Both stacks read the same `managed.yml`, so both
get the defaults, and each stack's `.env` holds its own exceptions.

- **Why both stacks.** A container reaches the ports its host publishes through its network's
  gateway (§1). Live's API and tasks connect to hosts that testers type (0136). Until this lands,
  a host that leads to the gateway reaches the OTA stack's Postgres, which kept the passwords
  this repository contains until the owner changed them (T0 step 2, 2026-10-05). Live's own ports are reachable the same way, and the
  OTA stack's containers reach live's. 0136's deny-list takes in the Docker bridge and gateway
  ranges for the same reason. Binding to 127.0.0.1 closes the path, whatever the deny-list
  misses.
- **Most ports need nothing more.** Nothing on the machine needs Postgres, the API or the
  Trigger.dev API from anywhere but the machine itself. The host scripts connect to Postgres's
  published port on localhost. The deploy CLI talks to `localhost:<TRIGGER_PORT>`. The web app
  reaches the API over the compose network. If the owner opens a Trigger.dev dashboard or a status
  page from a laptop over the mesh, `TRIGGER_TLS_BIND` or `STATUS_BIND` is set to the machine's
  mesh address in that stack's `.env`, as `MAILPIT_BIND` already allows.
- **The routed ports need an extra publish.** The front that serves the names needs, from wherever
  it connects, the ports the names are routed to. For live that is the web app's, the identity
  provider's and the status page's port (T1e). For the OTA stack it is the ones its names use, and
  for the site it is the site's port. The bring-up still reaches the identity provider on
  localhost (`wait_for_idp_ready`), so each of these keeps its loopback publish and gets an
  optional second one, on the front's address. That address is set in each stack's `.env` on the
  reference machine and stays there; the address guard (`an-address-that-was-not-an-example`)
  keeps mesh addresses out of the repository. It has to be set before the change is deployed
  there, or the names stop answering.
- **The demo.** `setup-stalwart.sh`'s `-p` gets the same loopback default.
- **The guard.** `scripts/a-port-published-on-purpose.unit.test.ts` checks that every `ports:`
  entry in `managed.yml` and `www.yml` publishes through a bind variable with a loopback default,
  and that none defaults to all interfaces. It fails today on eight entries.

**A check on the machine.** `deploy/compose/exposure-check.sh` reads `docker ps` for every
container on the host, not only one project's, so one run covers both stacks. It fails for each
port published on all interfaces, or on an address not listed in `EXPOSURE_ALLOW` in the `.env`
of the stack that runs it, and it names the container and the port. T6 runs it after every deploy
of live, and T7 runs it daily, outside the appliance nightly's hours: that run's dev Stalwart and
Nextcloud publish on every interface while it lasts (§1), and would fail the check. The guard,
`scripts/exposure-check.unit.test.ts`, feeds it recorded `docker ps` lines. An all-interfaces
Postgres must fail, naming its container. Loopback and allowed binds must pass. The output must
carry names and ports, never an address.

**A probe from outside.** `.github/workflows/exposure-probe.yml` runs on a GitHub-hosted runner,
which sits on the internet and is on neither the mesh nor the private network.

- **What it tries.** It resolves the production names (`app.ownpace.eu`, `id.ownpace.eu`,
  `status.ownpace.eu`) and the OTA names (`app.ota.ownpace.eu`, `id.ota.ownpace.eu`,
  `www.ota.ownpace.eu`). It then tries every port either stack publishes, the site's port and
  the demo's two, on the addresses those names resolve to. It also tries them on the machine's own
  public address, if the owner stores that address as a repository secret.
- **When it passes.** Port 443 on the production names answers over TLS. The OTA names answer as
  open question 7 decides. Nothing else answers. The probe also checks that the production names
  reach live and not the OTA stack: the discovery document at `id.ownpace.eu` names
  `https://id.ownpace.eu` as its issuer. 0135 asks that it also fetch the identity provider's
  organisation registration page, which answers 404 once 0135 T1 is in place. *2026-10-31:* it
  does, live's page only, and fails on anything but 404 (Status, 2026-10-31).
- **Its port list** is derived from `managed.yml`, `www.yml` and `setup-managed-demo.sh`, never
  typed by hand. Live's port values live in its `.env`, which the probe cannot read, so the owner
  stores them as a repository variable. They are port numbers, not secrets.
- **No NetBird sign-in in front of the four names** (added 2026-09-28; 0139, item 8; the owner,
  *"Off everywhere at launch"*). It asks `app.`, `id.`, `status.` and `www.ownpace.eu` for the page
  a visitor asks first, without following a redirect, and fails a name that answers with a redirect
  to another host (NetBird's SSO), NetBird's own page (its password or PIN page loads
  `/__netbird__/`), anything else that is not the service, or nothing. `www.` only on live's front,
  as below. From outside because a request over the tunnel may pass NetBird's SSO unseen.
- **Dispatch only, not scheduled.** A public repository's job logs are public, and a failing probe
  names an open port. So it runs when the owner is there to act on the result (open question 6).
- **The guard.** `scripts/a-probe-that-knows-every-port.unit.test.ts` fails when `managed.yml` or
  `www.yml` publishes a port the probe does not try. It fails today because the probe does not
  exist.

**The path, written down.** 0131 records that the review's DNS lookup found the OTA names
resolving to the mesh provider's hosted ingress. `docs/google-oauth-verification.md`, however,
still says *"Anyone not on the mesh gets a timeout"*. The probe settles which is true, for the OTA
names and for the production names T1e routes. This plan then records the path of a tester's
request to live (the ingress, the web image's nginx, the API) and what follows from it. The nginx
appends to `X-Forwarded-For` (`$proxy_add_x_forwarded_for`). So `TRUST_PROXY` (0093 T2c, 0131;
handed to the API by `managed.yml` since #1137, merged 2026-09-24) can only be a hop count if the
ingress replaces a client's own `X-Forwarded-For` rather than passing it on. One request with a
forged header, read back in live's access log, answers the question. The sentence in the Google
verification document is then corrected to match.

**What NetBird's source says, and the check on live (2026-09-28, the owner's ops-trust-proxy (b),
*"Keep visitors' addresses in all our logs"*).** NetBird's reverse proxy ends TLS and connects to
the machine through the WireGuard tunnel from its own mesh address (`netbirdio/docs` at
`33d1b212`, `manage/reverse-proxy/service-configuration.mdx`). Unless the connection it received
came from a proxy NetBird itself trusts, it drops the visitor's `X-Forwarded-For` and sets it, and
`X-Real-IP`, to the address the visitor connected from (`netbirdio/netbird` at `002755c4`,
`proxy/internal/proxy/reverseproxy.go`, `setUntrustedForwardingHeaders`). So the path is: the
visitor, NetBird's proxy, the web image's nginx (which logs NetBird's mesh address as
`$remote_addr` and appends it to the header), the API. Live's `TRUST_PROXY` is 2, and
`stand-up-live.sh` refuses less; both nginx logs record the header NetBird sets as their last
field, whatever `TRUST_PROXY` says. Whether NetBird's cluster puts a proxy of its own in front,
which its source cannot say, is what **(d)'s check** settles, once live stands: from outside the
NetBird network, one request to `https://app.ownpace.eu/api/version` and one to
`https://www.ownpace.eu/`, each with `X-Forwarded-For: 192.0.2.1`; then **one log line of each on
live**, the API's and the two nginx lines read apart (corrected 2026-09-29: the first reading
took `192.0.2.1` anywhere for a count no value could fix, which is wrong if NetBird appends). The
nginx lines' last field is what NetBird passed on: the address the request came from alone means
NetBird replaces the header, as its source says; `192.0.2.1, ` before it means NetBird appends,
which leaves 2 right, since Express counts from the right, and is written here because the field
then also holds what a visitor claimed. The API's line names the caller the API believes: the
address the request came from means `TRUST_PROXY` is right; another of NetBird's addresses means
3; `192.0.2.1` means the API believes what a visitor wrote, written here before the first
invitation. The commands are `docs/managed-bring-up.md`'s, *After the script*, step 6.
`stand-up-live.sh` takes 2 or 3 and nothing else (2026-09-29): a count above the proxies there
believes the leftmost entry, which the caller writes.

### T4 — a stack that does not say it is production does not start

**Decided 2026-10-04, by the owner, and built the same day** on branch
`claude/ownpace-public-readiness-y7orc6-a-stack-that-names-its-mode`, not merged. Two questions
(audit item 4, *settings that fail safe*):

- *"Every stack will have to name its NODE_ENV (no silent 'development'). What should the test
  stack (OTA) run?"* — **"Development, said explicitly"** (recommended): *"Live must say
  production, and the live deploy checks it too. The test stack's .env says development, so its
  self-signed test mail keeps working. The nightly E2E does not test production mode."*
  Rejected: **"Production on both"**, this task's own first proposal (kept below as history). In
  production the API turns notifications off while `SMTP_ALLOW_SELF_SIGNED=true`
  (`packages/shared/src/notifications.ts`, `readNotifierConfig`), and the OTA stack's test mail
  needs that switch.
- *"Alerts on live are off unless ALERT_ENABLED=true is in live's .env. What should a live deploy
  do when it isn't?"* — **"Refuse to deploy"** (recommended): *"stand-up-live and deploy-live
  stop and say: set ALERT_ENABLED=true. Testers are on live, so nobody should be able to run it
  without alerts. Your next live deploy needs that line first."* Rejected: **"Warn only"** and
  **"Leave as is"**.

**What was built.**

- **`managed.yml`.** The api's `NODE_ENV` is `${NODE_ENV:?set NODE_ENV in .env - production on
  live, development on a test stack (workplan 0132 T4)}`. It is the only service that sets it. A
  `.env` without it, or with it blank, stops every Compose call with that message. The image's
  own `ENV NODE_ENV=production` stays; under `managed.yml` it is never reached.
- **`managed.env.example`** keeps `NODE_ENV=production`, with a note on the line above. Three
  things read it: the bring-up's `env` phase copies it into a fresh `.env`, live's stand-up copies
  it into live's, and the gate's backfill fills required keys from it. So a stack copied from it
  starts in production: fail safe, and what live demands. A blank value was weighed and not
  chosen: `managed-env-contract.unit.test.ts` requires every `${VAR:?}` key to be generated or
  to have a non-empty example value; the bring-up's render would then refuse every fresh stack
  and advise `ensure-env-secrets.sh`, which does not write a mode; and the gate's loop would stop
  on a key with no default.
- **The gate writes `development` on the OTA stack.** Its step *Fill in everything the repo
  already knows how to supply* writes `NODE_ENV=development` when the value Compose would use is
  empty (absent, blank, whitespace, a note alone, `""`), **before** the loop that backfills
  required keys from the example, and logs it. A value that is there is kept and named in the
  log, `export` form and double quotes too, with a warning when it is not `development`; the loop
  then leaves `NODE_ENV` alone. After the loop, the loop would already have written production and
  the copy-back persisted it. `scripts/a-stack-that-names-its-mode.unit.test.ts` runs the step
  itself to prove the order. *(Review, same day: it first tested the line's shape, `^NODE_ENV=.`,
  so a whitespace value or a note counted as set and an `export` line as absent; it reads the
  value now.)*
- **The bring-up's advice.** When Compose cannot render because `NODE_ENV` has no value,
  `load_env` names the fix (`env-upsert.sh … NODE_ENV=production` on live,
  `NODE_ENV=development` on a test stack) instead of `ensure-env-secrets.sh`. The note on a
  freshly created `.env` lists `NODE_ENV` among the decisions. *(Review, same day: guarded in
  `a-stack-that-names-its-mode`, which runs `load_env` with a `docker` stub.)*
- **Live.** `stand-up-live.sh` already refused a `NODE_ENV` other than `production`.
  `deploy-live.sh` now refuses it too, and an `ALERT_ENABLED` that is not exactly `true`, both
  named at once, by key, before the fetch, the checkout or any docker call, in `--dry-run` too.
  `stand-up-live.sh` refuses the same `ALERT_ENABLED`, on a `--resume` too, and its last steps
  ask for 0142 T0's test alert. After the bring-up `deploy-live.sh` asks the api container
  (`docker compose exec -T api printenv NODE_ENV`), as the stand-up does; it no longer prints
  "not checked". `"true"` in double quotes is refused: the scripts' reader keeps double quotes,
  as for `SMTP_*`. *(Review, same day:)* `deploy-live.sh` also refuses, by line and key, a line
  that sets any key in a form its reader does not read and the bring-up does (indented, a space
  before `=`, `:` for `=`), as the stand-up does: an indented `NODE_ENV=development` after a
  correct line passed the check and ran. `unread_keys` moved into `env-read.sh`, which both
  source. A shell export is not a cause of a wrong mode in the container: every phase of the
  bring-up sources the `.env` with `set -a`, which overrides it; the failure names the two causes
  that are left.
- **Not built: "The refusal" below.** `load_env` refusing any `NODE_ENV` but `production` on a real
  address would stop the OTA stack, which is at a real address and runs development by the owner's
  answer.
- **The task containers.** Unchanged. `set-task-env.sh` and `deploy-tasks.sh` source `.env` with
  `set -a`, so on the OTA stack `NODE_ENV=development` now reaches the host-side
  `pnpm install --frozen-lockfile` and the deploy CLI, where the `.env` did not set it. On live
  `production` already did.

**The rollout.** `deploy-live.sh` runs the copy of itself that was in the checkout before it
moves, so its refusal binds from the deploy after the one that moves live onto a tag carrying
it. That tag's `managed.yml` binds at once, and live's `.env` says production. Live is not stood
up yet; `stand-up-live.sh` from such a tag enforces both at once. A hand-run compose call in
`~/ownpace-managed` needs `NODE_ENV` in that checkout's `.env`: a linked `.env` gets it from the
gate's first run on a `main` carrying this, a copy of its own needs it added by hand
(`docs/managed-bring-up.md`, *The OTA stack*).

**The first proposal (2026-09-24), kept as written.** *Superseded 2026-10-04 where it says
production on the OTA stack: the gate's backfill now writes development there, and "The gate"
and "The refusal" below are not built.*

- **The change.** The API's entry in `managed.yml` gets `NODE_ENV: ${NODE_ENV:?…}`, with a message
  that names the fix.
  `managed-env-contract.unit.test.ts` then requires the example to carry a value; it carries
  `production`. On the OTA stack, the gate's backfill adds it on its next run, because the key is
  now required. Live's `.env` sets it at T1b.
- **The gate.** Live runs with production on, so the gate should prove the same on the OTA stack.
  The smoke uses neither the Mollie test route nor `NODE_ENV`. One dispatched run should confirm
  this before the change reaches a stack.
- **The refusal.** T2's `load_env` refusal also refuses any `NODE_ENV` other than `production` on
  a real address.
- **The task containers.** Whether they see `production` is up to Trigger.dev.
  `set-task-env.sh` does not upload `NODE_ENV`, and this plan did not verify what the runner image
  sets.
- **The guard.** `scripts/a-stack-that-says-it-is-production.unit.test.ts` checks that no service
  in `managed.yml` defaults `NODE_ENV` to `development`. It fails today on the API. *(Built
  2026-10-04 as `scripts/a-stack-that-names-its-mode.unit.test.ts`, the name the owner's answer
  fits.)*

### T4b — an issuer without an audience does not start (added 2026-10-04)

**No workplan owned this**, so it sits here, beside T4, from the same audit item. Stated in the
plan without a question: no owner decision was needed.

- **What was wrong.** `verifyManagedToken` in `apps/api/src/middleware/auth.ts` handed
  `jwtVerify` `audience: process.env.JWT_AUDIENCE`. With that unset or empty, jose checked no
  audience, so a token the issuer minted for any project passed. `auth.unit.test.ts` set an
  audience in every case, so nothing showed it. A new case minted a token for
  `some-other-service` with the audience unset, and the middleware let it through.
- **The boot refusal.** `assertManagedAudience` in `auth.ts`, called first in `index.ts`'s start
  block: with `JWT_ISSUER` set and `JWT_AUDIENCE` empty or blank, the API does not start, on every
  `NODE_ENV`. Not inside `assertProductionAuthConfig`, which returns early outside production; the
  OTA stack runs development. The message names the setting, that it is the sign-in project's id,
  and the guide. It names no provider or script of one: `no-issuer-lock-in` keeps provider names
  out of the shipped source (ADR-0042).
- **At the door too.** `verifyManagedToken` never passes an empty audience. It refuses before it
  asks the issuer anything, outside the try that would turn it into a 401, with a 500 that names
  the setting (`AuthNotConfiguredError`, now with a message of its own).
- **Nothing changes on either stack.** `setup-zitadel.sh` writes `JWT_ISSUER` and
  `JWT_AUDIENCE=${PROJECT_ID}` in one call, and dies if the project has no id. The refusal is for
  an issuer set by hand, the recipe in `docs/managed-bring-up.md`'s table of failures.
- **`managed.yml` keeps `${JWT_AUDIENCE:-}`.** A `:?` there would refuse every fresh stack before
  `setup-zitadel.sh` has run, and `idp-wiring.unit.test.ts` pins it.

### T5 — no demo in the alpha, and the values that left the machine replaced

**2026-09-24, D7: closed for live, parked for the OTA stack.** Live never had the demo or the
demo era. It starts with values generated at its first bring-up (T1b). Its `.env` is never
restored by the gate (T1g), so it never gets a placeholder client pair. It is brought up without
`--with-demo`. So 0026 row 24 does not fire for it, and there is nothing to replace. The OTA stack
stays a demo, so row 24 stays parked for it, with its own trigger: *"when that stack stops being a
demo"*. Routes (a) and (b) below are kept for that day. Two pieces still apply:

- **The code that keeps the demo off live.** `bootstrap-managed.sh` refuses `--with-demo` on a
  stack whose `.env` carries live's marker (T1g). That turns the bring-up's sentence *"A real
  deployment must not use it"* into a refusal. Before D7, this was keyed on `WEB_URL` being a real
  address. That key would now stop the gate on the OTA stack, which is brought up with the demo
  every night at a real address. The guard is `scripts/a-demo-on-a-real-address.unit.test.ts`.
  **Built 2026-09-28** (branch `claude/ownpace-public-readiness-y7orc6-a-first-bring-up-of-live`,
  not merged), keyed on `stack_may_be_live`, so a slip of the marker is refused too; the guard
  failed first.
- **Replace `SECRET_ENCRYPTION_KEY` on live only if it leaks.** After the first tester connects,
  a new key costs every tester a reconnect of every source and target (§4).

#### Before D7 (kept for the OTA stack, for when row 24's trigger fires)

0026 row 24 fires *"when that stack stops being a demo"*, and the alpha is that moment. The
procedure the row records does not rotate anything (§1), so this is the procedure. There are two
routes, and the owner chooses (open question 3).

**(a) A fresh application database.** *Recommended, unless the owner's own migrations on this
stack should survive.*

Before the first tester, the stack holds nothing but the owner's own organisation, the demo and
the gate's residue (D2: no other organisations). Starting empty makes "nothing left from the demo
era" true by construction, not by checklist. It also lets `POSTGRES_USER` and `POSTGRES_PASSWORD`
take effect the way they are meant to, at first initialisation. From `~/ownpace-managed`, with the
gate held off for the length of the reset:

```bash
./deploy/compose/reset-trigger.sh --yes            # Trigger.dev database, project ref, tr_prod_ key
docker rm -f ownpace-stalwart                      # first: it holds the compose network open
docker compose -f deploy/compose/managed.yml down  # no -v: the volumes go by name below
docker volume rm ownpace-managed_postgres_data ownpace-managed_zitadel_machinekey \
  ownpace-managed_mailpit_data ownpace-managed_nextcloud_data \
  ownpace-stalwart-data ownpace-stalwart-config
./deploy/compose/env-upsert.sh deploy/compose/.env JWT_SECRET= SECRET_ENCRYPTION_KEY= \
  TRIGGER_SESSION_SECRET= TRIGGER_MAGIC_LINK_SECRET= TRIGGER_ENCRYPTION_KEY= \
  TRIGGER_LOGIN_SECRET= TRIGGER_MANAGED_WORKER_SECRET= PGBOUNCER_AUTH_PASSWORD= \
  ZITADEL_MASTERKEY= ZITADEL_DB_PASSWORD= ZITADEL_ADMIN_PASSWORD= ZITADEL_PAT_EXPIRY=
```

After that:

1. Set the owner's user names and new passwords (T2 step 3, plus `POSTGRES_USER` if it changes).
2. Bring the stack up without the demo: `bootstrap-managed.sh --only preflight`, then
   `--only env` (which fills every blank with a new value), then `--only data`. If the file
   behind the link holds only a handful of keys, `--only env` refuses with *"is not a stack env"*
   and writes nothing: that is the shape of the gate's small durable set. With the gate held off,
   the file can be completed from `managed.env.example` in place, as the refusal itself says, and
   the phase run again.
3. Create `app_user` with `APP_DB_PASSWORD` before anything migrates. This is T2 step 4 with
   `CREATE ROLE app_user LOGIN PASSWORD …` instead of `ALTER`. 0001 then finds the role and leaves
   it alone.
4. Run `--from trigger`. It stops where a person is needed: at the Trigger.dev account step, and
   at the CLI login, because the stored login belongs to the plane the reset removed.

Why the volumes go:

- **Mailpit's volume**, because what it caught includes password-reset links.
- **The provisioning token's volume**, together with the identity provider's database. The
  bring-up's rule is that those two go together.

The cost of route (a): the owner signs up again, is appointed operator again (`operator.sh add`),
and re-creates their own migrations. The ledger can be rebuilt from the target (ADR-0020); the
configuration cannot. The live-target lane's mapping ids in the persisted `.env` also change.

**(b) In place.** This route keeps the owner's organisation and migrations. It needs one piece of
code: `seed-managed.sh --remove`. That command closes the two demo tenants with a window of 0 and
purges them through `packages/managed/src/offboarding.ts`, never through a `DELETE`; the runbook
explains why the cascade is wrong. The guard is an integration test that seeds, removes, and then
finds neither fixed tenant id in any table in `PURGED_TABLES`. It fails today because `--remove`
does not exist. Then:

1. Stop the demo Stalwart and Nextcloud, and remove their volumes.
2. Remove the gate's residue by hand. In the identity provider's console, that means people with
   an address at `smoke.local`, applications named *Ownpace Smoke …*, and `IAM_LOGIN_CLIENT` on
   the provisioning user. In the database, it means `tenant_member` and `platform_operator` rows
   at `smoke.local`, and any organisation named *Smoke Grant …* with its access request, removed
   in the order the smoke's own take-back uses (requests before organisations).
3. Reset the Trigger.dev plane as in (a).
4. Blank `JWT_SECRET`, `SECRET_ENCRYPTION_KEY` and the five Trigger.dev secrets, and run
   `./deploy/compose/ensure-env-secrets.sh`, which fills the blanks. T6's `--from data` skips the
   `env` phase, so nothing else would.
5. Deploy by T6, which recreates the API with the new values, uploads the task environment and
   deploys the tasks.
6. Run `./deploy/compose/operator.sh secrets`. It lists every stored credential the new key cannot
   decrypt, and the owner re-enters their own.

`ZITADEL_MASTERKEY` is not replaced in (b), because a new one would strand every account in the
identity provider (open question 5).

**In both routes.**

- **Take the placeholder client pairs out.** Empty any `GOOGLE_OAUTH_*`, `DROPBOX_OAUTH_*`,
  `MICROSOFT_OAUTH_*` or `IDP_GOOGLE_*` value that the gate wrote: those start with `gate-`, and
  the Dropbox one is `gatedropboxappkey`. Remove any Google sign-in provider in the identity
  provider whose client id is the gate's. Otherwise the product offers testers a provider whose
  client does not exist (0140).
- **Blanking `TRIGGER_ENCRYPTION_KEY` bypasses `ensure-env-secrets.sh`'s refusal**, which only
  recognises placeholders, not blanks. It is safe only together with the reset.
- **Delete the old dumps with the reset.** The dumps under
  `~/.persistent/ownpace-managed/trigger-backups` hold the old Trigger.dev store, which includes
  the old `SECRET_ENCRYPTION_KEY` encrypted under the old `TRIGGER_ENCRYPTION_KEY`.
- **The repository secret `TRIGGER_ACCESS_TOKEN`**, if it is set, belongs to the old plane and
  opens nothing after the reset. Under D7 the gate keeps the OTA plane, so it is minted again on
  that plane's new instance (before D7, T8 would have minted the gate's own).
- **Check the operators.** `./deploy/compose/operator.sh list` names the owner and nobody else.
- **Replace `SECRET_ENCRYPTION_KEY` before the first tester connects, or not during the alpha.**
  After that point, a new key costs every tester a reconnect of every source and target. The only
  reason to pay that is a key that has leaked (§4).

**The code that keeps the demo out**, as proposed before D7: `bootstrap-managed.sh` refuses
`--with-demo` when `WEB_URL` is a real address. D7 keys it on live's marker instead (above).

### T6 — one way to deploy live, from a tag

This procedure replaces the three for the managed edition. For live, the bring-up's *Updating a
running deployment* becomes this procedure. On the OTA stack the nightly gate is the deploy. The
runbook's *Upgrade* points to it and stops promising a gated migration step. The architecture
document is changed to mark staged rollout and a backup before migrating as not built, as
`docs/deployment.md` has done since #1137 (merged 2026-09-24).

1. Name the tag: a tag on `main` (0146) whose commit the nightly gate ran green on the OTA stack.
   0131 T5 asks for N green scheduled runs of the deployed commit; 0141 T14 is the one statement
   of the rule, and the Release workflow refuses to tag a commit it does not hold for
   (`docs/release.md` §2). Record the tag, its hash and the Release run its message names.
2. Start the hold on live, with a sentence in Dutch (D6). Testers read it word for word on the
   banner, and as the answer to every button that would start work, which the hold now refuses
   (T6 (b)). The count the wizard's confirm screen starts by itself shows the sentence too, and
   counts again when the hold lifts (the Status block, 2026-09-28). A refused press is not
   remembered, so the sentence says when copying resumes, that nothing starts until then, and to
   try again after, for example *"We werken het platform bij en kopiëren rond 15:00 weer. Tot die
   tijd start er niets. Probeer het daarna opnieuw."*
3. Wait for the drain. The tick's log says `N pass(es) still in flight`; wait until N is 0.
4. If the owner wants a way back, dump live's application database now, and keep the dump until
   the next deploy (open question 4). The runbook's *Backup & restore* recipe dumps it, and since
   #1137 (merged 2026-09-24) it also dumps the identity provider's database and the roles, and
   says neither dump is usable without the stack's `.env`. Without a dump, a deploy only goes
   forward, because `migrate.ts` refuses to run the previous build against a migrated schema.
   When the tag moves Trigger.dev, also `trigger-version.sh backup before-<version>`, copied out of
   `trigger-backups/`: once T7's timer runs, a rollback restores that file by name, never with
   `--latest`, which is the first drill after the upgrade (2026-09-28, the bring-up's *Live's
   daily duties*).
   *2026-09-28, later: this step is `deploy-live.sh`'s own, with `copy-before-update.sh`
   (workplan 0139, rec-copies (a); not merged). It takes the copy right before the checkout,
   the task runner's database included when the tag moves its pin; the owner deletes it once the
   update is proven, and T7's duties after day 6. There is no drill on live any more.*
5. In `~/ownpace-live`, run `git fetch --tags origin && git checkout --detach <tag>`. Not
   `git pull`: live runs the tag that was named.
6. Run `./deploy/compose/bootstrap-managed.sh --from data`, without `--with-demo`. It checks the
   pooler and brings Trigger.dev up at the tag's version. It runs `setup-zitadel.sh`, which also
   replaces the provisioning token when that is due. It builds the API and web app with
   `GIT_SHA`, uploads the task environment and deploys the tasks. Without the demo the smoke is
   skipped, so step 7 stands in for it.
7. Run the checks.
   - `https://app.ownpace.eu/api/version` names the tag's commit.
   - `/api/ready` answers 200.
   - `/api/auth/mode` answers `managed`.
   - T3's exposure check and T4's `NODE_ENV` check pass. *(2026-10-04: `deploy-live.sh` asks
     the api container itself.)*
8. Lift the hold. The tick's next summary shows passes started, and one of the owner's own
   migrations completes a pass on the new tasks.
9. Record the date, the tag and the outcome in the deploy log (below).

**The code (proposed).**

- **A deploy script.** `deploy/compose/deploy-live.sh <tag>` runs steps 3 and 5 to 7, and appends
  step 9 to `~/.persistent/ownpace-live/deploys.log`.
  - It refuses a ref that is not a tag, a `.env` without live's marker (T1g), no open hold,
    passes still in flight, a working tree that is not clean, and `--with-demo`.
    *2026-11-20: and a `.env` whose `WEB_URL`, `API_URL` or `CORS_ORIGIN` is not set, not
    `https://`, or localhost or a loopback address, or whose `API_URL` or `CORS_ORIGIN` is not
    the origin in `WEB_URL` (Status, 2026-11-20, later).*
  - It reads `platform_pause` the way `operator.sh` reaches the database. If it composes an owner
    URL, it has to be listed in `docs/rls-guide.md` §2, which
    `a-connection-the-docs-did-not-know-about` enforces.
  - Its guard, `scripts/a-deploy-from-a-named-tag.unit.test.ts`, drives each refusal with stubbed
    `docker`, `git` and `curl`. It fails without the script.
  - **Built 2026-09-28**, with 0146 T5 (a) (on branch
    `claude/ownpace-public-readiness-y7orc6-a-deploy-from-a-named-tag`, not merged); the Status
    block says how, and where it departs from this list.
- **The hold covers every enqueue.** While a hold is open, the eight enqueue sites in the API
  answer 409 with the hold's sentence. They all go through one function, so a tester who presses
  *Sync now* during a deploy cannot start a pass after the drain count has already reached 0. The
  guard, `apps/api/src/a-hold-that-holds-every-door.unit.test.ts`, sweeps `apps/api/src` and
  fails on any `tasks.trigger(` call that does not go through that function. It failed on all
  eight before the build. **Built 2026-09-27** (`enqueueUnlessHeld`, on branch
  `claude/ownpace-public-readiness-y7orc6-a-hold-that-holds-every-door`, not merged); the Status block says how.

### T7 — what the gate does for the OTA stack, done for live

The gate keeps the OTA stack's provisioning token alive and runs its drill every night, and D7
keeps the gate running. Nothing does either for live. A script, `deploy/compose/box-duties.sh`,
runs daily from `~/ownpace-live` on a systemd timer on the machine. The unit files and install
steps go in the bring-up. It does four things:

- **Keeps live's provisioning token alive.** It runs `setup-zitadel.sh --token-only`, a new mode
  that runs the token's clock and nothing else. The full script also reconciles the identity
  provider's configuration, and a daily timer should not do that behind the owner's back, because
  0135 hardens that configuration. The token lives seven days and is replaced during its last
  three, so a daily run has days to spare.
- **Runs `trigger-version.sh drill` on live's plane**, as the gate runs it on the OTA plane, for
  as long as 0134 keeps it. *2026-09-28, later: no more (0139, the owner's answer rec-drill (a);
  not merged). The drill stays on the test stack, and this duty is the copy's backstop,
  `copy-before-update.sh expire`, which deletes the copy before an update after day 6.* It dumps the orchestration plane's own database (its account, project
  and API keys, deployments, run records and the encrypted task environment), not the application
  database. Its dumps go under `~/.persistent/ownpace-live/trigger-backups` once T1 derives the
  default, and they are secret-bearing.
- **Runs T3's exposure check**, which covers both stacks, outside the appliance nightly's hours
  (T3).
- **Counts the organisations on live's identity provider**, the read-only count 0135 T3
  describes, which counts on these duties to run it daily. It writes nothing, and a count above
  one fails the duty. The count is per instance. Whether the OTA instance is counted too, and
  from where, is 0135's to say.

The script exits non-zero and names the duty that failed, and it writes to the journal. Nobody is
told when it fails; 0142 is where that changes. *2026-10-21: a failed run mails the owner
(`OnFailure=` and `tell-owner.sh`), and a run that never came mails "Daily duties late" (0142
T3, `box-checks.sh`); on branch `claude/ownpace-public-readiness-y7orc6-owner-told`, merged
2026-10-21 as #1664 (`6bd020f6`).*

The guard, `scripts/a-duty-the-gate-used-to-do.unit.test.ts`, checks that every step of
`e2e-managed.yml` that maintains the stack rather than testing it is also in `box-duties.sh`.
Today those steps are `setup-zitadel.sh` and `trigger-version.sh drill`. It fails today because
the script does not exist. Until it lands, run `./deploy/compose/setup-zitadel.sh` from
`~/ownpace-live` at least every three days. It replaces the token only when fewer than three of its
seven days remain, so a gap of four days can miss that window.

### T8 — the gate gets a stack of its own (⛔ superseded 2026-09-24 by D7)

D7 swaps the roles. The second stack is live, and the gate keeps the OTA stack. Where each part
went:

- *One variable for the names* is T1.
- *The gate's own configuration* is not needed: the gate keeps the OTA stack's `.env`, ports and
  Trigger.dev project. Live gets its own (T1b, T1c).
- *The demo lives there only* holds under D7, on the OTA stack. Live refuses `--with-demo` (T5).
- *Measure first* is 0143. The owner reports the machine has the headroom (D7).
- *The bring-up docs* and *the guard* are T1.

The text below is kept as it was parked. Its counts were of scripts and guards together; §1 has
the checked counts of the scripts alone.

When the trigger fires:

- **One variable for the names.** `managed.yml`'s project name and container names come from one
  variable, with today's names as the default, and the scripts name containers through it.
  `ownpace-db` appears in 11 of the scripts and guards under `deploy/` and `scripts/`, and
  `trigger-api` in 10.
- **The gate's own configuration.**
  - Its own persisted `.env`: `MANAGED_ENV_PERSIST_DIR` is already a repository variable.
  - Its own ports, which are all variables already.
  - `WEB_URL` and the issuer on localhost.
  - Its own Trigger.dev project, minted once through the one human step.
- **The demo lives there only.** The demo, the smoke and the seed run on the gate's stack and
  nowhere else, so T1's refusal never fires on the gate.
- **Measure first.** Check whether the machine can carry two managed stacks (the gate's and the
  alpha) and the appliance's nightly at once before building this, not after.
- **The bring-up docs.** *One box, one stack, one `.env`* becomes *one stack, one `.env`*, and the
  warning against a fresh bring-up in the gate's checkout is rewritten for a gate with its own
  stack.
- **The guard.** `scripts/two-stacks-on-one-box.unit.test.ts` renders `managed.yml` under two
  project settings and checks that the two share no container name, volume, network or host port.
  It fails today on the 17 fixed container names.

## 4. Explaining the risk: who would need the credentials

The owner asked: *"Who would need/het credentials?"* Nobody. Nothing in this plan gives a
credential to anyone:

- Testers sign in with their own account at `id.ownpace.eu`, live's own identity provider. They
  never see a database password, a Trigger.dev key or the encryption key.
- Developers bring up their own stack, where the shipped values are the right ones.
  `--accept-defaults` exists for exactly that.
- Nobody joins the mesh (D4).

0131 §4 gives the short version. This is the long one, value by value.

A secret protects something only while nobody else knows it. Replacing one is not about who will
be given it. It is about who already has it. On the OTA stack, three kinds of values are already
known beyond the machine:

1. **Values this repository publishes.** These include `app_password` (from the baseline
   migration), compose's defaults `openmigrate_password`, `password` and `very-safe-password`, and
   `trigger-db`'s literal `trigger_password`. They also include the example's `change-me-…` values, the demo tenants'
   credentials and the demo mail server's passwords. Anyone who reads the repository has them.
2. **Generated values that left in logs.** 0020 lists a database password,
   `SECRET_ENCRYPTION_KEY` and the `tr_prod_` key. Runner debug output also prints the whole task
   environment.
3. **Copies held by code, not by people.** Both stacks' persisted `.env` files sit on a machine
   where the nightlies run `main` on their schedules, in jobs with access to the Docker socket
   (SECURITY.md). Until 2026-11-08 every push to `main` did too, at once; during the alpha a push
   runs on GitHub's hosted runner (open question 1). That is not a person holding a credential.
   It is a path by which a merged change, or a dependency the change pulls in, could read one. The
   owner's merge is the gate for that path (0131 §4), and it was the reason for open question 1.
   *Was: a machine where every push to `main` runs a job with access to the Docker socket.*

Live's own values, generated or set by the owner (D8), are in none of the first two kinds, and
they stay out of them as long as its `.env` never reaches a runner (T1g), its runner logs are never
pasted, and its task environment is never printed into a public log. Only `trigger-db`'s literal
was in the first kind: since #1309 the stand-up sets `TRIGGER_DB_PASSWORD` on live's new volume.
The OTA stack kept the literal until the owner ran T2's step A there (`--rotate
--with-trigger-stores`) on 2026-10-05; since step B the bring-up refuses it on a real
address. The third kind
applies to live as much as to the OTA stack.

**Who could use these values today?** Only something that can reach the service that checks them.
By D2 the published ports cannot be reached from the internet. So the database password works in
only these places:

- from the private network and the mesh, which belong to the owner;
- from inside a stack's own compose network, where every service of that stack shares one network;
- from any container on the machine, through the Docker gateway, for any port published on every
  interface (§1).

The alpha changes the last two. From the first invitation on, strangers type host names into
live, and live's API and tasks connect to those hosts from inside live's network (0136). A request
the service can be made to send to `postgres`, `clickhouse` or `minio` meets the passwords the
owner set for live (D8). One sent to `trigger-db` meets the value the stand-up set; on the OTA
stack it still meets the literal. Until T3 is done there, one sent to the gateway meets whatever
the machine publishes on every interface. That includes the OTA stack's Postgres, which kept the
passwords this repository contains until the owner changed them on 2026-10-05 (T2).

Here is one example, reasoned but not demonstrated here. ClickHouse's HTTP interface accepts the
user and password in the URL and runs the query the request carries. With the password
`password`, one GET that the service is tricked into sending becomes a query. 0136 decides how the
service refuses such hosts. T2, T1b and T3 make the second lock a real one.

What each replacement buys, and what it costs:

| Value | What it protects | On live | On the OTA stack | Cost |
|---|---|---|---|---|
| `APP_DB_PASSWORD`, and the owner role's password | Every tenant's rows. Row security keys on a setting the session sets itself, and the owner role bypasses it. | Set by the owner in live's `.env` before the first bring-up (D8); the role is created with it (T1b) | Changed before the first invitation (T2, D3) | On the OTA stack, one redeploy |
| `CLICKHOUSE_PASSWORD`, `MINIO_ROOT_PASSWORD`, `trigger-db`'s password | Trigger.dev's event store, its large payloads and its database | Set by the owner in live's `.env` before the first bring-up, or generated by `stand-up-live.sh` (D8); `trigger-db`'s since #1309 — *was:* `trigger-db`'s needs T2's code first | ClickHouse and MinIO changed by the owner on 2026-10-05 (T0 step 2); `trigger-db`'s with T2 step A, the owner's run, then step B — *was:* ClickHouse and MinIO with T2; `trigger-db`'s with row 24 | Nothing worth naming |
| `SECRET_ENCRYPTION_KEY` | Every stored mailbox and drive credential a person enters | Generated at the first bring-up. Replaced during the alpha only if it leaks | Parked with row 24; it guards the demo's and the owner's own credentials | On live after testers connect: every tester reconnects every source and target |
| `TRIGGER_ENCRYPTION_KEY` | The task environment store, which holds both database URLs and `SECRET_ENCRYPTION_KEY` | Generated at the first bring-up | Parked with row 24 (T5's reset) | The one human step on the dashboard |
| The other four Trigger.dev secrets, and the `tr_prod_` key | The dashboard's sessions and sign-in, the supervisor's link and task deploys | Generated, and minted on live's own plane (T1c) | Parked with row 24 | A new CLI login |
| `JWT_SECRET` | Nothing while `JWT_ISSUER` is set. If `JWT_ISSUER` is ever emptied, the API accepts tokens signed with this value instead. | Generated at the first bring-up | Parked with row 24, and cheap whenever it is done | An API restart |

The last row is why the old answer was "replace it now", even though the value is unused while
`JWT_ISSUER` is set: an edit to `.env` that empties `JWT_ISSUER` would turn a demo-era value, in
row 24's list, into the key the API trusts. On live the question does not arise, because its value
is generated and has been in no log. On the OTA stack it guards a demo.

## Not in this plan

- Mail that leaves the machine: 0133, on live. Mailpit keeps running on the OTA stack, where the
  gate's smoke needs it.
- Backups, and what a lost database costs a tester: 0134.
- The identity provider's registration, sign-in and console: 0135, on both instances.
- Refusing internal hosts, the Docker gateway included: 0136.
- Roles within a tenant: 0137. Tasks under row security: 0138. (The task environment store holds
  the owner role's URL, which is why T2's owner password matters there too.)
- Proofs on live: 0141. Alerts: 0142. The size of both stacks on one machine: 0143. Tags and
  releases: 0146.

## Open questions

1. **~~CI's push jobs.~~ Answered 2026-11-08: move them, every job that does not need the
   machine.** Asked with the list of what to build into alpha.7, where this was recommended as
   *yes: CI's push jobs on GitHub's runners during the alpha weeks, for every job that does not
   need this machine, so that no merge runs next to live's Docker socket while testers'
   credentials are there*, the owner answered: *"Build the recommended for alpha 7."* None of the
   jobs needs the machine, so all of them move. A push runs every job of `ci.yml` and
   `security-scan.yml` that it starts on GitHub's hosted arm64 runner, `ubuntu-24.04-arm`, and a
   dispatch on a branch runs the same jobs there, to prove the path before a merge. One switch
   turns it back after the alpha, and nothing else is needed: the repository variable
   `CI_PUSH_ON_SELF_HOSTED`, set to `true` (Settings, Secrets and variables, Actions, Variables).
   `scripts/a-merge-that-ran-beside-the-socket.unit.test.ts` holds both states. The appliance's
   nightly, the managed gate on the OTA stack and the live-target lane still run `main` on the
   machine on their schedules (Status, 2026-11-08). The question as it was asked: D1 keeps CI on
   the machine, and D7 keeps it beside live on one Docker daemon. The runbook's first route,
   GitHub's hosted arm64 runners (free for public repositories), could move just the push jobs of
   `ci.yml` and `security-scan.yml` off the machine for the alpha's weeks. That would remove the
   path by which every merge runs at once next to a Docker socket that sits beside testers'
   credentials. The appliance's nightly, the managed gate on the OTA stack and the live-target
   lane would still run `main` on the machine on their schedules. Keep the push jobs on the
   machine, or move them?
2. **~~A now, B later?~~ Answered 2026-09-24 by D7: neither.** The gate keeps running, on the
   OTA stack, and testers are on live. The date that *"A few weeks"* (D6) means is 0131 T4's
   question now, not a trigger here. The question as it was asked: Is A (the gate off)
   acceptable for the alpha's weeks, with B (T8) when the alpha ends or grows? And what date does
   *"A few weeks"* (D6) mean, so that T8's trigger has one?
3. **T5's route.** Moot for live (D7). For the OTA stack it comes back when 0026 row 24's trigger
   fires. The question as it was asked: (a) a fresh application database and identity provider,
   or (b) in place? (a) is recommended, unless the owner's own migrations on this stack should be
   kept.
4. **A way back.** Should the owner dump live's application database before each deploy and keep
   the dump until the next one, so that a bad deploy can be undone? D5 says no backups and no
   obligations. This dump would be a rollback aid for the owner, not a promise to testers. 0134
   should say either way. **Answered 2026-09-28, by 0134 open question 1: yes, its (b).** The
   owner: *"database copy before live deployment: i think that might be more safe to do make a
   backup?"* Read, in 0134, as a rollback copy on the machine and not as backups (0134 T5 stays
   parked); the owner confirmed that reading by naming N the same day, *"7 days is ok"*. Live's two databases are dumped before each
   deploy of live (T6, step 4) and kept on the machine until the next deploy succeeds, never
   longer than N days, which is live's `BACKUP_RETENTION_DAYS`: 7. No dump is taken while a stack
   reads `0` (0134 T0). T6 step 4 below still says to keep the dump
   until the next deploy, and T7's duties do not delete one: 0134 T0 step 4 deletes a dump older
   than N days by hand until one of them does. *2026-09-28, later: both do, once 0139's copy
   before an update merges: `deploy-live.sh` takes it, and T7's duties delete it after day 6.*
5. **Values that are not on 0020's list.** Moot for live, whose masterkey and client secrets are
   its own from the start (T1d, 0140). For the OTA stack, parked with row 24. The question as it
   was asked: 0020 does not name `ZITADEL_MASTERKEY` or the OAuth client secrets as leaked. If the
   owner knows that one of them appeared in a log, route (a) replaces the masterkey at no cost. In
   route (b), a new masterkey would strand every account in the identity provider. A client
   secret is replaced in the provider's own console.
6. **The outside probe's schedule.** Dispatch only (proposed), because a failing run in a public
   repository names the open port publicly? Or daily, with a result that says only pass or fail?
7. **The OTA names.** Once testers are on the production names, should `app.ota.ownpace.eu` and
   `id.ota.ownpace.eu` still answer from the internet, or only on the mesh? T3's probe needs the
   answer as its pass condition. Mesh-only is the smaller surface, and the owner already reaches
   the machine over the mesh (D2). Google's test client keeps working either way for the owner,
   because Google redirects the browser rather than fetching the callback (0091 T5).
   *Answered 2026-11-08: on the mesh only, once testers are on the production names.* The owner,
   in their words: *"0: Tag with first invitation is 7 or even later. I did not decide yet"* and
   *"Build the recommended for alpha 7."* The recommendation, alpha.7's item 11, was yes: the
   OTA names on the mesh only once testers use the production names, the smaller surface, since
   the owner already reaches the machine over the mesh. Testers are on the production names
   from the first invitation, which waits for alpha.7 or a later tag; the owner has not chosen
   which.
   - **The pass condition is built.** T3 (c)'s probe has `ota_names: mesh-only`: none of
     `app.ota.`, `id.ota.` and `www.ota.ownpace.eu` answers on 443 from a GitHub-hosted runner,
     whatever would answer, and a name that no longer resolves passes. The test site's name is
     held with the two the question names; the public site is live's `www.ownpace.eu` (0139
     T10). Until the owner's step it is dispatched with `report`, the default, whose note now
     says the answer and the input to use after the step.
   - **What the step takes (read 2026-11-08, `netbirdio/netbird` at `0270bfa8`, `netbirdio/docs`
     at `995c9099`).** NetBird's dashboard has no switch for it as the names are served today.
     All seven names reach the machine through one front, NetBird's hosted proxy (the probe's runs
     of 2026-10-29 found the same two addresses behind every name). *NetBird-Only Access*, which
     serves a name to the peers of the mesh alone, needs a proxy cluster with the `Private`
     capability, and *"NetBird Cloud's shared clusters do not currently advertise"* it.
     Deleting the three services there takes the names off the mesh too, since nothing else
     serves them over TLS. And the machine reaches the OTA names through that front from the
     internet: the OTA stack's API for its sign-in keys while `JWT_JWKS_URI` is empty,
     `setup-zitadel.sh`, `idp-strays.sh`, the gate's smoke and the OTA status page. So the step
     is one of two ways, each more than a switch: (a) a NetBird proxy of the owner's own, run as
     a peer with the `Private` capability and a certificate issued over DNS-01, the three OTA
     services moved to it under NetBird-Only Access for a group of the owner's devices and the
     machine, and the three names' public DNS records removed; or (b) TLS for the three names on
     the machine's mesh address, which the repository does not have, so a build of its own
     first. With (a), the stack's containers must still reach the names, through NetBird's
     private record, which this plan has not seen reach a container. The shared front's
     allow-list by source address is not the mesh: the names still answer over TLS, with
     NetBird's 403, and no mode of the probe passes it. `docs/managed-bring-up.md`, *The OTA
     names on the mesh only*, has the entries for each. Which way is the owner's.
   - Google's test client keeps working for the owner on the mesh either way (0091 T5).
   - **Not now: later on 2026-11-08 the owner chose to leave them public.** Offered (a), (b), or the
     OTA names left public for now and the question taken up again after the first invitation, the
     owner answered: *"11: c, leave public for now."* The names keep answering from the internet,
     the probe stays at `report`, and mesh-only stays the aim, by (a) or (b), after the first
     invitation.
