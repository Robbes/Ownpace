# Workplan 0167 — A job runner on our own Postgres

> **In one line:** pg-boss (MIT) on our own Postgres in place of self-hosted Trigger.dev for the managed edition's jobs: a spike that proved nine points against a real Postgres, directly and through PgBouncer, then the replacement in steps, from the runner, imported by nothing, to Trigger.dev's removal.

## Status — 2026-12-23 (update this block at the end of every session)

**2026-12-23: four small asks of the runner, for the read-back and for killed passes.** The first
three are in `packages/scheduler/src/pg-boss/job-runner.ts`, proved against a real Postgres in its
integration test:

- **`joinUnsettled`**: hand back a run that has not ended yet with this key, waiting or running, and
  start none. *Read everything back* is asked for with it, so two presses are one read-back however
  long the first waits (0117). `idempotency`, which joins within a window of time, is as it was.
- **`startAfterSeconds`**: a run that is not to start yet, for a part of a read-back that finds the
  operator's hold open and asks again in five minutes.
- **`lastCompleted`**: the newest run of a queue that completed, with what it returned, one row off
  the index `recentFailures` reads. The API reads from it which migrations the newest sync tick held
  (0143 T1).
- **A verdict that waits for the process** (`verdictOfStatus`, `apps/worker/src/runner/pg-boss-context.ts`).
  pg-boss marks a cancel the moment it is asked and gives up a claim half a minute after its last
  beat, while the process ends at its worker's next beat. A failed or cancelled job reads as live for
  a minute now, so nobody acts on *finished* beside a process that still writes: the purge, which
  erases, and since today the sync tick, which closes the rows of killed runs (0143).

**2026-12-06: `check-env-agreement.sh` decided (T10).** The owner answered a numbered list on 2026-12-06 with *"1 yes, 2 yes, 3 now, 4 yes, 5 yes, 6 later, 7 yes, 8 yes"*. Item 8, *"8 yes"*: in
alpha.31's deploy the operator runs `deploy/compose/check-env-agreement.sh` read-only (without
`--fix`), and it is wired into the deploy for alpha.32 if it passes. It is this plan's because T9
left it uncalled (the entry of 2026-11-23, *Found on the way*); no other plan names it. Its
history: added by #872 (`9e9d0cf9`, 2026-09-08), before a plan named it, changed by #873
(`ffba4fb8`) the same day, and last by #2083 (`a10b2c24`, 2026-11-23), this plan's T9.

**2026-11-26, latest: the smoke reads a job's organisation where the job runner writes it, for
alpha.21.** E2E (managed) run 45887128804 failed on the same line as 45833930566: a
`run-delta-sync` job still active after the 120s wait, its tenant and mapping printed as `(none)`.
The job runner keeps a run's payload under `data.payload` (`{ payload, idem?, tags? }`,
`packages/scheduler/src/pg-boss/job-runner.ts`), and the rule in the entry below read
`j.data->>'tenantId'`, which no job has. So every job was judged this run's, another
organisation's pass too, and that rule had never applied on a real stack. The scratch rows of its
local proof carried the payload at the top level, as no job does. `smoke-managed.sh` now reads
`j.data->'payload'->>'tenantId'` and `j.data->'payload'->>'mappingId'`. A new test in
`smoke-managed-verdict.unit.test.ts` enqueues a pass through `PgBossProducer` itself, its sending
stubbed, and follows each path the gate reads through the data the producer handed pg-boss. On the
old paths it found nothing; on the new ones it finds the pass's tenant and mapping. Two tests
updated. On a real stack, proved only by E2E (managed). Test only: no product behaviour changes.

**2026-11-26, earlier: the smoke's job check waits only for its own organisations' jobs, for
alpha.21.** E2E (managed) run 45833930566 failed on one line only: a `run-delta-sync` job still
active after the 120s wait. The same commit was green when run again (45836652360). The job was a
sync-tick pass of another organisation on the long-lived OTA stack, a migration the smoke never
touched. `smoke-managed.sh` now reads the organisations on the stack once, in the preflights,
before any section makes one. A job whose payload names one of them, other than the demo's two, is
said by queue and state as the sync tick's. It is never waited for, and never a failure for being
created or active; a failed, cancelled or retrying one still fails the run, and says whose it is.
Each of this run's jobs still in flight at the end is named by queue, tenant and mapping ids and
age. Unreadable, every job is this run's, as before, and the log says so. Proved against a local
Postgres (scratch `pgboss.job` and `pgboss.schedule`, the real `tenant` table) through a `q` with
the smoke's quoting, and by `smoke-managed-verdict.unit.test.ts` (eight tests added, one updated);
on a real stack, only by E2E (managed). Test only: no product behaviour changes.

**2026-11-23, latest: the text T9 left in the present tense, for alpha.19.** Code comments in
`apps/`, `packages/` and `deploy/compose/` that still said Trigger.dev runs the jobs, or pointed
at files T9 removed (`set-task-env.sh`, `plane-limit.sh`, `trigger.config.ts`,
`apps/worker/task-image`, `the-catalog-is-the-tasks`), now say what runs since alpha.18, and the
identity provider's pin-watch issue says what the gate's restore drill proves. Dated and
comparing mentions stay; printed and thrown text is left as it is. Comments and that issue text
only: no behaviour changes.

**2026-11-23, latest, after that: the printed and thrown text it left, for alpha.19.** The five
refusals in the worker's jobs that said `set-task-env.sh` uploads `APP_DATABASE_URL` or
`SYSTEM_DATABASE_URL` now say the worker service carries it (`managed.yml`) and the bring-up readies
the role before it starts the worker (`system_role_ready`); the Cirrux Drive refusal says to bring
the stack up again, and its test reads that; `deploy-live.sh`, `smoke-managed.sh` and
`setup-zitadel.sh` each lose one line about Trigger.dev's tasks; and the usage meter's retry test
says what a retry is on pg-boss, a run row of its own. Left as they are: `rehearse-capacity.sh`'s
three lines for a runner other than pg-boss, which `on_pg_boss` never reaches, and the lines that
name Trigger.dev's runner containers to prove none starts. Text only: no behaviour changes.

**2026-11-24: the docs T9 left in the present tense, for alpha.19.** In the current-state docs
outside the workplans, ADRs and design records: `docs/deployment.md` named the plane, the tasks'
prebuilt base and their deploy as what runs; the incident runbook's scheduled-syncs row sent the
operator to Trigger.dev's dashboard, its supervisor, `--only tasks` and `plane-limit.sh`; the breach
procedure's hard stop and its record of the runs were the dashboard's; the cutover runbook named a
trigger mode, and the owner-test runbook, `docs/release.md`, the self-host quickstart and README and
the ledger's README named Trigger.dev as the runner. Each now says what runs since alpha.18.
`site/legal/` is left as the owner read it for alpha.18, and the architecture doc, `AGENTS.md`, the
bring-up doc, the operator runbook and `docs/testing.md` were already dated where they name it. Docs
only.

**2026-11-23: T9, Trigger.dev removed from the managed edition, for alpha.18.** On branch
`claude/ownpace-public-readiness-y7orc6-0167-t9`, from alpha.17 (`5b51a82b`). The owner's word,
2026-11-23, verbatim: *"i will remove trigger.dev, but the machine runs OTA and managed, so both
have to be move out of triggerdev."*

- **Removed.** The `@trigger.dev/*` packages and the CLI, with the overrides and release-age
  exclusions only they needed; every task wrapper in `apps/worker/src/jobs` (the runs stay, as the
  worker serves them), `run-context.ts`'s Trigger.dev half, `trigger.config.ts`,
  `apps/worker/task-image`, `packages/scheduler/src/trigger-client.ts` and the API's client paths.
  In `managed.yml`: the eleven services of profile `trigger`, their three networks, their volumes
  and every `TRIGGER_*` key; nine services are left. The plane's scripts and configuration under
  `deploy/compose`; the bring-up's phases `trigger`, `account`, `login` and `tasks`; the images
  and scans of the task base, the socket proxy, Caddy and Redis; Dependabot's entries for them;
  the pin watch's rows for Trigger.dev, ClickHouse and the tasks' Node and base (each answers
  *current* once, with a sentence, so its issue closes); E2E (managed)'s `job_runner` input, its
  Trigger.dev drill and its `TRIGGER_*` environment and secrets.
- **The switch keeps its reader.** Unset, empty or `pg-boss` runs; `trigger` is refused in one
  sentence by `job-runner.sh`, the API, the worker and `operator.sh`: *"... Trigger.dev was removed
  in alpha.18, so remove the key from the .env or set it to "pg-boss"."*
- **Decision 1, the stopped plane on each stack (built: by name, never `down -v`).** The bring-up's
  new `plane` phase removes what is left of the plane's containers by their Compose labels
  (project and service), not by `--remove-orphans`, which would remove any container the file does
  not name; it never removes a volume. The volumes go only by
  `deploy/compose/remove-trigger-plane.sh --yes`, by name: `<project>_` + `trigger_db_data`,
  `redis_data`, `trigger_shared`, `registry_data`, `minio_data_v2`, `minio_data`,
  `trigger_tls_data`, `trigger_tls_config`, `clickhouse_data`, `clickhouse_data_v2`,
  `clickhouse_logs`, and the networks `<project>_trigger-event-store`, `-trigger-docker-socket`,
  `-trigger-task-images`, the project being COMPOSE_PROJECT_NAME (`ownpace-managed` on the OTA
  stack, `ownpace-live` on live). On the OTA stack the gate runs it after every bring-up (a second
  run says there is nothing to remove); on live it is the owner's pasted block once alpha.18 is
  proven. *Alternative, not built:* the bring-up removes the volumes itself on the first alpha.18
  bring-up (no owner step, but a deploy that removes data nobody asked it to), or the volumes are
  kept indefinitely (nothing lost, but a stopped database and object store left on disk).
- **Decision 2, the gate's restore drill (built: the identity provider's database).**
  `dump-idp.sh --drill` dumps Zitadel's database, restores it into `<db>_drill` with
  `pg_restore --exit-on-error`, compares every base table's row count (equal, and at least ten
  tables) and the event store's (more than none, no more than the source), and drops the drill
  database; refused on live and with `--dir`. *Alternative, not built:* a drill of the jobs'
  schema (`pgboss`), which holds queue state a run of the gate recreates, so it proves less.
