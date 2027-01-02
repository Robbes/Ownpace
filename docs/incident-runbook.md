# When something is wrong: alerts and tester reports

What the operator of a managed deployment does when the status page goes red, an alert
arrives, or a tester says something happened to their data (workplan 0142 T6). It is written for
`ownpace-live` during the alpha, and holds for any managed deployment. The appliance has its own
operator, who is also its only user.

This page holds no secrets and no names. Keep the record of each incident outside the repository,
because it names testers.

Commands run from the stack's own checkout (`~/ownpace-live` for live, 0132 T1b), and every
`docker compose` below means `docker compose -f deploy/compose/managed.yml` from there.

## Who is told, and what is promised

The owner, alone (0142 D1): the one person who is told and the one who acts. Nobody else is on the
machine or the mesh, so an alert that reached someone else could not be acted on.

The alpha promises best effort and no response time (0142 D2). What testers are told of it is the
sentence 0142 T0 gives 0139's alpha conditions. An alert is not a page: nothing here is meant to
wake anyone.

## Where signals arrive

- **The status page.** Each Ownpace row below goes red on its own. The page also e-mails the owner
  when a row stays red for three minutes, and again when it is green again, where `ALERT_ENABLED`
  is `true` (0142 T1): on live, once 0133's relay carries its mail. Live is not stood up or
  deployed without it: `stand-up-live.sh` and `deploy-live.sh` refuse a live `.env` whose
  `ALERT_ENABLED` is not `true`. The mail names the row below.
  On the OTA stack it is off, and the page has to be looked at.
- **The machine's own mail** (0142 T3), from live's checkout, through the same relay to the same
  `ALERT_TO`: a failed run of the daily duties, systemd's `OnFailure=`; and, every ten minutes,
  `box-checks.sh`: the daily duties late (the run that never came), the disk below its floor or
  back above it, an erasure that is overdue, jobs that wait while none runs, clients that wait in
  the pooler, and one summary of numbers each morning from 07:00 UTC. Each message names its
  row below. A morning without the summary is itself the signal: the machine, the box checks'
  timer or the relay is down ([`managed-bring-up.md`](./managed-bring-up.md), *Who is told*).
- **A tester's report,** through the report form (0130), which on live sends it as a mail to the
  support mailbox (no Zammad runs during the alpha, 0130 T5), or by mail to the address in the
  alpha conditions (0131 T5).
- **GitHub's own notifications:** a red scheduled run (the nightly gate on the OTA stack, and the
  lanes 0141 T13 makes evidence), and an issue the weekly pin watch or the daily image scan opens
  (0135 T7, 0146 T8).
  GitHub sends these where the account's notification settings say, which cannot be seen from
  here. 0142 T0's first step checks them.

## One row per alert

The name in the first column is the row's name on the status page (`deploy/compose/gatus.yaml`),
and an alert carries the same name; or it is the name of a mail the machine sends itself
(`box-checks.sh`, `tell-owner.sh`, 0142 T3), which its subject carries after the stack's name.
`scripts/a-runbook-for-every-alert.unit.test.ts` fails when a row of the page's Ownpace group,
anything on the page that sends an alert, or any message those two scripts send has no row here.
Every command of the machine's rows runs from `~/ownpace-live`.

If every Ownpace row went red at once, start with the machine, its connection and the front that
terminates TLS for the public names, not with a service. The page runs on the same machine
(`status-page.md`, *Start here*), so a machine that is down sends nothing at all (0142 T5).