- **Decision 3, live's alpha.17 → alpha.18 deploy (as alpha.17's `deploy-live.sh` will do it).**
  Both the stack's and the tag's runner read `pg-boss` (alpha.18's `managed.yml` keeps
  `${OWNPACE_JOB_RUNNER:-pg-boss}`), so nothing is refused and no worker is missing. It says
  *no --trigger* and takes the copy without it; its differences note that the release removes the
  plane from `managed.yml` with its volumes kept, and compare only the identity provider's pin,
  which does not move. This branch alone moves no migration, but alpha.18 also carries ledger
  migration 0075 (#2080, `item.address_left_at`), and any migration makes a deploy **one-way**
  (alpha.17's `deploy-live.sh`), so its way back is the copy the take makes before the checkout.
  It then checks out the tag, installs, and runs alpha.18's own bring-up from `data`, whose
  `plane` phase removes the stopped containers. On live that bring-up skips its smoke (no demo),
  so the owner's sheet checks that no plane container is left. It does not ask for `--trigger`. Live's
  `.env` must not say `OWNPACE_JOB_RUNNER=trigger` (the owner's first block checks).
- **Decision 4, a copy that holds the task runner's database (built: kept, never restored).**
  `copy-before-update.sh take --trigger` is refused, *"there is no task runner's database to
  copy"*. A kept copy taken by an earlier release with a `triggerdb-*.sql.gz` keeps it; `list`,
  `delete` and the expiry count it as any part of the copy; nothing restores it. *Alternative, not
  built:* restore it into a stopped plane, which no longer exists.
- **Guards.** New: `scripts/a-plane-removed.unit.test.ts` (16): `managed.yml` without the plane,
  the three readers' one sentence, `remove-trigger-plane.sh` against a Docker stand-in (lists,
  shows, removes only the project's plane, a second run removes nothing, refuses on a plane
  container, an old `.env` or an old `managed.yml`), and the names checked against
  `v0.2.0-alpha.17`'s `managed.yml` when the clone has the tag. With alpha.17's `managed.yml` and
  `job-runner.sh` put back it fails 10 of 16. `scripts/job-runner-mode.unit.test.ts` (23), rewritten for alpha.18's reader, fails 12 with
  alpha.17's `job-runner.sh`. About 60 guards under `scripts/` were rewritten for alpha.18, and the
  ones that only pinned the plane deleted (among them `trigger-version`, `a-plane-kept-and-stopped`,
  `an-object-store-with-a-maintainer`, `a-store-every-container-could-reach`,
  `a-task-base-the-cli-builds-nothing-into`, `a-binary-the-stack-never-runs`,
  `a-run-that-carries-no-superuser`, whose protection `a-worker-that-carries-no-superuser` holds).
  New cases pin the plane phase (containers by label, never a volume, never `down`), the smoke's
  check that no plane container is left, `take --trigger` and `--with-trigger-stores` refused,
  live's alpha.17 → alpha.18 deploy (the note, reversible, no `--trigger`), and the pin watch's
  removed rows closing their issues once.
- **Evidence.** On the branch, locally: typecheck and lint clean; the unit tier 1,398 files, 22,539
  passed and 33 skipped, then the two it failed fixed and rerun (ADR-0004's status entry over its
  400 characters; a guard that still read `set-task-env.sh`); the indexes regenerated;
  `docker compose -f deploy/compose/managed.yml config -q` passes with `managed.env.example` (its
  required keys given stand-in values), nine services. `pnpm install --frozen-lockfile` passes on
  the new lockfile. On `main` before the change the unit tier was 1,415 files, 23,432 passed.
- **Found on the way, left as follow-ups.** Nothing calls `check-env-agreement.sh` now that
  `set-task-env.sh` is gone: the bring-up's own `source` of the `.env` is held only by its check
  for a bare space, and the checker refuses every double-quoted value, which the bring-up itself
  recommends, so calling it from `load_env` first needs the two to agree. hadolint's known
  findings are empty, so its report could be made blocking. Code scanning's nine stopped image
  categories are the owner's to delete on the tool status page (0166). The repository secret
  `TRIGGER_ACCESS_TOKEN` is no longer read and is the owner's to delete.
- **Next:** E2E (managed) on this branch, which must show: the bring-up's `plane` phase and the
  smoke's check that no plane container is left, at its start and its end; the identity provider's
  drill green; `remove-trigger-plane.sh --yes` removing what an earlier run left, then saying there
  is nothing to remove; the jobs completing on pg-boss. Then alpha.18, and live's deploy by the
  owner's blocks (docs/managed-bring-up.md, "Trigger.dev's plane, removed").

**2026-11-22, latest: the worker's limit on runs at once, and its memory lowered to match (the T9 row's alpha.17 part).**
On branch `claude/ownpace-pgboss-worker-cap`, from `main` as it stood while alpha.16 was tagged. The
owner was told the plan and decided, 2026-11-22 at about 18:55 UTC: *"Ok, makes sense, go ahead."*
The owner waived alpha.17's waiting, so it may deploy on live the same day as alpha.16.

- **The limit, and where it is counted.** At most `MAX_PASSES_IN_FLIGHT` + 2 runs at once, every
  queue together (`runsAtOnceFor` in `apps/worker/src/runner/worker.ts`, passed to
  `PgBossJobRunner` as `runsAtOnce`). The count is the runner's, in the worker, the one process
  that forks the runs (`packages/scheduler/src/pg-boss/run-slots.ts`): a slot is taken BEFORE a
  fetch, given back at once by a fetch that found nothing, and by a run once it has settled.
  - *Why not pg-boss's `work()`.* Its loops fetch whenever they are idle. A run it had already
    claimed cannot be handed back safely: `restore()` returns it at the same attempt, and the
    settlement `work()` then writes for it is fenced on that attempt, so it can land on the next
    claim of it. So each queue is worked on pg-boss's public `fetch`, `touch`, `complete` and
    `fail`, with the same beat (half the heartbeat), the same attempt fence and the same kill
    margin. A run not to be retried is failed with its attempt limit first brought down to its
    attempt, in one transaction under the same fence, which is what `work()`'s per-job
    `deadletter` writes; pg-boss has no public call for it. A claim that lands after a stop is put
    back as `restore()` writes it, fenced, before its run starts; where its queue's policy refuses
    it back (23505: a stately queue's one `created` place taken), it runs under its own claim, as
    pg-boss's own give-back runs one.
  - *A run past the limit* is not fetched. It stays `created` in its queue: no attempt spent, its
    time limit not counting (pg-boss counts it from the fetch), nothing settled, and a stop leaves
    it there for the next worker. Trigger.dev's plane does the same at its environment limit: a
    run past it stays QUEUED and is dequeued when a run ends.
  - *Who goes first.* A queue that finds every slot taken waits in line; a freed slot goes to the
    first in line, and a queue goes to the back each time it asks again, so the queues take turns
    and a queue with many runs waiting does not take every slot that frees. No kind of run is put
    ahead of another, as on Trigger.dev, where every run counts against the environment's limit.
  - *Must anything never wait?* No, and so nothing is reserved. The tick waiting at the limit only
    defers passes that could not start anyway, and its queue holds at most one waiting. A
    cutover's final sync can wait while the cutover holds its own slot, as the plane's supervisor
    keeps a waiting run's slot; it cannot deadlock: the cutover is the one run that waits for
    another, one at a time (its queue's concurrency is 1), and every other run ends within its
    hour, freeing a slot. The passes' queue takes at most `MAX_PASSES_IN_FLIGHT` + 1, so one slot
    is always left to the other queues. A reserved slot would differ from Trigger.dev and leave
    the stack one run short of its limit whenever no cutover runs; if a cutover's waits ever
    reach its own wait budget, the cutover hears a pass not settled, as today.
- **The memory, from the measured runs.** At the limit the worst case is `MAX_PASSES_IN_FLIGHT` + 2
  runs and the parent, every run at its budget: `small-1x`'s 512 MB, which every queue alike is
  sized to (V8's heap capped at 410 MB of it, the catalog's `maxOldSpaceMb`), a pass or not. So
  (`MAX_PASSES_IN_FLIGHT` + 2) × 512 MB + 120 MB:
  - at 3: 5 × 512 + 120 = 2,680 MB; measured, 4 × 307 + 203 + 120 = 1,551 MB;
  - at 6: 8 × 512 + 120 = 4,216 MB; measured, 7 × 307 + 203 + 120 = 2,472 MB.
  - The rule is now (`MAX_PASSES_IN_FLIGHT` + 2) × 512 MB + 256 MB: 2,816 MB at 3 and 4,352 MB
    at 6, each 136 MB over that worst case, from 4,864 MB and 6,400 MB. The CPU rule,
    0.5 × (`MAX_PASSES_IN_FLIGHT` + 2), is unchanged: it is already half a CPU for each run the
    limit admits, `small-1x`'s share.
  - Changed in `managed.yml` (default `2816m`), `managed.env.example`, the bring-up's
    `WORKER_MEMORY` rule and its fit checks' sentences, `a-worker-image-on-the-apis-base` and
    `docs/managed-bring-up.md`, whose memory bullet said the pg-boss figures were still to come;
    it now says the passes' share holds in both modes, and that the resident figure without the
    plane is not measured.
- **A stack that pinned the old values.** A stack at 6 that pinned alpha.16's sizes holds
  `WORKER_CPUS=4` (the rule at 6, as before) and `WORKER_MEMORY=6400m`. A `.env` value wins, as in
  Compose; the bring-up accepts it, checks it against the host as before, and says, in one line,
  once a bring-up: `WORKER_MEMORY 6400m, from .env, is above the rule's 4352m for
  MAX_PASSES_IN_FLIGHT 6 (the worker runs at most 8 runs at once), and is kept as set. To take the
  rule: ./deploy/compose/env-upsert.sh <the .env> WORKER_MEMORY=4352m`. A value below the rule is
  kept too, said as a warning.
- **After review, the same day: four fixes and three nits** (the coordinator's review of this
  branch).
  - *The memory rule held one run at 256 MB*, a budget no queue's heap cap holds it to: every queue
    has `small-1x`'s 410 MB heap, so every run counts at 512 MB, and at the limit the first rule,
    (`MAX_PASSES_IN_FLIGHT` + 2) × 512 MB, was 120 MB short of the worst case. Now 256 MB more, as
    above. `a-worker-image-on-the-apis-base` reads the per-run budget from the catalog and the
    limit from the worker (`runsAtOnceFor`), and holds the rule and `managed.yml`'s default to that
    worst case: the first rule put back fails it, `at 1: … expected -120 to be greater than or
    equal to 0`.
  - *A claim its stately queue refused back.* The give-back's `state = 'created'` meets the stately
    index (`job_i3`, one `created` run a key) when another run holds that place: 23505. It was said
    and left, and the claim waited active and unbeaten for the heartbeat sweep, which spent an
    attempt. Now, as pg-boss's own `#giveBack` does, the refused claim stays the worker's and runs,
    on its slot and under its own attempt, inside the stop.
  - *The give-back, against Postgres* (`job-runner.integration.test.ts`, the stop coming inside the
    runner's fetch once it has claimed): `created` again at the claim's `retry_count`, `started_on`
    NULL, and the next worker completes it at attempt 1; on a stately queue, a retry claimed beside
    a waiting run is refused back, runs at its own attempt, 2, and the waiting run is left for the
    next worker. Without `started_on = NULL` the first fails (the start left set, and the next
    worker completes it at attempt 2); without the 23505 handling the second does (the claim never
    runs). The in-memory stand-in of `run-slots.unit.test.ts` now counts attempts as pg-boss does,
    and its give-back test fails when the give-back leaves the start set.
  - *Nits.* `managed.yml`'s stop comment says what a stop now does; a pg-boss bring-up says the
    worker's size once, where its trigger and app phases each said it and the second called a size
    the first exported "from .env" (`a whole pg-boss bring-up … says the worker's size once`, which
    fails with the size said in both); the worker's stop test holds its passes 4 s, not 1.5, so none
    ends before the stop.
  - *Evidence.* Unit: `bootstrap-managed` 148, `a-worker-image-on-the-apis-base` 9, `run-slots` 10;
    with every guard that reads a file changed here, 151 files and 5,671 tests, all passed.
    Integration, against `scripts/local-pg.sh` (PostgreSQL 16, and this machine's Node 22.22, not
    26): `job-runner` 31 passed, `worker` 24 passed and 1 skipped (the harness's Nextcloud).
    Typecheck and lint clean. Each mutation above restored byte for byte (`cmp`).
- **Not moved:** no migration file in either chain, no pin (Trigger.dev, Zitadel, ClickHouse,
  pg-boss's version and its schema version). `deploy-live.sh`'s own comparison of this branch
  over `main` reads *reversible* (the PR's evidence).
- **Not proved here:** a real stack. That is E2E (managed) on this branch.
- **Next:** E2E (managed) on this branch; then alpha.17; then the rest of T9 on the owner's word.

**2026-11-22, the switch on, the managed edition's jobs on pg-boss by default (T7's last part, T8 built).**
On branch `claude/ownpace-pgboss-flip`, from `main` with the seven open alpha.16 branches merged in
order (the runner's gaps, the worker, the API's doors, the operator's commands, the worker's image,
the bring-up and the deploy, the smoke and the gate) and the privacy policy's *Server logs* row
(#2042). The owner, 2026-11-22, on alpha.16: *"Put in the successful spike (replace triggerdev)."*
The owner, 2026-11-22 16:32 UTC, asked whether alpha.17's removal could come into alpha.16: *"Ok,
keep 16 and 17 seperate"*. So alpha.16 keeps Trigger.dev installed and stopped as the fallback, and
its removal (T9) is a later release's, started once this pull request merges.

- **The flip, `deploy/compose/managed.yml`.** `OWNPACE_JOB_RUNNER` defaults to `pg-boss` for the api
  and the worker; the worker leaves profile `jobs`; the plane's eleven services (trigger-db,
  trigger-redis, trigger-api, clickhouse, trigger-registry, trigger-docker-proxy,
  trigger-supervisor, minio, minio-init, trigger-tls, trigger-tls-init) are in profile `trigger`;
  the api's `depends_on` on trigger-api says `required: false`. minio is in the profile: only
  trigger-api uses it (its `OBJECT_STORE_*` keys). The Trigger.dev, ClickHouse and
  identity-provider image lines are byte-identical, no file in either migration chain changed, and
  the volumes and networks stay declared. Read with alpha.14's own `deploy-live.sh` rule
  (`differences`, `trigger_pin`, `image_pins`) against this tree: no migration added, changed or
  removed, and the three pins the same, so live's deploy from alpha.14 reads *reversible* and takes
  no `--trigger` copy.
- **Compose, in both modes** (the example env with dummies for its empty required keys): `config -q`
  passes without a profile (9 services: postgres, pgbouncer, zitadel, api, web, worker, gatus,
  mailpit, nextcloud) and with `--profile trigger` (20). A profiled service is still interpolated,
  so the plane's `TRIGGER_*` keys stay required and generated. Without `required: false`, Compose
  refuses the file: `service "api" depends on undefined service "trigger-api"`. Named services
  resolve whatever their profile (`ps`, `logs`, `stop` of a plane service passed the project load;
  only an unknown name failed it), so the bring-up's named calls and `COMPOSE_PLANE` work in both
  modes. The E2E teardown's bare `ps` now names `--profile trigger`, so a trigger-mode run still
  lists the plane.
- **E2E (managed).** Its `job_runner` input was a choice defaulting to `trigger`, so a dispatch with
  nothing chosen would still have run Trigger.dev. It is a string, empty by default: empty runs the
  persisted `.env`'s value, else `managed.yml`'s default, pg-boss; `trigger` runs the fallback.
- **The privacy row (#2042)** holds: `bootstrap-managed.sh`'s `app` phase builds `api web worker`
  in one call from the release's `GIT_SHA`, and `worker_up` force-recreates the worker whenever the
  api container was replaced; the worker's image takes `GIT_SHA` as the api's does.
- **Found on the way, and fixed in commits of their own:**
  - five guards of the merged branches disagreed (each passes alone): the deploy test's running
    release, the two fixtures that set the switch's default, the worker's exec reviews and the
    operator-jobs pin;
  - `operator.sh jobs` read an empty `.env` value as `trigger` (the example leaves it empty), so it
    refused on the stack the default makes; it now asks `job-runner.sh`
    (`a-switch-the-operator-read-otherwise`).
- **Docs** say what runs the jobs: the architecture doc, AGENTS.md, SECURITY.md, the RLS guide, the
  bring-up, the runbook, the end of the alpha (step 3 also empties pg-boss's job tables), rollback,
  cutover, testing and the two READMEs. ADR-0054 is in force (its *Pending* rules, in short, are
  operative; the section is kept in full), and ADR-0004's first rule names pg-boss.

**2026-11-22, later still, after review: the bring-up and the deploy scripts, nine fixes (T7, #2049).**
The coordinator's review of #2049 found the cutover path working as live will run it, and these:

- **The fixtures hold beside the worker's service (#2046).** They injected a second switch into a
  `managed.yml` that already named one, which `job-runner.sh` rightly refuses. They now share
  `scripts/job-runner-fixtures.ts`: rewrite the switch's defaults where the file names it, drop
  whatever `worker` block is there, take every switch line out for a release from before it. On a
  scratch merge with #2046's branch the five files pass, 817 of 817.
- **`deploy-live.sh`.**
  - A tag without the plane onto a stack still in trigger mode is refused before anything moves,
    in a dry run too: nothing would stop the plane, and two runners would run.
  - A release that carries pg-boss (its scheduler depends on it) with a lockfile or schema-version
    line that cannot be read is "cannot be compared", so one-way, never reversible by silence.
  - The drain leaves pg-boss's own `__pgboss__*` queues out, as it leaves the schedule queues out:
    the timekeeper's send-it job comes and goes every minute.
  - The runner line names where each answer came from. A refusal after the worker was stopped no
    longer says the stack is as it was; it says how to start the worker again.
- **`bootstrap-managed.sh`.**
  - In pg-boss mode the trigger phase checks that the worker can start before it stops the plane.
  - The plane's stop also takes a `restarting` container.
  - The worker's size follows the stack's `MAX_PASSES_IN_FLIGHT` where `.env` sets none: 0.5 ×
    (MAX + 2) CPUs, (MAX + 1) × 512 MB + 2,816 MB (the coordinator's correction, from #2048's
    measured peak: 4,864 MB at 3, 6,400 MB at 6), exported for the compose calls and never written.
    Both are held to the host's (its CPU count, and Docker's MemTotal) before the plane stops.
  - A key the worker receives whose `.env` line is empty and then a comment (`KEY=  # note`) is
    refused, named, with its fix; `.env` is never rewritten.
- **`stand-up-live.sh`** asks for the plane's three networks in trigger mode only.
- **`rotate-db-passwords.sh`**: its worker lines are tested.
- **Evidence.** In the PR body (counts, and one break per fix, each restored byte for byte).

**2026-11-22, later still: the worker's memory limit from the realistic peak (T7, its second part).**
The worker's pull request (#2048) measured the peak a worker can reach:
- one pass more than the cap, at 307 MB each;
- the three schedules due at :23, and one of each of the seven other on-demand kinds, at 203 MB each;
- the parent, at 120 MB.

That is 3,378 MB at a cap of 3, 50 MB above the 3,328 MB limit. A run the kernel kills for
memory is not retried (`RunPossiblyOutOfMemory`), so a neighbour's peak would fail it for good.
So the rule is now `(MAX_PASSES_IN_FLIGHT + 1) × 512 MB + 2,816 MB`: 4,864 MB at 3, which is
`managed.yml`'s default, and 6,400 MB at 6. The CPU rule is unchanged. Changed in `managed.yml`,
`managed.env.example` and `a-worker-image-on-the-apis-base`. The guard fails with the old
default (`${WORKER_MEMORY:-3328m}`), and with the old formula in either file.

**2026-11-22, later still, after review: the worker's image (T7, its second part), the review of #2046 fixed.**
The coordinator's review found the image and the service right, and five things to fix.

- **The pooler's user list was in every image a stack built.** `ensure-env-secrets.sh` writes
  `pgbouncer_auth`'s password in plain text to `deploy/compose/pgbouncer/userlist.txt` in the
  checkout. Git ignores it and `.dockerignore` did not, so `COPY . .` put it in the API's image
  and would have put it in the worker's. `.dockerignore` names it now. The new guard
  `a-secret-the-image-copied` holds every path `.gitignore` names under `deploy/compose/` to a
  secret it lists or a reason it holds none, and every listed secret to `.dockerignore`, read as
  Docker reads it. A real build of a probe image showed the file absent from the context, and
  copied in once the line was taken out.
- **A landing step for the owner.** GHCR may make the new `ownpace-worker` package private, and
  the scan and `verify` pull anonymously. `docs/release.md` now says to make it public after the
  first `main` run that publishes it, and to check an anonymous pull, before the next weekly scan
  and before the alpha.16 tag.
- **The owner's URL outside the environment.** `a-worker-that-carries-no-superuser` now reads every
  line of the worker service that is not a comment. An owner URL in `command:`, `entrypoint:`,
  a build argument or a label fails it.
- **The mode rule's exemption** in `a-stack-that-names-its-mode` is the worker's alone.
- **`VERSION=latest`** gave `release-verify.mjs` a throw, not a refusal line. `inputRefusal` now
  refuses any VERSION that is not `v` and a SemVer version, before any call. The comparison
  that threw runs inside the image's `try`.
- **Broken once each, then restored byte for byte:**
  - the user list out of `.dockerignore`: 2 failed;
  - an owner URL in the worker's `command:`: 2 failed;
  - the api fixed to `production`: 1 failed;
  - the SemVer refusal removed: 1 failed.
- **Not this pull request's**, done where the changes are combined:
  - the worker's rows in `a-privilege-no-service-uses` once #2047 is on the same tree;
  - the bring-up building the worker with `GIT_SHA`, sizing `WORKER_CPUS` and `WORKER_MEMORY`
    from the stack's `MAX_PASSES_IN_FLIGHT`, and refusing a `.env` line whose value is a comment.

- **Evidence.**
  - Every unit file under `scripts/` and `deploy/`, after the second merge: 321 files, 8,105 tests
    passed, 33 skipped (`every-release-is-a-starting-point` needs every tag fetched).
  - `pnpm typecheck` 0, `pnpm lint` 0.
  - Broken once each, then restored byte for byte (`cmp`): `required: false` dropped (2 failed),
    minio out of the profile (2), the worker back in profile `jobs` (4); `operator.sh` without the
    hand-on (2 of 5); the end of the alpha's `pgboss` lines taken out (3 of 18).
- **Merged again, later the same day**, with `main` (#2040 merged as `c9654774`, and #2039) and the
  newest heads the coordinator named: #2048 `2977b72d`, #2045 `c6bd8fea`, #2044 `4a09ac43`, #2046
  `71c8d9d7`, #2049 `916c7915`, #2047 `0d21c510` and #2042 `fcf4f9c9`. #2049's shared fixtures
  (`scripts/job-runner-fixtures.ts`) replace this branch's fix of the deploy test's running release;
  that stage now defaults to trigger with them (290 of 290; 10 fail without it).
- **How it lands:** the seven open alpha.16 pull requests land together in this one, in one squash,
  once E2E (managed) on this branch is green in both modes; each then closes as landed here.
- **Glue that exists only with two of them on one tree**, each in a commit of its own:
  - #2044 + #2045: the hold's sweep and the runner's loaders allow `scripts/operator-jobs.ts` as the
    operator's own producer, loaded by a dynamic import and reading the hold itself; the owners-pool
    pin drops `JOBS_DATABASE_URL`, which #2045 made not the owner's.
  - #2044 + #2045: the operator's close cancels on pg-boss (`cancelEnvForTheClose` composes the jobs
    role's URL on the host); one parser of the switch (`jobRunner()`) and one `JOBS_SCHEMA` in
    `apps/api`.
  - #2044 + #2049: `operator.sh` hands every verb `job-runner.sh`'s answer, so an empty `.env` is
    pg-boss for `jobs` and `close` as for the containers.
  - #2046 + #2047: the worker's two `docker exec` reviews in `a-privilege-no-service-uses`.
  - #2047 + #2049: the smoke and the workflow read the mode through `job-runner.sh`.
  - #2046 + #2048: the image guard holds each worker package once.
  - `live-pass-check.sh` already takes a UUID run id beside a `run_…` one (its tests: 371 of 371).
- **The worker's memory, decided.** The owner asked whether 4,864 MB for the worker is a lot, and was
  told: one worker per stack, the limit a ceiling and not a reservation (about 120 MB idle), the
  measured peak at 3 passes 3,378 MB, a run killed for memory not retried; Trigger.dev gives each run
  512 MB (`small-1x`) and admits at most `MAX_PASSES_IN_FLIGHT` + 2 runs at once, and its containers
  stop in pg-boss mode. The owner, 2026-11-22 at about 18:55 UTC: *"Ok, makes sense, go ahead."* So:
  1. alpha.16 keeps the worker's limit at `(MAX_PASSES_IN_FLIGHT + 1) x 512 MB + 2,816 MB` (4,864
     MB at 3, 6,400 MB at 6);
  2. the two E2E (managed) runs on this branch print each container's highest memory use in both
     runners, through the smoke's sampler (#2047);
  3. alpha.17 adds a worker-wide limit of `MAX_PASSES_IN_FLIGHT` + 2 runs at once, as Trigger.dev
     admits today, and then lowers the memory limit from what the runs measured (the T9 row; this
     plan has no §8 list to put it in).
- **Not proved here:** a real stack in either mode. That is E2E (managed) on this branch, in pg-boss
  mode and with `job_runner=trigger`.
- **Next:** E2E (managed) in both modes; then alpha.16's release; then T9 in its own release.

**2026-11-22, later still: the worker on pg-boss, inert until started (T6's second step).** On
branch `claude/ownpace-pgboss-worker-process`, from the catalog's branch with the runner's gaps
merged (#2043, #2040). Nothing starts it: no compose service, no script and no workflow changes,
and Trigger.dev runs every job. No migration in either chain.

- **Built.** `apps/worker/src/runner/`: `main.ts`, the process (refuses, exit 1 and one line,
  unless `OWNPACE_JOB_RUNNER=pg-boss` and `JOBS_DATABASE_URL`); `worker.ts`, the runner started on
  `pgboss` (supervise 15 s), the catalog declared, each queue worked with its concurrency, one
  forked process per run (410 MB heap, killed on a cancel, a lost claim or 30 s before its hour),
  the nine schedules in UTC sent `{}`, `/health` on `127.0.0.1:3002`, and the stop (no fetch, 45 s
  for the runs going, then killed to be retried, exit 0); `runs/<queue>.ts` × 17, static imports
  ending in `serveRuns`; `serve-job.ts`, the payload parsed with the job's schema before the run
  (a refusal is `ZodError`, not retried, as Trigger.dev 4.8.8's `TaskPayloadParsedError` is
  `skipped`), and `oom_score_adj` raised; `pg-boss-context.ts`, the pg-boss half of the run
  context, which only the entries import. The tick's pg-boss half of the interlock: it also holds
  while the shared beat is fresh and differs from its own (design point 7: "newer than its own" became "differs from its own" in the review of #2048, since a hold leaves its own beat newer than the other tick's shared one). `apps/worker/package.json` declares `pg`
  and `drizzle-orm`.
- **Proved, on a throwaway cluster from `scripts/local-pg.sh`** (PostgreSQL 16; CI's
  Testcontainers run is the one for 18, on amd64 and arm64): `worker.integration.test.ts`
  **19 passed, 1 skipped** (the harness's Nextcloud case; no Nextcloud here), 86 s, on #2040's
  head `61394c96`. The tick's
  schedule fired on the minute and enqueued `run-delta-sync` keyed by the migration with its tags;
  a refused payload failed once as `ZodError`; a real `run-discovery` completed and wrote its row
  as `app_user`; a cutover's wait ran behind a pass already running on its migration; the purge's
  verdicts (live, finished, gone, `run_…`); a SIGKILL the worker did not send failed the run on
  its first attempt, not retried, as Trigger.dev 4.8.8 reads it (`TASK_PROCESS_MAYBE_OOM_KILLED`,
  the coordinator's correction of the contract's point 8); a worker killed mid-run (a test-only
  worker in its own process) took its run's process with it, and the next worker ran attempt 2,
  never two on one key; a run past its limit
  killed before the next on its key started (`RunTimedOut`, not retried); a cancel killed within a
  heartbeat; a stop killed at its grace and retried; the interlock's two rules, its own beat, and
  two runners left running; `main.ts` healthy and exiting 0 on SIGTERM.
- **Unit**: `worker.unit.test.ts` 53 passed; the guards: `a-pass-that-opened-the-owners-pool`
  (rule 10: the runner reads `JOBS_DATABASE_URL` alone, its parent loads no job, no Trigger.dev task
  loads pg-boss) 194, `an-image-that-shipped-what-it-never-runs` (the worker's closure) 25,
  `runs-without-a-transpiler` (the fork paths) 5, the tick's two anchor tests 14.
- **Mutations**, each restored (sha256 checked): 17, every one failing its test; and 4 more for the
  review's points below.
- **Gates on the final tree** (#2040 at `61394c96`, `main` at `2f86401c`): `tsc --noEmit` 0;
  `pnpm lint` 0; the whole unit tier, **1,178 files, 18,554 passed, 62 skipped**; every integration
  file of `apps/worker` and `packages/scheduler` on the local cluster, **155 passed, 3 skipped**
  (the two Stalwart files, and the Nextcloud case).
- **The review of #2043, its points on the catalog's consumers (fixed here).** (1) `run-cutover`
  gets three hours, not one: Trigger.dev 4.8.8 counts `maxDuration` on CPU time, wall time less its
  pauses, and `triggerAndWait` is one (`usage.pauseAsync`), while pg-boss's limit is the wall clock
  and a run that reaches it is not retried; the two catalog tests exempt it by name, with that
  reason. (2) One list of "not retried", the runner's `NOT_RETRIED_ERROR_NAMES`:
  `what-a-run-leaves.ts` keeps its two names private for its Trigger.dev mapping, and its exported
  `failsOnceByName`/`FAILS_ONCE_NAMES` (this plan's entry above names them) are gone. (4) The
  catalog's `pollingIntervalSeconds` is dropped, since `work` takes one interval for the whole
  runner (#2040 has no option per queue). (5) The owners-pool guard's `valueImports` reads
  `import { type X } from …` and `import {} from …` as a load, as Node keeps them. (6) The job's
  and the runner's `RunContext` are imported under their own names where both meet. (7) The
  CHANGELOG line and the worker README's `configure` sentence corrected.
- **Concurrency, recorded, not redesigned, for alpha.16** (also ADR-0054's *Pending*): each queue
  of a job somebody asks for is worked one run at a time across every organisation (Trigger.dev
  runs a count per migration side by side, and bounds none of verification, confirmation, the
  applies, the cutover and the rollback); and the worker may run `MAX_PASSES_IN_FLIGHT` + 17 runs
  at once where the plane admits `MAX_PASSES_IN_FLIGHT` + 2. Follow-up: a worker-wide cap of
  `MAX_PASSES_IN_FLIGHT` + 2.
- **Memory, measured** (`worker.integration.test.ts`, peak resident, Node 22 here): the tick's
  process 196 MB, a real count's 203 MB, a real pass's with its module and pools loaded 198 MB, the
  worker's parent 120 MB. A copying pass peaked at 307 MiB on Trigger.dev's `small-1x` (0150). The
  realistic peak, (`MAX_PASSES_IN_FLIGHT` + 1) passes, the three schedules of :23 (the tick, the
  month's invoices, the purge) and one of each of the seven other on-demand kinds, with each pass
  at 307 MB, each other run at 203 MB and the parent at 120 MB: 3,378 MB at a cap of 3 (the limit
  is 3,328 MB: short by 50 MB) and 4,299 MB at 6 (4,864 MB: holds). With each pass at its 512 MB budget and each other
  run at 256 MB, the formula that holds is (`MAX_PASSES_IN_FLIGHT` + 1) × 512 MB + 2,816 MB:
  4,864 MB at 3, 6,400 MB at 6.
- **The review of #2048 (at `01b091af`), fixed.** `main` merged in (#2041, #2040, #2037).
  - **Blocking, the tick's second rule leaked.** It held only while the shared beat was *newer*
    than its own, but a hold writes its own beat after the other tick's shared one, so when the
    two ticks swapped order between minutes the pg-boss tick ran beside a Trigger.dev tick from
    before the interlock. It now holds while the shared beat, under 90 s old, *differs from* its
    own (`IS DISTINCT FROM`, which also covers a missing own beat). A new case alternates the two
    ticks' order over four minutes and starts no pass; the five earlier cases still pass. Design
    point 7's "newer than its own" is now "differs from its own".
  - **The cutover's wait.** The three hours did not cover a final sync's own retries, and a
    cutover killed at its limit is `RunTimedOut` with nothing recorded. The pg-boss
    `enqueueAndWait` now stops waiting at the run's own limit, less the kill margin and up to a
    minute more (`waitBudgetMs`: 3,510 s of an hour), and hands back a pass not settled
    (`FinalSyncTimedOut`); run-cutover's `!pass.ok` then throws `FinalSyncNotFinished` through
    its catch, as on Trigger.dev. The catalog is unchanged.
  - **The import guard's rule 10** now counts `export … from` as a load, and refuses `pg-boss`
    and `@openmig/scheduler/pg-boss` in every workspace package outside the runner's own
    directory, which a task may load and the guard did not follow.
  - **Two cases assumed an order on a singleton key** (the time limit, the purge's verdict): the
    second run is sent once the first runs. The file passed three full runs in a row.
  - **A stop during start** returns quietly and is never followed by "running"; `main.ts` then
    exits 0. `/health`'s states are pinned in the unit tier (`healthyIn`). The integration test
    runs `deploy/compose/jobs-role.sql` as it is.
  - **Mutations**, one per fix, restored and checked with `cmp`: the rule back to "newer" (the
    alternating case failed); a re-export in `what-a-run-leaves.ts` and an import in
    `packages/managed/src/tick-beat.ts` (each failed rule 10); the wait without its deadline (unit
    and integration failed); health "unless stopped" (unit failed); the bring-up's file without
    its schema (integration failed); start without its stop checks (failed: "running" after a
    stop). The catch alone, without the stop checks it backs, survived: the checks return first.
- **Next:** the API's doors, the operator's commands, the worker's service, then the switch (T7).

**2026-11-22, latest: the second review of #2040, fixed (T5a).** On the same branch, after `main`
(#2043, the job catalog) was merged in. The coordinator's second review, at `5fe0d0b6`, confirmed
the first round's fixes 3, 4, 5, 7 and 8. It found two blocking bugs and three more fixes, and
decided one retry question:

- **Blocking: a run's last words were lost.** In a forked run the pipes to the parent do not
  block. `serveRuns` exited right after its answer, and what was still waiting in the pipe was
  dropped: of 5,000 lines of 100 bytes, the old code forwarded a part. It now waits for stdout and
  stderr to drain before it exits, and all 5,000 arrive.
- **Blocking: the heap test was flaky** for the same reason. Its fixture now drains stderr before
  it runs away, and the test asks that all 400 warnings arrive.
- **Decided: a run's process ended by a SIGKILL the runner did not send, or by SIGABRT, is not
  retried.** This is Trigger.dev 4.8.8's `TASK_PROCESS_MAYBE_OOM_KILLED`, which `shouldRetryError`
  does not retry. In a container with a memory limit, the usual sender is the kernel's
  out-of-memory killer.
  - A SIGKILL from outside is `RunPossiblyOutOfMemory`.
  - SIGABRT, or V8's line, is `RunOutOfMemory`. V8's line can be lost when the worker has not
    drained the pipe, which is why SIGABRT alone counts too.
  - A run the runner stopped itself keeps its own settlement: `RunTimedOut` at its limit, and a
    cancel stays a cancel.
  - A claim lost because the worker died or restarted is retried, by pg-boss's sweep.
  - This reverses the first round's "a process killed from outside is retried". ADR-0054 §2's
    table, its sentence, the *Pending* bullet and the amendment log say so.
- **The fixes:**
  - a run in the worker's own process that stops at its limit with its own error (a pass's
    "stopped", an `AbortError`) is `RunTimedOut`, not retried. The limit now overrides any error
    that would be retried, not only a `ChildRunDied`;
  - a line over 16 KiB is forwarded in prefixed pieces, instead of being held whole by `readline`;
  - the records: the lines of the entries below that the reviews changed, §3 point 8, and the
    wording of the `recentFailures` bound when a queue holds fewer failures than the limit.
- **For the other sessions, unchanged:** on a fresh stack a producer is refused with "pg-boss is
  not installed" until the worker has started once.

**The evidence**, on `scripts/local-pg.sh`'s cluster (PostgreSQL 16):

- `job-runner.integration.test.ts`: `Tests 29 passed (29)`. The second review added 4 tests and
  replaced 1:
  - an outside SIGKILL and an outside SIGABRT each failed the run on attempt 1, with no second
    attempt;
  - a worker killed outright took its run's process with it, and another worker ran attempt 2,
    starting after the first one's last write;
  - a run in the worker's own process, stopped with its own error and with an `AbortError`, was
    `RunTimedOut` on attempt 1.
- `run-in-child.unit.test.ts`: 23 passed, 3 runs in a row; 5 tests are new.
- **Gates at `61394c9`:**
  - `pnpm lint` 0 and `pnpm typecheck` 0.
  - `pnpm test`: 22,375 passed, 40 skipped, and 1 failed. The failure is
    `every-release-is-a-starting-point`, for this checkout's 5 tags.
  - The integration file passed 29 of 29 again, in 152.1 s, beside that unit run.
- **Mutations**, each restored byte for byte. Each of these failed its test:
  - the drain before exit removed;
  - the 16 KiB split removed;
  - every SIGKILL read as from outside;
  - SIGABRT not read as out of memory;
  - `RunPossiblyOutOfMemory` taken out of the names (unit and integration);
  - the limit overriding only a `ChildRunDied`;
  - the `disconnect` exit removed (the worker-death test).

**2026-11-22, latest: the review of #2045, fixed (T6, the API's step).** The coordinator's review at `e719e907`
found trigger mode unchanged (no pg-boss module among 4,699 resolutions, and every door's SDK arguments equal to
`main`'s) and asked for six fixes. `main` (#2041) and #2040's newest head were merged in first.

- **The hold had a way round it on pg-boss.** The pg-boss half, `enqueueOnPgBoss`, was exported "for its tests" and
  enqueued without asking the hold, and the sweep matched `pgBossProducer(` by its text, so a door that imported either,
  or `pgBossProducer as aProducer`, passed every guard. The half is no longer exported, and its tests go through the
  enqueue `enqueueIfFree` hands back. The sweep now reads what each file imports from `job-runner.ts`, parsed (an alias
  is seen; a namespace, default or dynamic import of it is refused), and pins the function file's exports.
- **An address could reach the person who pressed.** *Start*'s `firstRun.reason`, the verification and receipt rows and
  the 502s echo the enqueue's message, and node-postgres names the host and port it could not reach. On pg-boss a
  connection that failed (a socket error, SQLSTATE `08`, `28` or `57P0`, a dropped or timed-out connection, through
  `cause` and `AggregateError`) is now `QUEUE_UNREACHABLE`, one sentence with no address; the original goes to the
  server log only. Every other error is said as it was.
- **A late failed start could discard a newer producer**, which was then never closed. It now forgets only itself.
- **The sentence for an unset `JOBS_DATABASE_URL`** said "so nothing was enqueued" on cancels too; it now reads "so no
  job can be enqueued or cancelled" (`NO_JOBS_URL`).
- **`a-runner-the-api-does-not-load`'s first half** mocked `pg-boss`, which does not see a load made outside
  `apps/api`. It now runs a child Node process that loads `index.ts` and the operator's script as the image does, with a
  resolve hook recording every module URL: 1,741 here, none pg-boss's package or the runner's module. A control process
  on `pg-boss` asks for the producer, and both appear.
- **Public text:** this entry named branches; it names pull requests.
- **Mutated**, each once, each failing its test, each restored byte for byte (`cmp`), 9 in all: a door importing
  `pgBossProducer as aProducer`; the half exported again and called by a door; a door importing `job-runner.ts` whole;
  the scheduler's index importing `pg-boss` (only the child sees it); a value import of the runner's module; the
  connection error echoed (unit, and the integration press against a port nothing listens on); the old late-failure
  cleanup; the old sentence.
- **Tests:** `job-runner` 35, `a-hold-that-holds-every-door` 41, `a-runner-the-api-does-not-load` 4,
  `a-job-on-pg-boss.integration` 7 (one new: *Start* against an unreachable jobs database answers the sentence and no
  address).

**2026-11-22, later still: the API's doors on the switch (T6, the API's step).** In #2045, from T6's first step
(#2043) with the runner's gaps (#2040) merged in. Only `apps/api` changed, with one guard under `scripts/`, this plan
and the CHANGELOG: nothing in `packages/`, `apps/worker`, `deploy/` or `.github/`, no migration, and nothing sets the switch, so
the API runs every job on Trigger.dev as before.

- **The switch**, `apps/api/src/job-runner.ts`: `OWNPACE_JOB_RUNNER` is `trigger` or `pg-boss`, and unset or empty is
  `trigger`; any other value is refused in one sentence, which stops the API's start (`index.ts` logs the runner it
  read). It lives in the API, so the tests that mock `@openmig/scheduler` with a bare factory need no new export.
- **The enqueue**, `enqueue-unless-held.ts`. `Enqueue` is neutral, `(taskId, payload, { tags, concurrencyKey,
  idempotencyKey, idempotencyKeyTTL }) => Promise<{ id }>`. On Trigger.dev it is still `getTriggerClient().tasks.trigger(…)`,
  so every existing mock hears it. On pg-boss it is the producer's: `concurrencyKey` as `serializeBy`, the idempotency
  key with its `'15m'` as `{ key, ttlSeconds: 900 }`, the tags. A run turned away without an id is an error, never a
  run. `DISCOVERY_JOIN_WINDOW_SECONDS` (900) beside the window, held to it by a test.
- **The producer.** One a process, #2040's `PgBossProducer` with the catalog's seventeen queues on `JOBS_DATABASE_URL`
  and the schema `pgboss`, imported dynamically on the first pg-boss enqueue or cancel. The URL is read once and never
  logged; unset, the enqueue is refused in one sentence. A producer whose start failed is closed and forgotten, so the
  next press tries again. It is closed on SIGTERM and SIGINT, after which the signal does its default, and by the
  operator's script before it ends its pool.
- **The cancel**, `cancelRun(ref)`, handed to the close by `routes/support.ts`, `routes/tenants/index.ts` and
  `scripts/operator.ts`. Each runner cancels its own refs (`run_…` on Trigger.dev, a UUID on pg-boss) and refuses the
  other's in one sentence, which the close logs and leaves to the quiesce. A pg-boss run gone or settled reads as
  finished, in a log line.
- **Readiness**, `routes/ready.ts`: `off` when Trigger.dev has no `TRIGGER_SECRET_KEY` or pg-boss no
  `JOBS_DATABASE_URL`; else the shared beat, `managed-sync-tick`, whichever runner, so Gatus's row needs no change. A
  switch it cannot read is `down`, the sentence in the log.
- **Tests.**
  - New: `job-runner` (27), `a-runner-the-api-does-not-load` (5): in trigger mode the whole app and the operator's script
    load neither `pg-boss` nor `@openmig/scheduler/pg-boss`, and no shipped file imports either but for types, but
    `job-runner.ts`'s one dynamic import. `a-job-on-pg-boss.integration` (6), on a real pg-boss: two discovery presses
    are one job, the second `joined`; a press after the migration changed is a new job on the same singleton key, which
    a worker with a free slot does not start while the first runs; *Sync now* answers a UUID, its job singleton by the
    migration with its tags; a queue the worker never made lands on *Start*'s answer as `queued: false` with the
    producer's sentence; the close cancels the queued pass by its `orchestrator_ref`; readiness reads the shared beat,
    not the runner's own. Trigger.dev's client throws if asked.
  - Changed: `a-hold-that-holds-every-door` (the producer is reached from the one function and the cancel only, and the
    runner's module named only there), `a-tick-that-says-it-ran` (four cases on the switch).
  - Guard: `scripts/a-route-that-opened-the-owners-pool` counted `JOBS_DATABASE_URL` as the owner's URL, as it counts
    every `*DATABASE_URL` but `APP_DATABASE_URL`. It is the jobs role's, so it joins `APP_DATABASE_URL` as a name that
    is not the owner's, and the guard's compose case now holds it, once compose hands it to the API, to `ownpace_jobs`.
- **Mutated**, each once, and restored byte for byte (`cmp`), each failing the test meant for it, 13 in all: the switch
  admitting `pgboss`; `concurrencyKey` dropped; the join's window 0; trigger mode sent to pg-boss; a value import of the
  runner's module; readiness by Trigger.dev's key alone; a UUID cancelled on Trigger.dev; the pg-boss cancel never
  asked; a door reaching the producer; readiness on the runner's own beat; a failed start kept; and in the guard, an
  owner's name exempted, and the jobs URL not.
- **Gates.**
  - `tsc --noEmit` 0, and ESLint 0 on the 13 changed TypeScript files.
  - Unit, every file of `apps/api` and every guard under `scripts/`: 483 files, 9,895 tests passed, 36 skipped. Before
    the change, the API's 177 files: 2,383 passed.
  - `a-job-on-pg-boss.integration` on a throwaway cluster from `scripts/local-pg.sh`: 6 passed (PostgreSQL 16 here;
    CI's Testcontainers run is the one to trust for 18).
- **Next:** the worker, the operator's `jobs` commands, compose and the scripts, then the switch on (T7).

**2026-11-22, later still: T6's operator commands, `operator.sh jobs` (pg-boss mode).** On branch
`claude/ownpace-pgboss-operator-jobs`, from the catalog's branch (#2043) with the runner's gaps
(#2040) merged in. Nothing that runs changes: Trigger.dev is still the default, and there every
`jobs` command says so in one sentence and exits 1. No migration; `deploy/compose` changes only in
`operator.sh`'s usage text.

- **`apps/api/src/scripts/operator-jobs.ts`**, dispatched from `operator.ts` (`case 'jobs'`, loaded
  by a dynamic import so no other verb loads pg-boss) and `apps/api/package.json`
  (`operator:jobs`). Through #2040's `PgBossProducer` only, no SQL of its own on pg-boss's tables:
  `jobs` (`overview`: per catalog queue, queued, active, failed, active keys), `jobs failures
  [<task>] [--limit n]` (`recentFailures`, every queue merged newest first and cut at the limit),
  `jobs show <id>` and `jobs cancel <id>` (`status` and `cancel` by id alone; a `run_…` ref refused),
  `jobs run <task> '<json>' [--despite-hold]` (`enqueue`, with the catalog's key for a singleton
  queue and the tags `operator`, `tenant:…`, `mapping:…`).
- **As `ownpace_jobs`**: `JOBS_DATABASE_URL` when set, else operator.sh's own URL with that role and
  `JOBS_DB_PASSWORD` in place of the owner; any other role refused, and no refusal quotes a URL.
  The owner pool operator.ts already holds reads the hold, with `readOpenPause`, and nothing else.
- **What it prints**: ids, counts, states, tags, times in UTC, and of an error its `name` and
  `message` on one line, cut at 300 characters. No payload value, no run output.
- **`jobs run` imports no job module**: it checks a JSON object, `{}` for a schedule, and a
  `mappingId` for a singleton queue; the run's own schema refuses the rest, failing once, not
  retried (`ZodError` by name).
- **Tests.** `operator-jobs.unit.test.ts`, 51: the switch, the arguments, the connection, the hold,
  what is printed, and what the module imports. `operator-jobs.integration.test.ts`, 5, on a real
  pg-boss worked by `PgBossJobRunner`: the 17 queues listed, a real `platform_pause` hold refusing
  `jobs run` with nothing queued and `--despite-hold` starting it, a failure read back without
  its payload, the active key of a pass, and a cancel by id that stops it.
  `scripts/a-route-that-opened-the-owners-pool` gets an entry for the new file, pinned to its two
  reads in `jobsConnectionString()`.
- **Mutated**, each restored byte for byte (`cmp`), each failing its test: the hold ignored (unit
  1 of 51, integration 1 of 5), trigger mode passed through (6), the whole error printed (3), any
  role accepted (2), active keys dropped (integration 1 of 5), failures oldest first (1), no
  `serializeBy` (1), a `run_…` ref accepted (2), a schedule given a payload (1), `operator:jobs`
  removed from package.json (`a-verb-three-files-have-to-agree-on`, 1 of 6), the guard's pin cut
  (1 of 13).
- **Gates.** `tsc --noEmit` 0; ESLint 0 on the changed files. Unit, every file under `scripts/`
  and `apps/api/`: 482 files, 9,911 passed, 36 skipped. The integration file on a throwaway cluster
  from `scripts/local-pg.sh` (PostgreSQL 16 here; CI's Testcontainers run is the one to trust for
  18): 5 passed, 18.4 s.
- **The coordinator's review, fixed.**
  - pg-boss's own failures read as its sentences, not "(no error recorded)": pg-boss 12.38.2 writes
    them under `value`, `{ value: { message: 'job heartbeat timeout' } }`, `job timed out`, and
    `{ value: 'pg-boss shut down while active' }`. `errorLine` now reads `value` or `value.message`
    when there is no top-level name or message.
  - The singleton key: `mappingId` must be a UUID, and is lower-cased in the key and the payload, so
    an upper-case id keys the run as the tick and the API do. The key is made with a function
    replacer, so nothing in it is read as `$&`.
  - The overview says its counts are as the worker last counted them, every 15 s while it runs,
    and leaves out the null key a stately queue's running run reports. A run asked for despite the
    hold on a schedule that already has one waiting says only that nothing was queued.
  - CHANGELOG: #2043's entry, twice after a merge, is once.
  - A sixth integration case goes through `runJobsVerb`: the jobs URL composed from operator.sh's
    own and `JOBS_DB_PASSWORD`, the producer on `pgboss` as `ownpace_jobs`. It makes the role and
    the schema only when they are not there, and drops only what it made.
  - Mutated, each restored byte for byte (`cmp`), each failing its test: `value` as a string ignored
    (1 of 59), `value.message` ignored (2), the UUID check dropped (2), the id not lower-cased (1),
    the old footer (1), null keys kept (1), both sentences said (1), the verb on another schema
    (integration, 1 of 6). Not caught by a test: the replacer made a string again, since no UUID
    holds a `$`.

**2026-11-22, the smoke and the gate in both modes (T7, its gate's part).** On branch
`claude/ownpace-pgboss-smoke-gate`, from `main` at `238142c`. Written to the contract the other
alpha.16 pull requests keep: the switch `OWNPACE_JOB_RUNNER`, the worker
`${COMPOSE_PROJECT}-worker` with its health on 127.0.0.1:3002, `JOBS_DATABASE_URL` as `ownpace_jobs`
through the pooler, the queues named by the catalog, and a pg-boss job id as the `runId`. Of
those only the catalog is on `main` (#2043, merged in here), so the pg-boss branches run here
only against stubs. Their first real stack is the switch-on's E2E (managed) run.

- **One reader for the mode.** The smoke's `smoke_job_runner` and the workflow's step `runner` both
  read `.env`'s `OWNPACE_JOB_RUNNER`, else `managed.yml`'s `${OWNPACE_JOB_RUNNER:-…}`, else
  `trigger`, and refuse anything else in one sentence. A test runs both on the same ten files and
  holds them to one answer. The preflights also stop when the API container was started in the
  other mode.
- **Skipped out loud.** On pg-boss each of the six Trigger.dev sections prints
  `--- <section>: skipped, this stack runs its jobs on pg-boss … ---`. Each section is wrapped in
  `trigger_only`, left unindented so the guards still lift it out by column.
- **What stands in for the runners**, just before the verdict:
  - `pgboss_jobs`: every job since the start is read by queue and state. A failed, cancelled or
    retrying job fails. So does a job asked for that is still in flight after the wait, a queue
    the catalog does not name, and a followed `runId` that is not a completed pg-boss job.
    *No job ran* fails too: no job asked for completed.
  - `no_runner_started`: read from Docker's events, on this stack's network.
  - `jobs_role_fit`.
  - `worker_fit`, in the tasks' image's place.
  - The `managed-sync-tick-pg-boss` beat.
  - The worker's log, kept with `docker logs --since` as `smoke-managed-<run>-worker.log`, which
    the collector already globs and redacts.
- **The workflow.** A `job_runner` choice input, passed only through `env:`, written into the
  checkout's `.env` after the persisted copy is saved. The drill and the refusal of the plane's two
  keys act only on trigger, and say so when they skip.
- **Evidence.**
  - Every guard under `scripts/`, after `main` (with #2043) was merged in: 310 of 310 files,
    7,650 tests passed. 36 were skipped, as before this change.
  - `smoke-managed-verdict` has 203 tests, 73 of them new. The real catalog reads as 17 queues.
  - The worker log's redaction test passes.
  - Twelve mutations each failed a test, and every file was restored byte for byte (`cmp`).
  - The mode reaches later steps through `$RUNNER_TEMP/job-runner`, never `$GITHUB_OUTPUT`
    (`a-credential-the-next-step-printed`).
  - `tsc --noEmit` 0, ESLint 0 on the three changed tests, and `commit-convention` passes.
  - zizmor 1.32.0: no findings, as on `main`.
  - shellcheck: no new finding at warning level.
  - `bash -n` clean. Semgrep's rule could not be fetched here (its registry is blocked), so no
    added `run:` line was allowed an expression.
- **Not proved here:** the E2E (managed) dispatch in trigger mode, which the coordinator runs.
  It ran green as run 45048987955, through the same 43 sections as `main`'s.
- **The review's fixes, all inside the pg-boss branches:**
  - pg-boss's own queues, `__pgboss__*`, are judged as schedules. Its timekeeper puts a job on
    `__pgboss__send-it` for each schedule occurrence, which the catalog does not name.
  - No runner started is now read from an events stream kept from the smoke's start, not from
    `docker events --until`, which replays only the daemon's last 256 events.
  - `trigger-supervisor` must not be running, at the start and at the end.
  - The settle wait now also waits for a retry on any queue, and the wording no longer says a job
    outlasted a wait that ended early.
  - A quoted `POSTGRES_USER` is read as Compose reads it.
  - The sync's pointer names the jobs section on pg-boss.

  `smoke-managed-verdict` now has 219 tests. One mutation per fix, eight in all, each failed a
  test, and the file was restored byte for byte (`cmp`).
- **The stack's memory, read out in both runners and never judged** (the owner asked how much
  the jobs really use). `docker stats --no-stream` is sampled every 15 s from the start, for the
  containers named after the project and this stack's runners, and the used part of each reading
  is kept, never the limit. Before the verdict the smoke prints each container's highest value,
  with its time, the Trigger.dev runs as one line, and the sum. 224 tests. Three mutations each
  failed a test: the limit kept, a failed sampler failing the run, and another stack's runner
  counted.

**2026-11-22, later still: T6's first step, the job catalog and the jobs made runner-neutral.**
On branch `claude/ownpace-public-readiness-y7orc6-pgboss-a1-catalog`, from `main` with T5 merged
(#2038). Nothing that runs changes: Trigger.dev runs every job under the same ids, queues, machines
and retries, nothing runs on pg-boss, and nothing reads a switch. No migration in either chain, and
`deploy/compose` is untouched.

- **The job catalog**, `packages/scheduler/src/pg-boss/catalog.ts`, exported from
  `@openmig/scheduler/pg-boss`. Seventeen queues named by the tasks' ids: nine schedules on their
  crons, `stately`; eight on demand, `singleton` by the migration for the pass and the count, by
  `confirm:` and the migration for a confirmation, `standard` for the rest. Every queue: three
  attempts, from 5 s doubling to at most 60 s, an hour, a beat every 30 s and a 410 MB heap. One run
  at a time on a worker, but the pass: `MAX_PASSES_IN_FLIGHT` and one more (`concurrencyOf`). Polling
  every 2 s for a job asked for, 10 s for the tick and 30 s for the other schedules. Data: it
  imports nothing, and each entry is a `QueueSpec`. No subpath of its own, since nothing reads it at
  run time yet; the leakage guard's pattern for the subpath covers one.
- **The run context**, `apps/worker/src/jobs/run-context.ts`. `RunContext` carries `runId`,
  `attempt` and `runner`; `JobRunnerPort` offers `enqueue`, `enqueueAndWait`, `verdict` and `cancel`,
  and names its runner. The Trigger.dev half, `onTriggerDev`, holds the SDK calls the jobs made, with
  the arguments they had: the tick's `runDeltaSync.trigger(…)` with its `concurrencyKey` and tags,
  the cutover's `configure` and `triggerAndWait`, the purge's `runs.retrieve` and `runs.cancel`, and
  the pass's `ctx.run.id`, read as defensively as before.
  - The tick's `configure` now comes right before each enqueue, as the cutover's always did. Nothing
    else in the tick calls the SDK, and a tick that enqueues nothing no longer calls it.
  - Every job imports the module, so it loads only the SDK's two calls and does nothing when it is
    imported (rule 9 of `a-pass-that-opened-the-owners-pool`).
  - A pass's task reaches it from the job that enqueues one, as a loader, so each process loads the
    pass's module when it did before.
- **The seventeen jobs.** Each exports its run, `<job>Run`, wrapped in `leavesAReference` and taking a
  `RunContext`, and its zod schema: the eight on demand their own, each schedule an empty strict one.
  Each Trigger.dev definition is `run: onTriggerDev(<job>Run)` under the same id, queue and machine.
  Every run's body is as it was, at its own indentation, but for the calls above.
- **"Fails once" by name**, `failsOnceByName` and `FAILS_ONCE_NAMES` (`AbortTaskRunError`,
  `RunNotRetried`) in `what-a-run-leaves.ts`, for a runner that hears only an error's name. A task's
  own `RunNotRetried` is a verdict too; `AbortTaskRunError` is still the class the plane is handed.
- **The tick's interlock across runners, its Trigger.dev half.** Each runner's tick has a beat of
  its own, `managed-sync-tick-trigger` and `managed-sync-tick-pg-boss` (`SYNC_TICK_BEAT_ON` in
  `@openmig/managed`). Before the operator's hold, the tick reads the other runner's beat
  (`readTickBeat`, which takes a window now: 90 s). While that is fresh it starts no pass, says so,
  and beats as its runner alone. Otherwise it writes the shared beat and its runner's, at one time.
  The rule is written once for either runner; the pg-boss half's second rule, the shared beat newer
  than its own, is the worker's. No migration: 0030's CHECK admits both names, and 0033 grants the
  system role INSERT, SELECT and UPDATE (beat_at) on the whole table. A test reads both migrations
  and writes both beats as `ownpace_system` on PGlite.
- **Not taken: loading the pass lazily in the tick**, which would end the idle tenant pool the tick
  opens at import. The pass's module points the process's sinks at its own pools when it is
  imported, so loaded during the tick's run it would take them from the system pool. A throwaway
  test set a sink, imported the module, and the sink heard nothing after. The tick loads it at its
  top, as before.
- **Tests.**
  - New: `the-catalog-is-the-tasks` (17), `a-tick-that-holds-for-the-other-runner` (10) and
    `run-context` (12).
  - Changed: `a-run-that-kept-a-testers-words` and the five tests that read a run's body as text;
    `a-machine-every-task-names` (the catalog's heap); `a-deliberate-stop-that-was-retried` (the
    decision by name); `a-tick-that-says-it-ran` (five beats).
  - `a-failed-type-ends-no-pass` calls `runDeltaSyncRun` with a context, without mocking the SDK,
    and sees the context's id on the run row.
  - Guards: `scripts/a-pass-that-outlives-its-runner` (the catalog's hour), and the owners-pool
    guard's rule 9. `apps/selfhost/src/no-managed-leakage` now holds that no file under
    `packages/scheduler/src/pg-boss/` is reached: the catalog imports nothing, so a relative import
    of it passed the specifier check.
  - `a-system-role-that-is-not-the-owner`: the tick, as the system role, holds while the pg-boss
    runner's beat is fresh, and starts passes again once it is gone.
- **Mutated**, each once, and restored byte for byte (`cmp`), each failing the test meant for it, 17
  in all:
  - the catalog: a cron, a key, the attempts, the hour, the heap;
  - the tick: its hold beating the shared beat, its last beat of its runner, a window of 0 ms
    (integration, 1 of 41 failed);
  - the beats: a key the CHECK refuses, the window ignored;
  - the run context: `configure` dropped, the verdict's order swapped, a job module imported;
  - the rest: `RunNotRetried` dropped from the names, the pass's id lost, the appliance importing
    the catalog by a relative path, a definition that does not call `onTriggerDev`.
- **Gates.**
  - `tsc --noEmit` 0, and ESLint 0 on the 40 changed TypeScript files.
  - Unit, every file of `apps/worker` and `packages/scheduler`: 54 files, 656 tests.
    `packages/managed`, the appliance's leakage guard and the API's two beat tests: 69 files, 868.
  - Every guard under `scripts/`: 307 of 310 files, 7,570 tests, 37 skipped. Two failed because
    they run pnpm, which could not run here: `ui-build-output` and
    `a-measurement-that-could-not-reach-the-deployments-client`. `lessons` failed until
    `docs/LESSONS.md` was regenerated. The 58 that read the jobs, the catalog, `trigger.config.ts`,
    the workplans or the CHANGELOG all passed, 2,162 tests.
  - The worker's integration files on a throwaway cluster from `scripts/local-pg.sh` (PostgreSQL
    16.15 here; CI's Testcontainers run is the one to trust for 18): 8 files, 107 tests. The two that
    need a Stalwart server skip.
  - The six docs checks pass.
- **CHANGELOG:** one line under *Unreleased*, *Changed*.
- **Next:** T6's other steps: the worker that runs the jobs on pg-boss, the API's doors and the
  operator's commands.

**2026-11-22, last: the review of #2040, fixed (T5a).** On the same branch, after `main`
(#2036) was merged in. The coordinator's review found one blocking bug and seven fixes, and
decided two retry questions:

- **Blocking: the heap verdict read the wrong part of stderr.** V8 writes its
  `FATAL ERROR: … heap` line as the process dies, after everything the run already wrote. Since
  E4, that includes the run's own warnings on the same stream. A run that wrote 20 kB first was
  read as `killed`. `runInChild` now tests every line as it forwards it, and the death is a
  `RunOutOfMemory`. In the new test, V8's line sits past byte 16,000, the most T5 read. A heap
  abort can drop the tail of what the run wrote: one loaded run passed the parent 17,875 bytes of
  the 20,200 written. So the fixture writes about 40 kB.
- **Decided: settle as Trigger.dev 4.8.8 does.** ADR-0054 §2's table, its *Pending* rules and its
  new amendment log record it.
  - `RunTimedOut` is not retried, as Trigger.dev does not retry `MAX_DURATION_EXCEEDED`.
  - `RunOutOfMemory` is not retried either.
  - A process killed from outside is retried, as point 2 proved: the passes converge. *The second
    review reversed this for a SIGKILL or SIGABRT the runner did not send (the entry above).*
- **The fixes:**
  - status and cancel by id look at every queue in the schema, so a live run on a queue the
    asking client does not declare is never read as finished;
  - the producer's `supervise`, `schedule` and `migrate` are checked in pg-boss's own `instance`
    rows;
  - the kill is timed from the job row's `expireInSeconds`, which pg-boss goes by, not from the
    spec;
  - once the limit has fired, only a `ChildRunDied` becomes `RunTimedOut`, so an answer the run
    gave first stands;
  - `serveRuns` answers only in a process `runInChild` forked, which it marks with an argument;
  - both clients read the schema's version before pg-boss starts, so a newer schema is refused
    before pg-boss registers on it or runs a cron pass;
  - `stop()` closes pg-boss's pool after a `start()` that threw;
  - T5 is marked merged, the `recentFailures` bound is worded as it is, and the planner settings
    behind the plan are said.
- **Found while proving them:**
  - pg-boss runs a cron pass at most once per `cronMonitorIntervalSeconds`, 30 s by default,
    claimed across every instance. So the schedule test's control, waiting 20 s, passed or not
    by where it fell in that window.
  - A producer that scheduled could not claim a pass within 8 s of the worker's last one, so the
    earlier `schedule: true` mutation had timed out on the control and proved nothing. pg-boss
    also does not send a schedule's first occurrence again once it has sent it.
  - The runner now takes `cronMonitorIntervalSeconds`, and the tests use 1. The test clears
    `cron_on` and copies in a schedule no pass has sent yet.

**The evidence**, on `scripts/local-pg.sh`'s cluster:

- `job-runner.integration.test.ts`: `Tests 26 passed (26)`, 125.7 s; 6 tests are new.
- `run-in-child.unit.test.ts`: 18 passed; 3 are new.
- `pnpm lint` and `pnpm typecheck` passed. `pnpm test`: 22,317 tests passed and 2 failed:
  - the heap test's 20,000-byte precondition, since loosened (above);
  - `every-release-is-a-starting-point`, for this checkout's 5 tags.
- **Mutations**, each restored byte for byte. Each of these failed its test:
  - `RunTimedOut`, then `RunOutOfMemory`, taken out of the names;
  - the by-id lookup cut back to the declared queues;
  - the producer with `supervise` on;
  - the producer with `schedule` on;
  - the spec's limit in place of the row's;
  - the substitution for any error;
  - the version pre-check removed;
  - `stop()` skipping pg-boss after a failed start;
  - the verdict read from the first 16 kB only;
  - the marker check removed.

**2026-11-22, later still: the runner's production gaps (T5a).** On branch
`claude/ownpace-pgboss-runner-gaps`, from T5's branch at `6d6e299d`. Only
`packages/scheduler/src/pg-boss/` and this plan changed; nothing imports the runner yet. The
coordinator listed what T6 and T7 need from the runner as E1 to E8. E1 was already there. Checked
against T5's code, and closed:

- **E2, a producer.** `PgBossProducer` is for the API and for runs that enqueue. It takes the
  queue specs in its constructor and runs pg-boss with `migrate`, `supervise` and `schedule` off.
  It has no `work` and no `schedule`, and never creates a queue. It refuses a jobs schema the
  worker has not installed, or one at another version. Enqueueing to a queue the worker has not
  made fails, naming the queue and the reason, and creates nothing.
- **E3, status and cancel by the run id alone.** `status(runId)` and `cancel(runId)` look the id up
  on every queue's `(name, id)` key (the declared queues' only, until the first review). That is one statement per job table, and every queue
  shares `job_common` unless it is partitioned. An id that is not a UUID (`run_…`) is refused
  before pg-boss is asked. One that no queue holds reads `null`. The `(queue, runId)` forms stay.
- **E4, the run's lines.** The child's stdout and stderr reach the worker's own, line by line,
  prefixed `[<queue> <run id>] `. A death is told by a fixed sentence and a `verdict`
  (`out-of-memory`, `killed`, `exited`), read from stderr and never quoted: from its first 16 kB
  here, and from every line since the first review.
  T5's `ChildRunDied` had put stderr's first line into the stored error.
- **E5, the time limit and the claim.** `work` aborts the run's signal itself,
  `killMarginSeconds` before the queue's `expireInSeconds` and fails it as `RunTimedOut`. That
  was retried here, and is not retried since the first review, as on Trigger.dev (the entries
  above). The margin is 30 s, a tenth of a test's short limit, and at least 1 s, and the code says
  why. A lost claim (a cancel, another supervisor) aborts the same signal. `workInChild`
  kills the run's process on it and settles only after the process has exited. A run's process
  exits when its IPC channel closes, so a worker killed outright leaves no run writing behind it.
- **E6, the names.** `work` decided "not retried" with `instanceof RunNotRetried`, which an error
  from a forked process never is. It now goes by name: `RunNotRetried`, `AbortTaskRunError` and
  `ZodError` go to `deadletter`, anything else is retried (`settlementFor`).
- **E7.** Already met for the worker: T5's schema refusal and pin guard. The producer now refuses
  in the same way.
- **E8.** `overview` already read only pg-boss's queue table, whose counters the monitor keeps.
  `recentFailures` read up to 100,000 rows and sorted them in memory. It now returns at most its
  limit (1,000 at most), read backwards on pg-boss's `<table>_i16` index, `(name, completed_on)`,
  and stopped there. The read passes the completed runs newer than the oldest failure it returns;
  when the queue holds fewer failures than the limit, that is every completed run it keeps, which
  pg-boss's retention bounds (7 days by default).

**The evidence**, on a throwaway cluster from `scripts/local-pg.sh` (PostgreSQL 16 here; CI's
Testcontainers run is the one to trust for 18):

- `job-runner.integration.test.ts`: `Tests 20 passed (20)`, 131.9 s, at this entry's head. That
  is T5's 11 and 9 new tests; 29 since the two reviews (the entries above).
  - E5: with an 8 s limit, both attempts of one singleton key were killed under 8 s, with
    `RunTimedOut`, in different processes, both dead. The retry's process started after the
    first one's last write.
  - E5: a cancel from the producer killed the run's process within one heartbeat.
  - E2: a schedule due every second fired from a worker and never from a producer alone in 8 s.
  - E8: the read is a `Limit` over `Index Scan Backward using job_common_i16`, with no sort. That
    plan was taken with `enable_seqscan` and `enable_sort` off, because on a handful of rows the
    planner scans; it shows the index can serve the order, not what the planner picks on a small
    table.
- `run-in-child.unit.test.ts`: 15 passed, 11 of them new, at this entry's head: forwarding, the
  death in its own words, six error names across the IPC, and the child that dies with its parent.
  23 since the two reviews.
- **Mutations**, each restored byte for byte. Each of these failed its test:
  - the margin made negative;
  - the producer with `migrate` on;
  - the producer with `schedule` on, as listed then. It proved nothing: that run timed out on its
    control (the first review's entry says why);
  - the by-id lookup finding nothing;
  - the names set cut to `RunNotRetried`;
  - the failures read oldest first;
  - the queue-not-found message unmapped;
  - `workInChild` without the signal;
  - stderr put back into the death's message (1 of 15 failed);
  - the prefix dropped (3 failed);
  - the `disconnect` exit removed (1 failed).
- Found on the way: a test that imported an entry module (one ending in `serveRuns`) served runs
  inside vitest's own forked worker, and so did `process.exit` there. The key-holder fixture's
  table helper is now a module of its own, `key-holder-table.ts`.

**2026-11-22, later still: the worker's image and its service, defined and not started (T7, its second part).**
On branch `claude/ownpace-pgboss-worker-image`, from the jobs role's branch. Nothing starts the
service: it is in profile `jobs`, nothing depends on it, and `OWNPACE_JOB_RUNNER` is `trigger`
unless set, so Trigger.dev still runs every job. No file in either migration chain and none of the
Trigger.dev, ClickHouse and identity-provider lines in `managed.yml` changed.

- **The image.** `apps/worker/Dockerfile`: the API's two FROM lines, tag and digest, in the same
  order; `pnpm install --frozen-lockfile --prod --filter-prod @openmig/worker...`; distroless,
  `USER 65532:65532`, `ENTRYPOINT ["/nodejs/bin/node"]`, `CMD ["apps/worker/src/runner/main.ts"]`,
  and a HEALTHCHECK of Node by its path asking `127.0.0.1:3002/health`. No EXPOSE.
- **What the first build found.** The jobs import `pg` and `drizzle-orm`, and `apps/worker`
  declared neither in `dependencies`: Trigger.dev's bundle had hidden it. In the first image, the
  jobs failed to load with `Cannot find package 'pg' imported from
  /app/apps/worker/src/jobs/task-pools.ts`. `an-image-that-shipped-what-it-never-runs`, run over
  the worker's closure, listed 20 such imports. `apps/worker/package.json` now declares both
  (`catalog:`), and the lockfile moved by those two entries.
- **The service.** `worker` in `managed.yml`:
  - built from that Dockerfile, named after its project, `restart: unless-stopped`, logging capped;
  - no capability, no new privileges, a read-only root with `/tmp` in memory;
  - `cpus: ${WORKER_CPUS:-2.5}` and `mem_limit: ${WORKER_MEMORY:-4864m}`, the rules at 3 (the memory rule as the review of #2046 changed it, below);
  - `stop_grace_period: 60s`, and it waits for postgres, the pooler and the api to be healthy;
  - the image's healthcheck, `ownpace-network` only, no port, and profile `jobs`.

  Its environment is every name `set-task-env.sh` uploads, composed the same way. It adds
  `JOBS_DATABASE_URL` (`ownpace_jobs`, through the pooler), the switch and `NODE_ENV: production`,
  and has no owner URL. The api gets the same `JOBS_DATABASE_URL` and the switch.
- **Two passwords are empty, not `:?`.** `JOBS_DB_PASSWORD` and `SYSTEM_DB_PASSWORD` are
  `${…:-}` in the URLs. Compose interpolates the inactive service too, so a required key would
  stop every Compose call on a stack whose `.env` lacks it, a `ps` or an `exec postgres` among
  them. `load_env` seeds the jobs key before its first Compose call. A password a URL cannot
  carry is refused by the data phase, and a generated one is hex, so the URLs are not encoded, as
  the others are not.
- **A note read as a value.** Compose reads `KEY=  # note` as the value `# note`; bash reads it
  as empty. Six keys of `managed.env.example` that the worker reads were written that way:
  `SMTP_SECURE`, `NOTIFY_LOCALE`, `LEDGER_RETENTION_DAYS`, `LEDGER_RUN_RETENTION_DAYS`,
  `LOG_LEVEL` and `TRIGGER_API_URL_IN_NETWORK`. In the worker a retention of `# run LOGS` would
  stop the retention job. Their notes are on a line of their own now, and `managed-env-contract`
  refuses that shape for every key the worker reads. A `.env` copied from an older example still
  has those lines.
- **The release.** `images.yml` builds `worker` in its matrix. On a pull request it loads the
  image and runs it as the service does: Node is the API's line, uid 65532, all 26 jobs and
  `@openmig/scheduler/pg-boss` load, and no shell starts. It cannot run `main.ts`, which is not in
  the tree yet. The worker is also in:
  - `scripts/image-scan.mjs`, `production-internal`;
  - `scripts/release-verify.mjs`, from 0.2.0-alpha.16 on (`FIRST_RELEASE`): an older tag gets a
    note, and the scan reads no release before it;
  - Security Scan's release body, `docs/release.md`, and Dependabot's docker group with
    `/apps/api`.
- **Guards.** Two are new:
  - `a-worker-that-carries-no-superuser`: no owner name and no value built from `POSTGRES_USER`
    or `POSTGRES_PASSWORD`, at any depth. Also no `env_file`, no merge, the three role URLs exactly,
    and the api's `JOBS_DATABASE_URL` the worker's.
  - `a-worker-image-on-the-apis-base`: the FROM lines, the runtime stage, Dependabot, the
    service's shape and the sizing rule.

  Extended: `an-image-that-shipped-what-it-never-runs` (both images), `a-privilege-no-service-uses`
  and the guide's table, `a-service-that-phones-home`, `a-knob-the-tasks-can-never-see` (the worker
  names every uploaded variable), `managed-env-contract`, `a-dockerfile-that-ends-as-root`,
  `the-state-that-lived-in-a-nameless-volume`, `a-base-image-that-carried-what-nothing-runs`,
  `an-image-nobody-scanned`, `a-release-page-with-no-sbom` and `a-task-base-the-cli-builds-nothing-into`.
  `a-stack-that-names-its-mode` now also accepts a service fixed to `production`.
- **Evidence.**
  - **A local build of the image.** Docker 29.10.0, linux/amd64. CI builds the real file: this
    run added one layer to its base stage so the build could trust this machine's proxy.
    - Node `v26.13.1`, uid and gid 65532, `NODE_ENV=production`, no shell under any of five names.
    - Under `--read-only --tmpfs /tmp --cap-drop ALL`, all 26 job modules and
      `@openmig/scheduler/pg-boss` load.
    - Its own CMD stops on the missing `main.ts`.
    - hadolint v2.15.1 says nothing about it, or about the API's.
  - **The workflow's new step**, run as written against the image: it passes. With
    `apps/api/Dockerfile`'s Node changed to 26.13.0 it fails, `Node is v26.13.1, and
    apps/api/Dockerfile names v26.13.0`.
  - **A new commit is a new image, for both.** The API and the worker were built at two commits,
    then at the first again after editing the tree. Each build gave each image a new ID, and
    `OPENMIG_COMMIT` held the commit it was built from.
  - **Compose, with the example's `.env` filled with dummies.** Without the profile, `config
    --services` lists 19 services and no worker; with `--profile jobs`, 20.
  - **Every unit file under `scripts/` and `deploy/`:** 315 files, 7,720 passed, 36 skipped. The
    ten guards touched after that run passed again: 646 tests.
  - **The worker's and scheduler's units:** 51 files, 613 tests.
  - **Gates:** `pnpm typecheck` 0 and `pnpm lint` 0.
  - **Broken once each, then restored byte for byte** (`cmp`):
    - an owner URL in the worker: 2 failed;
    - a digest of the worker's own: 3 failed;
    - a glued note back in the example: 1 failed;
    - `LOG_LEVEL` out of the worker: 1 failed;
    - the worker at `development`: 1 failed;
    - the profile removed: 2 failed;
    - `read_only` removed: 1 failed;
    - the worker's first release moved to alpha.1: 2 failed.

**2026-11-22, later still: the bring-up and the deploy scripts in either runner, the default still
Trigger.dev (T7).** On branch `claude/ownpace-pgboss-bringup-deploy`, from the jobs role's branch
(#2041). No file in either migration chain, and no line of `managed.yml`, changed; the worker's
service is another pull request's, and these scripts are written against the contract it keeps
(`worker`, profile `jobs` until the flip, `<project>-worker`, `/health` behind its healthcheck).

- **One reader.** `deploy/compose/job-runner.sh` answers `trigger` or `pg-boss` as Compose hands the
  value to the containers: the shell's `OWNPACE_JOB_RUNNER`, else `.env`'s, else `managed.yml`'s
  default, else `trigger`. A `managed.yml` that never names the switch runs the one runner it has
  (alpha.14 and alpha.15: the plane). Any other value is refused in one sentence, never printed.
  Fifteen scripts source it, and a test holds that none reads the key itself.
- **The bring-up.** pg-boss mode: the trigger phase stops the plane if it runs, the supervisor
  first, then a bounded wait until no `runner-*` container is on the stack's network, then the
  other eight in order, with `stop` and the profile `trigger` named; account, login and tasks say
  `skipped: pg-boss mode`; the app phase builds `api web worker`, starts no plane service, asks the
  system role (`system_role_ready`), holds `WORKER_CPUS` to the host's CPU count (the rule
  0.5 × (`MAX_PASSES_IN_FLIGHT` + 2)), and starts the worker after the api, recreating it
  whenever this run replaced the api's container, so its output goes at each update as the api's
  does (privacy §9, #2042).
  Trigger mode: the worker is stopped and removed first, then everything as before.
- **The deploy.** `deploy-live.sh` reads the runner here and the tag's; its drain counts pg-boss's
  `created`, `retry` and `active` jobs outside the schedule queues (`-` while the schema holds no
  pg-boss); no `--trigger` for a tag whose bring-up runs pg-boss; a tag without the Trigger.dev and
  ClickHouse lines is a `note:`, not one-way, on a stack on pg-boss; two tags without the plane
  compare nothing on it; a move of pg-boss's version (`pnpm-lock.yaml`) or of
  `PG_BOSS_SCHEMA_VERSION` between two tags that carry it is one-way; and before the checkout of a
  tag whose `managed.yml` defines no `worker`, the worker is stopped and removed (by Compose with
  the profile named, or by its container name when this `managed.yml` has none).
- **The rest.** `copy-before-update.sh take --trigger` is refused in pg-boss mode.
  `live-pass-check.sh` accepts a pg-boss job's id (a UUID, shown by its first eight characters,
  since the guard holds it to printing no whole UUID). `set-task-env.sh`, `deploy-tasks.sh`,
  `plane-limit.sh`, `plane-tokens.sh`, `trigger-credentials.sh`, `trigger-magic-link.sh`,
  `trigger-remember-token.sh`, `reset-trigger.sh` and `trigger-version.sh backup|restore|drill`
  refuse in pg-boss mode. `rotate-db-passwords.sh` names the worker among the containers to
  recreate, `stand-up-live.sh` never takes a stop in pg-boss mode for the Trigger.dev account,
  `rehearse-capacity.sh` and `setup-managed-demo.sh` word their lines by mode. `box-checks.sh`
  already says a stopped `trigger-db` is not running here; a test now holds that.
- **Evidence.** In the PR body (unit counts, the guards, and each break-and-restore).

**2026-11-22, later still, after the second review: a NOLOGIN jobs role is not "not made yet", and four smaller holes.**
The coordinator's second review of #2041 confirmed the first five fixes, and E2E (managed) run
45044295985 passed at `3fc7556b`, with the role made, fit, set and proven on the OTA stack. `main`
(#2043, T6's first step) is merged in, with both Status entries kept, main's T5 and T6 rows and this
branch's T7 row.

- **`rotate-db-passwords.sh` and a NOLOGIN `ownpace_jobs`.** `db_roles_list` lists login roles only,
  so `--check` and `--sync` took a NOLOGIN role for one not made yet: exit 0 and "done". Both now ask
  the fit question whenever the role is not a login role. They skip only on its empty answer
  (`DB_ROLES_JOBS_MISSING`). `--check` then names the refusal and exits 2; `--sync` sets the two,
  leaves the jobs role and exits 1. Taking the old shortcut in either fails the NOLOGIN test.
- **`--sync`'s exit merges the skip** by the script's own rule (a refusal anywhere is 1, otherwise
  a question not asked is 2). The NOT DONE line is printed whatever the two's proof found, and the
  Exit codes block names the skip. Saying it only when the two passed fails its test.
- **A temporary table no longer counts as owned elsewhere** (`pg_temp_N`, `pg_toast_temp_N`). In
  transaction pooling, a temporary table can outlive its client on a server connection. A test holds a
  fit role with a temporary table; without the clause it fails.
- **Two more privileges are counted:**
  - **A `public` relation whose ACL names the role or PUBLIC** (`aclexplode`, grantee 0 or the
    role), on every version. This counts PostgreSQL 17's MAINTAIN, which the privilege functions'
    list does not name. Its test grants MAINTAIN through PUBLIC on 17 and later, so it runs on CI's
    18; here, on 16, it checks that 16 has no MAINTAIN.
  - **EXECUTE on `pgbouncer_auth`'s functions**, through PUBLIC as well, as a new last field. The
    bring-up revokes PUBLIC's EXECUTE just before the question; `--sync` does not. Not counting it
    fails its test.
- **`a-system-role-that-is-not-the-owner`** failed 1 of 41 while `pg_stat_statements` existed in the
  shared database. Its relations query now leaves extension-owned relations out, and it passes 41 of
  41 with the extension and without it.
- **`docs/managed-bring-up.md`'s grants query** filters by database (run here against a database
  grant and a column grant), and names the lookup function's remedy.
- **Evidence.** On a `scripts/local-pg.sh` cluster (PostgreSQL 16.15):
  - **The integration file:** `Tests 40 passed (40)`.
  - **`a-system-role-that-is-not-the-owner`:** `41 passed (41)`, with the extension and without it
    (1 failed with it before).
  - **`rotate-db-passwords`:** `68 passed (68)`.
  - **Every unit file under `scripts/` and `deploy/`:** 7,644 tests, 7,610 passed. The one failure is
    `every-release-is-a-starting-point`, for this checkout's 12 tags.
  - **Broken once each, then restored byte for byte:**
    - the temporary-schema clause: 1 failed;
    - the lookup count: 1 failed;
    - `--check`'s and `--sync`'s NOLOGIN shortcut: 1 each;
    - the skip said only at rc 0: 1.
  - **Gates:** `pnpm typecheck` 0 and `pnpm lint` 0.

**2026-11-22, later still, after review: the fit question no longer refuses every real stack.**
The coordinator's review of #2041 found the question refused every stack that has
`pg_stat_statements`. The data phase creates that extension in the app's database just before the
question runs, and its install script grants PUBLIC SELECT on its two views in `public`. So the
answer counted 2 relations of `public`, and the bring-up died: E2E (managed) and live's alpha.16
deploy after its copy and checkout. The integration test had passed because the Testcontainers
database has no such extension, and the unit stubs answer a canned line.

- **Fixed.** The `public` count leaves out relations an extension owns (`pg_depend` `e`). The test
  now runs what the phase runs before the file, in the phase's order: `setup-auth.sql`, then the
  extension, in the shared database and in the copy's. Against the old question the new file failed
  28 of 36. Against the new one it passes 37 of 37, and taking only the extension clause out fails 28.
- **Three new answers**, for the roles the review found that still read as fit:
  - **Grants naming the role** (`pg_shdepend` `a`): a table, column, schema, function, default
    privilege or the database. This covers USAGE and EXECUTE on `pgbouncer_auth.user_lookup`, CREATE
    or USAGE on `public` by name, and `ALTER DEFAULT PRIVILEGES … TO ownpace_jobs`.
  - **CREATE on the database**, by name or through PUBLIC.
  - **CREATE on `public`**, by name or through PUBLIC.

  A sequence's USAGE is now counted with the `public` relations. Each case has its own test, 11 new
  in all; with the by-name count disabled 4 fail, and with the sequence clause out 1 fails.
- **`jobs-role.sql` has no REVOKE any more.** It would take back a PUBLIC grant on an existing
  schema before the question saw it, against the file's own "repairs nothing". A new schema grants
  PUBLIC nothing anyway. A case runs the file again after such a grant and expects the refusal; with
  the REVOKE put back it fails.
- **`rotate-db-passwords.sh --sync` no longer lets an unfit jobs role block the other two.** It names
  the jobs role and leaves it exactly as it is, still sets and proves the owner and `app_user`, then
  exits 1 (2 when the question could not be asked). `--sync` is how the operator puts the two back
  while the stack may be down; a changed jobs role is a separate fault. Making it refuse again, or
  exit 0, each fails its test.
- **Docs.** `docs/managed-bring-up.md` gains *The jobs role*: every refusal with its remedy, and
  the query that lists what names the role (run here against real grants). The refusal points there.
  `docs/operator-runbook.md`'s roles line names `ownpace_jobs` (and `ownpace_system`, which it had
  left out). The rls-guide row says what the question leaves out and counts.
- **Evidence.** On a `scripts/local-pg.sh` cluster (PostgreSQL 16.15), with the shared database put
  back afterwards (no `ownpace_jobs`, `pgbouncer_auth`, `pgboss` or extension left):
  - **The integration file:** `Tests 37 passed (37)`.
  - **Every unit file under `scripts/` and `deploy/`:** 310 files, 7,634 tests, 7,600 passed. The one
    failure is `every-release-is-a-starting-point`, because this checkout holds only 12 tags (it
    passed on CI's full checkout of this branch).
  - **`a-password-the-repository-knows` and `rotate-db-passwords`:** `Tests 170 passed (170)`, with 3
    new unfit lines in (f).
  - **Broken once each, then restored byte for byte:**
    - `jobs-role.sql`'s REVOKE put back: 2 failed.
    - The bash check of the by-name grants made a no-op: 1 failed.
    - `--sync` refusing on an unfit jobs role: 1 failed.
    - The skip exiting 0: 1 failed.
  - **Gates:** `pnpm typecheck` 0 and `pnpm lint` 0.

**2026-11-22, later still: the jobs' role and schema, made by the managed bring-up (T7, its first part).**
On branch `claude/ownpace-public-readiness-y7orc6-jobs-role`, from T5's branch. Nothing connects as
the role yet, and no service in `managed.yml` changed; no file in either migration chain and none of
the Trigger.dev, identity-provider and ClickHouse image lines moved, so live's deploy of alpha.16
from alpha.14 stays reversible by `deploy-live.sh`'s own rule.

- **Why the bring-up and not a migration, read from the scripts.** Alpha.14's `deploy-live.sh`
  takes the copy with its own `copy-before-update.sh`, then `git checkout --detach <tag>`, then runs
  that tag's `bootstrap-managed.sh --from data`. So the data phase of the release being deployed is
  the first code of it that runs, and every `--from data` passes `load_env` first. The role is made
  there, as `pgbouncer_auth` is (`setup-auth.sql`), between postgres and the pooler.
- **What was built.** `deploy/compose/jobs-role.sql`: `ownpace_jobs`
  (`LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS`, no password) when
  it does not exist, `CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION ownpace_jobs`, and
  `REVOKE ALL ON SCHEMA pgboss FROM PUBLIC`. It creates and never alters, so a role that was changed
  is refused, not repaired. `db-roles.sh` gains `db_roles_jobs_ensure`, `db_roles_jobs_fit`,
  `db_roles_jobs_set` and `db_roles_jobs_prove`. The data phase runs ensure, fit and set after
  `setup-auth.sql`, and prove after the pooler is up. `load_env` seeds a missing
  `JOBS_DB_PASSWORD`, before the file is sourced and before any Compose call, through
  `ensure-env-secrets.sh --only JOBS_DB_PASSWORD`, a new mode that fills in that key and nothing
  else (a whole run there would generate the database passwords `load_env` refuses as missing on a
  real address). Also: `managed.env.example`, `rotate-db-passwords.sh` (`--check` asks the role,
  `--sync` judges it and then sets it), `stand-up-live.sh` (generates it, in `URL_PASSWORDS`, and
  no volume keeps it), `docs/rls-guide.md` and `SECURITY.md`.
- **The question, field by field.** Superuser, create role, create database, replication,
  BYPASSRLS, login, inherit; roles it belongs to and roles that belong to it; whether it owns
  `pgboss`; objects it owns outside it but for TOAST (relations, functions, types, schemas and
  databases, and anything else through `pg_shdepend`); relations of `public` it holds any privilege
  on, a column's included, through itself or PUBLIC; and privileges on `pgboss`, or on a relation
  in it, granted to anyone but the role.
- **The copy and the rollback (the open question).** `scripts/a-jobs-role-that-owns-only-its-queue.integration.test.ts`
  makes a database of its own, with both chains, the file and pg-boss with one job queued. It dumps
  it with `copy-before-update.sh`'s flags and restores it over itself with the runbook's rollback
  flags (`pg_restore -d postgres --clean --if-exists --create`), both read from those files. The
  schema is still the role's, the job is in it, the question answers fit, and the runner starts on it
  as the role. The roles are cluster-wide and not in the dump, as the runbook says for the others: on
  a new server the roles' dump comes first (step 7's note).
- **Evidence.** On a throwaway cluster from `scripts/local-pg.sh` (PostgreSQL 16.15; CI's
  Testcontainers run on 18 is the one to trust for the version):
  - **The new integration file:** `Tests 26 passed (26)`, 2.1 s, with `pg_dump` and `pg_restore`
    this machine's (their major is the server's; on CI the harness image's, on the host network).
    Afterwards no `ownpace_jobs`, no `pgboss` and no copy database are left.
  - **The guards that read what changed** (the ten files touched or run by the phase): `Tests 1079
    passed (1079)`. Every unit file under `scripts/` and `deploy/`: 310 files, 7,631 tests. The first
    run failed 2: `a-demo-on-a-real-address`, whose checkout has no `ensure-env-secrets.sh` (its OTA
    `.env` now carries the key), and `lessons`, regenerated. Both pass now.
  - **Broken once each, then restored byte for byte** (sha256 the same):
    - `NOINHERIT` dropped from `jobs-role.sql`: 20 of 26 integration tests failed.
    - The fit question's `public` privilege clause made `false`: the PUBLIC column grant case failed.
    - `--no-owner` added to the runbook's restore: the restore test failed, the schema no longer
      the role's.
    - In `a-password-the-repository-knows` (f): no `jobs_role_proven` failed 2; the seed running the
      whole generator failed 1; the fit answer ignored failed 9.
    - In `rotate-db-passwords`: no `check_jobs` failed 2; `--sync` without the question failed 2.
    - `managed-env-contract`: load_env without the seed failed 1.
    - `bootstrap-managed`: `--only` going on past its key failed 2.
    - `a-first-bring-up-of-live`: the key judged by `postgres_data` failed 1.
    - `a-connection-the-docs-did-not-know-about`: the guide's row changed failed 1.
  - **Gates:** `pnpm typecheck` 0 and `pnpm lint` 0.
- **Next:** T6 and the rest of T7 (the worker service, `JOBS_DATABASE_URL`, the switch).

**2026-11-22: the privacy policy's *Server logs* row, decided by the owner.** Under Trigger.dev
each run had its own container, whose log went when the run ended; under the runner, runs are
processes in one long-lived worker container, whose log goes when the worker is replaced, at each
update of the service. So privacy §9's *"for a background task, when its run ends"* stops being
true once the runner runs the jobs. The owner, verbatim: *"Option A, but keep the policy on 1.0,
since no tester has yet accepted it."* Option A: the background tasks' logs go at each update of
the service, as the app's do. Both languages say so, still 1.0, edited in place and dated
2026-11-22, with the two privacy pins in `ACCEPTED_WORDS` moved
(`scripts/a-version-the-tester-accepted.unit.test.ts`). It merges together with T7's pull request,
which turns the runner on, so the published text never says more than the running service does.
§4.5 and the *Records of the background tasks* row rest on #2040, which merges before this one:
the worker writes every line a run writes to stdout or stderr to its own output, prefixed with the
queue and the run id; a child that dies is reported by a fixed sentence and a verdict, never by its
text; and a run that fails on its own stores only its error's `{ name, message }`, which the jobs'
wrapper makes a category and a reference. It merges only while no tester has accepted any version,
which the owner confirms on the day it merges: if one has by then, the words take 1.1 instead, in
both languages, `LEGAL_VERSIONS` and `ACCEPTED_WORDS`, with §13's notice. If it merges on a later
day, both *Last updated* lines and both pins move to that day, in the same pull request. The row
holds for the worker only with what T7 carries (its row below). `site/legal/README.md` records the
edit, as every earlier change of the policy's words did.

**2026-11-22, later: the owner's yes, and the runner as production code (T4, T5).**
The owner, after the spike: *"Put in the successful spike (replace triggerdev)."* Earlier the same
day they had approved the spike. [ADR-0054](../adr/0054-the-managed-editions-jobs-run-on-pg-boss.md)
records the decision: the managed edition's jobs move from self-hosted Trigger.dev to pg-boss on
our own Postgres, worked by a worker container, and ADR-0004's self-host half stands. It is
accepted and *Pending*: in force at T7, and until then Trigger.dev runs every job. ADR-0004 is
amended in place, as ADR-0051 prescribes: its status, its first operative rule and a new
amendment log.

On branch `claude/ownpace-public-readiness-y7orc6-pgboss-runner`, from `main` at `0683eb04`
(alpha.15's fold), with the spike's changes brought in squashed. The spike's own commits fail
`commit-convention`, the one job that failed on draft PR #2034, with `ci-complete`, which waits
on it (CI run 45025459438, where `integration-tests` passed the runner's 10 tests on both
architectures against Postgres 18.7). Nothing imports the runner at run time, and its API is §2's.

- **Names.** The test is `job-runner.integration.test.ts`. Its fixtures are in `__testing__/`, the
  repository's place for modules only tests load: `copy-pass.ts`, `worker-to-kill.ts` and
  `forked-passes.ts`. Its role is `ownpace_jobs_test`. No title or comment says "spike".
- **The pin guard §5 asked for**, `scripts/a-job-schema-the-runner-was-not-proved-on.unit.test.ts`:
  - pg-boss exact in every manifest that names it, and one version in the lockfile;
  - the installed package the pinned one;
  - the runner's `PG_BOSS_SCHEMA_VERSION`, 46, equal to pg-boss 12.38.2's own `pgboss.schema` in
    its `package.json`. That is the version pg-boss installs and migrates to, and the one
    `PgBoss#schemaVersion()` reads back.
  - Mutated: a caret range failed 3 of its 6 tests, and the constant at 47 failed 1.
- **The run-time half.** pg-boss runs on a schema that a later release migrated further, without
  a word. So `start()` now refuses any version but 46, and stops pg-boss before it throws. A test
  of it joins the integration file, which now has 11.
- **The appliance.** `no-managed-leakage` forbids `pg-boss` and `@openmig/scheduler/pg-boss`.
  Mutated: the appliance's entry importing the subpath failed it, with both reasons named.
- **The evidence**, on a throwaway cluster from `scripts/local-pg.sh` (PostgreSQL 16.15 here; CI's
  Testcontainers run is the one to trust for 18):
  - **Run A, directly:** `Tests 11 passed (11)`, 73.5 s. Point 2 was killed at item 11 of 40 and
    settled 18.4 s after the kill.
  - **Run B, through PgBouncer 1.22.0 with `pool_mode = transaction`:** `Tests 11 passed (11)`,
    73.2 s; point 2 settled 18.9 s after the kill. PgBouncer's `SHOW STATS` counted 2,289
    transactions to the test database, on the pools of both roles.
  - **Gates:** `tsc --noEmit` 0, and ESLint 0 on the 11 changed TypeScript files. The scheduler's
    3 unit files and the 72 guards that read what this changes: 74 of 75 files passed, 3,001
    tests, 23 skipped. The one failure is `ui-build-output`, which builds `apps/web` through pnpm,
    and this session may not run pnpm. Every guard under `scripts/`, with those: 314 of 316 files,
    the other failure being `a-measurement-that-could-not-reach-the-deployments-client`, which
    runs `pnpm exec tsx`. The six docs checks pass, and so does `commit-convention`.
- **CHANGELOG:** one line under *Unreleased*, *Added*. The API's image installs
  `@openmig/scheduler`'s dependencies, so it now carries pg-boss; the appliance's bundle does not.
- **Next:** T6. T6 to T9 are not started.

**2026-11-22: the spike, the nine points run, and a stop for the owner's decision.**
On branch `spike/pg-boss-orchestrator`, from `main` at `9c63582`. Nothing outside
`packages/scheduler`, this plan and the workplan index changed. Trigger.dev is still the only
orchestrator the editions run: the runner is reachable only through the new
`@openmig/scheduler/pg-boss` subpath, and nothing imports it. So the branch has no runtime switch
to set, because it has nothing at runtime to switch. `deploy/compose`, the images, the release
scripts and every Trigger.dev code path are untouched. No CHANGELOG line, by the coordinator's
instruction (alpha.15's fold is in flight).

**The evidence.** `packages/scheduler/src/pg-boss/pg-boss-spike.integration.test.ts`, 10 tests,
run twice on a throwaway cluster from `scripts/local-pg.sh` (PostgreSQL 16 here; production runs 18,
so CI's Testcontainers run is the one to trust for the version):

- **Run A, directly against Postgres:** `Tests 10 passed (10)`, 73.0 s.
- **Run B, through PgBouncer 1.22 with `pool_mode = transaction`:** `Tests 10 passed (10)`, 71.6 s.
  PgBouncer's own `SHOW STATS` counted the suite's transactions through it to the test database
  (4,361 across two runs).
- Both are runs of the committed code. Point 2 settled 18.6 s after the kill in each.
- **The per-run process:** `run-in-child.unit.test.ts`, 4 passed.
- **The repository gates on the branch:**
  - `pnpm typecheck` 0 and `pnpm lint` 0.
  - `pnpm test`: 1367 of 1368 files and 22,282 tests passed, 40 skipped. The 1 failure is
    `scripts/every-release-is-a-starting-point.unit.test.ts` ("lists no release that is not
    tagged"). This checkout carries 4 tags, so alpha.1 onward read as untagged. The branch
    touches neither tags nor `CHANGELOG.md`, and CI's full checkout is the one to read it.
- **Three guards the first unit run caught, now fixed:**
  - `an-image-that-shipped-what-it-never-runs`: no `import()` of a computed name, so the run's
    module is now the forked entry (`serveRuns`).
  - `a-subpath-the-alias-swallowed`: the new subpath is pinned in `tsconfig.base.json` and
    `vitest.aliases.ts`.

| Task | Owner | Status | Notes |
|---|---|---|---|
| T0 The runner | builder | ✅ **Done 2026-11-22** | `job-runner.ts`, and `run-in-child.ts` with `serveRuns`, the forked run's entry; §2. |
| T1 The nine points | builder | ✅ **Done 2026-11-22**, 8 passed, 1 passed in part | §3: point 8's CPU half is the worker container's, not the runner's. |
| T2 Through PgBouncer and a plain role | builder | ✅ **Done 2026-11-22** | Run B above; point 7. |
| T3 Gates | builder | ✅ **Done 2026-11-22** | Typecheck and lint 0; unit 22,282 passed, 1 failed for missing tags in this checkout (Status entry). CI not dispatched, by instruction. |
| T4 The owner's decision | owner | ✅ **Decided 2026-11-22: yes** | The owner, after the spike: *"Put in the successful spike (replace triggerdev)."* They had approved the spike earlier that day. ADR-0054 records it; §5 lists what it starts. |
| T5 This runner, merged | builder | ✅ **Merged 2026-11-22**, as #2038 (`98e9bc34`) | The spike as production code, imported by nothing at run time; ADR-0054; the pin guard and the schema refusal (the Status entry of 2026-11-22, later). |
| T5a The runner's production gaps | builder | ✅ **Merged 2026-11-22**, as #2040 (`c9654774`) | E2–E8 from the coordinator's plan: `PgBossProducer`, status and cancel by id, the child's lines forwarded and never stored, the worker's own time limit and kill on a lost claim, "not retried" by name, a bounded `recentFailures` (the Status entry "later still"). Done when its pull request merges. |
| T6 The jobs on the runner, behind a switch | builder | ✅ **Merged 2026-11-22**: its first step, the job catalog and the jobs made runner-neutral, merged as #2043 on 2026-11-22 at about 16:54 UTC (`2f86401c`); the worker (#2048), the API's doors (#2045) and the operator's commands (#2044) merged in the switch's squash, #2050 on 2026-11-22 at about 20:51 UTC (`281d0a95`). Before (the record): the worker built on `claude/ownpace-pgboss-worker-process`; the API's doors, cancels and readiness on the switch built on `claude/ownpace-pgboss-api-doors`; the operator's commands built on `claude/ownpace-pgboss-operator-jobs` | §5: the tasks under `apps/worker/src/jobs` and the API's enqueue paths (`enqueue-unless-held.ts`, `job-resolution.ts`) on the runner, one at a time, from `managed-sync-tick` and `run-delta-sync`; `orchestrator_ref` the job id. The switch is off, so Trigger.dev stays the path that runs. The first step (the Status entry of 2026-11-22, later still) changes nothing that runs: the catalog of the seventeen queues, each job's run behind a run context with the Trigger.dev calls moved into it, and the Trigger.dev half of the tick's interlock across runners. The API's step (the Status entry "the API's doors on the switch") reads `OWNPACE_JOB_RUNNER` in `apps/api/src/job-runner.ts`: on `pg-boss` every door enqueues through one producer on `JOBS_DATABASE_URL`, a close cancels by the pg-boss id, and readiness reads the shared beat; on `trigger`, unset or empty, nothing changes and no pg-boss module loads. Its second step, the worker (the Status entry "the worker on pg-boss, inert until started"), built on `claude/ownpace-pgboss-worker-process`: `apps/worker/src/runner/`, the seventeen jobs worked one process per run, the pg-boss half of the run context and of the tick's interlock; nothing starts it yet. The operator's commands, `operator.sh jobs` (overview, failures, show, cancel, run, refused while the hold is open unless `--despite-hold`), built on `claude/ownpace-pgboss-operator-jobs` (the Status entry of 2026-11-22, later still, T6's operator commands). |
| T7 The worker service, and the switch on | builder, owner | ✅ **Merged 2026-11-22**: the role and schema (#2041); the worker's image and service, the bring-up and the deploy, the smoke and the gate, and the switch on, merged as #2050 on 2026-11-22 at about 20:51 UTC (`281d0a95`). Before (the record): built on their branches and on `claude/ownpace-pgboss-flip`; done when that pull request merges and E2E (managed) passes in both modes | A worker service in `managed.yml`, its CPUs and memory from `MAX_PASSES_IN_FLIGHT` by the owner's rule, and the jobs' schema and role made by the bring-up; the switch on; the deploy and the managed E2E moved to it. The image (`apps/worker/Dockerfile`, on the API's two images) and the service in profile `jobs`, with the api's `JOBS_DATABASE_URL` and `OWNPACE_JOB_RUNNER`, are built (the Status entry of 2026-11-22, the worker's image). ADR-0054 comes into force here (its *Pending*), and ADR-0004's first rule then names pg-boss. The gate's part (the Status entry of 2026-11-22, the smoke and the gate): `smoke-managed.sh` and `e2e-managed.yml` read `OWNPACE_JOB_RUNNER` as the bring-up does; on `pg-boss` each Trigger.dev section is skipped with one line, and the jobs in `pgboss.job`, the worker, its log and `ownpace_jobs` are checked in their place; a dispatch's `job_runner` input sets one run's mode without persisting it. Trigger mode unchanged. The worker's memory limit stays `(MAX_PASSES_IN_FLIGHT + 1) x 512 MB + 2,816 MB` for alpha.16 (the owner, 2026-11-22 at about 18:55 UTC: *"Ok, makes sense, go ahead."*). |
| T8 Trigger.dev's services stopped | builder, owner | ⛔ **Superseded 2026-11-23 by T9** (#2083), which removed the plane this task stopped. Merged with the switch as #2050 on 2026-11-22 at about 20:51 UTC (`281d0a95`) | In pg-boss mode the bring-up stops the plane in order, in profile `trigger`, its volumes kept as the way back (`OWNPACE_JOB_RUNNER=trigger`). Stopped on a stack when it is deployed at alpha.16. The owner, 2026-11-22 16:32 UTC: *"Ok, keep 16 and 17 seperate"*: alpha.16 keeps the plane installed and stopped. |
| T9 Trigger.dev removed | builder, owner | ✅ **Merged** as #2083 on 2026-11-23 at about 16:25 UTC (`a10b2c24`), for alpha.18, from `claude/ownpace-public-readiness-y7orc6-0167-t9`; its alpha.17 part merged before (#2060). ⏳ **Owner, on live:** `deploy/compose/remove-trigger-plane.sh --yes`, once, when alpha.18 is proven there | **The owner's word, 2026-11-23:** *"i will remove trigger.dev, but the machine runs OTA and managed, so both have to be move out of triggerdev."* Removed: Trigger.dev's code, packages, images, compose services, scripts, pins, watches and gate steps (the Status entry of 2026-11-23). What a stack kept of it goes by name only: its containers in the bring-up's `plane` phase, its volumes by `remove-trigger-plane.sh --yes` (the gate on the OTA stack, every run; the owner on live, once alpha.18 is proven). Done when its pull request merges, E2E (managed) passes, and live runs alpha.18 with the volumes removed. Before (the record): The owner, 2026-11-22 16:32 UTC: *"Ok, keep 16 and 17 seperate"*: not in alpha.16; its pull requests start once the switch's has merged. The owner, 2026-11-22 at about 18:55 UTC, on the worker's memory: *"Ok, makes sense, go ahead."*: alpha.17 also adds a worker-wide limit of `MAX_PASSES_IN_FLIGHT` + 2 runs at once, as Trigger.dev admits today, then lowers the worker's memory limit from what the runs measured. **That part is built** (the Status entry of 2026-11-22, the worker's limit): at most `MAX_PASSES_IN_FLIGHT` + 2 runs at once, a run past it waiting in its queue; the memory rule `(MAX_PASSES_IN_FLIGHT + 2) x 512 MB + 256 MB`, 2,816 MB at 3 and 4,352 MB at 6; done when its pull request merges and E2E (managed) passes. |
| T10 `check-env-agreement.sh` in the deploy again | operator, builder | 📋 **Decided 2026-12-06**: read-only in alpha.31's deploy; wired in for alpha.32 if it passes | The follow-up T9 left (Status, 2026-11-23, *Found on the way*): nothing calls `deploy/compose/check-env-agreement.sh` since `set-task-env.sh` went. The owner, 2026-12-06: *"8 yes"* (Status). |

## 1. Why, and what was asked

The research of 2026-11-22 (not in the repository; an artifact the owner holds) compared
replacements for self-hosted Trigger.dev, which brings about ten services, Docker-socket access for
its supervisor, a steady stream of advisories and one-way migrations at every version move. It
recommended spiking pg-boss first: MIT, no new service, the ledger's Postgres. The owner approved
the spike the same day. This plan was that spike; since the owner's decision (T4) it also holds
the steps that replace Trigger.dev (T5 to T9).

What the managed edition actually takes from Trigger.dev, read from the code on `9c63582`:

- 9 cron schedules, one every minute (`managed-sync-tick`);
- 8 on-demand `schemaTask`s;
- one pass per mapping (`queue({ concurrencyLimit: 1 })` plus `concurrencyKey: mappingId`, on
  `run-delta-sync` and `run-discovery`);
- discovery's join window (`idempotencyKey` plus `idempotencyKeyTTL`, `job-resolution.ts`);
- whole-task retries, 3 attempts with exponential backoff, and `AbortTaskRunError` to stop them;
- a one-hour `maxDuration`, and `machine: 'small-1x'`;
- one `triggerAndWait`, in `run-cutover.ts`;
- `runs.retrieve` and `runs.cancel`, in `managed-purge-closed.ts`;
- tags on runs.

No checkpoints, no `wait.*`.

## 2. What was built

`packages/scheduler/src/pg-boss/`, behind its own subpath so neither edition loads pg-boss:

- **`job-runner.ts`, `PgBossJobRunner`.** Queues declared at start, each with its retry policy,
  time limit and heartbeat. It offers:
  - `enqueue` with `serializeBy` (the per-key limit), `idempotency` (key plus TTL) and `tags`;
  - `enqueueAndWait`;
  - `work`, with `RunNotRetried` settled as pg-boss's `deadletter`;
  - `status`, `cancel`, `schedule` and `unschedule`;
  - `overview` and `recentFailures`.

  The join window is ours, not pg-boss's. Its `singletonSeconds` is a clock-aligned slot that
  shares `singletonKey` with the per-key limit, so the runner looks for an earlier run with the
  same key inside a transaction holding `pg_advisory_xact_lock`.
- **`run-in-child.ts`.** One forked Node process per run, with V8's heap capped. A cancel kills it
  with SIGKILL. The run's module is the process's entry and ends in `serveRuns({...})`, so nothing
  imports a computed name.
- **`__testing__/`** (`spike-fixtures/` in the spike). A create-if-absent copy pass
  (`copy-pass.ts`), a worker process that is killed (`worker-to-kill.ts`), and the passes a forked
  process runs, the runaway among them (`forked-passes.ts`), all for the tests.
- **Dependencies.** `pg-boss@12.38.2`, MIT, published 2026-11-10, inside the three-day floor's
  limit with nothing to exclude. Its dependencies are `pg`, `cron-parser`, `rrule-temporal` and
  `serialize-error`. `pg` is now a direct dependency of `@openmig/scheduler` too, from the catalog.

## 3. The nine points

The tests use a role made for them: `NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`, owning only
a fresh schema. The schema is created for it, because the role may not create one.

| # | Point | Result | Evidence (test in `job-runner.integration.test.ts`) |
|---|---|---|---|
| 1 | A tick racing a manual start yields one running pass per mapping | ✅ passed | `point 1`: 6 enqueues for one mapping and 2 for another, at once, on two workers of 4 slots each. All 8 completed. At most 1 active per mapping, 2 side by side across mappings, and each run of the first mapping started after the one before it ended. |
| 2 | A pass killed with SIGKILL is picked up again, and converges | ✅ passed | `point 2`: the worker process was killed at item 11 of 40. The run settled 18.1 s later (run B), on attempt 2 in another process, with exactly 40 rows, attempts `[1, 2]`, and the second attempt copying 29. |
| 3 | A cancel reaches the running pass within one heartbeat | ✅ passed | `point 3`: the handler's `signal` aborted under 10 s after `cancel()`, and the run reads `cancelled`. |
| 4 | Discovery's join window keeps its semantics | ✅ passed | `point 4`: 10 concurrent asks with one key gave 1 run and 9 joins. A reload after it finished, inside the window, joined it. Past the window, measured from that run's creation, a new run started. A different key on the same mapping was a new run that never overlapped the first. |
| 5 | Cutover waits for its final sync without an await primitive | ✅ passed | `point 5`: `enqueueAndWait` polls the child's row. The child waited behind the pass already running on its mapping and carried the cutover's tags. A `RunNotRetried` came back verbatim after 1 attempt of the 3 allowed, and a failure that cleared on its third attempt came back `ok`. |
| 6 | The every-minute tick never overlaps itself | ✅ passed | `point 6`: a `stately` queue. 6 ticks offered in a burst were let in at most 2 (one running, one waiting). The `* * * * *` schedule fired, and at most 1 tick ever ran at a time. |
| 7 | Through PgBouncer in transaction mode, as a non-superuser role, RLS intact | ✅ passed | Run B. `point 7a`: the role is not a superuser and may not create a schema. It owns nothing outside its schema (and `pg_toast`), can read no `public` table, and added no extension. `7b`: every `public` table's `relrowsecurity` and `relforcerowsecurity` are as they were before the run. |
| 8 | Per-worker limits stop a runaway pass the way `small-1x` does | 🟡 passed in part | Memory: `point 8` and `run-in-child.unit.test.ts`. A pass that runs away dies alone at its heap cap, and the same worker then completes the next run. In the spike V8's `FATAL ERROR … heap limit` was in the run's error and the run was failed after its attempts; since T5a (#2040) V8's words go to the worker's output only, and the run fails once as `RunOutOfMemory`, not retried, as on Trigger.dev. CPU: no process can cap its own CPU. That stays the worker container's `cpus:` or Kubernetes `resources.limits`, the same cgroup mechanism Trigger.dev's runner containers use. On this machine a cgroup with a quota of 50000/100000 throttled a busy child in 31 of 33 periods, which shows the mechanism, not this code. |
| 9 | An operator can see queued, running and failed work | ✅ passed | `point 9`: `overview()` showed 1 active, 1 queued and 1 failed, with the active key. `recentFailures()` gave the failed run's error verbatim, with its attempt and tags. There is no dashboard; pg-boss's own (`@pg-boss/dashboard`, MIT) was not tried. |

## 4. What the spike found that the research did not say

1. **The heartbeat sweep defaults to a minute.** A run whose worker died is failed and retried by
   pg-boss's supervise pass, `superviseIntervalSeconds`, default 60. On the first run of point 2
   that put the pickup at 59 s. The runner now sets 15 by default; the tests use 1.
2. **One run per key is not first in, first out.** A `singleton` queue limits a key to one active
   run, but which waiting run goes next is not promised. In point 4 the edited count ran before the
   original. Trigger.dev's queues keep order. Nothing here needs the order, since every pass is an
   idempotent delta, but if something ever did, `key_strict_fifo` is pg-boss's answer: it
   holds a failed job's key until it is dealt with, which is a different contract.
3. **The join window is ours to keep.** pg-boss has no idempotency key with a TTL measured from the
   first run. The runner's is about forty lines and one advisory lock.
4. **No await, and no tags field.** Cutover polls the child's row (1 s by default). Tags ride in the
   job's data.
5. **Unhandled `error` events.** pg-boss reports trouble as an `error` event. The runner logs it
   verbatim rather than let it kill the process or swallow it (hard rule 9).

## 5. For the owner: what a decision would start

**Decided 2026-11-22: yes** (T4). [ADR-0054](../adr/0054-the-managed-editions-jobs-run-on-pg-boss.md)
records it, and the steps are T5 to T9, one pull request each. What follows is the section as it
was written before the decision.

Nothing below is done, and none of it starts without the owner's word.

- **If yes:**
  - an ADR superseding ADR-0004's managed half;
  - the tasks under `apps/worker/src/jobs` moved behind the runner, one at a time, starting with
    `managed-sync-tick` and `run-delta-sync`;
  - `enqueue-unless-held.ts` and `job-resolution.ts` changed to it;
  - `orchestrator_ref` becoming the job id;
  - a worker service in `managed.yml` with `cpus: 0.5` and a memory limit;
  - then, last, the Trigger.dev services, scripts and pins removed.
- **If not yet:** the branch can stay a draft, or be closed; it changes nothing that runs.
- **What it would not settle:** pg-boss has one main maintainer, so if it were taken, a guard
  should pin the version and watch its schema version (`schemaVersion()`), as the other pins are
  watched. Built in T5: `scripts/a-job-schema-the-runner-was-not-proved-on.unit.test.ts`, and
  `start()`'s refusal of any other schema version.