| Row | What it means | Look first | First thing to do |
|---|---|---|---|
| **Web app** | The web app did not answer at the public address (`STATUS_WEB_URL`). Testers get no page at all. | `docker compose ps web`, then `docker compose logs --tail 100 web`. If `web` is running, the front that terminates TLS for the public name. | If `web` exited, read its last lines, then `docker compose up -d web`. |
| **API** | `/api/health` did not answer `ok`: the API is down, or the web app cannot reach it. Every screen fails, and sign-in with it. | `docker compose ps api`, then `docker compose logs --tail 200 api`. If `api` is running and its log shows no failure, the web app may not reach it, and the web container's log no longer says why (0108): ask from inside it, `docker compose exec web sh -c 'wget -qO- "http://$API_UPSTREAM/api/health"'`. | An API that exits at start says why in its last lines: a setting it refuses, or a migration. Fix that, then `docker compose up -d api`. If only the web container cannot reach it, check the web service's `API_UPSTREAM` (the image's default is `api:3001`, this stack's service name and port), then `docker compose up -d web`. |
| **Database** | `/api/ready` says `database: down`: the API is up, and its `SELECT 1` through the pooler fails. Nothing can be read or written. | `docker compose ps postgres pgbouncer`, then the API's log for `[ready] database unreachable`, then `docker compose logs --tail 100 postgres` and `docker compose logs --tail 100 pgbouncer`. | The pooler's rows in the bring-up guide's failure table ([`managed-bring-up.md`](./managed-bring-up.md), *When it goes wrong*). |
| **Sign-in** | `/api/ready` says `signIn: down`: the API cannot fetch the identity provider's keys, at `JWT_JWKS_URI`, or at the issuer's discovery document when that is not set. Nobody can sign in, even when the provider itself is up. | The *Identity provider* row. If it is green, the API's log for `[ready] the issuer's key source`, which names the address it asked. | The sign-in rows of the bring-up guide's failure table. |
| **Identity provider** | The identity provider's `/debug/ready` did not answer over the status page's own network. Nobody can sign in or register. | `docker compose ps zitadel`, then `docker compose logs --tail 200 zitadel`. | The identity provider's rows of the bring-up guide's failure table: the container is named `<project>-idp` there. |
| **Website** | The public site did not answer at `STATUS_SITE_URL`. It is a separate deploy (`www.yml`), and the app is not affected. The row is on only where `STATUS_SITE_ENABLED` is `true`. | **Live's, `www.ownpace.eu`** (workplan 0139 T10), from `~/ownpace-live`, each `docker compose` command with the `-p` (`www-live.sh` builds the name itself): `./deploy/compose/www-live.sh check`, then `docker compose -p ownpace-live-www -f deploy/compose/www.yml --env-file deploy/compose/.env ps`, then the same with `logs --tail 100`. **The OTA site's**, in its checkout: `docker compose -f deploy/compose/www.yml ps`, then its logs; a copy brought up with `-p` takes the same `-p` on each ([`managed-bring-up.md`](./managed-bring-up.md), *The public site*). | **Live's:** to restart it as it is, from `~/ownpace-live`, exactly `docker compose -p ownpace-live-www -f deploy/compose/www.yml --env-file deploy/compose/.env up -d --force-recreate`. Without the `-p` the site lands in live's own project, where one `--remove-orphans` removes live or the site. A new build is `deploy-live.sh`'s, with a tag ([`managed-bring-up.md`](./managed-bring-up.md), *`www.ownpace.eu`: live's copy*). **The OTA site's:** `docker compose -f deploy/compose/www.yml up -d`, in its checkout, with that `-p` if it has one. No workflow recreates either. |
| **Scheduled syncs** | On the public page (0142 T2, and its open question 3). `GET /api/ready/scheduler` says `down`: the sync tick has not completed a run in five minutes, so no scheduled pass starts. A pass started by hand still runs. A held tick still beats, so the hold is not the cause. | The tick's runs: `./deploy/compose/operator.sh jobs failures managed-sync-tick` (the operator runbook, *The jobs on pg-boss*), then `docker compose ps worker` and `docker compose logs --tail 100 worker`. | The operator runbook's *Health & troubleshooting*: the worker is down or was not started. Or the tick's runs fail naming `MAX_PASSES_IN_FLIGHT` or `MAX_PASSES_PER_ORGANISATION`: the value in `.env` is not a whole number of at least 1 (workplan 0143 T1), and the bring-up refuses it too and does not start the worker. Fix it in `.env` and run `./deploy/compose/bootstrap-managed.sh --only app`, which sizes the worker for it and starts it with it. Passes that wait while the tick counts room: the worker runs at most `MAX_PASSES_IN_FLIGHT` + 2 runs at once, and `operator.sh jobs` shows each queue's queued and active runs. |
| **Daily duties failed** | A run of live's daily duties (`box-duties.sh`, 0132 T7) failed: systemd's `OnFailure=` sent it. The mail names the duties that failed, or says the run left no record (refused, stopped, or cut short by its time limit), and the provisioning token's date. | `journalctl --user -u ownpace-box-duties -n 200 --no-pager`: each duty's own words, and the line `FAILED: …`. The bring-up guide's *Live's daily duties* says what each does. | By the duty: `token`, run `./deploy/compose/setup-zitadel.sh --token-only` and read what it says, today, because the token's clock is the one that cannot be wound back; `copies` on a kept copy's last day, where nothing is broken: roll back from the copy when live does not work, delete it when its update is proven, or let it go, since from the time its words name the run below deletes it and passes (the operator runbook's *The copy before an update*); `strays` above 20, look at them with `./deploy/compose/idp-strays.sh`; `settings`, a sentence of the privacy policy is not true while it fails: correct the setting it names in live's `.env` and run `./deploy/compose/bootstrap-managed.sh --only app`, which recreates the containers, or, when the policy is what changed, publish it and the setting together; `images`, nothing is at risk but disk: its own words, and `IMAGE_PRUNE=false` in live's `.env` stops it while you look; any other, its own words. Then `systemctl --user start ownpace-box-duties.service` once and read the journal again. |
| **Daily duties late** | No run of the daily duties has passed for more than 26 hours, or none since the box checks started watching. `OnFailure=` reports a run that fails, never one that does not happen: a timer disabled or never enabled, removed unit copies, a machine that was off. | `systemctl --user list-timers ownpace-box-duties.timer --no-pager` (a next run listed?), then `journalctl --user -u ownpace-box-duties -n 200 --no-pager`. | `./deploy/compose/setup-zitadel.sh --token-only` first, which keeps the token alive by hand. Then the timer: `systemctl --user enable --now ownpace-box-duties.timer`, with the unit copies the bring-up guide's *Installing them* names. |
| **Disk below the floor** | The filesystem of Docker's data root, or of live's persisted directory, has less free space than `ALERT_DISK_FREE_GB` (15 GB without it). Both stacks and the nightly gate write to it; a full disk stops Postgres, the job worker and every build. | `docker system df`, then `df -h` on the mount point the mail names. | What grows, and what is safe to remove, is workplan 0143's (§1): build cache and images no stack uses, before anything with data. The daily duty `images` removes both once nothing has used them for 14 days: `./deploy/compose/image-prune.sh` says what it would remove now, and `--remove` removes it. For room at once, `docker builder prune` removes build cache whatever its age, and the next build takes longer. Never a `docker image prune -a`, which takes the images a rollback runs on (the bring-up guide's *The images a release builds on this machine*), and never a `docker volume prune` or `down -v` on live. One mail says it; the next one is *Disk recovered*. |
| **Disk recovered** | The filesystem the mail names is back at or above the floor. | Nothing, unless it keeps coming back: then the *Daily summary*'s volumes and databases say what grows. | None. |
| **Disk not read** | The free space of Docker's data root or of live's persisted directory could not be read two runs in a row (one run alone, a Docker daemon restarting, is only in the journal): `df` failed, or `docker info` did not answer. Until it can, nothing watches that disk. | `journalctl --user -u ownpace-box-checks -n 50 --no-pager`: what the tool answered. Then `docker info` and `df -h` by hand. | A Docker daemon that does not answer is the bigger problem: `sudo systemctl status docker`. The next run that reads it sends *Disk recovered*. |
| **Erasure overdue** | An organisation that was closed is still here more than two hours after the day its data had to go (`box-checks.sh`, by the purge's own condition). Privacy §9 promises that day. The purge (`managed-purge-closed`) runs every hour, at :23, whatever the hold: it failed on this one, held back because of a pass it could not be sure had ended, or did not run. The mail names each organisation once, by its id; the *Daily summary* counts them. | `docker compose -f deploy/compose/managed.yml logs --since 3h worker 2>&1 \| grep -F '[purge]'`, and in it the id: *erasure failed and was rolled back*, with the database's words; *is past its erasure window*, with what it waits for; or no line at all. Then `./deploy/compose/operator.sh jobs failures managed-purge-closed`. | **Failed and rolled back:** nothing of it was erased, since an erasure is one transaction, and every hour tries again. Words that name a table or a permission are ours to fix, in a release: they come back every hour. **Still in flight:** the purge asked that pass to stop, and a next hour erases. **BLOCKED WITHOUT KNOWING:** the job runner could not be asked about the run the line names; `./deploy/compose/operator.sh jobs show <run-id>` asks the same, and once it answers the next hour erases. **No line at all:** the purge did not run; see *Jobs waiting, none running*. When it will not go on that day, write to whoever closed it: that their data is still here, and when it goes. The next mail is about another organisation, or *Erasures up to date*. |
| **Erasures up to date** | No organisation that was closed is past the day its data had to go any more. | *Organisations erased in the last 24 hours*, in the next *Daily summary*. | The two steps by hand after an erasure: its Google addresses off Google's list of test users, and its members' sign-in accounts (the operator runbook's *Access, and the part only they can do*). |
| **Jobs waiting, none running** | A queue of live's jobs has a job due for ten minutes or more, none of its jobs started in that time, and no job runs (`box-checks.sh`, workplan 0142 T4). Due is what pg-boss fetches: created or retrying, its start passed, not blocked, its queue not paused. A worker with room takes a due job within seconds, and one busy at its limit has jobs running, so this is a worker that stopped or takes nothing: passes started by hand wait, and so do scheduled ones. While a hold is on, nothing is told. | `./deploy/compose/operator.sh jobs` (each queue's queued and active runs), then `docker compose ps worker` and `docker compose logs --since 30m worker`. The mail names the queues, and the jobs still active past their time limit: taken by a worker that stopped while it held them. | If `worker` exited or is missing, read its last lines, then the *Scheduled syncs* row's causes, which are the same, and `./deploy/compose/bootstrap-managed.sh --only app`, which starts it as `.env` sizes it. One that runs and takes nothing: its log first, then `docker compose restart worker`. One mail says it; the next one is *Jobs running again*. |
| **Jobs running again** | No queue of live's jobs has a job due for ten minutes without one of its jobs starting any more. | Nothing, unless it keeps coming back: then the worker's log around the first mail's time. | None. |
| **Connections waiting** | Clients waited a second or more in live's pooler (PgBouncer) for a server connection, at two checks in a row, ten minutes apart (`box-checks.sh`, workplan 0142 T4). Every server connection of their pool was in use. PgBouncer drops a client that waits `query_wait_timeout` (120 s), and its request fails: a screen that errors, a job run that fails and is retried. One check alone is a burst, and only in the journal. | `./deploy/compose/operator.sh jobs` (how many runs are active), then `docker compose logs --since 30m pgbouncer`, and the API's log for the requests that failed. | Runs that hold connections: the worker runs at most `MAX_PASSES_IN_FLIGHT` + 2 at once. A pool's size is `default_pool_size` in `deploy/compose/pgbouncer/pgbouncer.ini`, which changes with a tag, never by an edit in live's checkout. One mail says it; the next one is *Connections free again*. |
| **Connections free again** | No client waits a second or more in live's pooler any more. | Nothing, unless it keeps coming back: then the *Daily summary*'s longest wait, day by day. | None. |
| **Daily summary** | The numbers of the day, sent at the box checks' first run from 07:00 UTC: free space, the duties' last run and pass, the token's date, what the duty `images` removed, each stack's databases, the five largest volumes, live's rows, the sync tick's beat, whether a hold on new passes is on and since when, how many organisations are held on their own and since when the oldest, how many organisations' erasure is overdue, how many the purge passes by and how many it erased in the last 24 hours (counts, never which), the jobs due and running, those that failed in the last 24 hours by queue, live's warnings and errors of the last 24 hours by event name (counts, and the code's own words), the pooler's clients waiting and the longest wait a check saw since the last summary, and the copy before an update (none here, kept and why, or deleted). Its *What could not be read* names anything it could not ask. | The figures against yesterday's: a database or volume that grows by gigabytes a day is 0143's question. Organisations the purge passes by that are not 0: the operator runbook's *An organisation the purge passes by*; the purge's warning in live's log names each. Erasures that are overdue: the row *Erasure overdue*. Organisations erased: two steps by hand are due that day (the operator runbook's *Access, and the part only they can do*). A hold still on after the work it was for: lift it in the app (*Support*, *Hold new passes*), since no migration's next pass starts until then. An organisation still held on its own: the list on *Support* marks it *Held*, and its page has *Lift the hold*. Jobs that failed: `./deploy/compose/operator.sh jobs failures <queue>` says why. An event that grows day by day: live's log, by its name. | None, when it arrives. **When it does not** by mid-morning, that is the signal: `systemctl --user list-timers ownpace-box-checks.timer --no-pager`, then `journalctl --user -u ownpace-box-checks -n 50 --no-pager`. The summary is sent by the box checks themselves, not through `ownpace-tell-owner@`, so curl's answer for one that could not be sent is in that journal; it is tried again an hour later. |
| **Update proven** | The box checks deleted the copy of live's databases taken before an update (`copy-before-update.sh delete-if-proven`, workplan 0132 T9). Its update is proven by `copy-before-update.sh delete`'s own rule, and more: no hold is on, live's checkout is at the commit that took, a data type of a proving pass's migration completed, the hold was last lifted at least an hour ago, and nothing else was in the copy's directory. The mail names the tag, the times, the passes and the number of files. | `journalctl --user -u ownpace-box-checks -n 50 --no-pager`: the files it deleted, by name. | None. Live holds no copy now until the next deploy takes one, so a bad update from here is fixed forward with a new tag. To keep the next copy until you delete it: `./deploy/compose/env-upsert.sh deploy/compose/.env COPY_DELETE_WHEN_PROVEN=false`, or keep a hold on. |
| **A unit failed** | A user unit other than the daily duties named the mail on a failed run in its `OnFailure=` and failed. None does today; the mail names the unit. | `journalctl --user -u <the unit> -n 200 --no-pager`. | Its own words. |
| **Test mail** | Sent by hand with `systemctl --user start ownpace-tell-owner@test.service` (the bring-up guide's *Installing them*). It proves the relay, the addresses and the unit a failed run starts. | When it does not arrive: `journalctl --user -u 'ownpace-tell-owner@*' -n 20 --no-pager`, which has curl's answer. | A refusal names the `.env` key to set (`ALERT_SMTP_*` or `SMTP_*`, `ALERT_FROM`, `ALERT_TO`); `Login denied` is the relay's login. Write the date and the outcome in workplan 0142's Status block. |

## When a tester reports trouble with their data

1. **Find it.** Ask for the reference number the screen showed (0129, 0130), and look it up on
   the log page, `/support/log`, which filters by reference.
2. **Name the kind.** Something missing at the target; something changed or removed that should
   not have been; something in the wrong place or the wrong organisation; or a credential.
3. **Stop it spreading.**
   - **If other testers could be touched, or anything could be removed,** start the hold on live,
     with a sentence in Dutch. It is on the operator's first support screen, under *Hold new
     passes*. It stops scheduled passes, and it is shown to every signed-in tester. It also
     refuses what a tester starts by hand, *Sync now* among it, until it is lifted
     ([`managed-bring-up.md`](./managed-bring-up.md), *Draining first*).
   - **So that nothing of theirs starts again when that hold is lifted,** hold the affected
     tester's organisation as well, which is the next point. On a live from before alpha.43, ask
     the tester to pause the migration (*Pauzeren*, *Pause* in English, on the migrations list or
     the migration's page), and not to press *Synchroniseer nu* (*Sync now*) until told.
   - **If one organisation's migrations have to stop at once,** hold that organisation (0143 T2d,
     from alpha.43 on): *Support*, its page, *Hold this organisation*, with a sentence for its
     members in Dutch, or none for ours. Nothing of theirs starts, by itself or by a press; a pass
     under way hears it within about fifteen seconds, finishes the items it has begun (a very large
     file can take longer) and stops; and every other organisation goes on. Nothing of theirs is
     changed, so there is no list to keep: *Lift the hold*, on the same page, and what is due starts
     within a minute or two. The operator runbook's *Holding one organisation* has the rest.
     - A check, a count or a removal that was asked for before it is still done, also when it waits
       for its turn, and the part of a read-back that is running ends by itself: within the hour, as
       a rule.
     - A migration that is starting over (*Start over*, workplan 0190) stops taking copies out within
       about fifteen seconds, and goes on with it after the lift. To have it not go on, somebody of
       the organisation presses *Stop* there, which a hold does not refuse. The hold on everybody
       (*Hold new passes*) starts no new run of it, and does not stop the one that runs: that one can
       go on for most of an hour. So where copies must not go, hold the organisation.
     - It mails nobody. Write to them, as the owner does anyway.
     - When one migration has to stay still after the lift, ask its owner to pause that one first:
       a hold does not refuse a pause.
     - **When the app cannot be reached,** the same hold by hand, as the database owner on live's
       database. `docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'`
       opens it:

       ```sql
       INSERT INTO organisation_hold (tenant_id, started_by) VALUES ('<organisation id>', 'by hand');
       ```

       It answers *duplicate key* when they are held already. And its lift, here or on the page:

       ```sql
       UPDATE organisation_hold SET ended_at = now(), ended_by = 'by hand' WHERE tenant_id = '<organisation id>' AND ended_at IS NULL;
       ```

       By hand it leaves no line in the organisation's audit log, which the page does. Note the
       date and the organisation in the incident's record.
   - **On a live from before alpha.43,** which has no such hold, stop them one by one, as the
     database owner on live's database (opened as above). First list its migrations that are not at
     rest, and write the list down: it is what puts each one back.

     ```sql
     SELECT m.id, m.status,
            (SELECT string_agg(COALESCE(c.domain, 'all'), ', ' ORDER BY c.domain) FROM cutover_state c
              WHERE c.mapping_id = m.id AND c.copies_through_grace
                AND now() < CASE c.state
                      WHEN 'GRACE_PERIOD' THEN c.grace_period_started_at + make_interval(hours => c.grace_period_hours)
                      WHEN 'CUTOVER_IN_PROGRESS' THEN c.updated_at + make_interval(hours => c.grace_period_hours)
                    END) AS still_copying,
            (SELECT string_agg(p.domain, ', ' ORDER BY p.domain) FROM path_lifecycle p
              WHERE p.mapping_id = m.id AND p.state = 'continuous' AND p.stopped_at IS NULL) AS kept_copying
       FROM mailbox_mapping m
      WHERE m.tenant_id = '<organisation id>' AND m.status IN ('active', 'continuous', 'cutover')
      ORDER BY m.id;
     ```

     A migration that is `active` or `continuous` gets passes. One in `cutover` gets them too,
     while its grace period copies (`still_copying` names the data types, or `all`) or while it
     keeps a data type copying (`kept_copying`). `paused` and `done` get none. Then stop them all:

     ```sql
     BEGIN;
     UPDATE cutover_state c SET copies_through_grace = false
       FROM mailbox_mapping m
      WHERE m.id = c.mapping_id AND m.tenant_id = '<organisation id>'
        AND m.status IN ('cutover', 'continuous') AND c.copies_through_grace;
     UPDATE path_lifecycle p SET stopped_at = now()
       FROM mailbox_mapping m
      WHERE m.id = p.mapping_id AND m.tenant_id = '<organisation id>'
        AND m.status = 'cutover' AND p.state = 'continuous' AND p.stopped_at IS NULL;
     UPDATE mailbox_mapping SET status = 'cutover' WHERE tenant_id = '<organisation id>' AND status = 'continuous';
     UPDATE mailbox_mapping SET status = 'paused' WHERE tenant_id = '<organisation id>' AND status = 'active';
     COMMIT;
     ```

     A draft (`paused`, and it never ran) starts by itself when the person it is for gives
     access, if a migration of theirs was ever started. So end the links they give it with; the
     organisation can make new ones later:

     ```sql
     UPDATE person_link SET revoked_at = now() WHERE tenant_id = '<organisation id>' AND purpose = 'grant' AND revoked_at IS NULL;
     UPDATE mapping_link SET revoked_at = now() WHERE tenant_id = '<organisation id>' AND purpose = 'grant' AND revoked_at IS NULL;
     ```

     Afterwards, to put one back, once for each line of the list and with what it says there
     (`'email', 'file'` for two data types, `''` for none):

     ```sql
     UPDATE mailbox_mapping SET status = '<status>' WHERE id = '<id>' AND status IN ('paused', 'cutover');
     UPDATE cutover_state SET copies_through_grace = true WHERE mapping_id = '<id>' AND COALESCE(domain, 'all') IN ('<still_copying>');
     UPDATE path_lifecycle SET stopped_at = NULL WHERE mapping_id = '<id>' AND domain IN ('<kept_copying>');
     ```

     - The two moves of a status are the lifecycle's own (`updateTransition` in
       `packages/shared/src/lifecycle.ts`): an `active` migration goes to `paused`, the table's
       *pause*, and a `continuous` one to `cutover`, the table's *stop*. Never to `paused`. The
       table refuses it, because after a cutover the source is no longer the authority on what
       exists (0117 D4). From `paused`, a press of *Start sync* would make it `active` again and
       bring the deletion detector back.
     - A migration in `cutover` stays in `cutover`. Its grace period no longer copies, and the
       data type it kept is stopped, as its owner's own *Stop* would.
     - A pass in flight stops starting new items within about fifteen seconds and finishes the
       ones it has begun (a very large file can take longer), because each pass re-reads its
       migration between data types and every `PASS_REREAD_EVERY_MS` inside one. Until
       2026-09-29 it re-read between data types only, and a pause pressed during a file pass
       waited up to fifty minutes for the pass's own deadline.
     - The tester can undo it: *Start sync* (*Start synchronisatie*) from `paused`, entering
       the lane again from `cutover`, or resuming a data type that is stopped.
       Write to them, as the owner does anyway.
     - It goes around the route, row security and the status-change record the route writes (0109
       T1). Note the date and the organisation in the incident's record.
4. **Keep the evidence.** Do not redeploy, restart, prune or reset live before the relevant rows
   and container output are copied off the machine: step 2 of the [breach
   procedure](./breach-procedure.md). The nightly gate rebuilds only the OTA stack and never touches
   live (0132 D7, T1g), so it does not have to be switched off for this. A deploy of live (0132 T6)
   waits until the copy is made.
5. **Decide whether it is a personal-data breach.** If it may be, the [breach
   procedure](./breach-procedure.md) (0139 T8) takes over from here. Its clock starts when the owner
   becomes aware, not when the assessment ends.
6. **Tell the tester,** in Dutch. Say what is known, what is not, and what they should do with their
   old account: keep it, as the Alpha mails and the tester guide say. The note no longer says it.
7. **Say it plainly if data is gone.** There are no backups during the alpha (0142 D4, 0134). What
   was lost on the machine cannot be restored. The source account is untouched, because no
   connector writes to it (0131 T4), so a migration can be set up again.
8. **Write it down,** in the record kept outside the repository: the date, what happened, which
   organisations, what was done, and what testers were told. Each hold keeps its own history (who
   started it, who lifted it and what it said): the one on everybody in `platform_pause`, one on an
   organisation in `organisation_hold`.

## When a tester quotes a reference from "a form this page does not know"

The sentence is *The server answered in a form this page does not know* (*De server antwoordde in
een vorm die deze pagina niet kent*): a page could not read one of the API's answers (workplan
0145). The page told the API itself, so the row is there before anybody reports it.

1. **Find it.** Type the reference into **Reference** on `/support/log`: the row is
   `web.answer_unreadable`, in the tester's organisation.
2. **Read the line.** `docker compose logs api | grep -F '[ref <reference>]'` shows the issue, where
   in the answer it sat, the page, and both builds, with *(they differ)* when the page's build is
   not the API's.
3. **If they differ,** the page and the API are from two releases: a tab left open across a
   deploy, which a reload ends, and which the page itself now offers when it sees the site serve
   a newer build; or a web image that did not move beside the API, which `deploy-live.sh` refuses
   since workplan 0145, and which the build stamp in the sidebar shows as two versions.
4. **If they are the same,** the API answered something its own web app refuses, which is a bug.
   The code, the place and the page are what to reproduce it with.

## See also

- [`status-page.md`](./status-page.md): what the page can and cannot tell.
- [`operator-runbook.md`](./operator-runbook.md), *Health & troubleshooting*.
- [`breach-procedure.md`](./breach-procedure.md): when personal data may have leaked.
- [`security-fix-fast-path.md`](./security-fix-fast-path.md): when the fix is a security fix that
  must reach live today, every wait the owner can waive and the order to go in.
- Workplans 0142 (alerts), 0143 (the box's limits) and 0139 (the legal gate).
