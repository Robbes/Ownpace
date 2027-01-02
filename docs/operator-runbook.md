# Operator Runbook — Managed Edition

Operational procedures for whoever runs the **managed** control plane (the multi-tenant service),
as distinct from a self-host owner running the single-tenant appliance (see
[`selfhost-quickstart.md`](./selfhost-quickstart.md)). Stack definition:
[`deploy/compose/managed.yml`](../deploy/compose/managed.yml).

> **Scope.** The managed half describes the real bring-up, verified live: the full compose
> stack, the scripted bring-up, and `smoke-managed.sh` as the acceptance test. The eighteen
> background jobs (sync, verify, apply, discovery, the `managed-sync-tick` schedule that starts
> the syncs, and the rest) run on pg-boss, in the `worker` service, on the ledger's own Postgres
> (ADR-0054, workplan 0167). alpha.18 removed the self-hosted Trigger.dev plane that alpha.16 and
> alpha.17 kept as the way back (workplan 0167 T9); `OWNPACE_JOB_RUNNER=trigger` in an old `.env`
> is refused, in one sentence that says so. The ledger-semantics
> sections further down ("Items that would not migrate" onward) apply to BOTH editions and
> illustrate with the appliance's local URLs — see the scope banner there.

## What the operator can and cannot see

This is a core promise of the architecture (SAD §17, §17.1), not just a policy:

- **Can see:** job **status** and **metadata** — run state, counts, byte totals, errors, sync
  freshness, tenant/mapping ids, addresses and folder names. Note that even metadata (addresses,
  folder names) is **personal data** under GDPR (§17 metadata nuance); handle it accordingly.
- **Cannot see:** **message/file content.** The engines move data directly source → target;
  content never flows through the orchestrator or the control-plane DB. Never add a code path that
  routes content through job payloads or logs (SAD §12, §17; job payloads carry **ids
  only**).
- **Roles** (§4/§17): tenant **admin** (controller), **operator** (processor — status/ops, no
  content), **support** (read-only status/logs, no content). The operator role must never gain a
  content path.

## Prerequisites

- The right checkout. Every command here acts on the stack whose checkout you run it
  from: on the reference machine, `~/ownpace-managed` for the OTA stack, and
  `~/ownpace-live` for testers' tenants.
  The `docker compose -f deploy/compose/managed.yml …` commands, the `psql` recipes and
  the scripts all take the stack from that checkout's `deploy/compose/.env`. Run from the
  other checkout, a query answers for the other stack's tenants, and a change such as
  revoking a link finds nothing to change there. See
  [Which stack a command reaches](./managed-bring-up.md#which-stack-a-command-reaches).
- Docker + Docker Compose v2 on the host.
- `pnpm install` run in the repo (the seed and the smoke scripts use workspace
  `node_modules`).
- A filled-in env file, with every required secret present. The compose file has **no
  defaults for secrets** — a missing value fails the `up`, loudly:
  ```
  cd deploy/compose
  cp managed.env.example .env
  # edit .env — set NEXTCLOUD_ADMIN_PASSWORD, ports…
  ./ensure-env-secrets.sh   # generates every still-blank required secret, the two database
                            # passwords among them while their volume is new (idempotent —
                            # it never touches a value you set that this repository does not publish)
  ```
  Compose auto-loads `.env` from the compose file's directory. To keep it elsewhere, pass
  `--env-file <path>`. The API also refuses to **boot** in production with a
  known-placeholder `JWT_SECRET` — with the tenant-membership gate, that secret is the
  tenancy boundary.

### The database roles (why there are three DB URLs)

Migration `0001_baseline` creates a **non-owner `app_user`** role, and managed migration `0033`
the **system role, `ownpace_system`**. RLS is enforced through the first:

- `DATABASE_URL` → the DB **owner** (`POSTGRES_USER`). In the postgres image the bootstrap user is a
  **superuser**, which **bypasses RLS even under FORCE**. Not the API's request path: no route
  opens a pool on it. The API also holds the owner, as `DIRECT_DATABASE_URL`, for its migrations and its
  audit key's one connection, which requests do reach: the audit lines and the operator's audit
  download read the pseudonym key through it, and no tenant's rows. It is held
  by the scripts that act at the machine: `bootstrap-managed.sh` (migrations, and setting the
  system role's password), `seed-managed.sh` (the demo tenants) and `operator.sh` (appointments,
  memberships, `check`/`clean`). **No job holds it**: `managed.yml` hands the worker no URL
  composed from it. `docs/rls-guide.md` §2 carries the full table, and a guard fails if a script
  composes an owner URL without appearing in it.
- `APP_DATABASE_URL` → the **`app_user`** role. The API connects through this for tenant data, so
  row-level security is in force on its request path. If you ever point the
  app at the owner URL, tenant isolation silently disappears — don't.
- `SYSTEM_DATABASE_URL` → the **system role, `ownpace_system`**, for the jobs that span
  organisations and nothing else. It is **not a superuser**, may create no role or database, does
  not replicate, belongs to no role **and has no role belonging to it** (a role that belonged to
  it, `app_user` say, could `SET ROLE ownpace_system` and read every organisation's rows); it has
  **`BYPASSRLS`**, which their questions across organisations need (with no organisation set, a
  role row security binds reads no row), and the grants their statements need and no others
  (managed migration 0033 lists them, and 0035 the one for `person_link`, a table made after it).
  **Never grant anything in this database to PUBLIC**: with `BYPASSRLS`, a grant to PUBLIC is a
  grant to this role, past row security, and the integration guard counts it. Managed migration
  0033 creates it with no password; `ensure-env-secrets.sh` generates
  `SYSTEM_DB_PASSWORD` into `.env`, and the bring-up (`bootstrap-managed.sh`, its `app` phase, before the worker starts)
  asks Postgres that the role is still what the migration made it, **refuses to go on** if it is
  a superuser, may create roles or databases, replicates, belongs to a role, has a role belonging
  to it, or lacks `BYPASSRLS` or `LOGIN`, then sets the password on it, clears every setting left
  on it (a role may change its own settings and its own password, and every run holds its URL),
  and proves it opens over the network and through the pooler, on every run.
- **The jobs: the eight per-tenant ones connect as `app_user`, three
  scheduled jobs read each organisation as `app_user`, and the three that span organisations whole
  connect as the system role.** `managed.yml` hands the worker two URLs, `SYSTEM_DATABASE_URL` and
  `APP_DATABASE_URL`, beside `SECRET_ENCRYPTION_KEY` and the optional values, and every run
  receives both. The per-tenant tasks (a pass, a discovery, a
  verification, a confirmation, an apply, a cutover's preparation, a rollback) take their pools
  from `openTaskPools` (`apps/worker/src/jobs/task-pools.ts`): tenant data on `APP_DATABASE_URL`,
  under row security, and one connection on `SYSTEM_DATABASE_URL` for the audit export's key
  (`deployment_key`, which `app_user` may not read). A job's run without either refuses to start,
  naming it; it never falls back to the owner. The digest, the drift detector and group discovery
  are split: each run asks the system role once which organisations are active (ids
  only, one connection, closed before it answers; `activeOrganisations`), and reads and writes each
  of them on the same tenant pool, in that organisation's scope. Without `APP_DATABASE_URL` they
  refuse to start too, and on a connection that cannot see every organisation the list refuses
  rather than come back empty. The other three scheduled jobs (the sync tick, retention, the purge
  of closed organisations) connect with `SYSTEM_DATABASE_URL`, and there each query's own tenant
  filter is still what keeps one organisation's rows from another: the system role reads past the
  policies on the tables it is granted. No run holds a superuser's credential: none can run a
  program on the database server, read its files, change a role or alter the schema.
  The API's request path, the per-tenant tasks and the three split jobs share `app_user`'s
  server connections at PgBouncer, and the jobs across organisations the system
  role's (`pgbouncer.ini`, beside `default_pool_size`, says what that holds). `docs/rls-guide.md`,
  "Where row security holds today", lists every connection and whether the policies bind it.

**The two passwords are `.env`'s, on every run.** A role keeps the password it
was made with, so the bring-up's `data` phase tells both: before anything migrates it creates
`app_user` from `APP_DB_PASSWORD` when it does not exist (`0001_baseline` then leaves it alone, and
makes it with its published `app_password` only when it is absent), sets its password when it does,
and sets the owner's, then asks both over the stack's network and through PgBouncer. On a stack
whose volume is new, `ensure-env-secrets.sh` generates `POSTGRES_PASSWORD` and
`APP_DB_PASSWORD`. On a real address (`WEB_URL` https, not localhost) every phase from `data` on
refuses either that is empty or a value this repository publishes, naming the key and never
the value. To change them on a stack that has its volumes,
`./deploy/compose/rotate-db-passwords.sh --rotate` makes new ones and changes `.env` and the roles
together, and `--sync` sets the roles to `.env`'s values (`docs/managed-bring-up.md`, "Changing the
database passwords"). `--with-trigger-stores`, which also took Trigger.dev's database until
alpha.18, is refused.

## Start / stop

Bring up the WHOLE stack with the bring-up. The job worker, `worker`, is an ordinary service of
the stack: the app phase starts it after the api and
waits for its healthcheck, which asks its own `GET http://127.0.0.1:3002/health` inside the
container. It connects as `ownpace_jobs` through PgBouncer (`JOBS_DATABASE_URL`), to pg-boss's
schema `pgboss` in the ledger's database. A stack without it accepts every enqueue and runs none
of them. On a stack that ran alpha.17 or earlier, the bring-up's `plane` phase removes what is
left of Trigger.dev's eleven containers, by their labels, and never a volume; the volumes go by
name, once, with `remove-trigger-plane.sh` (`docs/managed-bring-up.md`, "Trigger.dev's plane,
removed").

```bash
cd deploy/compose

# First bring-up on a new machine: ./bootstrap-managed.sh (docs/managed-bring-up.md).
# A bare `up` cannot stand in for it: pgbouncer stays unhealthy until setup-auth.sql
# has created its lookup role, the identity provider is never provisioned, and
# the demo Nextcloud starts too.
# Bring an existing stack up again — this rebuilds api/web/worker and re-runs
# setup-zitadel.sh (idempotent):
./bootstrap-managed.sh --only app

# Migrations: the API runs them itself at boot (packages/ledger migration runner,
# under an advisory lock, idempotent). There is deliberately NO initdb mount of the
# migration files — initdb applies them without schema_migrations bookkeeping and
# the squashed baseline is not idempotent, so the API's own migrator would then
# re-apply it and crash (the comment in managed.yml records this).

# Status / logs (status only — no content is ever logged):
docker compose -f managed.yml ps
docker compose -f managed.yml logs -f api
docker compose -f managed.yml logs -f worker    # the jobs' lines

# Stop (keep data):
docker compose -f managed.yml stop
# Tear down (KEEP volumes):
docker compose -f managed.yml down
# Tear down and DELETE all data (destructive):
docker compose -f managed.yml down -v
```

These commands reach every service `managed.yml` names, the worker among them. What is left of
Trigger.dev's plane on a stack that ran alpha.17 or earlier is not named there any more: neither
`down` nor `down -v` reaches it. The bring-up's `plane` phase removes its containers and
`remove-trigger-plane.sh --yes` its volumes and networks (`docs/managed-bring-up.md`,
"Trigger.dev's plane, removed").

**Env changes need a recreate, not a restart.** `docker compose up -d` recreates only
services whose configuration changed *as compose sees it*; a container that shows
`Running 0.0s` in the `up` output kept its old environment. After editing `.env` for a
running service, force it: `docker compose -f managed.yml up -d --force-recreate <service>`.

### Whose address a log line names, and how long it stays

Behind NetBird, every request reaches the machine from NetBird's own address on
the mesh: its reverse proxy ends TLS and connects through the tunnel. The
visitor's address travels in `X-Forwarded-For`, which NetBird sets to the
address the visitor connected from (privacy §4.5: *"your IP address, which
NetBird passes on to us"*). So:

| Log | Where the visitor's address is |
|---|---|
| `api` (`docker compose … logs api`) | First, when `TRUST_PROXY` counts the proxies in front of it: 2 on live, NetBird's and the web container's nginx (3 if NetBird's cluster adds one). Empty, the first field is the web container for everybody; more than the proxies there, whatever the caller wrote. |
| `web`, the app's nginx | Last, in quotes (`ownpace_combined` in `apps/web/nginx.conf.template`). The first field is NetBird's. |
| `www`, the website's nginx | Last, in quotes (`ownpace_site` in `deploy/compose/www-nginx.conf`). The first field is NetBird's. |

The check in
[managed-bring-up.md](managed-bring-up.md#after-the-script-the-owners-steps),
step 6, reads one line of each on live. These lines are personal data: never
paste one anywhere public. The managed gate filters the container logs it prints
into its public job log through `own-addresses.sh`, which replaces an nginx
line's last field with `<client-ip>` as it replaces mesh addresses with
`<mesh-ip>`.

**How long they stay.** Every container writes with Docker's default log driver,
`json-file`, which keeps its output until the container is removed: at each
deploy for the app and the site, and when its image or settings change for the
sign-in service. The jobs write only to the job worker's
(`worker`) output: a job's run is a child process of the worker, so its lines
are the worker's container output and go with the worker's container. That
goes at each deploy as the app does: its image carries the commit it was built
from (`GIT_SHA`), as the API's does, and the bring-up recreates the worker
whenever it replaced the api's container, so each update of the service
replaces it. That is privacy §9's *"until
the part of the service that wrote them is replaced"*. The stack's own services
(`managed.yml`, the app and the sign-in service among them) also rotate it by
size, five files of 20 MB: one that writes a lot keeps only about its last
100 MB, so its oldest lines go sooner, never later. The site's (`www.yml`) keeps
all of it, with no limit of age or size, because the visit count reads the
whole log; that holds while the daemon stays at `json-file`. `local` on the
daemon would keep to §9 as well, but it rotates by size, the site's log
included, so the visit count would then cover only the last 100 MB or so.
`docker info --format '{{.LoggingDriver}}'` prints `json-file` (or `local`) on a
machine that keeps to it, and `stand-up-live.sh` refuses any other answer; the
journal would keep every line past its container (managed-bring-up.md, *Before
you start*, says how to undo that).

**Counting visits to the website** from the `www` log (privacy §4.5):
`./deploy/compose/site-visits.sh`, from
`~/ownpace-live`, once a day as the duty `visits` and by hand before a deploy. It
hands GoAccess only the requests that came through the public name, each address
replaced by a number that lasts as long as the run, with no query string, no path
of a request that found no page (`/(not shown)`), the Referer cut to its site and
the browser string to its versions, and keeps GoAccess's HTML report of totals,
one per container of the site, in `~/.persistent/ownpace-live/site-visits/`: no
address, no database of GoAccess's own, and no copy of the log at all, since the
log streams through the filter into GoAccess. Beside the reports it keeps `totals.tsv`, the
same visits as totals per day and per ISO week, and draws `trends.html` from it at
every run: open that page for the trend across releases (workplan 0183). Then it
writes each day's visits, page views and pages not found into live's database
(`site_visit_day`, managed migration 0073), totals only, for the *Numbers* card
on the support page; a database it cannot write fails the duty. Every ten
minutes the box checks run `./deploy/compose/site-visits.sh --today`, which
writes only today's and yesterday's day totals there, so the card shows today so
far, marked as such, with when it was last counted; it builds no image and
writes no file, and a count that fails is one line in
`journalctl --user -u ownpace-box-checks`, never a mail. It
refuses while the checkout's privacy text
does not yet say visits are counted (privacy 1.2). Reading it, and why GoAccess
keeps no database of its own: [managed-bring-up.md](managed-bring-up.md),
*Counting its visits*. Never point GoAccess, or anything else, at this log in
another way: its `--persist` keeps a fingerprint of each visitor's address, it
copies a campaign's, a missing page's and a browser version's text into its
report word for word, and its format errors print the piece of a line they could
not read.

**Keeping a container's output** past a deploy, for an incident: copy it first,
`docker compose -f deploy/compose/managed.yml logs --no-color --timestamps > containers-$(date +%F).txt`
([breach-procedure.md](breach-procedure.md), step 2). A recreated container starts
with an empty log.

### Alternative: run apps from source (no image build)

To iterate without rebuilding images, run the app services from source against the compose
Postgres (the DB port is published on `POSTGRES_PORT`, default 5432):

```bash
export DATABASE_URL="postgres://openmigrate:<POSTGRES_PASSWORD>@localhost:5432/openmigrate"
export APP_DATABASE_URL="postgres://app_user:<APP_DB_PASSWORD>@localhost:5432/openmigrate"
export JWT_SECRET="<same value as in .env>"
pnpm --filter @openmig/api dev       # API on :3001
pnpm --filter @openmig/web dev       # Web (Vite) dev server
# The jobs run in the worker service (apps/worker/src/runner/main.ts); keep the stack's
# worker container for them.
```

## Seed a demo (two-tenant DoD journey)

Seeds two demo tenants — each with an owner, a source/target connection, mailboxes, and a mapping —
and prints a **demo owner JWT** for each (there is no password-login endpoint yet; auth is
bearer-token only). Idempotent: safe to re-run (see the script's header for the one exception —
credential rotation).

The demo tenants point at a **real backend** (not fake config) so a shadow pass can actually
complete instead of failing at "no credentials configured": Tenant A syncs mail against a demo
Stalwart, Tenant B syncs calendar/contact/file against a demo Nextcloud. Provision that backend
first:

```bash
# 1. With the stack up (see Start/stop), provision the demo mail (Stalwart) +
#    DAV (Nextcloud) accounts. Joins Stalwart to the compose network.
./setup-managed-demo.sh

# 2. Seed the two demo tenants, pointed at the accounts just created.
#    Runs as the DB owner (bypasses RLS to create tenants); JWT_SECRET and
#    SECRET_ENCRYPTION_KEY must match the API's/tasks' .env values — source
#    them from the same file the stack runs on:
cd ..              # repo root
set -a; source deploy/compose/.env; set +a
DATABASE_URL="postgres://${POSTGRES_USER}:${POSTGRES_PASSWORD}@localhost:${POSTGRES_PORT:-5432}/${POSTGRES_DB}" \
  ./deploy/compose/seed-managed.sh

# The managed-sync-tick schedule (in the worker, on pg-boss) picks
# up the seeded mappings within a minute and starts their sync passes on
# each mapping's own schedule (default */15). Until a mapping's first copy is
# finished it runs passes back to back instead, at most every 15 minutes,
# whatever its schedule.
```

Use each printed token as `Authorization: Bearer <token>` against the API, or drop it into the web
app's stored auth token, to sign in as that tenant. **Tokens must belong to seeded members**:
`authenticate` confirms `(tenantId, sub)` against
`tenant_member` and takes the role from that row — a hand-minted token with an arbitrary sub gets
a 403 *by design*, however valid its signature. The seed's members are `seed:demo-owner-a`
(tenant A) and `seed:demo-owner-b` (tenant B) — the `seed:` prefix marks a subject this system
wrote rather than one an identity provider minted, so the support screen shows them without a
console link instead of sending an operator to a user the provider has never had. The
**cross-tenant check** is the acceptance centerpiece: tenant
B's token must never read or affect tenant A's data through any path — verified at the SQL layer
(RLS) and the HTTP layer (integration tests).

## The jobs and the acceptance (verify + apply run through these)

The API's verify/apply routes enqueue jobs on pg-boss; the worker runs them. Without a running
worker every enqueue waits in its queue and none runs, which `operator.sh jobs` shows. There is
no deploy of the jobs of their own: they are in the worker's image, which the bring-up builds
with the api's (until alpha.18 they were Trigger.dev tasks with a deploy of their own, workplan
0018).

**Acceptance — after ANY change of a stack that has the demo** (the OTA stack, or a developer's;
it refuses live's checkout, whose own check is `deploy-check.sh`):

```bash
./deploy/compose/smoke-managed.sh
```

Runs the live verify + apply loop end to end (seeded-member tokens, poll to terminal,
the worker's log kept, guarded evidence cleanup) and exits non-zero unless verify lands `done`
and apply lands `applied` or `refused`, or a container of Trigger.dev's plane is on the stack.
A green CI says nothing about this machine; the smoke does. Its evidence file is redacted
before anything is uploaded (`redact-evidence.sh`).

## The jobs on pg-boss: seeing and steering them

The jobs run on pg-boss (ADR-0054, workplan 0167), the only runner since alpha.18. pg-boss has
no dashboard; these take the place of the one Trigger.dev had:

```bash
./deploy/compose/operator.sh jobs                                  # per queue: queued, active, failed, active keys
./deploy/compose/operator.sh jobs failures [<task>] [--limit <n>]  # newest failed runs, 20 unless told
./deploy/compose/operator.sh jobs show <run-id>                    # one run: state, attempt, times, tags, error
./deploy/compose/operator.sh jobs cancel <run-id>                  # a run waiting or going
./deploy/compose/operator.sh jobs run <task> '<json>' [--despite-hold]
```

- **`jobs`** lists the eighteen queues, named by the task ids they had on Trigger.dev, with the runs
  queued, active and failed (the failed that pg-boss still keeps, 7 days by default), and for a
  pass, a count or a confirmation the migration each active run holds. The counts are the
  worker's, refreshed every 15 s. A queue *not made yet* means the worker has not started on
  this database.
- **`jobs failures`** lists the most recent failed runs, on one queue or all, newest first: the
  time in UTC, the queue, the run's id, the attempt, its tags (`tenant:…`, `mapping:…`), and its
  error's name and message. Nothing else of the error, and nothing of the payload. The words
  behind a reference are where they always were, in the migration's own run history and on the
  operator log page.
- **`jobs show` and `jobs cancel`** take a run's id, a UUID: what a run row's `orchestrator_ref`
  holds on pg-boss. A `run_…` ref is Trigger.dev's, from before alpha.16, and is refused. A cancelled run that is going
  stops at its next heartbeat, within 30 s.
- **`jobs run`** queues one run by hand, in place of Trigger.dev's Test runs: `run-rollback` (see
  [rollback-mechanisms.md](./rollback-mechanisms.md#managed-pg-boss)), or a schedule's run now,
  with `'{}'`, which is all a schedule takes: `jobs run managed-digest '{}'`. A schedule that already
  has a run waiting queues no other. A pass, a count, a confirmation or a scan for the list of who
  writes needs the migration's `mappingId`, which is its key. (A scan queued by hand reads only
  where a person pressed for one: it begins on a list marked as waiting, and on no other.) The
  payload is checked only for that: a job's schema lives in
  its own module, which opens its pools when it is loaded, so the run's own schema refuses the
  rest and the run fails once, not retried, and shows in `jobs failures`. **While a hold is
  open it starts nothing**, as every door of the API starts nothing: the one on everybody, or the
  one on the organisation the payload names (*Holding one organisation*, below). Add
  `--despite-hold` when the run is what the hold is for.

They connect as `ownpace_jobs`, the role that owns pg-boss's schema `pgboss` and nothing else,
with `.env`'s `JOBS_DB_PASSWORD`, on the port `operator.sh` finds for Postgres; never as the
owner. The owner connection `operator.sh` composes is used only to read the holds. See
`apps/api/src/scripts/operator-jobs.ts`.

## Email notifications (workplan 0030)

These send email on managed, all through the operator's own SMTP relay configured in `.env`,
which `managed.yml` hands the API and the worker:

- **`managed-digest`** — a scheduled task, daily at **08:00 UTC**. It asks each active tenant
  whether today is its day (cadence is per tenant, chosen on the Tenants screen: daily, weekly
  on Monday, or off) and mails that tenant's **active owners and admins** a summary of what is
  waiting: pending drift decisions, the deletions/moves/failures queues, migrations with a data
  type that failed and waits for somebody, and mappings sitting in READY_FOR_CUTOVER. Counted
  from the same ledger calls the screens read, and read as that tenant, under row security: only
  the list of active tenants is read across them.
- **the rollback notice** — only when `run-rollback` is submitted with `notifyUsers: true`.
- **the first-copy email** — once per person, from the pass that finishes the
  last first copy of their migrations: *the first copy is done*, naming the person, and per data
  type how much arrived, how much was left as it was and how much was not copied, with where
  that is read (counts since 2026-12-23; before, *everything has arrived*). Its subject names
  the person, and it ends with the person's page where the jobs have `WEB_URL` (workplan 0189
  T22). To the tenant's
  **active owners and admins** in its language. A pass asks only when it has
  just finished a data type's first copy; `person.first_copy_announced_at` (managed migration
  0038) makes it once, even when two of a person's passes finish together. It is claimed with or
  without SMTP, so switching SMTP on later sends nothing about earlier copies. The pass logs
  `[first-copy] <mapping>: sent`, or `not_yet`, `already`, `nobody`, `no_channel`,
  `no_recipients`. A migration with no person sends none, and none goes while one of the person's
  migrations copies only the last 90 days: that is `not_yet`, until *Copy everything* and the
  pass that has copied the older items. *Copy everything* also empties that column for the
  migration's person, so somebody who had the mail before gets it once more then. While one of
  their migrations has stopped until somebody acts, the mail leaves out that things are kept in
  step and that nothing needs attention.
- **the mail that a migration is finished** (workplan 0189 T22) — from the API, after the answer
  to the press that finished it: the whole migration's Finish, or the *End* of its last data
  type. To the tenant's **active owners and admins**, in its language: whose migration it is, how
  much was not copied (what still failed when it ended and what a decision left behind, as its
  report counts them), not to close the old account yet, how many other migrations of that person
  are not finished, and the Finish page, with a link made from `WEB_URL`. A press that changed
  nothing sends nothing. At most three go out a day for one migration, which can be ended and
  kept in turn. A mail that did not go is not tried again, since the Finish page says the same:
  the API logs `[finish] <mapping> is finished, and …`, by the migration's id alone.
- **the mail that an organisation is closed** (workplan 0189 T22) — from the API, at its owner's
  close and at yours on its support page. To its **active owners and admins**, in its language:
  who closed it when it was one of them, until when it can be reopened and where, both days of
  the erasure in the close's own sentence, what stays longer, and every access that only they can
  end. With a window of `0` it says that the data goes within the hour, for good. It is not tried
  again: the API logs `[close] organisation <id> was closed, and its own people were not mailed`,
  with why, and the support page says so. `operator.sh close` mails nobody. At most three a day
  for one organisation, which can be closed and reopened in turn.
- **the mail about a migration that stopped** (2026-12-23) — from the pass that failed, when a
  data type stopped for a cause that only a person can end. At once when a sign-in has ended, as
  Google's does after about seven days while its app is in Google's test phase; at the third
  pass in a row for another cause, such as an account that refuses. Never for one that ends by
  itself: a rate limit, a daily allowance, the network, a fault of ours. To the tenant's
  **active owners and admins**, in its language: the migration, the person, the provider, that
  nothing is lost and nothing was changed in either account, and the page where it is put
  right, with a link made from `WEB_URL`. **Once per streak**, read from the run rows, until the
  data type gets through again; two data types on one account that ended are one mail. A pass
  that failed logs `[needs-you] <mapping>: sent`, or `nothing_new`, `not_running`, `no_channel`,
  `no_recipients`; a mail that did not go is tried again at the next failing pass. So you need
  not tell a tester that Google asks again: the mail does, and *Reconnect* or a new grant link
  starts the next pass at once.
  **Nobody is mailed when a provider refuses our own application** (since 2026-12-30), for
  instance once its client secret has ended. Every account connected with that provider's button
  then fails as a fault on our side, and the worker logs `Ownpace's own application at … was
  refused`, with the provider's words. Only you can mend that: `docs/managed-bring-up.md`, *The
  secret expires, and both stacks stop at once*. The passes carry on by themselves after it.
- **`managed-cadence-email`** — a scheduled task, daily at **07:30 UTC**.
  A migration with no schedule of its own (*Automatic*) looks every hour for 14 days after
  everything is in step, then every 6 hours, then once a day from day 30. Each morning this
  tells each active organisation's **active owners and admins**, in its language, which of its
  migrations stepped down since they were last told: *everything is in step, so we now look
  for changes less often*. `migration_cadence_said` (managed migration 0043) makes each step
  once, claimed with or without SMTP. A visit, the migration's page opened or *Sync now*,
  brings back the hour and deletes the row, and the page says once what it ended. Nothing is
  said on Free outside the alpha, where a migration runs one pass a day whatever its cadence.
  **The same run says which grace periods end** (workplan 0189 T22). After a switch a migration
  goes on copying for 72 hours, and then stops by itself. On the morning before the day it
  stops, its organisation's active owners and admins are mailed, in its language: whose it is,
  for which data types, at what time, that they can still choose afterwards, and the Finish page.
  Only while nobody chose, and only for what still copies, so not while a hold is on: then you
  write to them (*Holding one organisation*, below). It is said once for each period, kept
  as `grace_end_said` in the organisation's audit log, once the mail has gone. A mail that did
  not go is tried the next morning, while the period still runs, and then it says *today*.
  **And it asks whether to keep a migration or finish it** (terms §8; workplan 0189 T21), where
  nothing is left to do in one that still holds its place: everything is copied, its owner chose
  *Keep copying*, or it is paused. The first time is 30 days after that, or after its last change.
  One mail names every such migration, and goes to an organisation at most once in 30 days, on
  Free and during the Alpha too. *Keep*, in the app, gives three months of quiet, and so does
  *Keep copying*. Without an answer nothing changes and it is asked again. Not asked: a migration
  that stopped until somebody acts, which has a mail of its own, and none while a hold is on. What
  was asked and answered is on the organisation's audit log (`keep_or_finish_asked`,
  `migration_kept`). A migration in that mail that also steps down to once a day the same morning
  is not named in the other one.
  **While invoices are made it also says which migrations stop because nobody confirmed them for
  twelve months** (terms §8; workplan 0189 T21). In the last month a deliberate choice stands for,
  it puts the day on the organisation's audit log (`confirmation_due`): the first of the next
  month. That morning it mails the active owners and admins, once more in the last week, and once
  when the migration stopped (`confirmation_mailed`). A deliberate choice is starting the migration,
  *Keep*, *Keep copying*, ordering a plan, or a year paid ahead, for that year's twelve months. It
  takes the day away. The stop itself is `managed-month-invoices`, below. Never on Free, and
  nothing of it while nobody is invoiced.
  The run logs `{ tenants, free_pace, none, in_the_question, sent, no_channel, no_recipients,
  failed, grace, keep, stops, stopped }`. `grace` counts `{ none, held, sent, no_channel,
  no_recipients, failed }`, `keep` the same with `asked_lately` beside them, and `stops` (the mails
  before it) and `stopped` (the one after it) the same without `held`. One that was not told, or
  not asked, is a warning naming the organisation.
- **`managed-month-invoices`** — a scheduled task, hourly at **:23**.
  It keeps each active organisation's month invoiced in advance. On a month's first day it
  makes a draft for the tier the month starts on, and after a move up a draft for the
  difference, each under `ownpace-{organisation}-m-{YYYY-MM}-{tier}`, in the organisation's
  language. Free makes none. A month a year's credit pays makes no draft: it is drawn from the
  credit, and only what the credit does not cover is invoiced. While
  `OWNPACE_BILLING_FROM` is empty, during the alpha, and before that month, the run says
  `nobody is invoiced` and reads nothing about any organisation. Otherwise it logs
  `{ invoicing, month, tenants, stopped, made, drawn, made_elsewhere, in_step, free,
  nothing_to_add, failed, notices }`, and one line per draft it made or month it drew.
  **Before it counts, it stops each migration whose day has come** (terms §8; `stopped`): the one
  above said it, and nobody chose since. It asks an hour ahead, so a month's last run (23:23 UTC)
  does it and the next month never counts it. The migration is paused and gives its places back;
  one kept copying after its switch has ended instead. What was copied stays, and *Review and
  start* goes on where it was. The log names the organisation and the migrations, and the audit
  log has `migration_unconfirmed`. Where the stop fails, that organisation's month is not invoiced
  that hour. To undo one a customer calls about, let them press *Review and start*: that is their
  confirmation too.
  **Its one e-mail:** when a year's credit will not pay all of next month, it tells the
  organisation's **active owners and admins**, in its language, once per year bought: what is
  left, what next month costs, and that another year can be bought.
  `credit_notice` (managed migration 0057) makes it once, claimed with or without SMTP.
  `notices` counts `{ sent, no_channel, no_recipients, failed }`, and a notice claimed and not
  sent is a warning naming the organisation.
- **`managed-invoice-push`** — a scheduled task, hourly at
  **:41**. For each organisation, in this order:
  1. **Each draft numbered.** Takes each draft to Moneybird, which numbers it, and writes the
     number, the dates and the figures back. A draft is claimed for one attempt (managed 0047);
     one Moneybird could not take is tried again the next hour, and one refused (no invoice
     details, say) is said as an error with its reason.
  2. **Each credit note numbered** the same way, once the invoice it corrects is numbered.
  3. **Each payment through Mollie booked** on its invoice in Moneybird, under Mollie's payment
     id, on the account `MONEYBIRD_FINANCIAL_ACCOUNT_ID_MOLLIE` names, so Moneybird
     reminds nobody who paid. With that key empty, nothing is booked and each run says so.
  4. **Each credit note's money made real, once**: refunded through Mollie when its
     invoice was paid through Mollie and more was paid than is owed now; set against its invoice
     in the books when nothing was paid above that; or **said, for a transfer by hand**, when it
     was paid another way. Without `MOLLIE_API_KEY` in the worker's environment, a refund waits and
     each run says so.
  5. **Each refund followed** at Mollie until it ends, refunded, failed or canceled. These are
     Mollie's calls, outside the budget below.
  6. **Each refund booked** on its credit note, negative, on the same account. A refund that
     failed or was canceled is never booked.

  Then, once for the deployment, **paid and late read back** from Moneybird: every invoice it
  changed in the last day. At most 60 Moneybird requests a run, one every 25 seconds, under
  Moneybird's 150 in 5 minutes; a 429 stops the run. Off as the month task is, and while no
  `MONEYBIRD_*` key reaches the tasks (`nothing is pushed: Moneybird is off`). It logs
  `{ pushing, tenants, issued, credited, adopted, booked, held, refunded, settled, byHand,
  refundsEnded, refundsFailed, refundsLate, refused, unavailable, slowed, failed, left,
  readBack }` and one line per invoice numbered.

  **Four of its errors ask something of you.** The first three are said once each:

  | The error says | What to do |
  |---|---|
  | `credit note … credits N cents on invoice …, which was paid, but not through Mollie` | Pay back what was paid above what is owed, by bank transfer, within 14 days of the withdrawal (terms §7), and book it on the credit note in Moneybird. |
  | `Mollie's refund re_… of N cents for credit note … ended failed` (or `canceled`) | The money did not go back. Pay it back by transfer within the same 14 days. If the error says it was booked, take that payment (under the refund's id) off the credit note in Moneybird; otherwise nothing was booked, and nothing will be. |
  | `Mollie's refund re_… is still queued 7 days after it was made` (or `pending`, `processing`) | A queued refund waits until Mollie's balance covers it. Look at the balance in Mollie's dashboard; the 14 days run from the withdrawal. |
  | `N invoice(s) still drafts two days after they were made` | Said every run while it is true. The errors before it, for the same organisation, say why each draft was refused. |

  **The three said once reach you twice**, because each error is a line
  on the worker's output, which goes with its container:
  - **a mail to `NOTIFY_TO`**, in English, with the credit note's and the invoice's numbers, the
    amount and what to do, and the organisation's id, never its name. It goes once, when the push
    writes it down; a mail that cannot go is an error on the run, and the list still has it. With
    no SMTP settings in the worker's environment, the run says once that it is not sending;
  - **the support screen's *Money to give back*** (*Support*, then *Money to give back*), which
    lists them from what the invoice table records (managed 0055): what is still owed or watched
    first, with the organisation, both numbers, the amount, what happened and since when; then
    what was marked. Once you have paid one back by transfer, and booked it in Moneybird, press
    **Given back** and confirm: the mark is yours, with the time, and is never changed. A late
    refund takes no mark; it leaves the list when Mollie ends it, or comes back as failed.

  The same rows, read at the database:

  ```bash
  docker compose -f deploy/compose/managed.yml exec -T postgres psql -U openmigrate -d openmigrate -c \
    "SELECT c.tenant_id, c.invoice_number AS credit_note, o.invoice_number AS invoice,
            c.money_back, c.money_back_at, c.refund_id, c.refund_cents, c.refund_status, g.given_back_at
       FROM invoice c JOIN invoice o ON o.id = c.credited_invoice_id
       LEFT JOIN money_given_back g ON g.invoice_id = c.id
      WHERE c.kind = 'credit_note'
        AND (c.money_back = 'by_hand'
             OR c.refund_status IN ('failed', 'canceled')
             OR (c.refund_late_said_at IS NOT NULL AND c.refund_ended_at IS NULL))
      ORDER BY c.money_back_at DESC;"
  ```

Two behaviours worth knowing before you go looking for a missing email:

- **A summary with nothing in it is not sent.** Silence means nothing is waiting. If you want a
  heartbeat, watch the task run — it logs `{ tenants, sent, quiet, notDue, noRecipients }` every
  morning — not your inbox.
- **A queue that could not be READ always sends**, naming the reason verbatim. "I found nothing"
  and "I could not look" must never arrive as the same email.

With no SMTP configured the task runs, logs `not sending — no SMTP settings configured (…)`, and
sends nothing. A tenant that is due a digest but has no active owner or admin is named in the log
rather than silently skipped.

## Prices

Two things carry a price, and they are deliberately not the same thing:

- **The template** — `PRICING_*` in `.env` (integer cents; see `managed.env.example`). What a
  tenant is offered when it has agreed to nothing yet.
- **The agreement** — a row in `tenant_pricing`, pinned the first time that tenant's money is
  computed. What the tenant is actually billed at, on every screen, every metered row and every
  invoice, for as long as it exists. (It is in the managed edition's own migration chain: an
  appliance has an owner, not customers, and has no such table at all.)

An agreement never follows the template. Raising the list price for new customers is an `.env`
edit and an api restart; it does not reach into an existing customer's open invoice, and no
amount of editing that file will re-price them. That is the property this split exists to give
you, and the reason there is no "prices" screen to click by accident.

VAT is neither: 21%, one constant in `@openmig/managed`, because a tax rate is set by a
government and changes for everyone at once.

**Change the template (new tenants):**

```bash
# deploy/compose/.env — integer CENTS. €12.50/month is 1250, never 12.50.
PRICING_BASE_FEE_CENTS=1250
docker compose -f managed.yml up -d api worker   # both read it at start: the worker meters against the same numbers
```

A malformed value (a decimal point, a negative, text) stops the api at boot and names the
variable. That is on purpose — `9.99` where cents belong would bill a hundredth of the intended
amount on every invoice until somebody checked the bank.

**Read what one tenant actually pays:**

```bash
docker compose -f deploy/compose/managed.yml exec -T postgres psql -U openmigrate -d openmigrate -c \
  "SELECT t.id, t.name, p.pricing, p.agreed_at
     FROM tenant t LEFT JOIN tenant_pricing p ON p.tenant_id = t.id
    ORDER BY t.created_at;"
```

A NULL `pricing` here means **no row**, which is "no agreement yet" — that tenant will be pinned
to the current template the next time its billing page is opened or its metering runs.

**Re-price ONE existing tenant** — deliberate, per customer, after you have agreed it with them:

```bash
docker compose -f deploy/compose/managed.yml exec -T postgres psql -U openmigrate -d openmigrate -c \
  "INSERT INTO tenant_pricing (tenant_id, pricing) VALUES ('<tenant-uuid>', jsonb_build_object(
       'baseFee', 1250, 'storagePricePerGB', 10,
       'egressPricePerGB', 20, 'computePricePerHour', 5))
   ON CONFLICT (tenant_id) DO UPDATE SET pricing = EXCLUDED.pricing;"
```

An UPSERT, not an UPDATE: a tenant that has never been priced has no row yet, and a bare UPDATE
would report success having changed nothing — the worst possible outcome for a command whose
whole purpose is to be deliberate.

All four keys, all integer cents: a partial object reads as *no agreement* and gets re-pinned to
the template on the next billing touch, rather than half-merging into a price nobody quoted.
Already-issued invoices are unaffected — they carry the numbers they were generated with; the
new rates apply to invoices generated from now on.

## This box also runs CI — beside live for the alpha, and not beyond it

The machine is several things at once: the OTA stack (`ownpace-managed`, the
demo and the nightly gate's target), `ownpace-live` (the stack the alpha's
testers use), the CI runner for pushes to `main` (not during the alpha: route 1
below), the e2e runner, and the O365 e2e runner. That is acceptable while the
only data on it is the demo seed, and not once a customer's mailbox
credentials live here:

- **CI and production share a Docker daemon.** `container_name` in
  `compose.yml` is a fixed string and `docker compose -p` does not namespace
  it, so `upgrade-drill.sh` under its own project tried to create a container
  named `ownpace-selfhost-app`, the live appliance's name. `compose.drill.yml`
  fixes that case; the class of problem remains.
- **The runs contend.** The two nightly e2e crons are staggered by two hours
  for one reason: the runner is a single shared box, and a full stack bring-up
  next to a live one is not free.
- **The runner can die quietly.** When the OOM killer takes a job's process,
  the runner's listener can exit with code 0, and a systemd unit with no
  restart policy then stays failed while the nightly queues with nobody to
  run it. The unit carries a drop-in with `Restart=always` and
  `RestartSec=30`. To check it on the box:
  `systemctl list-units --all 'actions.runner*'` shows the unit and its state,
  and `systemctl show <that unit> -p Restart -p RestartUSec` prints
  `Restart=always` and `RestartUSec=30s`. A job queued for longer than a run
  takes, with nothing in progress, means the runner is down: look here first.

### The runner's own list

The runner runs `deploy/runner/job-started.sh` before every job, and a job the
script does not list runs no step (0006 §AF, question 12; the owner,
2026-12-22: *"A, B: yes."*). The workflows' own guards keep pull requests off
the runner, but they are files in the repository: a branch that added a
workflow naming the runner would run here at its push. The list names the five
workflows that can reach the runner, each with its events, its jobs and the
refs it may run from:

- the two E2E lanes, `e2e.yml` and `e2e-managed.yml`, by schedule or dispatch,
  from any branch, as a pull request's lanes are run;
- the lane against live, `e2e-live-target.yml`, from `main` only;
- `ci.yml`'s and `security-scan.yml`'s push jobs, from `main` only, for when
  `CI_PUSH_ON_SELF_HOSTED` sends them back.

A workflow a branch adds, a push from a branch, and a job the list does not
name are refused. `scripts/a-runner-that-takes-only-its-jobs.unit.test.ts`
holds the list to the workflows, both ways.

- **Install it** as the runner's account, from live's checkout, at the release
  live runs: `./deploy/runner/install-job-hook.sh`. Every deploy does it at
  step 9 of *A deploy, step by step* (`docs/managed-bring-up.md`), while the
  runner is stopped, so its start takes it. It finds the one runner directory
  under `$HOME`, or takes its path. It copies the script into that directory
  and names it in the runner's `.env`, which the runner reads when it starts,
  so restart the runner when no job runs; the script prints the command for a
  runner installed as a service. A workflow `main` adds for the runner
  between two releases is refused there until live's next deploy installs a
  list that names it.
- **Check it**: `./deploy/runner/install-job-hook.sh --check` says `OK` once the
  `.env` names the hook, the hook is the checkout's, and, for a runner
  installed as a service, the service started after the hook was put in
  place. `STALE`: the checkout's list is another, install again. `NOT IN
  USE`: the runner started before it, restart the runner when no job runs.
  `deploy-check.sh afternoon` runs it after every deploy (*runner's list*).
- **See it work**: a job on the runner prints `job-started: … on the list.` in
  its log before its first step. A dispatch of `e2e-live-target.yml` on a
  branch fails there instead, with `job-started: refused`, while that lane is
  armed (the repository variable `LIVE_TARGET_ARMED`). Unarmed, its job is
  skipped and never reaches the runner.
- **Take it out**: `./deploy/runner/install-job-hook.sh --remove`, then restart
  the runner.
- **What it does not stop**: an E2E lane dispatched on a branch runs that
  branch's files, the workflow's own steps included. A dispatch needs write
  access to the repository, which only the owner grants. That is the trust the
  lanes rest on.
- **The persisted folders** hold each stack's `.env`, mode 600, outside every
  checkout. `chmod 700 ~/.persistent` keeps every other account on the machine
  from even listing them. No container mounts them.

**The rule:** before the first non-demo tenant is onboarded, CI and production
must not share this machine. Two ways to get there:

1. **Move CI off.** GitHub's `ubuntu-24.04-arm` hosted runners give arm64 and
   are free for public repositories, so what this machine adds is a warm
   cache, worth far less than not sharing a Docker daemon with production.
   **Done for CI's push jobs during the alpha:** a push runs every job of
   `ci.yml` and `security-scan.yml` on `ubuntu-24.04-arm`, and the repository
   variable `CI_PUSH_ON_SELF_HOSTED`, set to `true`, sends them back. The
   nightlies still run `main` here, so CI and production still share this
   machine.
2. **Move production off**, onto a host that runs no CI at all.

**The alpha is the one exception**
([workplan 0132](./workplans/0132-the-alpha-and-the-nightly-gate-on-one-box.md)
has the reasoning). Live runs on this machine beside the OTA stack and CI, for a free,
invite-only alpha of hand-picked testers, under that plan's conditions:

- **Names per project, on one Docker daemon.** Every container, volume and
  network is named after its compose project, and each stack has its own
  checkout, `.env`, ports, job worker and identity provider
  ([Which stack a command reaches](./managed-bring-up.md#which-stack-a-command-reaches)).
  That keeps the stacks apart by configuration. It is not a security boundary:
  the runner holds the Docker socket (until alpha.18 each stack's
  `trigger-docker-proxy` did too).
- **The gate refuses live's `.env`.** The nightly managed gate refuses a
  persisted `.env` that carries live's marker, `STACK_KIND=production`, or a
  slip of it, before it copies anything out of that directory
  (`deploy/compose/refuse-live-env.sh`), and no workflow names
  `ownpace-live`. A script in live's checkout whose `.env` carries the marker
  but no `COMPOSE_PROJECT_NAME=ownpace-live` refuses too, rather than acting on
  the OTA stack.
- **Live moves only by hand, from a tag.** The OTA stack keeps
  following `main` every night; nothing scheduled deploys live.

Beyond the alpha the rule stands as written: before a paying customer, or any
tenant the owner did not invite to the alpha, one of the two moves above is
done. Either is fine. Doing neither, with real mail credentials on the box, is
the one option that is not.

## Backup & restore (§22.1)

`ownpace-live`, the stack testers use, takes no backups during the alpha
([workplan 0134](./workplans/0134-no-backups-during-the-alpha-said-truthfully.md)), apart
from one copy made right before each update, kept until the update is proven and never past
day 7: [The copy before an update](#the-copy-before-an-update-ownpace-live), below. This
recipe is for a deployment that does. What losing live's machine costs, and what you do then, is
in [If the machine is lost during the alpha](#if-the-machine-is-lost-during-the-alpha).

**Back up the control-plane DB before every migration/upgrade.** Schema rollback is hard —
we prefer roll-forward + backups.

```bash
# Logical backup (portable):
docker compose -f managed.yml exec -T postgres \
  pg_dump -U openmigrate -d openmigrate --format=custom > backup-$(date +%F).dump
# The identity provider's accounts are a SECOND database on the same server
# (managed.yml: ZITADEL_DATABASE_POSTGRES_DATABASE, default `zitadel`):
docker compose -f managed.yml exec -T postgres \
  pg_dump -U openmigrate -d zitadel --format=custom > zitadel-$(date +%F).dump
# Roles are cluster-global and pg_dump omits them (app_user, ownpace_system, ownpace_jobs, pgbouncer_auth, zitadel):
docker compose -f managed.yml exec -T postgres \
  pg_dumpall -U openmigrate --roles-only > roles-$(date +%F).sql

# Restore into a fresh DB:
docker compose -f managed.yml exec -T postgres \
  pg_restore -U openmigrate -d openmigrate --clean --if-exists < backup-YYYY-MM-DD.dump
```

**Before an identity provider upgrade**, in the stack's checkout:

```bash
./deploy/compose/dump-idp.sh
```

It dumps the provider's database and the server's roles into `~/ownpace-dumps/<project>/`,
readable by you alone, and reads the dump back with the server's own `pg_restore --list`.
On `ownpace-live` it writes into the copy before an update's directory and nowhere else, and
refuses a `--dir` naming another: the copy `deploy-live.sh` takes already holds that dump. Beside
them it writes a note: the image that was running, a fingerprint of the master key the dump needs,
and the commands that go back to it. It stops and changes nothing. On the same
server, going back replaces the database only: its roles are still there, and restoring them would
set the provider's database password back to the dumped one. A dump holds the provider's accounts,
so on the OTA stack delete it once main's first scheduled E2E (managed) on the new pin is green;
the script says so when it is done, and so does the pin watch's issue. On live
the copy's own rules delete it.

Notes:
- The ledger is a **rebuildable cache** (ADR-0020): even without a ledger backup, a reindex/adopt
  from the target rehydrates idempotency state. Back up the DB anyway — it also holds tenant,
  member, mapping, billing, and audit rows that are not derivable from the target.
- Never run two app versions against one DB (§22.1). Migrate, verify, then deploy.
- Neither dump is usable without `deploy/compose/.env`: `SECRET_ENCRYPTION_KEY` decrypts stored
  credentials and `ZITADEL_MASTERKEY` the provider's data. Keep a copy off the host, apart from the
  dumps. Restore with the api and zitadel stopped, roles first. The dump and the restore are
  drilled on the test stack every night, for both databases, each into a second database beside
  the one in use (`dump-idp.sh --drill` and `restore-drill.sh`, in the managed gate). The rest of
  this procedure is not drilled for the managed edition: a new server with its roles first, and
  the restore over a database in use, with the services stopped. The appliance's whole procedure
  is (`test/e2e/selfhost-backup-restore.e2e.test.ts`).

### The copy before an update (ownpace-live)

What the privacy policy (§9) and the Alpha conditions (§6) promise: one copy, made right before
each update, kept *"until that update is shown to work, and never longer than 7 days"*. One script,
[`copy-before-update.sh`](../deploy/compose/copy-before-update.sh), and one directory,
`~/.persistent/ownpace-live/copy-before-update`, readable by you alone. It is a directory, not
a link: every script that writes or deletes there refuses a symbolic link, because the backstop
would not follow one (mount a larger disk at that path if you need the room).

- **Taken** by `deploy-live.sh`, right before its checkout, with the hold on and nothing in
  flight (`copy-before-update.sh take <tag>`): the app's database, the sign-in service's
  database and the roles (through `dump-idp.sh`), each read back. (Until alpha.18 it also took
  Trigger.dev's database when the tag moved its pin; `copy-before-update.sh take --trigger` is
  refused since, in one sentence: there is no task runner's database to copy.) The
  note `copy-before-update.txt` names when it was taken, the tag it was taken before, the
  release that ran (`from=`) and every file. A copy whose update is not proven yet is kept
  instead of a second one: it is of what ran before. `deploy-check.sh before` names that copy by
  the time it was taken and its age, and says of a one-way deploy that this copy is its way back:
  a rollback from it loses what was done since the copy was taken, not since the deploy. For a
  copy of right before the deploy instead, prove the update before it and delete its copy first
  (the next point). It refuses while the daily duties' timer
  (`ownpace-box-duties.timer`) is not active, since nothing would delete what it took. On a kept
  copy's last day, the 24 hours before the daily duties may delete it, it refuses every update, so
  that no update is left without a copy: prove the previous update and delete its copy, or roll
  back from it, or wait until the time it names. The rollback's own deploy, of the note's `from=`,
  goes ahead. For a security fix that cannot wait, the ways through are in
  [the fast path](./security-fix-fast-path.md#the-copys-last-day).
- **Deleted once the update is proven**, by live's box checks every ten minutes
  (`copy-before-update.sh delete-if-proven`), or by you, from
  `~/ownpace-live`: `./deploy/compose/copy-before-update.sh delete`. It refuses unless the last
  line `deploys.log` has since the copy was taken says the deploy took (a deploy that did not
  take after one that did leaves nothing proven), the hold that covered that deploy is lifted,
  and a pass that started after it succeeded. The box checks are stricter: any hold on, the
  checkout not at the commit that took, no data type of a proving pass's migration completed
  since that pass began, less than an hour since the hold was last lifted, or a file the note
  does not name each keeps it; a copy they delete is one mail, *Update proven*.
  `COPY_DELETE_WHEN_PROVEN=false` in live's `.env` leaves it to you.
- **Deleted after day 6 whatever happens**, by the daily duties' `copies`
  (`copy-before-update.sh expire`), once it is older than 6 days less an hour, so it is never
  kept past day 7 even when a run starts late. A dump made there by hand goes by its own age,
  alone. The run before the one that deletes the copy fails in the journal, to say today is the
  last day to roll back. Nothing is broken then, and `deploy-check.sh before` says so, with the
  time from which one run of the duties deletes the copy and passes
  (`systemctl --user start ownpace-box-duties.service`).
- **The drills are not live's.** They run on the test stack only, in the gate:
  `dump-idp.sh --drill` restores the identity provider's database beside itself, and
  `restore-drill.sh` the app's, dumped with the command this copy is made with, both migration
  chains run on the restore and the number of rows in every table compared. On live both refuse.
  What they prove is that such a dump restores; step 5 below, over the database in use, they do
  not do.
- **A kept copy that holds Trigger.dev's database**, a `triggerdb-<stamp>-before-<tag>.sql.gz`
  from a copy taken before alpha.18, is counted, kept, deleted and expired with its copy, as any
  file the note names. Nothing restores it: there is no plane to restore it into (step 8 below).

**Rolling back from it, by day 6**, when the update is not proven and will not be. From
`~/ownpace-live`, the copy's directory as `C=~/.persistent/ownpace-live/copy-before-update`.
A rollback replaces the databases with the copy's, and so undoes what testers erased, deleted or
withdrew after it: an organisation closed after the copy comes back open, one erased comes back
whole, the erasure records written since are lost, and a deleted connection with the credential
it held, a deleted migration, person or membership, a withdrawn grant's token, a withdrawn link
or recommendation, a password somebody removed on their link and a removed sign-in account all
come back. Privacy §9 and the Alpha conditions §6 and §10 promise those are gone. Steps 4, 6 and
10 do each of them again; do not skip them. Somebody who took their access or their password back
after the copy and then gave it again needs a new link: the copy holds the one they took back,
and that goes. What a migration that started over after the copy took out of a new account, no
rollback puts back, while the copy's books say that it is there
([below](#a-migration-that-started-over-since-the-copy)). Everything else testers did after the
copy, only the testers can put right, and nothing on their screens says so: step 12 tells them.

1. **The hold on, the drain done.** Start the hold again if you lifted it, and wait for
   `0 pass(es) still in flight` in the tick's log. Anything else testers did since the update is
   lost with the database; their migrations adopt what the targets hold on their next pass.
   While any hold is on, the box checks delete nothing.
   **Write down each organisation marked *Held* on Support**, for step 11, while the app still
   runs: the copy has the holds on single organisations as they were when it was taken, and step 4's
   file does not carry them.
2. **Read the note:** `cat "$C/copy-before-update.txt"`. `from=` is the release that ran
   before, the one to go back to; the files are listed below it.
3. **Stop everything that connects to the databases:**
   `docker compose -f deploy/compose/managed.yml stop api worker zitadel pgbouncer`. A database with a
   session still open cannot be replaced: `pg_restore` stops at its `DROP DATABASE` with
   *"is being accessed by other users"*. Stop whatever that names, and run the step again.
   Note the time: what testers did from the copy until now is what the rollback undoes (step 12).
4. **Write down what changed since the copy**, while the app's database is still the one after
   it: `./deploy/compose/copy-before-update.sh since`. It reads (every statement a SELECT) every
   organisation with its status and closure, every erasure record, the ids of every connection,
   migration, person and membership, each withdrawn grant, link and recommendation, and each
   password a person removed from a destination they had connected, and writes them into the
   copy's directory as `since-the-copy-<stamp>.sql`: SQL that does again, in the restored
   database, what was erased, closed, reopened, deleted or withdrawn after the copy. It holds ids
   and dates, no name, address or credential, and goes with the copy.
   **It names each migration that started over after the copy**, by its id, with how many copies its
   owner confirmed. And each that was starting over when the copy was taken, and that somebody
   stopped after it. Read [what to do with each](#a-migration-that-started-over-since-the-copy)
   now. Nothing is restored yet, and where they are many, mending the update may cost less than
   going back.
   **And whom to tell**, for step 12: `./deploy/compose/operator.sh testers`. Keep the line of
   addresses it ends with: after the restore it no longer names who came in since the copy.
5. **The app's database**, replaced by the copy's, as it was dumped, with its owner and grants:

   ```bash
   docker exec -i ownpace-live-db sh -c 'pg_restore -U "$POSTGRES_USER" -d postgres --clean --if-exists --create' \
     < "$C"/openmigrate-ownpace-live-<stamp>.dump
   ```

6. **What changed since, done again**, in the restored app database, before anything starts:

   ```bash
   docker exec -i ownpace-live-db sh -c 'psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d openmigrate' \
     < "$C"/since-the-copy-<stamp>.sql
   ```

   One transaction: an error stops it and nothing it did stays, and it refuses a database none
   of whose organisations it lists. An organisation erased after the copy comes back closed and
   due at once, for the hourly purge; every other organisation's status and closure are as they
   were before the rollback; the erasure records are all of them, a request withdrawn after the
   copy withdrawn again, and a receipt the copy holds completed left as it is; connections,
   migrations, people and memberships deleted after the copy are deleted again; a grant withdrawn
   after it loses its token again, and a link or a recommendation withdrawn after it is withdrawn
   again; a password a person removed after it is removed again, and the migrations into that
   account wait until the person connects it on a new link; a migration that started over after it
   is paused; a start over that was stopped after it is stopped again. It prints how many
   organisations the purge will erase again, a line for each of those migrations, and then one
   `./deploy/compose/idp-strays.sh --subject <sub> --remove` line for each sign-in account to
   remove again: keep them for step 10.

   **The file that a release before alpha.44 writes** goes through as well, and leaves out the
   links, the recommendations and the passwords: they are back. The mail in that release's
   runbook asks the testers to look at them, so send that one in step 12.

   **On alpha.39, alpha.40 and alpha.41** it stops with *"is kept as it was written (managed
   0074)"* when the copy holds a completed receipt, and nothing it did stays: the file those
   releases write updates every receipt, and the database refuses that for a completed one.
   Correct the file, which leaves the completed ones alone as later releases do, and run the
   step again:

   ```bash
   sed -i 's/created_at = EXCLUDED\.created_at;/created_at = EXCLUDED.created_at WHERE erasure_record.purged_at IS NULL;/' \
     "$C"/since-the-copy-<stamp>.sql
   ```
7. **The sign-in service's database**, the same way as step 5, with the
   `zitadel-ownpace-live-<stamp>.dump` beside it: step 3 of the note `dump-idp.sh` wrote there
   (`zitadel-ownpace-live-<stamp>.txt`). The roles only on a new server: on the same one they
   are still there, and restoring them would set the provider's database password back.
8. **Trigger.dev's database: nothing to restore.** A copy taken before alpha.18 for an update
   that moved the Trigger.dev pin holds a `triggerdb-<stamp>-before-<tag>.sql.gz`; from alpha.18
   there is no plane to restore it into, and `trigger-version.sh`, which restored it, is gone.
   Leave the file with the copy: it goes when the copy goes. Rolling back across alpha.18 to
   alpha.17 needs none of it either: alpha.17 runs its jobs on pg-boss.

9. **Deploy the release that ran before**, the note's `from=`, the hold still on:
   `./deploy/compose/deploy-live.sh <that tag>`. It says one-way, keeps the copy (its update
   is not proven; on the copy's last day it lets this deploy through, and no other), brings
   every service up at that release and runs its checks. The restored database still carries
   the hold that was on when the copy was taken.
10. **The erasures and the sign-in accounts again, within the hour.** The hourly purge
    (`managed-purge-closed`, at :23, whatever the hold) erases the organisations step 6 closed.
    Ask, as the owner, until this answers `0`:

    ```bash
    docker exec -i ownpace-live-db sh -c 'psql -X -At -U "$POSTGRES_USER" -d openmigrate' <<'SQL'
    SELECT count(*) FROM tenant t JOIN tenant_closure c ON c.tenant_id = t.id
     WHERE t.status = 'closed' AND c.purge_after <= now();
    SQL
    ```

    Then run each `idp-strays.sh --subject <sub> --remove` line step 6 printed (it
    refuses an account that still belongs somewhere, and says so), and
    `./deploy/compose/idp-strays.sh`, then `--remove`, for the accounts nobody let in that the
    restore brought back (*Sign-in accounts nobody let in*, below). An account you removed by
    hand in the provider's console after the copy: remove it again the same way.
11. **Put the holds on single organisations** as you wrote them down in step 1, on Support
    (*Holding one organisation*, below): hold again whom you held after the copy, whose migrations
    would start with everybody's, and lift one that you had lifted since.
    **Lift the hold, watch a pass complete** (`./deploy/compose/live-pass-check.sh` starts one),
    then `./deploy/compose/copy-before-update.sh delete`: the rollback is the update the copy now
    proves. The box checks leave this copy to you: the since-the-copy file beside it is not in
    its note.
12. **Tell the testers what was undone**, the day you lift the hold, with
    [the mail below](#the-mail-after-a-rollback), to the addresses you kept in step 4 (*Writing to
    the testers*, below: Bcc, never To or Cc). Its two times are the copy's, `taken=` in its note,
    and the one you noted in step 3, both in Dutch time (the note's is UTC). Who was let in
    between the two is unknown to live now: grant their request again, or ask them to send it
    again when it came in after the copy.

Step 5's command was rehearsed against Postgres 16 with both migration chains applied, after a
simulated update (a column, a table and a row added): with a session still open it stopped at
the `DROP DATABASE`; with none, the database came back as dumped, without the three, with its
owner and `app_user`'s grants. The sign-in service's way back was rehearsed the same way for
`dump-idp.sh` (its header). Steps 4 and 6 are rehearsed in
`scripts/one-copy-before-each-update.unit.test.ts` on two PGlite databases with both chains
applied, the copy's and the one after it: an organisation closed, one reopened, one erased, a
connection, a migration with its sharing list, a person and a membership deleted, a grant, a link
and a recommendation withdrawn, and a password removed after the copy, each done again in a fresh
copy of the first; a migration that started over after it, named and paused; and the erasure
receipts, one completed before the copy, one opened before it and completed after, one completed
after it and one still open, each as it was, however often the file is applied. The withdrawals are drilled on a real PostgreSQL as well, made by the product's
own functions, and its doors are asked again afterwards
(`apps/api/src/routes/what-was-withdrawn-stays-so-after-the-way-back.integration.test.ts`). The
whole sequence was run once on live, before any tester, from the copy `deploy-live.sh` took before
an update: steps 1 to 10, and step 11 as far as lifting the hold. It worked. Step 11's proof could
not follow, since live had no migration and so no pass ran. That was before managed 0074.

#### A migration that started over since the copy

*Start over* (workplan 0190) takes the copies of one migration out of the new account when its owner
asks for that, and puts the migration back at its beginning. After the way back its books are those
of before. They say that everything is copied, while nothing of it is in the new account, or a
part. A pass goes by the books, so it copies none of it again. Nothing is lost: only what the old
account still had was taken out of the new one.

So step 4 names each of them, and the file of step 6 pauses it. The id is the one in the address of
the migration's page. With `0 copies` they were gone already when its owner confirmed, and the same
holds for it. What is next depends on the release that you go back to:

- **It is later than alpha.62, and has *Start over*.** Its owner presses it once more on the
  migration's page. The count says that the copies were gone already, and the next press puts it
  back at its beginning. Then it copies everything again. What was counted for the plan once is not
  counted again.
- **It is alpha.62 or older, and has no such button.** Leave the migration paused until a later
  release runs, and do the same then. Until then its owner does not switch over, and keeps the old
  account. Where the new account speaks JMAP, such a release counts the emails that lie in its bin
  as emails that are there, in the check before the switch as well. So that check can say that all
  is in order, and then the bin empties itself.
- **It is alpha.62 or older, and the owner cannot wait.** They delete the migration and make it
  again. The new one finds what is still there, and copies the rest. Tell them two things first.
  What it copies counts for their plan once more. And where the new account speaks JMAP they empty
  its bin first, or the new migration finds the emails there and copies none of them.

All of this was tried with files, mail, calendars and address books: with this release in
`packages/core/src/the-books-of-before-a-start-over-put-back.unit.test.ts`, and with alpha.62 by
hand on 2027-01-02.

**One that was starting over when the copy was taken.** In the copy its order stands. Did somebody
press *Stop* after the copy, then step 4 names it, and the file of step 6 stops it again: else it
would go on as soon as the hold is lifted, and take more copies out. What had gone by that *Stop* is
gone, so do with it as with the others. One that came to its end after the copy is not named. It goes
on by itself, finds that the rest is gone, and the migration is back at its beginning. Had its owner
started it again by then, they start it once more, as the mail says.

#### The mail after a rollback

From `support@ownpace.eu`, Dutch first. Fill in the two times and leave the rest: each line says
what the restore does. Who had a migration start over is asked to answer, and the section above has
what to say then.

**In Dutch:**

> **Onderwerp:** Ownpace is teruggezet: kijk na wat u na [eerste tijd] hebt gedaan
>
> Beste deelnemer,
>
> Een update van Ownpace werkte niet goed. Daarom hebben wij de dienst teruggezet naar hoe die was
> op [eerste tijd]. Wat u daarna in Ownpace hebt gedaan, tot [tweede tijd], is ongedaan gemaakt.
>
> **Bij uw oude en uw nieuwe aanbieder is daarbij niets verwijderd.** Wat al was gemigreerd, staat
> er nog, behalve wat u zelf met *Begin opnieuw* hebt laten weghalen.
>
> Hebt u tussen die twee tijden iets gedaan in Ownpace? Kijk dan dit na:
>
> - **Accounts** die u hebt toegevoegd of opnieuw verbonden: doe dat opnieuw.
> - **Migraties** die u hebt gemaakt, gestart, gepauzeerd of afgerond, en instellingen die u hebt
>   gewijzigd: doe dat opnieuw.
> - **Een migratie die u opnieuw hebt laten beginnen**: Ownpace denkt weer dat alles in uw nieuwe
>   account staat, ook wat daar weg is. Wij hebben die migratie gepauzeerd. Laat dat zo, stap nog
>   niet over en houd uw oude account. Beantwoord deze e-mail, dan helpen wij u verder.
> - **Beslissingen** die u hebt genomen, bij *Wacht op u* en over verwijderde of verplaatste
>   items: kijk of ze er weer staan, en neem ze opnieuw.
> - **Uitnodigingen en links** die u hebt verstuurd, werken niet meer: maak nieuwe.
> - **Toegang die iemand via een link van u heeft gegeven**: stuur die persoon een nieuwe link.
> - **Uw wachtwoord of uw tweede stap** voor Ownpace, als u die hebt gewijzigd: wat daarvoor gold,
>   geldt weer. Wijzig het opnieuw.
>
> Twee uitzonderingen. Wat u hebt verwijderd, blijft verwijderd: accounts, migraties, personen en
> leden. En wat is ingetrokken, blijft ingetrokken: links, aanbevelingen en toegang tot een account.
>
> Uw migraties gaan vanzelf verder, behalve een migratie die u opnieuw hebt laten beginnen. De eerste
> ronde herkent wat al bij uw nieuwe aanbieder staat, en kopieert dat niet nog een keer. Let op bij
> alles wat wij tussen die twee tijden hebben gekopieerd of bijgewerkt:
>
> - Wijzigt u het later in uw oude account? Dan nemen wij die wijziging misschien niet meer over.
> - Hebt u het bij uw nieuwe aanbieder verwijderd of verplaatst? Dan kopiëren wij het misschien
>   opnieuw.
>
> Hebt u vragen, of klopt er iets niet? Beantwoord deze e-mail.
>
> Met vriendelijke groet,
> [naam]
> Ownpace

**In English:**

> **Subject:** Ownpace was set back: look at what you did after [first time]
>
> Dear participant,
>
> An update of Ownpace did not work well. So we set the service back to how it was at [first
> time]. What you did in Ownpace after that, until [second time], has been undone.
>
> **Nothing was removed by this at your old provider or at your new one.** What had already been
> copied is still there, except what you had taken out yourself with *Start over*.
>
> Did you do anything in Ownpace between those two times? Then look at this:
>
> - **Accounts** you added or reconnected: do that again.
> - **Migrations** you made, started, paused or finished, and settings you changed: do that again.
> - **A migration that you had start over**: Ownpace thinks again that everything is in your new
>   account, also what is gone there. We paused that migration. Leave it like that, do not switch
>   over yet, and keep your old account. Reply to this email, and we will help you further.
> - **Decisions** you made, under *Needs you* and about deleted or moved items: see whether they
>   are back, and make them again.
> - **Invitations and links** you sent no longer work: make new ones.
> - **Access somebody gave on a link of yours**: send them a new link.
> - **Your password or your second step** for Ownpace, if you changed it: what applied before
>   applies again. Change it again.
>
> Two exceptions. What you deleted stays deleted: accounts, migrations, people and members. And what
> was withdrawn stays withdrawn: links, recommendations and access to an account.
>
> Your migrations carry on by themselves, except a migration that you had start over. The first pass
> recognises what is already at your new provider and does not copy it a second time. Take care with
> everything we copied or updated between those two times:
>
> - Do you change it in your old account later? Then we may no longer carry that change over.
> - Did you delete or move it at your new provider? Then we may copy it again.
>
> If you have questions, or something is not right, reply to this email.
>
> Kind regards,
> [name]
> Ownpace

## Writing to the testers

The Alpha conditions promise the testers a mail at least 7 days before a reset or the end, and one
after a breach of their data. Write from `support@ownpace.eu`. Who the testers are is in live's
database, and one command prints every address at once, from live's own checkout:

```bash
cd ~/ownpace-live && ./deploy/compose/operator.sh testers
```

It ends with one line of addresses, separated by commas. Paste that line into **Bcc**, never into
To or Cc, and put the support address in To: showing testers each other's addresses is a breach of
their data, and goes in the breach register ([breach-procedure.md](./breach-procedure.md)).
`./deploy/compose/operator.sh testers --list` first names each address's organisation, its role,
and whether that person has signed in yet.

A tester is a person in an open organisation who has signed in, or whose request you granted and
who has not signed in yet. Left out, and counted on the first lines: your own operator address,
and people a tester invited who have not joined. Closed organisations, and removed, declined and
suspended members, are not read. It reads only, over the owner connection, and writes nothing.

Write Dutch first, then English. If live is lost, the command cannot run, and the support mailbox
is the list (*If the machine is lost during the alpha*, below).

## A tester's Google account: Google's list of test users

Live's Google client is in *Testing* for as long as the Alpha lasts (workplan 0140), and Google
then lets only the accounts on the project's list of test users give consent. A tester's own
Google account, and each Google account they connect for somebody else, goes on that list before
they connect it (0140 T0). One that is not on it is stopped on Google's own screen, before
Ownpace learns who it is: the tester sees Google's refusal and nothing of ours.

Where, in Google's console, with the labels as Google's page *Configure OAuth* spells them (read
2026-12-25):

1. Sign in to the Google Cloud console as the account that owns live's Google project, and choose
   that project in the bar at the top. It is the project whose **Clients** page lists the client ID
   live's `.env` names (`GOOGLE_OAUTH_CLIENT_ID`).
2. In the console's menu: **Google Auth platform**, then **Audience**. The user type there is
   *External*, and the publishing status *Testing*.
3. Under **Test users**, press **Add users**, enter the address, and press **Save**.

The older guides here call the place *APIs & Services → OAuth consent screen*. Google's page
calls it the Google Auth platform, and *Audience* is the page of it that holds the user type and
the test users.

The list is the project's, and every client in the project shares it. Keep the note of which
address you entered for whom (0140 T0): an erasure takes them off again (*Their Google
addresses*, under *Access, and the part only they can do*, below). While the client is in
*Testing*, a consent ends after seven days (0140, read from Google on 2026-11-08). The list is
held to a hundred addresses; that number, and whether an address taken off frees a place, are not
read from Google's own page yet (`docs/google-oauth-verification.md`, §4b).

## The support mailbox: what goes after 6 months

Privacy §9 says when mail in `support@ownpace.eu` is deleted. Nothing does that
by itself, and nothing here can read that mailbox to remind you, so do it **once
a month**, from your own calendar.

| Mail | Deleted |
|---|---|
| Support mail, problem reports and link reports, with your answers; the notice of a request for access you declined | 6 months after the question or the problem was resolved |
| The copies of mail the service sent: sign-in codes, summaries, notices, the mail to people something was shared with | 6 months after what it was about was resolved; a mail that asks nothing of anybody, 6 months after it was sent |
| The notice of a request for access you granted, your answer to it, and the copy of an invitation | 6 months after the end of the Alpha, and not before: together they are the list of testers (*Writing to the testers*) |

1. **When a question is resolved, show it.** Resolved is when nobody has to do
   anything any more. Move the thread to a folder of its own, *Resolved*: the
   date of its last mail is the date you count from.
2. **Each month, look for mail older than 6 months**, in every folder, *Sent*,
   *Archive* and spam included. Delete a thread whole, once its last mail is
   older than that. Leave a question that is still open, whatever its age, and
   the third row's mail.
3. **Empty the trash.** A mail in the trash is still in the mailbox. A mail
   program on a computer or a phone of yours that keeps a copy has to lose it
   too.
4. **Six months after the end of the Alpha**, delete the third row's mail, once
   the mails the Alpha conditions promise have gone out. The day the Alpha ends
   is the day of the switch ([ending-the-alpha.md](./ending-the-alpha.md)).

## The service's own numbers

How many people asked to be let in, how many organisations and members there are, and how many
migrations and checks ran, in all and over the last 30 and 7 days, from live's own checkout
(workplan 0184):

```bash
cd ~/ownpace-live && ./deploy/compose/operator.sh numbers
```

Each block counts one kind of thing by its state, and the windows count from the moment you run
it: an access request by when it was sent, an organisation by when it was made, a member by when
they joined (or were let in or invited), a migration run by when it was queued, and a check by
when it started. The organisations and memberships an operator is in are counted beside them, so
your own tests are not read as testers. It prints counts only, no name, address or id; it reads
in one READ ONLY transaction over the owner connection and writes nothing.

**On the support page too** (workplans 0183 and 0184, 2026-12-21): the *Numbers* card on
Support's first screen shows the same blocks, read through the view `support_numbers` (managed
migration 0073) at each opening of the screen, and beside them the website's visits a day for the
last 28 days, with today so far and the totals of the last 7 and 28 days, from the day totals
`site-visits.sh` writes (*Counting visits to the website*, above). Only a platform operator gets
it: the views serve anybody else no row, and the route answers them 404. It reads in a READ ONLY
transaction and writes no support read: the numbers are of nobody. On the OTA stack the card says
the site is never counted there.

**The numbers are private** (0184, decision 5): keep them out of every issue, pull request,
commit, the public repository and the business repository. A public record may say that you
read them, and when, never what they were. The website's visits are counted from the site's own
log instead (*Counting visits to the website*, above).

## If the machine is lost during the alpha

Live keeps no backups during the alpha, so a lost machine takes with it everything only that
machine held ([workplan 0134](./workplans/0134-no-backups-during-the-alpha-said-truthfully.md)):

- live's database: the organisations, their members, connections and stored credentials, the
  migrations and their settings, run history, pending decisions, the audit log and the access
  requests;
- every sign-in identity (live's `zitadel` database, on the same server);
- live's `.env`, with its keys and passwords, unless you keep a copy off the machine (0134 T4);

A tester loses their setup and a first pass, not their data. Their mail, calendars, contacts and
files are still in their old account, and the copies already made stay in their new one. A
migration they set up again adopts what the target already holds and reads the whole source once.
What it adopts no longer follows the source, and what they deleted or moved on the new side comes
back, as it does after deleting a migration and setting it up again. The grants and app passwords
they gave survive at their providers, and they withdraw them.

**Losing live's `.env` alone is worse for testers than losing the machine.** Every stored
credential becomes unreadable, so every tester reconnects every account. Every identity is
stranded, so the identity provider starts again and every tester registers again. The copy off the
machine (0134 T4) is what prevents it.

What you do:

1. Tell each tester, with the alpha conditions' paragraph on backups. The support mailbox is the
   list of testers (0134 T4; the owner, 2026-11-29): the request each of them sent you reached
   it, and so did the copy of each invitation the service sent from it.
   `operator.sh testers` cannot help here, since it reads live.
2. Bring live up again as 0132 T1b to T1e do, with the copy of live's `.env` if you have one.
   A new identity provider reads its `ZITADEL_PAT_EXPIRY` date once, at its first start, and
   refuses to start on a date already past. The line can stay as it is: the bring-up
   (`seed_pat_expiry`, `deploy/compose/env-read.sh`) writes a fresh date into it before that
   start when it is empty, past or not a date, and keeps one still ahead. If the old machine
   could be in someone else's hands, replace every value instead: nothing depends on the old
   ones any more, and the OAuth client secrets are replaced in each provider's console.
3. Grant each tester again as they come back.
4. Record the date and what was lost in 0134's Status block.

Never squash either migration chain during the alpha (`scripts/squash-migrations.sh`). For the
testers a squash is the same as a lost database: the runner refuses the old chain, and a database
with real data is restored from a backup, never dropped.

## Rotating the credentials key

Every stored credential (a mail password, a refresh token, an app password) is encrypted under
`SECRET_ENCRYPTION_KEY` in the stack's `.env` ([`docs/cryptography.md`](./cryptography.md)). From
alpha.32 each one names the key that wrote it, by an id derived from the key (format 2), and a
deployment can hold one previous key, `SECRET_ENCRYPTION_KEY_PREVIOUS`, while a rotation moves the
rows off it ([workplan 0186](./workplans/0186-the-credentials-key-changed-and-no-credential-lost.md);
ADR-0037 decision 4). Nothing prints a key; every step names keys by id.

**When:** on a suspected exposure of the key (it appeared in a log, a screenshot, a paste, or a
machine that held `.env` left your hands), and otherwise when you choose. Never by changing the
variable by hand: rows under a key nobody holds any more are lost, which is what happened on
2026-09-08.

**Where:** from the stack's own checkout. Live: `~/ownpace-live`, a step of its own, never in a
deploy's window (0186 decision 5). The OTA stack: `~/ownpace-managed`, which rehearses it first.
No E2E lane rotates a key, and `rotate-secret-key.sh` refuses to run `begin` or `retire` in CI.

**On the OTA stack, two things first** (its rehearsal of 2026-12-20, 0186 T7):
- The checkout must be at the commit the stack runs: the bring-up in step 5 builds the api, web
  and worker images from it, while the nightly gate builds from the runner's own checkout. Compare
  `git rev-parse HEAD` with the api's `OPENMIG_COMMIT`; if they differ, check out that commit and
  run `pnpm install --frozen-lockfile` before step 1.
- The self-hosted runner is stopped while `begin`, `retire` or a bring-up runs. An E2E (managed)
  run copies the persisted `.env` in at its start and back at its Fill step, so one that overlaps
  `begin` would put the old key back alone and lose the new one from the machine.

That stack's pass, in steps 8 and 9, is an E2E (managed) run on `main` with the runner back on:
`live-pass-check.sh` refuses it.

1. Copy `.env` off the machine, as before any change to it.
2. Start the hold (the support screen, *Hold new passes*) and wait for the drain. `begin` does not
   need it to be safe: until the bring-up the running processes keep the old key and every write
   is under it, and the job moves those rows too. The hold keeps the window quiet.
3. `./deploy/compose/rotate-secret-key.sh begin --dry-run`, then
   `./deploy/compose/rotate-secret-key.sh begin`. It refuses while a previous key is already
   held, while `operator.sh secrets` finds rows no key reads (they were lost before; once you have
   read the list, `--accept-unreadable=N` with exactly that number), and while the api or the
   worker holds other keys than `.env` names. On live it takes the copy first
   (`copy-before-update.sh take <the running tag>`), the way back if the new key is lost; the OTA
   stack keeps no copy. A copy older than this `begin` is refused: `take` keeps a deploy's copy
   until its update is proven and takes no second one, and that copy holds the databases from
   before the deploy, so restoring it for a lost key would undo the update and everything done
   since. Let it go first (*The copy before an update*, above), then `begin`. Then it makes a new
   key on the machine, moves the current one to `SECRET_ENCRYPTION_KEY_PREVIOUS`, writes both in
   one write, and prints the two ids.
4. Copy `.env` off the machine again: it now holds the only copy of the new key.
5. The bring-up, from the same checkout (`./deploy/compose/bootstrap-managed.sh --only app`): the api and the
   worker are recreated with both keys. Then `./deploy/compose/rotate-secret-key.sh check`: both
   hold `current <new id>, previous <old id>`. It asks Docker which keys the two containers were
   started with, so it answers the same days later, when `retire` asks it. If one does not,
   `./deploy/compose/check-env-agreement.sh --fix deploy/compose/.env`, the bring-up, `check` again.
6. `./deploy/compose/operator.sh secrets rotate`: every row onto the new key, one row at a time,
   under the row's lock, written only if it still holds what was read, so a pass writing a
   Cirrux token back at the same moment is never overwritten. It prints counts per column, and
   the id and label of every row no key reads. Stopped (Ctrl-C, a dropped connection), run it
   again: it carries on. It exits 1 while a readable row is left behind.
7. `./deploy/compose/operator.sh secrets`: per column, *format 2 under the current key* for every
   row, *under the previous key: 0*, *format 1: 0*, apart from rows no key reads, listed.
8. Lift the hold. A pass succeeds (`./deploy/compose/live-pass-check.sh` on live; on the OTA
   stack, an E2E (managed) run on `main`).
9. When no copy of the databases needs the old key: `./deploy/compose/rotate-secret-key.sh retire
   --dry-run`, then `retire`. It refuses while a row needs the previous key, and while a copy is
   kept in `copy-before-update`'s directory: that copy holds rows under the old key, and restored
   without it every credential in it is unreadable. The copy goes once its update is proven or
   after day 6 (*The copy before an update*, above); `copy-before-update.sh delete` does not count
   a rotation as an update, so a copy taken by `begin` goes after day 6, or sooner when you remove
   its directory yourself once the rotation is shown to work. Then the bring-up,
   `rotate-secret-key.sh check` (both hold `previous none`), a pass, and **remove the old key from
   the copy of `.env` kept off the machine**. Until then it is kept as carefully as the current
   one.

**In an emergency** (the key is suspected exposed while a previous key is still held, so `begin`
refuses): `operator.sh secrets rotate` first, then
`./deploy/compose/rotate-secret-key.sh retire --give-up-the-copy`. It still refuses while a row
needs the previous key, skips only the copy's condition, and says what it gives up: the copy
taken at the last `begin` stays, but a restore from it means every credential in it is entered
again. Then `begin` at once, from step 3.

| What went wrong | The way back |
|---|---|
| The job stopped halfway | Run it again; both keys are held, everything reads |
| A row changed under the job | Counted; run it again |
| A row no key reads | Lost before the rotation: the credential is entered again |
| `check` says the api and the worker differ | `./deploy/compose/check-env-agreement.sh --fix deploy/compose/.env`, the bring-up, `check` |
| The new key is lost while the old one is still held | Restore the copy taken at `begin`; the old key reads it |
| Anything nobody foresaw, before `retire` | Swap the two values in `.env`, the bring-up, `operator.sh secrets rotate`: every row moves back under the old key, in format 2 |

**One-way:** `retire`, once the old key is gone from `.env`, from the copy off the machine and from
every copy of the databases. After that nothing under it reads again. And alpha.32 itself: it
writes format 2, which no earlier release reads (`deploy-live.sh --dry-run` says *one-way*).

## Upgrade

**Once, before the upgrade that brings `WEB_BIND` into `managed.yml`:** every port answers on
loopback unless its `*_BIND` adds an address. On a stack whose public names are
routed through a front, set `WEB_BIND` and `ZITADEL_BIND` in `.env` to the address the front
connects to, first, or the names stop answering. `STATUS_BIND` too where a status name is routed
or the status page is opened over the mesh. Each is one IPv4 address, never a
name. The site is not upgraded with the stack: it keeps its old publish until `WWW_BIND` is set
in the `.env` beside `www.yml` and `docker compose -f deploy/compose/www.yml up -d` runs from the
updated checkout. A bind on a mesh address also ties the container's start to that address after a
reboot. `docs/managed-bring-up.md`, *Which address a port answers on*, has the detail and the
remedy.

**Which stack decides how:**

- **`ownpace-live`** moves only to a release tag, by hand, with
  `./deploy/compose/deploy-live.sh <tag>` from `~/ownpace-live`: the hold, the drain, the tag, the
  bring-up without the demo, the checks, and then you lift the hold. The steps are in
  `docs/managed-bring-up.md`, *Updating a running deployment*, and `docs/release.md` §5. Never
  `git pull` there. Around it, `./deploy/compose/deploy-check.sh before <tag>` (right before),
  `after <tag>` (right after) and `afternoon <tag>` (after the first daily duties) say, one short
  line per check, whether live is as it should be, and end `ALL OK` or with what stopped them; the
  bring-up's *A deploy, step by step* has the twelve steps, and the command for `before` while
  live runs a release that has no such script (alpha.37 or earlier; workplan 0187). **The deploy from
  `v0.2.0-alpha.2` or earlier to `v0.2.0-alpha.3` or later runs twice**: the first run is the
  older checkout's script, which says `NODE_ENV: the api container could not be asked` and exits 3,
  though live has moved to the tag; then `git checkout -- apps/worker/package.json` and the same
  `deploy-live.sh <tag>` again, which says it took. The bring-up's section *The deploy from
  alpha.2 to alpha.3 runs twice* has the exact lines. The tag is cut by the Release workflow
  (`docs/release.md` §2), dispatched from the Actions tab: it reads the nights and the gates, waits for your approval, tags, publishes
  in order and verifies, all on GitHub's runners and never on this box. Its message names the run
  that proved it, for the deploy log. Pushing a tag by hand is the break-glass path.
- **The OTA stack** (`~/ownpace-managed`) is deployed by the nightly gate, from `main`. By hand, the
  pull sequence in the same section of the bring-up.

On either, this is what an upgrade does and does not do:

1. On live, `deploy-live.sh` takes the copy before the update itself
   ([above](#the-copy-before-an-update-ownpace-live)); make no dump by hand there, since nothing
   would delete it. `./deploy/compose/deploy-live.sh --dry-run <tag>`, with the hold on, says
   first whether the deploy is one-way, moving nothing; the copy matters when it is. On the OTA
   stack nothing backs the database up for you: dump it first (above) if you want a way back.
2. Migrations are not a separate, gated step. The API applies them when it starts
   (`runMigrations`, behind an advisory lock). They are linear and idempotent, and a runner applies
   only unapplied versions. An older build refuses to start on a schema newer than it knows, so a
   deploy that added a migration only goes forward. On live, `deploy-live.sh` says so before you
   lift the hold: *one-way* or *reversible*.
3. Watch health checks and per-tenant run success after it.
4. Roll forward: a fix and a new tag. If a release misbehaves and cannot be fixed forward, restore
   from a backup rather than reversing schema.
5. A new pin of the identity provider, Mailpit or Nextcloud
   starts with reading what that version sends its makers by default: Zitadel's daily report,
   for one, is on unless switched off. The switches are written in `managed.yml`,
   and `scripts/a-service-that-phones-home.unit.test.ts` fails until the row for that image names
   the new version. The demo's Nextcloud has no switch yet: its update check, app store and
   connectivity check stay on, because a hook that set them off made the demo's first CalDAV
   write answer 500 in E2E (managed). It holds fixtures only and is not on live; switching them
   off needs a check that the demo's DAV writes still work.
   `docs/managed-bring-up.md`, *Nothing phones home*, has each switch, where it was read, the
   command that applies it to a running stack, and the check to run after the upgrade.
6. A deploy that sits on one line for more than ten minutes (a `docker compose pull -q zitadel`
   that printed "Pulled" in 0.6s and never returned, say). Compose v5.0.x's progress, drawn
   in a terminal, can deadlock at the end of a command
   ([docker/compose#13639](https://github.com/docker/compose/issues/13639)), and the nights, with
   no terminal, never meet it. `bootstrap-managed.sh` and `deploy-live.sh` set
   `COMPOSE_PROGRESS=plain`, and the bring-up pulls that image only when the machine lacks it,
   stopping a pull after `ZITADEL_PULL_TIMEOUT` (600s). A deploy is started by the script of the
   tag live runs, so from a tag whose script lacks it, start a deploy as
   `COMPOSE_PROGRESS=plain ./deploy/compose/deploy-live.sh <tag>`. If one sits anyway, find what
   it waits on from a second terminal, reading only:
   `pgrep -af 'docker[ -](compose|run|create|cp|image)'`. End compose's own process, the line
   `…/cli-plugins/docker-compose compose …` (the `docker compose …` line in front of it passes no
   signal on while its output is a terminal), with `kill -TERM <its pid>`, and once more if it
   is still there five seconds later: a stuck compose may not act on the first
   ([#14114](https://github.com/docker/compose/issues/14114)). The bring-up then stops,
   `deploy-live.sh` says the deploy did not take and logs it, the hold stays on and the copy is
   kept, and the same `deploy-live.sh <tag>` run again goes forward from the checkout it left.

## Grant links: who granted what

A grant link (see [grant-links.md](./grant-links.md)) lets somebody connect their own Google
account to a tenant's migration. Every grant is recorded in `audit_log`: which link, which
account granted, and which destination, with the tenant and the moment as the row's own. This
is where to start when somebody reports a link they did not expect.

```bash
docker compose -f deploy/compose/managed.yml exec -T postgres psql -U openmigrate -d openmigrate -c \
  "SELECT at, tenant_id, action, detail
     FROM audit_log
    WHERE action IN ('mapping.granted', 'mapping.grant_refused', 'mapping.grant_withdrawn')
    ORDER BY at DESC LIMIT 50;"
```

- **`mapping.granted`**: `detail` holds `mappingId`, `linkId`, `account` (the Google account that
  granted, which is always the one the migration names) and `to` (the destination's kind, host
  and account). It is written in the grant's own transaction, so a grant without a record, or a
  record without a grant, cannot exist.
- **`mapping.grant_refused`**: somebody signed in with another account (`another_account`), or
  Google did not say who signed in (`unconfirmed`), or the migration names no account any more
  (`no_named_account`). Nothing was stored and the link still works. **The address that signed
  in is deliberately not kept**: it belongs to somebody who granted nothing, and `audit_log` is
  never pruned. Several refusals on one `linkId` mean the link is being tried by the wrong
  person or with the wrong account.
- **`mapping.grant_withdrawn`**: the person took the grant back from their progress page,
  actor `progress-link`. `detail` holds `mappingId`, `linkId` (the
  progress link it was pressed on) and `atGoogle`: `revoked` when Google confirmed it, including
  a token Google already considered dead, or `not_confirmed` when Google refused or could not be
  reached. Either way the token was deleted here in the same transaction, and
  `mailbox_mapping.grant_withdrawn_at` was set: nothing reads that account, on any credential,
  until a new grant clears it. The owner's migration page says so; `not_confirmed` means the
  person was sent to remove the app from their Google account themselves.

The link id is the part of a grant link's URL before the dot, so a link somebody forwards to you
can be found in `mapping_link` and in these rows without the rest of it.

**A person's link** (ADR-0035) is the one an owner makes, for all of a
person's migrations. Its URL reads `…/grant/p.<link id>.<secret>`, its row is in `person_link`
(managed), and it writes the same three rows, with `personLinkId` in place of `linkId`: one row
for each migration its grant landed on, refused on, or was taken back from. A migration's own
link (`mapping_link`) is no longer made, and one sent before keeps working until it expires. A
person's link made while every account of theirs was connected asks each again
(`person_link.asks_again`, a name for each account it still waits for).

### When a link is reported

The person holding a link can report it from the grant page or the progress page. A report
arrives on the helpdesk of bring-up step 8f as a ticket
titled *Ownpace: a grant link was reported*, or *a progress link*, or *a person's grant link* or
*a person's progress link*. Its one article is an
internal note. Without a helpdesk, as on live during the alpha, it arrives as a mail to the
support mailbox with the same title and note, and with no Reply-To: to answer, write a new mail
to the reply address the note names, and leave the facts out. First come the facts, from the
rows, one line each:

- the link's id, the organisation and the migration with their ids and state;
- who issued the link, from, to, and whether access was given;
- for a person's link, the person's id instead, and each migration of theirs on a line of its own,
  with its state, from, to and access;
- the reply address, which they typed and nobody verified, or *none* when they left none. A
  report without one is filed under the helpdesk user your `ZAMMAD_TOKEN` belongs to, and
  cannot be answered.

Then, under *What they wrote*, the reporter's own words. Anything shaped like a fact below that
label is theirs. The organisation typed its own name, accounts and host, and may be who the
report is about, so a line break in any of them is written as a space.

What happened with that link is in the rows above:

```bash
docker compose -f deploy/compose/managed.yml exec -T postgres psql -U openmigrate -d openmigrate -c \
  "SELECT at, action, detail FROM audit_log
    WHERE detail->>'mappingId' = '<migration id>' ORDER BY at;"
```

A report changes nothing by itself. The organisation's owner can revoke a person's link on the
person's page, and a migration's link sent before on the migration's page, so ask them first.
When it looks like abuse and they cannot be reached, switch a live link off at the database,
which is what **Revoke** does. A person's link is in `person_link`:

```bash
docker compose -f deploy/compose/managed.yml exec -T postgres psql -U openmigrate -d openmigrate -c \
  "UPDATE person_link SET revoked_at = now() WHERE id = '<link id>' AND revoked_at IS NULL;"
```

and a migration's in `mapping_link`:

```bash
docker compose -f deploy/compose/managed.yml exec -T postgres psql -U openmigrate -d openmigrate -c \
  "UPDATE mapping_link SET revoked_at = now() WHERE id = '<link id>' AND revoked_at IS NULL;"
```

It also stops a sign-in already in progress. It records nothing in `audit_log`, so say on the
ticket that you did it. It does not take back access already given: only the person can, from
their progress page (**Withdraw access**), or in their Google account.

## Acceptance: who accepted which version

While the deployment runs the Alpha (`OWNPACE_STAGE=alpha`, which live sets)
and no text is still a draft, every person who signs in accepts the Alpha
conditions, the privacy policy and the terms before anything else, and the
service records it (terms §1, Alpha conditions §2, privacy §4.4). One row per
person, text and version, per organisation, with the language the screen
showed and the time, in `legal_acceptance` (managed
migration 0032). Until a person has accepted the current versions, adding a
connection, giving one a new key, creating a migration and issuing a grant link
answer 409 `conditions_not_accepted`, so none of their access is stored before
it. Without the setting nobody is asked and nothing is refused.

**While any text is a draft, nobody is asked either** (`LEGAL_DRAFTS` in
`packages/managed/src/legal-versions.ts`). A draft's number is the one its final
text will carry, so an acceptance of it would be recorded as the final's. The
API says which at start, in its log:

```bash
docker compose -f deploy/compose/managed.yml logs api | grep -F '[api] ' | grep -iE 'accept|draft'
```

`[api] OWNPACE_STAGE=alpha, but privacy 1.2 and terms 1.3 are drafts: nobody is
asked …` means nobody is asked yet; `[api] asking every member to accept …`
means they are. Nothing is logged with the setting off.

```bash
docker compose -f deploy/compose/managed.yml exec -T postgres psql -U openmigrate -d openmigrate -c \
  "SELECT a.accepted_at, a.tenant_id, m.email, a.document, a.version, a.language
     FROM legal_acceptance a
     LEFT JOIN tenant_member m ON m.tenant_id = a.tenant_id AND m.user_id = a.subject
    ORDER BY a.accepted_at DESC LIMIT 50;"
```

- **The versions asked for** are `LEGAL_VERSIONS` in
  `packages/managed/src/legal-versions.ts`, the numbers on the texts' *Version*
  lines. `scripts/a-version-the-tester-accepted.unit.test.ts` fails when a
  text's number, or whether it is a draft, differs from the constant, and when
  a final text's words change under the same number (`ACCEPTED_WORDS`), so a
  changed text gets a new number, in one commit with the constant. After that
  deploy, every tester meets the screen again, and their doors refuse until
  they accept; the old rows stay beside the new ones.
- **The screen** comes up on load only in a web bundle built with
  `VITE_OWNPACE_STAGE=alpha` (live's). Any bundle brings it up when a door
  answers 409 `conditions_not_accepted`, so a version that changes while
  somebody has the app open is asked for at their next press, without a
  reload.
- **Nothing on the request path can change or delete a row**: `app_user` may
  only insert and read, and an insert must name a member of that organisation.
  Do not edit one as the owner either: it is the record of what somebody
  agreed to.
- **A member who leaves** keeps their rows: removing the membership deletes
  nothing here, the organisation keeps who agreed to what until its data is
  erased (privacy §9's row), and a member invited back is not asked again for
  a version they accepted there.
- **Erasure**: the rows go with the organisation (`PURGED_TABLES`), because
  privacy §9 keeps the account, which §4.4 says includes this record, until the
  data is erased. The copy before an update can still hold it for at most 7
  days, as privacy §9 says of all erased data, and the erasure receipt keeps
  only how many rows went
  (`purged_counts.legal_acceptance`).

## Sign-in accounts nobody let in

Anybody can create an account at the sign-in page: organisation registration is
off, self-registration is not. Such an account opens nothing
until you grant a request for its address, but the identity provider keeps a
name, an address, a password hash and sessions for it, and privacy §9 keeps it
30 days. The account of a member removed from an organisation goes too, 7 days
after the removal (privacy §9). From the stack's checkout:

```bash
./deploy/compose/idp-strays.sh            # lists them; removes nothing
./deploy/compose/idp-strays.sh --remove   # removes what it lists
```

It lists an account with no membership, no operator row, and no open access
request or invitation for its address, older than 30 days by the provider's own
date. An address compares without case. The provider's own members (the first
human, the organisation's managers) are never listed. Nor are three more:

- **An account that was let in and removed less than 7 days ago.** Removing a
  member, on the Team page or with `operator.sh leave`, deletes the member row
  and records `member.removed` in `audit_log` with the subject in
  `detail.userId` (neither record carries an address); the row's own
  time, `at`, says when. Privacy §9's 30 days are for an account *that we never
  let in*; such an account was let in. The script keeps it while the newest
  removal recorded for it is younger than 7 days, the erasure window's number.
  From 7 days on it lists it, however young the account itself is, and whether
  or not the provider gives it a creation date: the 7 days count from the
  removal, and the 30 from creation do not apply. Every other condition still
  does, so a former member who is a member again anywhere, an operator, or holds
  an open request or invitation, keeps the account. Its line says how long ago
  the removal was. An erasure deletes the organisation's audit rows, so after a
  purge it is weighed like any other: listed 30 days after it was created, and
  never with no creation date. An organisation closed with a window of 0 can be
  erased less than 7 days after a removal; *Tenant offboarding*, below, removes
  such an account at the purge.
- **An account of another organisation at the provider.** Only accounts whose
  `details.resourceOwner` is the organisation the provisioning token belongs to
  (`GET /management/v1/orgs/me`) are weighed.
- **An account with a membership or a user grant at the provider,** given by
  hand in the console. Each account the rest would list is asked for both, and
  an answer is read as the provider counts it: the larger of its list and its
  `details.totalResult`.

It refuses, removing nothing, when a read fails or comes back in a shape it does
not know: the record of removals (a line that is not a subject and a time), the
account listing (a page with accounts and no count, an empty page before the
count is reached, or a count below the accounts already given), and a
membership or grant answer that counts roles and lists them under another name
or not at all. It also refuses when the database names people none of whom has
an account at this provider, and, with `--remove`, when the database has no
operator row. Live has one from *Become the operator*
(`docs/managed-bring-up.md`) on; a database without one is emptied or another
stack's, and every tester would look like a stranger. Listing without
`--remove` still works on a fresh stack, and says why `--remove` would refuse.
The database is read at the machine, on the owner's connection (`psql` as
`POSTGRES_USER` in the stack's `-db` container), because `audit_log` and
`tenant_member` force row security and `app_user` sees one organisation at a
time. A removal's line names the account's id, never its address. Workplan 0135
T8 has the rule, and why each part of it is there.

**After live's database is reset or restored while the identity provider keeps
its accounts,** hold the duty until the members are back. *Become the operator*
comes first, so the operator row is back before anybody else is, and the script
cannot tell such a database from one whose testers' organisations were all
erased: it takes every tester older than 30 days for one nobody let in, up to
20 a day. Before the reset, turn the daily duties off
(`systemctl --user disable --now ownpace-box-duties.timer`, as
`docs/managed-bring-up.md` says), and run
`./deploy/compose/setup-zitadel.sh --token-only` by hand at least every three
days while they are off. Turn them on again
(`systemctl --user enable --now ownpace-box-duties.timer`) once
`./deploy/compose/idp-strays.sh` lists nobody who was let in. When the machine
itself is lost, the provider's accounts go with it (*If the machine is lost
during the alpha*), and there is nothing to hold.

On live it runs once a day, as `--remove --at-most 20`, among the daily duties
(`docs/managed-bring-up.md`, *Live's daily duties*). A day with more than 20
removes none and fails the duty `strays`: list them, and if they are right,
remove them by hand with `--remove`.

## A sign-in account locked by wrong passwords

Ten wrong passwords in a row lock an account at the identity provider, and so do
ten wrong codes from an authenticator app. Each count starts again after a
correct one, the passwords' also after a reset. Codes are asked only after the
password was right, so codes that lock an account say that somebody has its
password: ask the person to change it.
Nothing unlocks it by itself: the provider's lockout policy says the person
*"has to be unlocked by an administrator afterward"*, which during the alpha is
you. Anybody who knows a tester's login name can lock that tester out by
guessing, so a tester who writes that they cannot sign in although the password
is right may be locked. Somebody who signs in only through Google or Microsoft
has no password here to lock.

**In the console**, signed in as the first human or an operator: the person's
account at `<issuer>/ui/console` (Support's People links go straight there),
then its unlock action. Its state reads *Locked* until you do.

**Or with the provisioning token,** from the stack's checkout. The token is read
into a variable and never printed; the listing gives each locked account's id
and address, and the unlock answers `{"details":…}`:

```bash
JWT_ISSUER="$(sed -n 's/^JWT_ISSUER=//p' deploy/compose/.env)"
PAT="$(docker compose -f deploy/compose/managed.yml run --rm -T zitadel-machinekey cat /machinekey/pat.txt | tr -d '\r\n')"
curl -sS -X POST "$JWT_ISSUER/v2/users" -H "Authorization: Bearer $PAT" \
  -H 'Content-Type: application/json' \
  -d '{"queries":[{"stateQuery":{"state":"USER_STATE_LOCKED"}}]}' \
  | jq -r '(.result // [])[] | "\(.userId)  \(.human.email.email // .username)"'
curl -sS -X POST "$JWT_ISSUER/v2/users/<userId>/unlock" -H "Authorization: Bearer $PAT" \
  -H 'Content-Type: application/json' -d '{}'
unset PAT
```

`POST /v2/users/{userId}/unlock` is the user service's `UnlockUser`
(`proto/zitadel/user/v2/user_service.proto` at v4.19.4); it refuses an account
that is not locked. An empty listing means nobody is locked. Unlock only an
account whose owner asked you to, by the address they wrote from: an unlock
gives the next guesser ten more tries. The numbers are
`SIGN_IN_LOCKOUT_PASSWORDS` and `SIGN_IN_LOCKOUT_CODES` in
`deploy/compose/setup-zitadel.sh`, the same in `managed.yml` for a fresh
instance.

## Somebody in two organisations

An account belongs to one organisation. The app cannot let a person choose yet, so somebody in
two could open neither: every screen refused them. Since 2026-12-23 no door adds a second one.
*Join* on an invitation, *Grant access* on a request and a recommendation's code each refuse it
before anything is written, and say so. The refusals of the first two carry the code
`already_in_an_organisation`.

**One of their own that holds nothing gives way by itself,** since 2026-12-24. When the only
organisation somebody is in is their own, with nobody else in it or invited to it, and it holds no
account, person, invoice, billing details, payment method or recommendation given, *Join* takes
them out of it and into the one that invited them; the invitation says so before the press. Nothing
is erased. Their own stays as it is, with nobody in it, and its record holds a `member.removed`
whose `via` is *Join, on an invitation to another organisation*. `operator.sh check empty-tenant`
lists it with what it holds, and prints the command that removes it. What follows is for an
organisation that does not give way.

**When a grant is refused,** the queue names the organisation the address is in, or is invited to.
Ask the person which one they want. For that one, decline the request with *Email them if you
decline* unticked, since the refusal it mails is not what is so. For one of their own, the other
has to end first.

**When a person writes that they want another organisation, or that every screen tells them they
are in more than one,** one of the two has to end. List them by the account's subject, which ends
the address of the page their name on *Support* opens at the sign-in service:

```bash
./deploy/compose/operator.sh memberships <subject>
```

Ask which one they keep. How the other ends depends on who else is in it:

- **Others are in it, and one of them is an owner.** An owner of it removes the person: *Team*,
  *Remove* on their row.
- **They are alone in it.** Close it with a window of `0`, as *Tenant offboarding* below says,
  once they have confirmed that it may go. This erases what the organisation holds here: its
  migrations, its connections and its reports. Nothing at their providers is touched. The hourly
  purge, at :23, ends the membership with it; until then they are still in two. **One they closed
  themselves, with days left to reopen it, counts until its purge too**, and a second close is
  refused: reopen it first, then close it with `0`.
- **They are its only owner, and others are in it.** Nothing here ends that one. Leave it as it
  is, and end the other.

`operator.sh leave` is not the way: it ends an operator's own membership and refuses anybody
else's, because that is their organisation's owner's to end. After it, or after the purge, an
invitation they could not accept is still open: they sign in again and press *Join*.

## The language of an organisation from before 2026-12-23

An organisation's mails go out in its own language, *Language* on its *Team* page. Since
2026-12-23 a new one begins in the language its first person asked in, or used at the door for
their code. The older ones began with none, which is English, also when their person asked in
Dutch. This shows which those are, once live runs a release with the change:

```bash
docker compose -f deploy/compose/managed.yml exec -T postgres \
  sh -c 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
BEGIN;
UPDATE tenant t
   SET settings = jsonb_set(t.settings, '{notifications}',
                    coalesce(t.settings->'notifications', '{}'::jsonb) || '{"locale": "nl"}'::jsonb)
  FROM access_request r
 WHERE r.tenant_id = t.id AND r.state = 'granted' AND r.locale = 'nl'
   AND t.settings->'notifications'->>'locale' IS NULL
RETURNING t.id, t.name;
ROLLBACK;
SQL
```

As it stands it changes nothing: it lists the organisations it would set to Dutch, and undoes it.
When the list is right, run it again with `COMMIT;` in place of `ROLLBACK;`. An organisation that
names a language already is left alone: whoever saved *Language*, or how often the summary comes,
on the Team page chose it. Whatever else the settings hold stays, and a second run finds nothing.

## Searches and downloads on the support screens

Every support-screen read is a `support_read` row (managed migration 0009), and
an erasure deletes the ones that name the erased organisation. The ones that
name none stay: a search by address (`people`), a download of the audit log
(`audit_export`), the organisation list (`tenants`), the invoices kept after an
erasure (`retained_invoices`), a log page not filtered to one organisation
(`log`). Privacy §4.5 and §9 delete them 12 months after they were recorded.
From the stack's checkout:

```bash
./deploy/compose/support-read-prune.sh            # counts them; deletes nothing
./deploy/compose/support-read-prune.sh --delete   # deletes them
```

It deletes the rows with no organisation (`tenant_id IS NULL`) recorded more
than 12 months ago, and nothing else: a row that names an organisation goes with
that organisation's erasure, whatever its screen. It runs `psql` as the
database's owner in the stack's own Postgres container, because `app_user`, the
role every request runs as, cannot delete from this log: 0009 grants it `SELECT`
and `INSERT` on it and revokes `UPDATE` and `DELETE`, and its row security is
forced with no policy for `DELETE`. As `app_user`, a `DELETE` answers
`permission denied for table support_read`. The purge of closed organisations
deletes an erased organisation's rows; it runs as the tasks' system role,
`ownpace_system` (0138 T3 step 2), whose grant on this log is
`SELECT` on `tenant_id` and `DELETE`: it can pick rows by organisation and never
by their age (it could still delete every row with no organisation at once), and
the purge is the only task that deletes here. The 12-month prune picks rows by
age, so it stays here, at the machine, on the owner's connection. Forced row
security applies to the table's owner too, so an owner that is neither a
superuser nor `BYPASSRLS` would delete nothing and say "deleted 0" every day:
before it counts or deletes, the script asks, in the same call, and stops with
*"does not pass row security"* if not. Today's `POSTGRES_USER` is a superuser.
It prints a count, never an operator, a query or an organisation.

On live it runs once a day, as `--delete`, among the daily duties
(`docs/managed-bring-up.md`, *Live's daily duties*), as the duty `searches`.
When that duty fails, its words are in the journal
(`journalctl --user -u ownpace-box-duties -n 200 --no-pager`); run the script
without `--delete` once the cause is fixed.

## Holding one organisation

Stops one organisation's migrations while everybody else's go on (workplan 0143 T2d, from
alpha.43 on). For when something of theirs looks wrong and must not go on while you look, or when
they ask you to. When others could be touched as well, hold everybody instead (*Hold new passes*;
the bring-up guide's *Draining first*).

On **Support**, open the organisation, then *Hold this organisation*. Type what its members will
read, or leave it empty: then each of them reads our own sentence, in their own language. One press
holds it, and *Lift the hold*, in the same place, lifts it.

- **What stops.** None of its migrations starts a pass, and a pass under way hears it within about
  fifteen seconds, finishes the items it has begun and keeps what it copied. Every button of theirs
  that would start work answers `409 organisation_held` with the sentence, and nothing is
  remembered: they press it again after the lift. So does `jobs run` at the machine, without
  `--despite-hold`.
- **What does not.** A check, a count or a removal that was asked for before it is still done, also
  when it waits for its turn, and the part of a read-back that is running ends by itself: within
  the hour, as a rule. Links keep working: what somebody grants is kept, and the copying it starts
  begins after the lift. Pausing a migration is not refused either, so one that must stay still
  after the lift is paused first.
- **What its members see.** A note at the top of every page, *Copying is paused for your
  organisation* (*Het kopiëren is gepauzeerd voor uw organisatie*), with your sentence and since when.
  Nobody is mailed: write to them. Somebody who opens a link does not see it.
- **After the lift** what is due starts within a minute or two. Nothing of theirs was changed, so
  nothing has to be put back.
- **A grace period goes on counting** while they are held. A data type whose grace period ends in
  that time copied nothing since the hold began, so what reached the old account after it is not at
  the new one. Its line on the migration's Finish screen says when it ended; keeping it copying
  there, with the owner of the migration, brings the rest over. The mail that says the day before
  that it ends does not go while they are held. The morning job's log names the organisation, so
  tell them yourself.
- **What is kept.** Every hold on it, with who began it, who lifted it and what it said, and two
  lines in the organisation's audit log (`tenant.held`, `tenant.hold_lifted`). An erasure takes
  both, as it takes the rest.
- **A hold left on** keeps their migrations still for ever. The list on *Support* marks each held
  organisation *Held*, and on live the *Daily summary* says each morning how many there are and
  since when the oldest.

A closed organisation copies nothing, so there is nothing to hold; one that was held when it closed
is held still if it is reopened. By hand, when the app cannot be reached: the [incident
runbook](./incident-runbook.md#when-a-tester-reports-trouble-with-their-data), step 3.

## Tenant offboarding (GDPR right to erasure, §17)

> ⚠️ **Never `DELETE` the tenant row and let `ON DELETE CASCADE` do the rest.**
> The cascade takes `invoice` and `audit_log` with it, and Dutch tax law wants
> invoices kept for years, so it trades one legal obligation for another.
> `DELETE /api/tenants/:tenantId` returns **410** and names the endpoint below,
> for the same reason.

Ending the service is **commercial**; erasing the data is **legal**. They are
deliberately not the same button: the first is reversible and routine, the
second is neither.

### An export on request

Terms §11 (kept during the Alpha by the Alpha conditions §2) and DPA §10
promise **the migration records on request: what was copied, what could not be,
and why.** Privacy §10 promises what we hold about a person in a common file
format, and privacy §4.5 what our support log records about their organisation.
Until `operator.sh export` exists
([workplan 0155](./workplans/0155-the-migration-records-handed-over.md) T2),
you make it by hand, as below, so that two exports made by hand hold the same
columns. The texts set no deadline: aim at 7 days from the request, and the
GDPR's month applies to a request under privacy §10.

**Before the purge.** The records are the ledger's rows, and the purge deletes
them (`item` is in `PURGED_TABLES`). A closed organisation keeps them until its
window runs out, so a request that comes with a close is answered before then.
**With a window of `0`, make the export before you run `operator.sh close`**:
the hourly purge, at :23, erases the organisation at its next run. Once it has
run there is nothing left to export, and the first query below says that no
organisation has the id.

**What it holds, and what it never holds.** Per migration: every item the
ledger has, its outcome in words, and the reason when it was not copied; a
summary per migration and data type, with the counts; and what the support log
records about the organisation. **Of an account that a person connected through
their own link, how many items had which outcome, and no names**: the export
goes to the organisation, which the app does not show them either (ADR-0035
decision 5). Never a credential, a token, a connection's
configuration (`secret_ref`, `encrypted_credentials`, `config`, the mapping's
`*_config_override` and `source_secret_ref`), the providers' own identifiers
(`source_ref`, `target_ref`), and nothing of another organisation. The queries
below select named columns only; do not add `*` to one.

**Where it comes from.** The app already makes two of these documents per
migration, for a member of the organisation who signs in: the completion report
(`GET /api/migrations/:mappingId/completion-report`, *Download the report* on
the Finish page and the migration's page) and the confirmed list's CSV
(`GET /api/migrations/:mappingId/confirmed-list/export`), which for an account
that a person connected is counts as well. Neither is refused while the
organisation is closed, so a requester who can still sign in can download both
until the purge. You are not a member of their organisation, and
the support screens cannot show items, by design. So the export by hand is read
at the machine, on the owner's connection: `psql` as `POSTGRES_USER` in the
stack's own Postgres container, as *Sign-in accounts nobody let in* and
*Searches and downloads on the support screens* read. **Row security is not in
force there** (the owner is a superuser, `docs/rls-guide.md` §2), so every
query names the organisation, and that filter is the only thing that keeps
every other organisation's rows out of the file. The confirmed list's `state`
is derived in the query exactly as the app derives it (`rowFor` in
`packages/shared/src/confirmed-list.ts`, `ConfirmationStore.rowsFor`), so the
export never says `verified` of a row the app's list would not: nor of a copy
that was written again after it was checked, nor of one that waits for a change
of an address. `scripts/a-person-who-asks-what-we-hold.unit.test.ts` compares
the two over every case.

**1. The organisation, and where the file goes.** From the stack's checkout,
`~/ownpace-live` for testers. The organisation's id is read into the shell
rather than typed into a command, so it is in no line your shell's history
keeps, and it reaches the SQL as a psql variable, never pasted into it:

```bash
cd ~/ownpace-live
read -r -p 'Organisation id: ' TENANT
read -r -p 'Their address, for searches by it (Enter for none): ' ADDRESS

# Every question below is asked through `ask`: psql as the database's owner in
# this stack's own Postgres container, in read-only transactions, in UTC. It
# stops before the question if the role would not pass row security (every
# file would be empty) or no organisation has the id. The organisation, a
# migration (ask's argument) and the address go in as psql variables.
PRE=$(cat <<'SQL'
SET default_transaction_read_only = on;
SET TimeZone = 'UTC';
SELECT set_config('export.tenant', :'tenant', false) AS export_tenant \gset
DO $$
BEGIN
  IF NOT (SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user) THEN
    RAISE EXCEPTION 'export: % does not pass row security, so every file would be empty', current_user;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenant WHERE id = current_setting('export.tenant')::uuid) THEN
    RAISE EXCEPTION 'export: no organisation has that id on this stack (purged, mistyped, or another stack''s)';
  END IF;
END $$;
SQL
)
ask() {
  docker compose -f deploy/compose/managed.yml exec -T postgres sh -c \
    'exec psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v tenant="$1" -v mapping="$2" -v address="$3"' \
    sh "$TENANT" "${1:-}" "$ADDRESS" <<<"$PRE"$'\n'"$(cat)"
}
# A byte-order mark first, as the confirmed list's file has: without one a
# spreadsheet reads ë and é in the local codepage.
csv() { printf '\357\273\277'; ask "$@"; }

ask <<'SQL'
SELECT t.name, t.status, c.closed_at, c.purge_after
  FROM public.tenant t LEFT JOIN public.tenant_closure c ON c.tenant_id = t.id
 WHERE t.id = :'tenant';
SELECT email, user_id, status FROM public.tenant_member
 WHERE tenant_id = :'tenant' AND role = 'owner';
SQL

E=~/.persistent/ownpace-live/exports
D="$E/$TENANT-$(date -u +%F)"
(umask 077 && mkdir -p "$E" && mkdir "$D") && chmod 700 "$E" "$D"
```

Read the answer before going on. `purge_after` is when the records go; past it,
or within the hour with a window of `0`, the purge may already be running. The
owner's address is the one the request is checked against and the file is sent
to (step 3). The exports have a directory of their own,
`~/.persistent/<project>/exports`, mode 700, beside the stack's other files that
must not be read by anybody else, and outside the databases, so the copy before
an update never holds one. Each export is a directory named after the
organisation's id and the day, never a person's name or address. `mkdir` refuses
a second one on the same day: delete the first, or wait.

**2. The files.** One CSV of the organisation's migrations, one per migration
with every item, a summary, and the support log's rows:

```bash
csv > "$D/migrations.csv" <<'SQL'
COPY (
  SELECT m.id AS migration_id,
         regexp_replace(m.name, '^([=+@\t\r-])', '''\1') AS migration,
         m.status,
         regexp_replace(src.primary_address, '^([=+@\t\r-])', '''\1') AS from_account,
         regexp_replace(tgt.primary_address, '^([=+@\t\r-])', '''\1') AS to_account,
         to_char(m.created_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at
    FROM public.mailbox_mapping m
    LEFT JOIN public.mailbox src ON src.id = m.source_mailbox_id AND src.tenant_id = m.tenant_id
    LEFT JOIN public.mailbox tgt ON tgt.id = m.target_mailbox_id AND tgt.tenant_id = m.tenant_id
   WHERE m.tenant_id = :'tenant'
   ORDER BY m.created_at, m.id
) TO STDOUT WITH (FORMAT csv, HEADER);
SQL

# The ids alone, asked for by themselves, never read out of migrations.csv: a
# name there is what its owner typed, and one with a line break takes two lines.
IDS=$(ask <<'SQL'
COPY (SELECT m.id FROM public.mailbox_mapping m WHERE m.tenant_id = :'tenant' ORDER BY m.created_at, m.id) TO STDOUT;
SQL
)
for M in $IDS; do
  csv "$M" > "$D/items-$M.csv" <<'SQL'
COPY (
  WITH whose AS (
    -- An account its person connected: counted, and nothing of it is named.
    SELECT source_secret_ref IS NOT NULL OR grant_withdrawn_at IS NOT NULL AS the_persons
      FROM public.mailbox_mapping WHERE tenant_id = :'tenant' AND id::text = :'mapping'
  ), listed AS (
  SELECT CASE WHEN NOT w.the_persons THEN i.id END AS one,
         i.domain,
         CASE WHEN NOT w.the_persons THEN regexp_replace(i.collection, '^([=+@\t\r-])', '''\1') END AS collection,
         CASE WHEN NOT w.the_persons THEN regexp_replace(i.natural_key, '^([=+@\t\r-])', '''\1') END AS item,
         CASE WHEN NOT w.the_persons THEN regexp_replace(i.display_name, '^([=+@\t\r-])', '''\1') END AS name,
         CASE WHEN i.status = 'adopted' AND jsonb_typeof(i.target_ref->'taken') = 'string' THEN 'not copied: another file has its name there'
              WHEN i.status = 'tombstoned' AND i.deletion_applied_at IS NULL THEN 'yours since: you changed or removed our copy there' ELSE
         CASE i.status
           WHEN 'copied'         THEN 'copied'
           WHEN 'updated'        THEN 'updated'
           WHEN 'adopted'        THEN 'already there'
           WHEN 'failed'         THEN 'not copied: failed'
           WHEN 'skipped'        THEN 'not copied: skipped'
           WHEN 'left_behind'    THEN 'left behind on your decision'
           WHEN 'superseded'     THEN 'replaced by a later version'
           WHEN 'pending'        THEN 'waiting'
           WHEN 'tombstoned'     THEN 'removed on your decision'
           WHEN 'deleted_source' THEN 'deleted at the source'
           ELSE i.status
         END END AS outcome,
         CASE
           WHEN i.status IN ('copied', 'updated', 'adopted', 'tombstoned', 'deleted_source') THEN NULL
           WHEN i.last_error_category = 'auth_expired'   THEN 'the connection to the account had expired'
           WHEN i.last_error_category = 'rate_limited'   THEN 'the provider asked us to slow down'
           WHEN i.last_error_category = 'quota_exceeded' THEN 'a daily limit was reached'
           WHEN i.last_error_category = 'policy_refused' THEN 'left out by this migration''s own settings'
           WHEN i.last_error_category = 'too_large'      THEN 'too large to copy during the Alpha, or too slow for one pass'
           WHEN i.last_error_category = 'internal_address' THEN 'the account''s address is inside this service''s own network'
           WHEN i.last_error_category = 'fault_on_our_side' THEN 'something went wrong on our side'
           WHEN i.last_error_category = 'source_refused' THEN 'the old account would not hand it over'
           WHEN i.last_error_category = 'target_full'    THEN 'the new account had no room left'
           WHEN i.last_error_category = 'target_refused' THEN 'the new account would not accept it'
           WHEN i.last_error_category = 'format_refused' THEN 'the new account does not accept this kind of file'
           WHEN i.last_error_category = 'network'        THEN 'a server could not be reached'
           WHEN i.last_error_category = 'unknown'        THEN 'not recognised'
           WHEN i.last_error_category IS NOT NULL        THEN replace(i.last_error_category, '_', ' ')
           WHEN i.last_error IS NOT NULL                 THEN 'not classified'
         END AS reason,
         CASE
           WHEN NOT w.the_persons AND i.status NOT IN ('copied', 'updated', 'adopted', 'tombstoned', 'deleted_source')
           THEN regexp_replace(i.last_error, '^([=+@\t\r-])', '''\1')
         END AS provider_said,
         i.size_bytes,
         CASE WHEN NOT w.the_persons THEN to_char(i.first_seen_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') END AS first_seen_at,
         CASE WHEN NOT w.the_persons THEN to_char(i.last_synced_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') END AS last_copied_at,
         CASE WHEN NOT w.the_persons THEN regexp_replace(i.repaired, '^([=+@\t\r-])', '''\1') END AS repaired,
         CASE
           -- The app's own list leaves these out: a try that is over, and a file that gave its name to another one.
           WHEN i.status = 'superseded' OR (i.superseded_by_natural_key_hash IS NOT NULL
            AND (i.status = 'left_behind' OR (i.status = 'tombstoned' AND i.deletion_applied_at IS NULL))) THEN NULL
           WHEN i.confirmed_answer = 'unreachable' AND a.about_it THEN 'unchecked'
           WHEN i.status IN ('pending', 'skipped', 'failed', 'left_behind') THEN 'never-placed'
           WHEN i.status = 'adopted' AND jsonb_typeof(i.target_ref->'taken') = 'string' AND i.target_ref->>'taken' <> ''
            AND i.deletion_reported_at IS NULL AND i.deletion_trashed_at IS NULL AND i.moved_to_collection IS NULL
            AND i.absent_passes < 2 THEN 'name-taken'
           WHEN i.status = 'adopted'    THEN 'yours'
           WHEN i.status = 'tombstoned' THEN 'removed'
           WHEN i.confirmed_answer IS NULL OR NOT a.about_it THEN 'unchecked'
           WHEN i.confirmed_answer = 'absent'        THEN 'missing'
           -- A copy that waits for a change of an address is not what the table says now.
           -- The digest is the one of no change (ADDRESS_DIGEST_OF_NO_CHANGE).
           WHEN i.confirmed_answer = 'match'
            AND i.address_digest_due <> coalesce(i.address_digest, '2cbba60cb6d49adc1df7c709282f76838ca4cdb6e5062805e6f49e90acd08582')
            AND i.address_left_at IS NULL AND i.target_version <> '' AND i.target_version NOT LIKE 'W/%' THEN 'differs'
           WHEN i.confirmed_answer = 'match'         THEN 'verified'
           WHEN i.confirmed_answer = 'differs'       THEN 'differs'
           WHEN i.confirmed_answer = 'uncomparable'  THEN 'present'
         END AS state,
         CASE WHEN NOT w.the_persons AND a.about_it THEN to_char(i.confirmed_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') END AS checked_at
    FROM public.item i CROSS JOIN whose w
   -- An answer from before the copy was written again is not about it any more.
   CROSS JOIN LATERAL (
     SELECT (date_trunc('milliseconds', i.last_synced_at) >= date_trunc('milliseconds', i.confirmed_at)) IS NOT TRUE AS about_it
   ) a
   WHERE i.tenant_id = :'tenant' AND i.mapping_id::text = :'mapping'
  )
  SELECT domain, collection, item, name, outcome, reason, provider_said, sum(size_bytes) AS size_bytes,
         first_seen_at, last_copied_at, repaired, state, checked_at, count(*) AS items
    FROM listed
   GROUP BY one, domain, collection, item, name, outcome, reason, provider_said,
            first_seen_at, last_copied_at, repaired, state, checked_at
   ORDER BY domain, collection, item, outcome, reason, state
) TO STDOUT WITH (FORMAT csv, HEADER);
SQL
done

csv > "$D/summary.csv" <<'SQL'
COPY (
  WITH counted AS (
    SELECT mapping_id, domain, status, count(*) AS items, sum(size_bytes) AS size_bytes
      FROM public.item WHERE tenant_id = :'tenant'
     GROUP BY mapping_id, domain, status
  ), state AS (
    -- What the provider said is left out for an account its person connected.
    SELECT s.mapping_id, s.domain, s.state, s.last_error_category, s.last_error,
           m.source_secret_ref IS NOT NULL OR m.grant_withdrawn_at IS NOT NULL AS the_persons
      FROM public.migration_status s
      JOIN public.mailbox_mapping m ON m.id = s.mapping_id AND m.tenant_id = s.tenant_id
     WHERE s.tenant_id = :'tenant'
  )
  SELECT coalesce(c.mapping_id, s.mapping_id) AS migration_id,
         coalesce(c.domain, s.domain) AS domain,
         replace(s.state, '_', ' ') AS data_type_state,
         CASE
           WHEN s.state IS DISTINCT FROM 'failed' THEN NULL
           WHEN s.last_error_category = 'auth_expired'   THEN 'the connection to the account had expired'
           WHEN s.last_error_category = 'rate_limited'   THEN 'the provider asked us to slow down'
           WHEN s.last_error_category = 'quota_exceeded' THEN 'a daily limit was reached'
           WHEN s.last_error_category = 'policy_refused' THEN 'left out by this migration''s own settings'
           WHEN s.last_error_category = 'too_large'      THEN 'too large to copy during the Alpha, or too slow for one pass'
           WHEN s.last_error_category = 'internal_address' THEN 'the account''s address is inside this service''s own network'
           WHEN s.last_error_category = 'fault_on_our_side' THEN 'something went wrong on our side'
           WHEN s.last_error_category = 'source_refused' THEN 'the old account would not hand it over'
           WHEN s.last_error_category = 'target_full'    THEN 'the new account had no room left'
           WHEN s.last_error_category = 'target_refused' THEN 'the new account would not accept it'
           WHEN s.last_error_category = 'format_refused' THEN 'the new account does not accept this kind of file'
           WHEN s.last_error_category = 'network'        THEN 'a server could not be reached'
           WHEN s.last_error_category = 'unknown'        THEN 'not recognised'
           WHEN s.last_error_category IS NOT NULL        THEN replace(s.last_error_category, '_', ' ')
           WHEN s.last_error IS NOT NULL                 THEN 'not classified'
         END AS data_type_reason,
         CASE WHEN s.state = 'failed' AND NOT s.the_persons
              THEN regexp_replace(s.last_error, '^([=+@\t\r-])', '''\1') END AS data_type_provider_said,
         CASE c.status
           WHEN 'copied'         THEN 'copied'
           WHEN 'updated'        THEN 'updated'
           WHEN 'adopted'        THEN 'already there'
           WHEN 'failed'         THEN 'not copied: failed'
           WHEN 'skipped'        THEN 'not copied: skipped'
           WHEN 'left_behind'    THEN 'left behind on your decision'
           WHEN 'superseded'     THEN 'replaced by a later version'
           WHEN 'pending'        THEN 'waiting'
           WHEN 'tombstoned'     THEN 'removed on your decision'
           WHEN 'deleted_source' THEN 'deleted at the source'
           ELSE c.status
         END AS outcome,
         coalesce(c.items, 0) AS items,
         c.size_bytes
    FROM counted c
    FULL JOIN state s ON s.mapping_id = c.mapping_id AND s.domain = c.domain
   ORDER BY 1, 2, 6
) TO STDOUT WITH (FORMAT csv, HEADER);
SQL

csv > "$D/support-log.csv" <<'SQL'
COPY (
  SELECT to_char(r.at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS at,
         r.operator_user_id AS operator,
         r.view_name AS screen,
         regexp_replace(r.query, '^([=+@\t\r-])', '''\1') AS searched_for,
         r.result_count
    FROM public.support_read r
   WHERE r.tenant_id = :'tenant'
      OR (:'address' <> '' AND r.tenant_id IS NULL AND r.view_name = 'people'
          AND r.query <> '' AND strpos(lower(:'address'), lower(r.query)) > 0)
   ORDER BY r.at, r.id
) TO STDOUT WITH (FORMAT csv, HEADER);
SQL

chmod 600 "$D"/*.csv
ask <<'SQL'
SELECT (SELECT count(*) FROM public.mailbox_mapping WHERE tenant_id = :'tenant') AS migrations,
       (SELECT count(*) FROM public.item WHERE tenant_id = :'tenant') AS items;
SQL
```

A failure stops at the statement that failed (`ON_ERROR_STOP`) and prints why;
delete `$D` and start step 2 again. The files, and their columns:

| File | One row per | Columns |
| --- | --- | --- |
| `migrations.csv` | migration | `migration_id`, `migration` (its name), `status`, `from_account`, `to_account`, `created_at` |
| `items-<migration_id>.csv` | item the ledger has for that migration; of an account that a person connected, data type, outcome, reason and state | `domain`, `collection`, `item` (the natural key), `name` (`display_name`), `outcome`, `reason`, `provider_said`, `size_bytes`, `first_seen_at`, `last_copied_at`, `repaired`, `state`, `checked_at`, `items` (how many the row is about) |
| `summary.csv` | migration, data type and outcome | `migration_id`, `domain`, `data_type_state`, `data_type_reason`, `data_type_provider_said`, `outcome`, `items`, `size_bytes` |
| `support-log.csv` | support-screen read | `at`, `operator` (the subject), `screen`, `searched_for`, `result_count` |

- **Of an account that a person connected** (`source_secret_ref` or
  `grant_withdrawn_at` on its migration), a row is about all items of one data
  type with the same outcome, reason and state. `items` says how many,
  `size_bytes` is their sum, and `collection`, `item`, `name`, `provider_said`,
  `repaired` and the times are empty, as is `data_type_provider_said` in
  `summary.csv`. Say so in the mail, or the empty columns read as a fault. Every
  other row is about one item.
- `outcome` is the ledger's status in words: *copied*, *updated*, *already
  there* (`adopted`), *not copied: failed*, *not copied: skipped*, *left behind
  on your decision* (`left_behind`), *replaced by a later version*
  (`superseded`), *waiting* (`pending`), *removed on your decision*
  (`tombstoned`), *deleted at the source* (`deleted_source`). Those are the ten
  values `item_status_check` allows; a status added to it later comes out bare
  until its words are added here.
- `reason` is `last_error_category` in words, the fact each category's sentence
  on the screens states, and `provider_said` is `last_error`, verbatim: the
  provider's own words, which can name an address or a folder of theirs. Both
  are empty for an item that was placed.
- `last_copied_at` is `last_synced_at`. `repaired` is what we corrected in the
  item's bytes (migration 0052): it names a line, a property and a parameter,
  never a value.
- `state` and `checked_at` are the confirmed list's: `verified`, `differs`,
  `present`, `yours`, `name-taken`, `missing`, `never-placed`, `removed` or `unchecked`, and
  when the target was asked. `unchecked` with no `checked_at` is an item no
  confirmation pass has reached, or one that was copied again since it was
  checked.
  Empty for a row that the list leaves out: a try that is over, and a file that gave its name to another one.
- `summary.csv` takes the place of the completion report's counts, which only a
  member can download: its `items` add up, per migration, to the `items` of that
  migration's file.
- `support-log.csv` is privacy §4.5's: every read of a support screen that names
  the organisation, and, with an address, each search by address whose text is
  part of that address (a search is recorded without an organisation, and stays
  12 months). Searches by other addresses never appear.
- Every text field goes in as the confirmed list's file has it: quoted by RFC
  4180, and one that starts with `=`, `+`, `-`, `@`, a tab or a carriage return
  begins with `'`, so a spreadsheet does not run it as a formula. Times are UTC.
- The headers and words are in English, as the confirmed list's are. In which
  language the words should be is 0155 open question 5; until it is answered,
  say in the mail what each file is.

**3. Pack it, send it, delete it.** The repository has no zip writer, so the
machine packs it: `zip` when the machine has it (`command -v zip`; a zip
opens on every computer without anything installed), otherwise `tar`, which
every machine here has (a `.tar.gz` opens on macOS, Linux and Windows 11):

```bash
if command -v zip >/dev/null; then A="$D.zip"; (cd "$E" && zip -qr "$A" "${D##*/}")
else A="$D.tar.gz"; tar -czf "$A" -C "$E" "${D##*/}"; fi
chmod 600 "$A" && stat -c '%s bytes' "$A"
```

Send `$A` as an attachment to a mail from `support@ownpace.eu`, through Proton,
to the organisation's owner, at the address our sign-in service holds for them
(the `email` of step 1, compared with the account in the sign-in service's
console), or, for a business customer, to the contact the DPA names. Never to an
address given only in the request, unless it is one of those, and check the
person asking as privacy §10 says. Copy it off the machine with `scp` to the
computer you send from, as the site's visit reports are fetched
(`docs/managed-bring-up.md`). The mail's copy stays in the Sent folder under the
support-mail rule (privacy §9): until the request is resolved, then 6 months.

**Once it is sent, delete it from the machine**, and from the computer you sent
it from:

```bash
rm -rf -- "$D" "$A"
```

**Nothing is kept past 7 days.** Until the daily duties do it (0155 T3), check
the directory whenever you open the machine, and delete what is older than 7
days, sent or not:

```bash
find ~/.persistent/ownpace-live/exports -mindepth 1 -maxdepth 1 -mmin +$((7 * 24 * 60)) -print -exec rm -rf -- {} +
```

**4. What is recorded.** The request's reference, the date it was sent, and the
file's size and counts (the archive's bytes, the number of migrations and
items from the last query of step 2), in the support mailbox's thread of the
request, until `operator.sh export` records them in the audit log (0155 T2).
Never the content: no item, name, address or reason.

### What we hold about a person, on request

Privacy §10 promises a copy of what we hold about a person to anybody who asks
for their own: a member, somebody who asked for access, somebody whose accounts
are moved, and the people §4.6 names, who never had an account. The GDPR gives
a month; aim at 7 days. Until the app makes it
([workplan 0155](./workplans/0155-the-migration-records-handed-over.md) T4),
you make it as below. Somebody who owns an organisation gets its migration
records with it (*An export on request*, above).

**1. Who it is.** The address the request comes from is the one you answer
about, and the one you answer to. When it is not the address of their account,
ask them to write from that one. Look the address up at the sign-in service
first, in its console (`<issuer>/ui/console`, *Users*): the account's id is
what most rows are kept under, also after a membership ended. Somebody who
names an older address of theirs gets a second run, for that address. Then,
in live's checkout:

```bash
cd ~/ownpace-live
read -r -p 'Their address: ' ADDRESS
read -r -p "Their account's id at the sign-in service (Enter for none): " SUBJECT
E=~/.persistent/ownpace-live/exports
D="$E/person-$(date -u +%FT%H%M%SZ)"
(umask 077 && mkdir -p "$E" && mkdir "$D") && chmod 700 "$E" "$D"

# Asked before every question, by the database's owner, in read-only
# transactions, in UTC: who they are, by every id a row can name them with. Row
# security is not in force there, so each question names the person. It stops
# when the role would not pass row security, and when the address is not one.
THEM=$(cat <<'SQL'
SET default_transaction_read_only = on;
SET TimeZone = 'UTC';
SELECT lower(btrim(:'address')) AS address, set_config('about.address', lower(btrim(:'address')), false) AS same \gset
DO $$
BEGIN
  IF NOT (SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user) THEN
    RAISE EXCEPTION 'about: % does not pass row security, so every file would be empty', current_user;
  END IF;
  IF current_setting('about.address') !~ '^[^@[:space:]]+@[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'about: that is not an address';
  END IF;
END $$;
-- Their account's id at the sign-in service, as given and as their memberships have it.
SELECT coalesce(array_agg(DISTINCT id), '{}')::text AS subjects
  FROM (SELECT user_id FROM public.tenant_member WHERE lower(btrim(email)) = :'address' AND user_id NOT LIKE 'pending:%'
        UNION SELECT btrim(:'subject') WHERE btrim(:'subject') <> '') AS account (id) \gset
-- Them, as somebody an organisation moves accounts for.
SELECT coalesce(array_agg(id), '{}')::text AS people
  FROM public.person WHERE lower(btrim(email)) = :'address' OR user_id = ANY (:'subjects') \gset
-- The organisations they own.
SELECT coalesce(array_agg(DISTINCT tenant_id), '{}')::text AS owned
  FROM public.tenant_member WHERE role = 'owner' AND status = 'active' AND user_id = ANY (:'subjects') \gset
-- Every id that is theirs in another row: the account's, a membership's, a request's, a person's, a link's.
SELECT coalesce(array_agg(DISTINCT id), '{}')::text AS ids
  FROM (SELECT unnest(:'subjects'::text[])
        UNION SELECT id::text FROM public.tenant_member WHERE lower(btrim(email)) = :'address' OR user_id = ANY (:'subjects')
        UNION SELECT id::text FROM public.access_request WHERE lower(btrim(email)) = :'address'
        UNION SELECT unnest(ARRAY[id::text, 'person:' || id]) FROM public.person WHERE id = ANY (:'people')
        UNION SELECT id::text FROM public.person_link WHERE person_id = ANY (:'people')) AS theirs (id) \gset
-- The address inside a longer text, and not inside a longer address.
SELECT '(?<![a-z0-9._%+-])' || regexp_replace(:'address', '([+*?.^$()\[\]{}|\\])', '\\\1', 'g')
       || '(?![a-z0-9-]|\.[a-z0-9])' AS pattern \gset
SQL
)
look() {
  docker compose -f deploy/compose/managed.yml exec -T postgres sh -c \
    'exec psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v address="$1" -v subject="$2"' \
    sh "$ADDRESS" "$SUBJECT" <<<"$THEM"$'\n'"$(cat)"
}
# about <file>: the question on stdin, as $D/<file>.csv, in the form of the
# export's files (a byte-order mark, and a ' before what a spreadsheet would
# run). A file with nothing in it is taken away, and one that failed says so.
about() {
  local f="$D/$1.csv"
  { printf '\357\273\277' && look <<<"COPY ($(cat)) TO STDOUT WITH (FORMAT csv, HEADER, FORCE_QUOTE *);"; } >"$f" ||
    { rm -f "$f"; echo "$1: NOT READ, see above"; return 1; }
  sed -i -E $'s/(^|,)"([=+@\t\r-])/\\1"\'\\2/g' "$f" && chmod 600 "$f"
  if [ "$(wc -l <"$f")" -gt 1 ]; then echo "$1: written"; else rm -f "$f"; echo "$1: nothing"; fi
}
```

**2. The files.** One for each kind of record, with the person's own fields
only: never a credential, a link's or a code's fingerprint, or whose migration
a line about them is in. Each question says *written*, *nothing* or *NOT READ*.
Send nothing before every *NOT READ* is solved.

```bash
about access-requests <<'SQL'
SELECT email, name, organisation, note, tier, locale AS language, state, created_at AS asked_at, decided_at, decision_note
  FROM public.access_request WHERE lower(btrim(email)) = :'address'
SQL
about memberships <<'SQL'
SELECT t.name AS organisation, m.email, m.display_name, m.phone, m.role, m.status, m.origin, m.invited_at, m.joined_at,
       m.user_id AS sign_in_id
  FROM public.tenant_member m JOIN public.tenant t ON t.id = m.tenant_id
 WHERE lower(btrim(m.email)) = :'address' OR m.user_id = ANY (:'subjects')
SQL
about accepted-texts <<'SQL'
SELECT document, version, language, accepted_at FROM public.legal_acceptance WHERE subject = ANY (:'subjects')
SQL
about recommendations <<'SQL'
SELECT CASE WHEN g.giver_user_id = ANY (:'subjects') THEN 'you made it' ELSE 'your request used it' END AS which,
       g.locale AS language, g.created_at, g.expires_at, g.redeemed_at AS used_at, g.revoked_at AS withdrawn_at
  FROM public.gift g LEFT JOIN public.access_request r ON r.id = g.redeemed_request_id
 WHERE g.giver_user_id = ANY (:'subjects') OR lower(btrim(r.email)) = :'address'
SQL
about recommendation-allowance <<'SQL'
SELECT gifts AS recommendations, note, set_at FROM public.gift_allowance WHERE user_id = ANY (:'subjects')
SQL

# Somebody whose accounts are moved.
about moved-person <<'SQL'
SELECT display_name, email, voice, user_id AS sign_in_id, created_at, first_copy_announced_at
  FROM public.person WHERE id = ANY (:'people')
SQL
about moved-accounts <<'SQL'
SELECT src.primary_address AS from_account, tgt.primary_address AS to_account, m.status, p.added_at
  FROM public.person_migration p
  JOIN public.mailbox_mapping m ON m.id = p.mapping_id AND m.tenant_id = p.tenant_id
  LEFT JOIN public.mailbox src ON src.id = m.source_mailbox_id AND src.tenant_id = m.tenant_id
  LEFT JOIN public.mailbox tgt ON tgt.id = m.target_mailbox_id AND tgt.tenant_id = m.tenant_id
 WHERE p.person_id = ANY (:'people')
SQL
about your-links <<'SQL'
SELECT l.purpose, l.created_at, l.expires_at, l.used_at, l.revoked_at, t.refused AS wrong_tries, t.last_at AS last_try_at, t.locked_at
  FROM public.person_link l LEFT JOIN public.person_link_try t ON t.link_id = l.id AND t.tenant_id = l.tenant_id
 WHERE l.person_id = ANY (:'people')
UNION ALL
SELECT l.purpose, l.created_at, l.expires_at, l.used_at, l.revoked_at, NULL, NULL, NULL
  FROM public.mapping_link l JOIN public.person_migration p ON p.mapping_id = l.mapping_id AND p.tenant_id = l.tenant_id
 WHERE p.person_id = ANY (:'people')
SQL
about access-you-gave <<'SQL'
SELECT c.kind, c.display_name AS account, c.status, g.granted_at
  FROM public.person_granted_connection g JOIN public.connection c ON c.id = g.connection_id AND c.tenant_id = g.tenant_id
 WHERE g.person_id = ANY (:'people')
SQL
about address-changes <<'SQL'
SELECT a.old_address, a.new_address, a.state, a.created_at AS added_at, a.confirmed_at
  FROM public.address_change a
 WHERE :'address' IN (lower(btrim(a.old_address)), lower(btrim(a.new_address)))
    OR EXISTS (SELECT 1 FROM public.address_change_person p
                WHERE p.tenant_id = a.tenant_id AND p.old_key = a.old_key AND p.person_id = ANY (:'people'))
SQL

# An account with their address, whoever moves it, and what names them there.
about connections <<'SQL'
SELECT kind, role, display_name AS account, status, created_at,
       encrypted_credentials IS NOT NULL OR coalesce(secret_ref, '') <> '' AS access_kept_encrypted
  FROM public.connection WHERE display_name ~* :'pattern' OR config::text ~* :'pattern'
SQL
about accounts <<'SQL'
SELECT primary_address, kind, status, quota_bytes, created_at FROM public.mailbox
 WHERE lower(btrim(primary_address)) = :'address'
SQL
about shared-with-you <<'SQL'
SELECT subject AS kind, on_label AS item, role, state, scanned_at AS found_at FROM public.share_grant
 WHERE lower(btrim(grantee)) = :'address'
SQL
about distribution-lists <<'SQL'
SELECT address AS list, created_at AS found_at FROM public.group_def
 WHERE EXISTS (SELECT 1 FROM jsonb_array_elements_text(members) AS member WHERE lower(btrim(member)) = :'address')
SQL

# The Billing page of an organisation they own.
about invoice-details <<'SQL'
SELECT kind, name, address_line1, address_line2, postal_code, city, country_code, vat_number, invoice_email, created_at, updated_at
  FROM public.billing_party WHERE tenant_id = ANY (:'owned')
SQL
about vat-checks <<'SQL'
SELECT country_code, vat_number, valid, trader_name, trader_address, checked_at
  FROM public.vat_consultation WHERE tenant_id = ANY (:'owned')
SQL
about contract-withdrawal <<'SQL'
SELECT name, confirm_to, withdrawn_at, contract_since, tier_id AS tier, language, via
  FROM public.contract_withdrawal WHERE withdrawn_by = ANY (:'subjects') OR lower(btrim(confirm_to)) = :'address'
SQL
about invoices <<'SQL'
SELECT invoice_number, kind, invoice_date, period_start, period_end, total, currency, billed_to_name, status, paid_at
  FROM public.invoice WHERE tenant_id = ANY (:'owned')
SQL
about payment-methods <<'SQL'
SELECT type, brand, last_four, expiry_month, expiry_year, status, created_at
  FROM public.payment_method WHERE tenant_id = ANY (:'owned')
SQL

# Where their id stands as who did something, and when.
about what-you-did <<'SQL'
SELECT 'agreed to a price' AS what, consented_at AS at FROM public.data_allowance WHERE consented_by = ANY (:'subjects')
UNION ALL SELECT 'picked a tier', picked_at FROM public.tier_pick WHERE picked_by = ANY (:'subjects')
UNION ALL SELECT 'closed the organisation', closed_at FROM public.tenant_closure WHERE closed_by = ANY (:'subjects')
UNION ALL SELECT 'answered a question', resolved_at FROM public.decision WHERE resolved_by = ANY (:'subjects')
UNION ALL SELECT 'settled a setup step', decided_at FROM public.setup_step WHERE decided_by = ANY (:'subjects')
UNION ALL SELECT 'decided on something shared', decided_at FROM public.share_grant WHERE decided_by = ANY (:'subjects')
UNION ALL SELECT 'moved a switch-over on', "timestamp" FROM public.cutover_event WHERE triggered_by = ANY (:'subjects')
UNION ALL SELECT 'made a link for a person', created_at FROM public.person_link WHERE created_by = ANY (:'subjects')
UNION ALL SELECT 'made a link for a migration', created_at FROM public.mapping_link WHERE created_by = ANY (:'subjects')
UNION ALL SELECT 'added an address that changes', created_at FROM public.address_change WHERE set_by = ANY (:'ids')
UNION ALL SELECT 'confirmed an address that changes', confirmed_at FROM public.address_change WHERE confirmed_by = ANY (:'ids')
UNION ALL SELECT 'applied address changes to copies', address_changes_applied_at FROM public.mailbox_mapping WHERE address_changes_applied_by = ANY (:'subjects')
UNION ALL SELECT 'withdrew a recommendation', revoked_at FROM public.gift WHERE revoked_by = ANY (:'subjects')
ORDER BY at
SQL

# The audit log's lines by them or about them, with only the fields that name
# them; and who of us looked at their organisation, or searched for them.
about audit-log <<'SQL'
SELECT a.at, a.action, a.entity, CASE WHEN a.actor = ANY (:'ids') THEN 'you' ELSE 'somebody else' END AS done_by, named.fields AS names_you_as
  FROM public.audit_log a
  LEFT JOIN LATERAL (
    SELECT string_agg(d.key || ': ' || d.value, '; ' ORDER BY d.key) AS fields
      FROM jsonb_each_text(CASE WHEN jsonb_typeof(a.detail) = 'object' THEN a.detail END) AS d
     WHERE lower(btrim(d.value)) = :'address' OR d.value = ANY (:'ids')) AS named ON true
 WHERE a.actor = ANY (:'ids') OR a.entity_id::text = ANY (:'ids') OR named.fields IS NOT NULL
 ORDER BY a.at
SQL
about support-log <<'SQL'
SELECT r.at, r.operator_user_id AS operator, r.view_name AS screen, r.query AS searched_for
  FROM public.support_read r
 WHERE r.tenant_id IN (SELECT tenant_id FROM public.tenant_member WHERE user_id = ANY (:'subjects'))
    OR (r.tenant_id IS NULL AND r.view_name = 'people' AND r.query <> '' AND strpos(:'address', lower(r.query)) > 0)
 ORDER BY r.at
SQL
```

**3. What no file has.** The last question counts, for every table there is,
the rows that name them by address or by one of their ids. It stays on your
screen:

```bash
look <<'SQL'
SELECT * FROM (
  SELECT c.relname AS held_in, (xpath('/row/n/text()', query_to_xml(format(
    'SELECT count(*) AS n FROM public.%I AS held WHERE held::text ~* %L OR EXISTS (SELECT 1 FROM unnest(%L::text[]) AS i WHERE strpos(held::text, i) > 0)',
    c.relname, :'pattern', :'ids'), false, true, '')))[1]::text::int AS rows
    FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
) AS every_table WHERE rows > 0 ORDER BY held_in;
SQL
```

A table a file above reads is answered by that file. One of these has no file,
because its text is somebody else's, or ours:

| Table | What names them there |
| --- | --- |
| `item` | One item of somebody's migration: a mail's subject, a contact, an event, a file's name or path, or the provider's words when it failed |
| `run_event`, `migration_status`, `migration_discovery`, `verification_run`, `apply_receipt`, `cutover`, `cutover_state` | What a migration keeps beside its items: a line of its log, an error, a note |
| `collection_mapping`, `scope_selection`, `cursor`, `sync_checkpoint`, `verification`, `place_made` | The name of a folder, a calendar or an address book. And in `cursor`, in a row whose `folder_path` ends in `start-over-names`, for a migration that started over: the folders of both accounts, and what stayed in the new one, so a mail's subject, a file, a contact or an event, up to a hundred of each kind and reason. That row is emptied when the migration is started again. The sync tick's role cannot read it: `ownpace_system` reads an order through the view `order_to_start_over`, and how far one for old copies is through `old_copies_under_way`. Those have numbers, kinds, moments and hashes |
| `platform_operator`, `platform_pause`, `organisation_hold`, `gift_rule`, `ceiling_override`, `grant_link_allowance`, `test_organisation`, `money_given_back` | An operator's own id, or a note of ours on an organisation |
| `correspondent_list`, `correspondent`, `correspondent_action` | The list of who writes to a mailbox (workplan 0188): the id of who said yes or marked a sender, a folder's name, and a sender's name and domain. A list hangs on a migration (`mapping_id`) or, where `OWNPACE_WHO_WRITES_ACCOUNTS=true`, on an account in no migration (`connection_id`); `anchor_id` is whichever it is (0188 §12). The mailbox's own person reads and deletes the list on its page |

Tell them how many rows and of what kind. Do not send the text itself, and do
not say whose migration it is in: that is somebody else's data (GDPR Art. 15(4)),
and whether you can say more is yours to weigh each time.

**The sign-in service** has a database of its own. For somebody with an account,
send what their page in its console shows (name, address, user name, second
steps) and its history: what happened to the account, and when. What an entry
holds besides that stays out, since it can be a password's hash or a key:

```bash
if [ -n "$SUBJECT" ]; then
  docker compose -f deploy/compose/managed.yml exec -T postgres sh -c \
    'exec psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d zitadel -v subject="$1"' sh "$SUBJECT" >"$D/sign-in-history.csv" <<'SQL'
SET default_transaction_read_only = on;
SET TimeZone = 'UTC';
COPY (SELECT created_at, event_type FROM eventstore.events2 WHERE aggregate_id = :'subject' ORDER BY created_at) TO STDOUT WITH (FORMAT csv, HEADER);
SQL
  chmod 600 "$D/sign-in-history.csv"
fi
```

**Elsewhere, by hand:**

- The support mailbox, searched for their address (*The support mailbox*, above).
- Google's list of test users, for a Google address of theirs.
- The books, once there are invoices.
- The server logs (privacy §4.5), which hold an address now and then, in a
  provider's error or the sign-in service's own lines. This counts the lines:
  `docker compose -f deploy/compose/managed.yml logs 2>/dev/null | grep -icF -- "$ADDRESS"`.
  An IP address in them says nothing about who it was, unless they give you
  theirs and the hours they mean.
- The copy before an update holds the rows the database had then, and is gone
  within 7 days (privacy §9). Say so, and leave it shut.

**4. Read it, send it, delete it.** Read every file before it goes: a name a
customer gave them, or a note of ours, is theirs to have; anything about somebody
else is not. Then pack it, send it, delete it and write it down as the export's
steps 3 and 4 do, with the same `$D`, to the address of step 1 and in their
language. In the mail, say what each file is, and that the privacy policy says
why we hold it (§5), who else touches it (§7), how long we keep it (§9) and what
else they may ask (§10). When a customer of ours gave us the data, say that it
came from somebody who moves their accounts with us, without the name. When
there is nothing, say so, and that the only thing we now hold is their request.

### 1. Close — stops the service now, schedules the erasure

**Its owner closes it, from the app** (workplan 0144 T8): the last section of
the Team page, which nobody else in the organisation has. They choose when the
data is erased, with nothing filled in beforehand, and press twice; for a
window of `0` they type the organisation's name as well. The section then shows
the answer below, and *Reopen* while there is a way back, and every member
reads at the top of each page that the organisation was closed and on which day
its data goes. Two steps after the erasure are yours (section 4), so each such
close mails you, *Ownpace — an organisation was closed by its owner*
(`organisation_closed`), with the day and what you need for both. It mails the
organisation's active owners and admins as well, in their language: the same
answer, and who closed it (workplan 0189 T22). The same close by HTTP:

```bash
curl -X POST "$API/api/tenants/$TENANT/close" \
  -H "Authorization: Bearer $OWNER_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"windowDays": 30}'     # 0, 7, 30 or 90 — the customer chooses
```

**When somebody asks you to close theirs** (terms §11 and Alpha conditions §10:
through the report form or the support address, naming a window), close it as
the operator, from its support page or at the machine: they asked, so do not
send them to the button, and you have no owner token of theirs. On
the page (Support, the organisation, then *Close this organisation*): choose the
window, name the request in *Because of*, press *Close…* and confirm; a window
of `0` asks for the organisation's name as well. At the machine:

```bash
./deploy/compose/operator.sh close <tenant-id> 30 \
  --by <your-subject> --reference 'ticket 4821, their mail of 26 September'
```

If they asked for their migration records too, make the export first
(*An export on request*, above): with a window of `0`, the next purge leaves
nothing to export.

Both are the same close as the owner's route above (`closeAccount` in
`apps/api/src/close-account.ts`), and both give the same answer as the table
below: both dates, the sentence in English and in Dutch, and what outlives the
erasure. **The page mails it** to the organisation's active owners and admins,
in their language, and says whether that mail went. When it did not go, or the
mail server did not take it within 15 seconds, the page says to send it
yourself. **The command mails nobody**: it prints the answer, and that is what
you send them. Both refuse a window outside the list, and a subject that is not
an appointed operator's (`operator.sh list`). All three refuse an organisation that
is closed already: its window stands until a reopen undoes it. For another
window, reopen it while its window is open (below), then close it again; it is
open between the two, so run them one after the other. The audit log records
the close as `tenant.closed`, with you as the actor and the reference beside
`via: operator`; a close through the owner's route names its owner and
`via: screen`.

Syncs and billing stop immediately. Nothing is deleted yet. A window of `0`
cannot be undone and the response says so (`canReopenUntil: null`); every other
window can be reopened until it runs out: by its owner, with
`POST /api/tenants/:tenantId/reopen`, or by you, with *Reopen* on its support
page and the reason. Either reopen is recorded as `tenant.reopened`.

**What stops, and how.** The close does not touch the
migrations: each keeps its own status. Everything that would start a pass or
use the access the organisation gave reads the organisation's status instead,
so a reopen needs nothing restored.

- **No new pass.** The sync tick starts nothing for a closed organisation, in
  any state its migrations are in: active, in the continuous lane, a cutover
  still in its grace period, or a data type kept in the lane.
- **A pass under way stops** starting new items within about fifteen seconds of
  the close, and finishes the ones it has begun; one between data types
  stops before it builds any credential. Its run log says the organisation was
  closed (the halt `organisation_closed`). It ends without an error, so the plane does not retry
  it. This is what stops a pass the tick queued in the minute before the close,
  and a retry. The close asks the orchestrator to cancel only the runs whose
  rows say `running` or `queued` (`passesStopped`), and a pass has a row only
  once a runner starts it: `startRun` writes `running`, and nothing writes
  `queued`. A read-back it leaves out: a cancel would lose the last answers it
  had, and it stops itself before the next item it would read.
- **No reader is built.** Both credential builders refuse a closed organisation
  before any stored credential is decrypted, with an ordinary error. So a
  discovery or an apply queued before the close fails there, and each retry is
  refused the same way. A verification, a confirmation and a cutover's gate
  open their targets through a fan-out that leaves out a data type it cannot
  open (`fanOutTargets`). The close's refusal it passes up instead, so they fail
  too and record no verdict: a verification's run says `failed` with the
  close's sentence, a confirmation's says `cancelled` with the close as its
  reason, and a cutover's preparation is marked `FAILED` with a reason that
  names the close (its final sync stops first, with the halt above). None of
  them leaves a report of nothing (every data type NOT_VERIFIABLE, every row
  `unchecked`) for a reopen to find. Run them again after a reopen. A grant the
  person took back stops a discovery, a verification and a confirmation the
  same way, before they start and while they run (2026-12-23).
- **Every door that would start work answers 409 `account_closed`**, with a
  sentence that names the day of the close and the day the data is removed:
  Sync now, a cutover's preparation, a discovery, Start, a verification, both
  applies, a confirmation; creating a migration, moving one into the continuous
  lane, adding, resuming or keeping a data type; adding, testing or re-keying a
  connection; the permission report; the sharing rescan and the share applies;
  and a grant link's page, consent and ending, which store no token and lift no
  withdrawal. Start and Sync now ask the close before the migration's own
  state, so a migration the close left running, a draft, or one waiting for a
  grant is answered with the close.
- **What stays open:** reading (migrations, queues, reports, run history, the
  organisation), export and download, the close itself, the reopen, deleting a
  migration or a connection (which revokes what it can at the provider),
  stopping or ending a data type, and edits that start nothing (a name, a
  schedule, a decision, a failure marked for retry). The check is never in
  `authenticate`, because the owner reopens through it.

After a reopen the next tick picks the migrations up where they were, and every
door answers as before. The guards are
`apps/worker/src/jobs/a-closed-organisation-gets-no-pass.unit.test.ts`,
`apps/api/src/an-organisation-closed-at-every-door.unit.test.ts` and
`packages/orchestration/src/a-closed-organisation-is-read-by-nobody.integration.test.ts`.

The response is what the customer is told, by the mail or by you. It carries **two dates**:

| Field | Means |
| --- | --- |
| `purgeAfter` | when the **live service** stops holding their data |
| `backupsExpireAt` | when the last backup that could still contain it ages out — **this is when the erasure completes** |
| `backupRetentionDays` | this deployment's retention, from `BACKUP_RETENTION_DAYS` (default **7**, which assumes backups exist; `ownpace-live` sets **7**, the most days the copy of its databases made before an update is kept: `deploy-live.sh` takes it, live's box checks (`copy-before-update.sh delete-if-proven`) or you delete it once the update is proven, and the daily duties delete it after day 6: [The copy before an update](#the-copy-before-an-update-ownpace-live)) |
| `erasureCompletesText` | the same promise as a sentence, `en` and `nl` |
| `windowDays` | the window they chose |
| `canReopenUntil` | until when `POST /api/tenants/:tenantId/reopen` works: `purgeAfter`, or `null` for a window of `0` |
| `passesStopped` | how many runs in flight we **asked** the orchestrator to cancel, not how many stopped; a pass with no run row yet stops by itself (above) |
| `outlivingAccess` | everything that keeps working after we have forgotten them, `en` and `nl`: the consents in their providers' consoles and the app passwords in their own accounts. What to send them |
| `neverTouched` | what the erasure will **not** do (their source and their new provider), `en` and `nl`, with the list as `boundaries` |
| `standingGrants` | the permissions granted in the customer's **own** provider consoles, which survive our erasure because only they can withdraw them. Kept for older callers; `outlivingAccess` supersedes it |

**Why two dates.** A row deleted from the live database is still in last
night's backup. Saying "deleted" on the day of the purge would be false, and it
is the kind of false a supervisory authority asks about. Backups are not
edited retrospectively — nobody surgically edits a backup — they **expire**,
and the wording says exactly that. During the alpha (`OWNPACE_STAGE=alpha`) there
are no backups, and the sentence says so, as the Alpha conditions §6 do: apart from
one copy before each update, kept up to `BACKUP_RETENTION_DAYS`. The two dates are
reckoned the same way.

**Set `BACKUP_RETENTION_DAYS` to your own number.** The default of 7 is for a
deployment that takes backups, and it assumes they exist. Nothing in this
repository backs up the application database yet (see
[Backup & restore](#backup--restore-221)). `ownpace-live`, the stack testers
use, takes none during the alpha and sets `7`: one copy of its databases is
made right before each update, by `deploy-live.sh`, and deleted once the
update is proven, or after six days less an hour by the daily duties, so never
past day 7 ([The copy before an update](#the-copy-before-an-update-ownpace-live)).
If your backups are kept for a month, a deployment left on the default promises
a date it cannot honour. `0` is a valid answer for a deployment that takes no
backups, and produces different wording rather than the same date twice. The
API warns about a blank value at start in production, and refuses to start
with one when `OWNPACE_STAGE=alpha`.

### 2. Purge — runs when the window has passed

The purge deletes from an explicit list of tables (`PURGED_TABLES` in
`packages/managed/src/offboarding.ts`), **written out rather than derived from
the cascade** — that list is reviewable and the cascade is not. It writes an
`erasure_record` holding the tenant's sha256 reference (never the id), the
window, the retention promise, what was purged per table, the Moneybird numbers
of the invoice copies it deleted, and which invoices were kept.

The record is written **at close**, not at purge, so a purge that never ran
leaves `purged_at` NULL — the signal that something owed did not happen. On
live the box checks look for it every ten minutes: a closed organisation still
there two hours after its day is a mail, *Erasure overdue*, with its id and
where to look ([incident-runbook.md](./incident-runbook.md)).

**An organisation the purge passes by.** The purge erases an organisation only
when both halves say so: its status is `closed` and its closure row's day has
passed. A close writes both and a reopen removes both, each in one transaction,
so one where they disagree was changed some other way: by hand, or by managed
migration 0001, which made no closure row for a close it found half-written.
Every hourly run names each in a warning (`[purge] tenant <id> … Its status and
closure disagree`) and counts them as `disagreeing` in its summary, and the box
checks' *Daily summary* mail says how many there are on live, never which
(*Organisations the purge passes by*, by the purge's own condition). It never
decides which half is right, because that is the customer's: ask them, then
use the doors that write both halves together.

- **Closed, with no closure row.** It has no day, so the purge never erases it.
  `operator.sh close` (above) closes it like any other, with the window they
  choose, and gives it its dates.
- **A closure row beside an open one.** The purge passes it by, but once its
  status says `closed`, by any hand, it erases it on the row's day, which may
  have passed. If they are staying, *Reopen* on its support page removes the
  row while that day is ahead; once it has passed, a close and then a reopen,
  one after the other, replace the row and remove it.
- **Left `deleting`.** A purge sets that and deletes the organisation in one
  transaction, so it is never seen committed. Only a hand leaves it, and only
  a hand sets it back: to `closed` or `active`, as the last `tenant.closed` or
  `tenant.reopened` in its audit log says, as the database's owner.

### 3. What survives, and what is never touched

**Survives:** the invoices' **numbers**. The books (Moneybird) issue each
invoice and credit note and keep it for the retention period, so the purge
deletes our copy of each one they hold, and each draft, and keeps only its
Moneybird number on the erasure record. Asked *"what about my
invoices?"*, the answer is those numbers, held in Moneybird: the *Invoices kept
after an erasure* screen lists them per erasure, and Moneybird finds each by
number. An issued invoice the books do not hold, one from before them, is the
only record of itself, so it survives **detached** from the tenant
(`tenant_id` set NULL, `billed_to_name` retained), GDPR art. 17(3)(b), on the
same screen. Only an erasure deletes an invoice: the database refuses the
service's roles any other delete; the owner's connection is not held to it.

**Never touched, ever:** the **source** (hard rule 2 — it is the rollback path)
and the **target** (the migrated mail is the customer's, in the customer's own
system). We forget our record of it; we do not reach into their new mailbox.
Say this to a customer plainly — *"delete my data"* is exactly the phrase
somebody could reasonably expect to mean the opposite.

### 4. Access, and the part only they can do

Closing refuses every door that would start work or use the access they gave,
and leaves reading open (section 1). Their members can still sign in and read,
and the owner can reopen. To invalidate outstanding tokens as well, rotate `JWT_SECRET` (affects
every tenant — prefer short token lifetimes) or set
`tenant_member.status = 'suspended'`.

Then see that they have `outlivingAccess` from the close response. The mail to
their owners and admins carries it; after `operator.sh close`, or when that mail
did not go, you send it (section 1). Revoking a token is not withdrawing a consent: an Entra admin consent, a Google OAuth
authorization, a Dropbox app link or a Box admin authorization lives in *their*
platform under *their* account, and no API call of ours withdraws it.

**Two steps are yours on the day of the erasure, by hand:** their Google
addresses and their sign-in accounts, in that order, because a sign-in account
that is still there says whose address it was. An owner's own close mailed you
the subjects of those accounts, each with its command. For a close you made
yourself, and for one whose mail did not go out (the API's log names it by its
id: *was closed by its owner, and the operator was not mailed*), note them with
the statement below before the purge. The box checks' *Daily summary* mail says
how many organisations were erased the day before, in case the day slipped by.
Nothing takes an address off Google's list for you. An account is removed by
the daily duty in the end, once it is 30 days old and has no membership.

**Their Google addresses, while the Google client is in Testing.** We promise
to take a member's Google address, and that of everybody they helped, off
Google's list of test users when their data is erased (privacy §6 and §9, Alpha
conditions §10). The list is on the consent screen of live's Google project,
and you keep the note of which address you entered for whom (workplan 0140 T0).
Take this organisation's off, but not one that the statement below still names
after the purge: somebody who belongs to another organisation still needs it.
`./deploy/compose/idp-strays.sh --subject <sub>`,
without `--remove`, still says the address somebody signed in with. To find any
you have no note of, ask after the purge which addresses the service still
knows, as the database's owner:

```bash
docker compose -f deploy/compose/managed.yml exec -T postgres sh -c 'psql -X -At -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
SELECT lower(btrim(email)) FROM tenant_member
UNION
SELECT lower(btrim(email)) FROM access_request
UNION
SELECT lower(btrim(email)) FROM person WHERE email IS NOT NULL
UNION
SELECT lower(btrim(primary_address)) FROM mailbox WHERE primary_address LIKE '%@%'
 ORDER BY 1;
SQL
```

An address on Google's list that this does not name belongs to nobody who is
still here, and comes off, with two exceptions: your own test addresses, and
one you entered for somebody who has not connected it yet, which only your note
knows. It prints people's addresses: read it on the screen, and keep it
nowhere.

**Their sign-in accounts.** Closing and purging leave each member's account at
the identity provider, and the account of a member removed from the
organisation less than 7 days before the purge is still there too: the daily
duty had not reached it. After the purge, from the
stack's checkout, `./deploy/compose/idp-strays.sh` lists every former member
who belongs to no other organisation and whose account is older than 30 days,
beside any other account nobody let in (*Sign-in accounts nobody let in*,
above). The purge deletes the organisation's `audit_log` rows too, and with
them the record of each removal, so a member removed from it before the close
is weighed the same way: listed when their account is older than 30 days,
whatever the age of the removal. Check the list, then run it again with
`--remove`. A younger account is not listed, nor one with no creation date,
and privacy §9 promises a removed member's account goes 7 days after the
removal: so **before the purge** (with a window of `0`, right after the close:
the hourly purge, at :23, erases it at its next run), note the organisation's
subjects, its members' and those of the members removed from it, as the
database's owner (`audit_log` and `tenant_member` force row security):

```bash
docker compose -f deploy/compose/managed.yml exec -T postgres sh -c 'psql -X -At -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
SELECT user_id FROM tenant_member
 WHERE tenant_id = '<tenant-id>' AND user_id NOT LIKE 'pending:%'
UNION
SELECT detail->>'userId' FROM audit_log
 WHERE tenant_id = '<tenant-id>' AND action = 'member.removed' AND detail->>'userId' <> '';
SQL
```

After the purge and the listing's `--remove`, remove each noted subject the
listing did not name with
`./deploy/compose/idp-strays.sh --subject <sub> --remove`. That refuses, saying
why, while the subject is still a member anywhere, was removed from another
organisation less than 7 days ago (the daily duty removes it 7 days after that
removal), is an operator, holds an open request or invitation, belongs to
another organisation at the provider, or holds a membership or grant there.

> **The three decision queues have a UI as well as these endpoints**
> ([ADR-0026](adr/0026-one-operating-ui-one-contract.md)). The appliance serves
> it at **`http://127.0.0.1:8081/ui`** — note the `/ui` prefix, which exists
> because `/deletions`, `/moves` and `/failures` are already JSON endpoints on
> that same port and are also screen names. Everything documented below by its
> HTTP route is also a screen, showing the same fields and the same guidance
> text, because both are rendered from one shared contract.
>
> The `curl` recipes here stay correct and remain the reference: they are what
> the screens call, and what a script should use. `verify` and `finish` have
> screens too — see "Finishing a migration" below, where the finish screen walks
> the cutover sequence in order rather than offering a bare button.
>
> If `/ui` reports that the UI has not been built, the appliance is running from
> a source checkout rather than the image; build it with
> `pnpm --filter @openmig/web build:selfhost`. The JSON endpoints work either
> way.

## Scope note for everything below — both editions, appliance URLs shown

The sections from here down describe **ledger semantics shared by both
editions**: failure queues, drift, deletions, `apply`, moves, and finishing.
The behavior — the gates, the evidence kinds, the refusal codes — is
identical; only how you reach it differs:

- **Appliance (self-host):** the local HTTP routes shown in the examples.
  The shipped compose publishes them on `http://127.0.0.1:8081` (the
  `${SELFHOST_PORT:-8081}` default; an appliance run from source with no
  `PORT` set uses 8080). The examples below use **8081**.
- **Managed:** the same operations live under each mapping's API path
  (`/api/migrations/:mappingId/…`, tenant-scoped, authenticated) and — like
  the appliance — as the shared per-mapping screens (ADR-0026): Mappings →
  mapping → deletions / moves / failures / check / finish.

## Items that would not migrate

One unmigratable item does not stop its domain: the pass records it, steps over
it and carries on. Failures are retried automatically for 5 attempts in a row, then park
and wait for a person.

Two kinds of item stand here since 2026-12-23 that no queue showed before: a
message without a Message-ID whose body could not be fetched, and an item the
source's listing named and could not read (a contact or an event with no UID, a
series whose exceptions the server refused, a file listed without its folder).
Neither has a key of its own yet, so `{hash}` is one made from the source's own
reference for it, and the row closes by itself once the item is read. What was
passed over before that date is found when its folder is next listed whole, which
a *retry* of any failure of the migration does.

| Where | What it tells you |
|---|---|
| `GET /status` | `itemsRetrying` and `itemsNeedingDecision` per domain |
| `GET /failures` | the queue itself, with `attempts` and the verbatim `lastError` |
| `openmigrate_items_needing_decision` | Prometheus gauge; non-zero means a cutover would leave data behind |

Three answers, per item:

- **retry** (`POST /mappings/{id}/failures/{hash}/retry`) — the cause is fixed;
  attempts reset and every folder of the mapping starts over, so the item is
  certainly re-listed.
- **accept** (`POST /mappings/{id}/failures/{hash}/accept`) — migrate without
  it. Permanent, and it stops counting as missing at the §20 gate, so it no
  longer blocks cutover. The row and its error remain as the audit trail. It is
  said of that file: another one that gets its name later is copied, where the
  old account gives each file a number (Dropbox, OneDrive, Google Drive, Box).
- **nothing** — items under `retrying` need no action; parked items stay
  visible and keep the verification gate honest.

A pass that hits **25 consecutive** failures stops instead: that pattern means
the credential or the target is the problem, not the items.

### One decision over a whole group

A connector bug parks items by the dozen, and **fixing it unparks nothing** —
parking is a stored attempt count, and deploying a fix does not lower it. The
items stay parked for a defect that no longer exists, and the migration can
report itself complete over the hole.

So the same two answers apply to a selection, in one press. **On the Failures
screen** there is a "Decide a whole group at once" panel above the two lists:
pick a kind, or type part of the error the items share, and it says how many of
the rows on the page the selection reaches *before* anything is pressed. The
same thing by hand:

```bash
# Managed (authenticated, tenant-scoped)
curl -sX POST "$API/api/migrations/$MAPPING/failures" \
  -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"action":"retry","domain":"file","errorContains":"MKCOL"}'

# Appliance (localhost)
curl -sX POST "http://127.0.0.1:8081/mappings/$MAPPING/failures" \
  -H 'content-type: application/json' \
  -d '{"action":"retry","domain":"file","errorContains":"MKCOL"}'
```

It answers `matched`: how many rows it actually changed. Zero is a successful
call that changed nothing — usually a substring that does not occur.

> **Rule.** A group decision must NARROW: send `domain`, `errorContains`, or
> both. A request with neither is refused with `400`. Not because a retry is
> dangerous — it writes nothing to anybody's account — but because this queue
> also holds policy refusals, which re-park the moment they are seen again.
> "Retry everything" costs a refetch per undecidable item and changes nothing
> about them.

> **Rule.** `errorContains` is a LITERAL substring, never a pattern: `%` and
> `_` match themselves. `(50%).pdf` came out of a real filename, and as a LIKE
> pattern that needle would match "50" followed by anything.

> **Rule.** Clear a parked group through this route, not with SQL. Retry is
> two things — zero the attempt counts AND drop the mapping's
> cursors (ADR-0020) — and a hand-written `UPDATE item SET attempt_count = 0`
> is only the first. Without the second the source no longer lists those items
> as changed, so the next pass copies nothing and the queue looks answered.

See `docs/selfhost-quickstart.md` §7 for the full walkthrough.

## What the end user may do while a migration is running

Shadow migration exists so nobody has to stop working. The two sides are not
symmetrical, though, and the difference is worth telling people up front.

### In the OLD system: anything

| They do | What the migration does |
|---|---|
| Create items | Picks them up on the next pass. |
| Edit items | Rewrites the target copy — unless the target copy is theirs, see below. |
| Delete items | Nothing is removed from the target. It is **reported** at `GET /deletions` — at once for mail (we find it in Deleted Items) and for a calendar event or contact (the source names what it removed); after several consecutive complete scans for a file, where the deletion has to be inferred from absence. You decide. See below. |
| Move items, rename folders | Detects and reports it; changes nothing. See the section above. |

### In the NEW system: browse freely, create freely, don't edit or delete ours

| They do | What happens |
|---|---|
| Create new items | Untouched by the migration. Verification lists them as `extraOnTarget`, a WARNING that does not block cutover. |
| **Edit an item the migration put there** | The rewrite is REFUSED and the item becomes theirs for good — see below. |
| **Delete an item the migration put there** | It does **not** come back. The ledger has it as copied, so the pass skips it forever. Verification reports it under `missingOnTarget`, which is an ERROR past the discrepancy threshold. |
| Move an item within the target | Nothing breaks. For files, verification counts the old path as missing and the new one as extra — noisy, not destructive. |
| Delete a target folder | Recreated empty on the next pass; everything that was in it stays gone, and shows up as `missingOnTarget`. |

**Edits are protected, deletions are not.** Every ledger row records the ETag the
target gave us when we wrote the item. Before any rewrite the pass checks the
target still reports it; if it does not, somebody has edited that copy, so
nothing is written, the item is marked `adopted` — the owner's, not ours — and
it is never a candidate for overwrite again. The pass reports it as
`conflicted`, and every later source change to it as `changedButAdopted`.

Two limits worth knowing:

- Rows written before this existed carry no target ETag, and neither do items on
  a server that returns none from a PUT. Those keep the old behaviour: a source
  change overwrites the target copy. The protection begins the first time an
  item is written after upgrading.
- A conflicted item stops receiving source updates permanently. That is the
  conservative answer — we cannot merge two edits — but it means the source and
  target versions of that item diverge from then on, which is exactly what the
  `changedButAdopted` count is telling you.

**After cutover nothing is overwritten at all.** Once a data type is in
`cutover`, `done` or `continuous`, a change at the old system to an item the
migration already copied is not written
over the copy on the target, whoever owns it: the pass counts it as
`changedAfterCutover` (both editions' run logs say so), fetches nothing, and
leaves the ledger's source version where it was. New items are still copied. A
rollback makes the old system decide again (ADR-0047), and its next pass carries
those changes over.

**Deletions on the target are not repaired**, deliberately: putting an item back
that somebody deleted on purpose would be its own kind of destructive. It is
reported instead, and the §20 gate will not pass a cutover with items missing.

## Items the source no longer has

The owner deleted something in the old system after it had been copied. The new
system still has it.

Nothing is removed here. §11.1 leaves lifecycle to the owner and hard rule 2
forbids this tool deleting on a target — but neither says the owner may not
decide, so the disappearance goes in a queue.

| Where | What it tells you |
|---|---|
| `GET /deletions` | `confirmed`, `watching` and `acknowledged`, each with the collection it vanished from, its `evidence`, and `absentPasses` |
| appliance log / task container output, while its run lasts | one warning per domain per pass, with a count |

**`evidence` is the field to read first.** There are two ways we come to believe
an item is gone, and they are different in kind, not in degree.

| `evidence` | What it means | Confirmed |
|---|---|---|
| `reported` | The source **said so**. A CalDAV/CardDAV server answers an incremental poll with the objects it has removed (RFC 6578 `sync-collection`), naming each one. | At once |
| `trashed` | The owner **put it in the bin**, and it is still sitting there. We are looking at the item in a folder whose RFC 6154 role is `\Trash`, which is the old system's own record that the person deleted it. | At once |
| `inferred` | We **stopped seeing it**. Nobody told us anything. | After two consecutive complete scans |

The first two are **positive** observations — we are looking at something — which is
why neither needs to repeat. `inferred` is the absence of an observation, which is
a much weaker thing.

For an inferred deletion `absentPasses` is the number that matters. We never
observe the deletion — only an absence, and an absence has innocent explanations
that all look identical: a folder briefly missing from discovery, a throttled
listing, a permissions blip, a source connector having a bad ten minutes. So the
item is *watched* until it has been missing from **two consecutive complete
scans**, and only then reported. If it reappears the count resets to zero,
because a run of absences only means something if it is unbroken.

For a reported or trashed deletion `absentPasses` is normally **0**, and that is
not a contradiction: nothing had to go missing for us to know. Waiting for it to
repeat would not make the server's own answer truer, or the item less binned —
only later.

An item that comes back clears everything — the count, the report, the bin
sighting, and any decision. An item really can be deleted and restored (a declined
invitation re-sent, a contact restored from a phone, a message dragged back out of
Deleted Items), and a stale claim that the owner threw something away is the last
thing that should survive the item's return.

Three answers, the same set for both kinds of positive evidence:

- **keep** (`POST /mappings/{id}/deletions/{hash}/keep`) — you are happy for the
  new system to keep its copy. This is the usual answer, and it is what the
  architecture expects: the target becoming a fuller archive than the shrinking
  source is a feature, not a fault.

  **Many at once** (workplan 0164 T6): `POST /mappings/{id}/deletions` with
  `{"action":"keep","naturalKeyHashes":["…"]}`, 1 to 500 keys as the queue lists
  them. That is what *Keep all copies* on the page sends, 500 at a time and one
  after the other. Each item is closed by the rule of its own *keep*: what was
  decided already, or came back, is passed over, and `matched` says how many
  were closed. `keep` is the only action it takes, so nothing is removed by it.
  A piece that is refused or gets no answer ends the press. The page says so
  once and gives the rows that are left their buttons back. Pressing again is
  safe. Where the API's limit of 1,200 requests a minute from one address is the
  reason (`rate_limited`), wait a minute first.
- **apply** (`POST /mappings/{id}/deletions/{hash}/apply`) — remove the
  target's copy too, following the source. See below: this is the one
  destructive action anywhere in this product, and it is off by default.
- **remove it yourself** — delete it in the target system, then `keep`. This
  tool will never do it for you unless you explicitly call `apply`.

### Earlier exports of a Google document

Switching a migration's export format for Google files (Docs, Sheets, Slides,
Drawings) gives every such document a new name, because its format is its
name: `Report.docx` under Office, `Report.odt` under ODF. The next pass copies
each one under its new name, and the copy made under the old format stays on
the target. That copy is **not** a deletion: the document is still in Google.
So it is never counted as one, and never deleted for you: Deletions lists it as
*an earlier export*, not as deleted in Google.

| Where | What it tells you |
|---|---|
| `GET /deletions` → `earlierExports.waiting` | each old copy, with its collection, its key, and `exportedAs`: the key of the document's current copy |
| `GET /deletions` → `earlierExports.kept` | the ones the owner has kept |
| appliance log / task container output, while its run lasts | one line per pass that finds new ones, with a count |

- A pass marks the old copy once it lists the document under its new name and
  no longer lists the old name. Only our own copies are marked (`copied`,
  `updated`), matched to the document by Drive's file id where the row
  recorded one. A file that was on the target before the migration came
  (`adopted`) is the owner's, whatever its name, and is left alone.
- **They count in none of the deletion numbers**: not the mass-deletion
  breaker, not the digest, not the completion report, not Finish. A format
  switch makes every Google document's old copy an earlier export at once, and
  counted as deletions they would raise the breaker for every real removal in
  the domain.
- **keep** is the same `POST /mappings/{id}/deletions/{hash}/keep`. To be rid
  of an old copy, delete it on the target yourself, then keep. `apply` does
  not remove an earlier export: nothing was deleted at the source.
- If the format is switched back, the old name is given again: that copy is
  a current one again, and the other becomes the earlier export. A keep given
  to it as an earlier export ends there, whether or not the document was
  edited in between, so a later deletion of it is offered.

### Removing it on the target too — `apply`

**This is the only operation in the whole product that deletes anything.**
Everything documented above it — failures, moves, the deletions queue itself —
only ever reports. `apply` takes the target's copy away, on an explicit,
per-item decision an operator makes by calling the endpoint. Nothing about it is
automatic or triggered by a schedule. The Deletions page's *Delete all of these
here too* (workplan 0164 T3) is one press for every row that has its own delete
button, after one confirmation over the rows as they were when it opened: it
calls the same endpoint for each row, and the next only once the one before has
answered (on managed, its receipt read to the end, within five minutes), so
every row passes everything below by itself. A `mass_deletion_suspected`
refusal stops the whole run, and so does a `removed_not_recorded`
(the ledger row changed while that removal ran: a pass saw the item again, or
another removal recorded it first) and a `removed_record_pending` (our own
database failed right after that removal, *When the record of a removal is
missing* below). So does a `not_confirmed` or
`weak_evidence`: every row had positive evidence when the list was read again,
so either means a pass saw that item back during the run, and the rows after it
may be on their way back too. A call that did not answer (a fault, a time-out, a
receipt that failed or did not land) stops it too, and the page calls its row
not known. A call the server started nothing for (a 409 hold or closed account,
or a 502 that could not queue the removal) stops it with its row not deleted.
Any other refusal is that row's answer, and the next row is called:
`already_kept` among them, for a row somebody kept during the run (item 7
below). One removal at a time is under way per migration's run; a single press
still under way, another migration's run on the same page, or a second page,
is not waited for.

A run takes the rows the old system reported deleted and the rows found in its
bin (`trashed`), as a single press does. When some came from the bin, the
confirmation names how many, apart from the reported ones, and when one of them
is mail it says why: a message can be in the bin and in a live folder at once,
so a copy here may be one still in use, and once deleted it is never copied
again. Nothing is called unless every row, on the page and in the list read
again, still has the evidence it was counted with. So one confirmation can
remove every row the page offers. Item 4 below, the mass-deletion breaker,
bounds it per migration and data type, asked afresh at every call: at most a
fifth of the data type's placed items when there are 20 or more, and every
listed item of a smaller one, which the breaker does not weigh. It caps no
total: once a run's removals have left the queue, a second confirmation can
remove another fifth.

**Nothing has to be turned on for it, and nothing turns it off** (alpha.21;
ADR-0024, amended 2026-11-25; workplan 0173). Until then a per-mapping switch,
`allowApplyDeletions`, had to be `true` first, and a call was refused
`not_enabled` without it. The owner removed it: every delete on the page is two
presses already, and the switch checked nothing about which item may go.

- **The API asks no confirmation.** The two presses are the web page's. On the
  appliance's own port and with a managed token, **one call is one removal**
  (behind every gate below). Do not wire this into anything automated.
- **An appliance file that still says `"allowApplyDeletions": false`** loads,
  and the appliance logs once at start that the key no longer turns deleting by
  hand off. It is ignored and can be removed from the file.
- **Managed:** `mailbox_mapping.allow_apply_deletions`, unread since alpha.21,
  is dropped by ledger 0076 in alpha.32 (workplan 0173 T2). `PATCH .../apply-deletions` takes
  `{ "autoApplyRelocations": true | false }` only, and refuses a body that
  still sends `allowApplyDeletions` (400 `invalid_body`).

Every single call has to pass **all** of the following before anything is
removed:

1. **Positive evidence only.** `reported` or `trashed` — never `inferred`,
   however many passes an absence has repeated. Absence has innocent causes
   that all look identical, and acting on it is the one thing this feature
   must never do. And never for an item that is also on record in a second place
   under the same key (an entry on *Moves* that has no *apply*): one mail in
   *Inbox* and in *Sent* is one copy here, so binning the one says nothing of the
   other. The queue does not list such an item, and a press on one from an older
   page is refused as `not_confirmed` (2026-12-23).
2. **This tool wrote it.** Only a `copied` or `updated` item is ours to
   remove. An `adopted` item was on the target before this migration ever ran,
   and hard rule 2 forbids touching it.
3. **Nobody has edited it on the target since.** Checked at the moment of
   removal, against the same version the shadow-sync overwrite protection
   already uses: on a DAV target the server checks it in the removal itself.
   An item you (or anyone else) has changed in the new system is yours now,
   and `apply` leaves it alone and reports `edited_on_target`. A copy for
   which no version was recorded is never removed, because nothing could tell
   whether it changed: `apply` reports `version_unknown`, and you can delete
   it in the new system yourself if you are sure, then choose `keep`. The version
   of a contact copied to a JMAP server before alpha.44 counts as none here: it
   said nothing of the name, the numbers or the addresses on the card. The
   contact's next change on the old side gives it one that does.
4. **This does not look like a mass-deletion event.** If more than a fifth of
   a domain's placed items (and there are at least 20 of them) are sitting in
   the deletions queue at once, every `apply` call for that domain is refused
   with `mass_deletion_suspected` until that clears. A domain's placed items
   are those the ledger has put on the target: the ones removed since and
   adopted ones are counted; failed, left-behind and superseded ones, and rows
   with no recorded collection, are not. That pattern is far more
   likely to be a source outage, a restored account, or a connector reading the
   wrong place than an owner deleting a fifth of their own data between two
   passes — and once the evidence looks that wrong in bulk, no single item in
   the queue is trustworthy either, including the one you are looking at.
5. **The target actually supports removal.** Not every writer does yet — see
   the table below.
6. **The item's data type is not past its cutover.** Once a data
   type is in `cutover`, `done` or `continuous`, the old system no longer
   decides what exists there, and `apply` on a deletion or a move recorded
   before it is refused with `after_cutover`; the queue carries `afterCutover`
   and the screen offers no button for that data type. Nothing is removed and
   the copy stays: choose `keep` to clear the entry, and it stays kept. A
   rollback makes the old system decide again, and the same `apply` is
   admitted for an entry nobody has answered.
7. **Nobody has answered it with `keep`.** `keep` and `apply` are the two
   answers to one question: an `apply` on an entry somebody kept (from a page
   read before the keep, another tab, or the API) is refused with
   `already_kept`, and nothing is sent to the target. On managed the job asks
   again at the removal, so a keep recorded while the removal waited in the
   queue wins there too. A keep that lands while a removal is already under
   way cannot stop it: that removal goes through and is recorded as a
   removal. If a keep was the wrong call, delete the copy in the new system
   yourself. A kept item that is seen on the old system again, and is then
   deleted there again, is a new entry, asked afresh. So is an earlier export
   kept in its own queue once its format is switched back, edited in between
   or not: the keep goes with the mark, and a later deletion of it is offered
   (workplan 0164).

A call that is refused always says why, in a `message` you can read as-is,
beside its code in `error` (since alpha.28; it was `reason` before) —
`target_cannot_remove`, `not_found`, `not_confirmed`,
`weak_evidence`, `not_ours`, `edited_on_target`, `version_unknown`,
`kept_for_guests`, `another_migrations_too`, `mass_deletion_suspected`, `after_cutover`,
`already_kept`, `already_applied`, `removed_not_recorded` and
`removed_record_pending` are the distinct codes.
`another_migrations_too` says that a second old account, which goes to the same
new one, still has the item, and that there is one copy for both.

**When the record of a removal is missing.** The copy goes first and is written
down second. When our own database fails between the two, the record is tried
again for some ten seconds. After that the answer is `removed_record_pending`:
the copy is gone, and the item's row does not say so yet. Nothing has to be put
right by hand. On managed the receipt stays under way and the queue's next try
writes it down; look at why the database failed. When that was its last try, and
on the self-hosted app, press the same button once more: it finds the copy gone,
removes nothing and writes it down. The log has a line `[apply] …: removed the
target copy of item …, and could not write that down`, with what the database
said. The self-hosted app remembers such a removal until it restarts; after
that a mail server's *not there* reads as `target_cannot_remove`, and `keep`
closes the entry.

**What "removed" means depends on the target.** The response's `kind` tells you
which you got:

| `kind` | What happened |
|---|---|
| `binned` | Moved to the target's own bin/trash. You (or the account owner) can still get it back for whatever retention window that server keeps — this tool cannot restore it, but the server might. |
| `deleted` | Gone, with no recovery path from here. |

Mail is moved to the account's own `\Trash`-role mailbox when it has one
(`binned`), destroyed outright only when it does not (`deleted`). Nextcloud
files are DELETEd, which Nextcloud's own server puts in its trashbin
(`binned`); a plain WebDAV server has no such bin, so the same DELETE is
`deleted`. Calendar and contact removals always report `deleted` — some
Nextcloud versions do keep a deleted calendar object for a while, but which
versions do is not something this tool can tell from the outside, and
understating recoverability is the direction it is safe to be wrong in.

**A row is never deleted, even after `apply` succeeds.** It is marked
`tombstoned` instead, with the date recorded — the record that the item
existed, was migrated, and was removed on that date by that decision. If the
source somehow lists the same key again afterwards (an owner can legitimately
`apply` a removal for an item the source still has, if the evidence was
`trashed` rather than `reported`), the pass does **not** re-create it — doing
so would silently undo the decision you just made, and this tool has no way to
tell "changed my mind" from "this was an erasure request and putting it back is
a compliance failure". It is reported instead (`reappearedAfterRemoval` in the
pass result, and a warning in the appliance/task log) and the tombstone stands.

Coverage today, by domain:

| Domain | Evidence available | `apply` (removal) supported? |
|---|---|---|
| calendar, contacts | `reported` — the CalDAV/CardDAV `sync-collection` REPORT names removed objects on every incremental poll | Yes — CalDAV/CardDAV writers |
| mail, JMAP target | `trashed` — the owner's Deleted Items is scanned for messages we copied. This is IMAP's only signal: it has no removal report, and a mailbox cannot be enumerated cheaply enough to count absences every pass | Yes — moves to the account's own trash mailbox where it has one |
| mail, IMAP/DAV target | same as above | Yes — moves the message into the mailbox the server flags `\Trash` (RFC 6154), whatever it is named; expunges only where the account has no such mailbox. See the note below |
| files, OneDrive **as a source** | `reported` — a Graph delta query answers with the items that changed *and* the ones deleted, each carrying a `deleted` facet | Whatever the target is. Microsoft is never a target here (see below), so this row's `apply` support is the Nextcloud or plain-WebDAV row, depending on where you are migrating to |
| files, Nextcloud | `trashed` — the account's trashbin is read, and every entry in it carries the original path of the file. An entry that was there before the last pass, while the account has had a file of that name since, is of an earlier file, and is left out (0058 T27) | Yes — WebDAV writer, DELETEs into Nextcloud's own trashbin |
| files, plain WebDAV | `inferred` — no bin and no delta query, but a collection can be enumerated cheaply and completely, so absence can be established | Yes, mechanically — but `inferred` evidence is never enough to pass gate 1 above, so `apply` will always refuse here regardless |

**Microsoft is a source, never a target.** `apply` is therefore implemented for
every target this product has. The complete target list is `jmap`, `imap-dav`,
`caldav`, `carddav`, `webdav` — five open IETF standards (RFC 8620/8621, 3501,
4791, 6352, 4918) and nothing else; `parseTarget` in `@openmig/shared` rejects
anything outside it. Microsoft Graph appears only as **source** connectors,
which is the direction the product exists to serve: you migrate off Microsoft
365, not onto it. Graph is also Microsoft-only — a proprietary REST API for
Microsoft 365 and Entra, implemented by no other vendor — so it could not be a
portable target even if the direction were wanted.

**The IMAP/DAV mail target needs a collection on the row.** Every other target's
id identifies an object on its own — a JMAP Email id, a DAV href — but an IMAP
UID only means something inside one mailbox, and the same number names a
different message in the next one. `apply` therefore passes the collection
recorded on the ledger row down to the writer, and the writer **refuses** if it
is missing rather than guessing INBOX. Rows written before the collection column
was populated have none, so `apply` will refuse for them; `keep` them and remove
those in the target yourself. The writer also refuses if the mailbox's
UIDVALIDITY no longer matches what was recorded when the message was written —
that means the mailbox has been recreated and every UID in it now names a
different message.

Two limits worth knowing.

Matching a removal report back to an item needs the source's own href on the
ledger row, which is recorded when the item is copied. Items copied before that
existed have no href recorded, so a removal report cannot be matched to them and
they fall back to the inferred path. A UID that is deleted and re-created moves to
a new href, and its row keeps the old one — likewise a fall back to the weaker
signal, not a wrong answer.

A message in the bin can also be alive in a folder: the same Message-ID in two
folders is ordinary on plenty of servers. The bin scan passes over one that is on
record in a second folder (an entry on *Moves*) or that this pass saw alive, and
over IMAP a pass sees every message a folder holds, new or not. A claim made
before 2026-12-23, or since proved wrong, is taken back at the end of the next pass
that lists a folder. One case is left, over Microsoft Graph and in a 90-day
migration, whose listings name only what changed: a copy of a message, made and put
in the bin between two passes, reads as the message itself binned. Nothing is
removed without a press, and *keep* answers it. The alternative was to require a
complete listing of the whole mailbox before believing anything, which over Graph
would mean the signal fired on the first pass and never again.

Scanning the mail bin depends on it being **out of scope**. If you set
`excludeSpecialUse: []` so that Deleted Items is migrated as content, it stops
being read as a signal — an item cannot be copied and interpreted as a deletion at
the same time. Junk is never read as a deletion either way: a message in there was
very likely put there by a filter rather than by a person.

Two limits on the **file** bin. A bin is not part of WebDAV — RFC 4918 has no such
concept — so it is Nextcloud's own endpoint, derived from the files URL and probed;
a server that does not serve one reports nothing and stays on absence-counting. And
Nextcloud trashes a **folder** as a single entry, so the files that were inside it
are not individually reported. They are still caught, one step slower, by absence:
they have vanished from a complete listing, so they become `inferred` deletions
after two passes.

### Proving it against your own server

The bin is located by its RFC 6154 `\Trash` flag, never by its name — servers
variously call it Trash, Deleted Items, Deleted Messages or `[Gmail]/Trash`. If
your server presents no `\Trash`-flagged mailbox, mail deletions cannot be
detected, and that is worth knowing before you rely on it.

```sh
# Deletes one already-migrated message the way a mail client does, and prints
# which mailbox it found the flag on. Exits non-zero if there is no bin.
node test/e2e/trash-imap-source.mjs

# Files: deletes two already-migrated files — one plain, one with a space and a
# non-ASCII character — then ASSERTS that the trashbin reports paths in the form
# the natural keys are built from. Exits non-zero on a mismatch, because that
# mismatch makes the feature report nothing rather than fail.
node test/e2e/trash-dav-file-source.mjs

# Calendar: deletes one already-migrated event on the source, the way a client's
# "Delete event" does — a plain DELETE. No bin to read here; `reported` evidence
# comes straight from the next sync-collection REPORT.
node test/e2e/trash-caldav-source.mjs

curl -s http://127.0.0.1:8081/deletions | jq
```

`test/e2e/move-dav-source.mjs` does the equivalent for a relocated calendar event.

The self-host e2e workflow (`.github/workflows/e2e.yml`, manual dispatch only) runs
all three of the above automatically, against a real Nextcloud and a real Stalwart,
as its Apply-Deletion Gate: delete → confirm `GET /deletions` → `apply` → verify
directly against the target server that the copy is actually gone or actually
binned → confirm a second `apply` is refused (`already_applied`) → confirm the
tombstone survives one more sync pass without resurrecting anything. See ADR-0024
and `test/e2e/selfhost-apply-deletion-{file,mail,calendar}.e2e.test.ts` (one file per
domain, run together so vitest's own file-level parallelism runs the three domains
concurrently instead of back to back — see `test/e2e/apply-deletion-lib.ts`'s header).

## Items someone moved on the source

Different problem, different queue. These items copied fine; the owner has since
reorganised the source, so the item is on the target under one folder and the
source lists it under another.

Nothing has been done about it. §11.1 leaves topology to the owner, and making
the target match would mean deleting the copy that is there now — which this
tool never does on its own (hard rule 2).

| Where | What it tells you |
|---|---|
| `GET /moves` | `open` and `acknowledged`, each with `from` and `to` |
| appliance log / task container output, while its run lasts | one warning per domain per pass, with a count |

Two answers for every move, and a third that exists only for one kind:

- **keep** (`POST /mappings/{id}/moves/{hash}/keep`) — the target's layout is
  fine; stop reporting this one. If you want the target to match, move the item
  yourself in the target system first, then keep. Many at once, as on
  *Deleted in the old account* (workplan 0164 T6): `POST /mappings/{id}/moves`
  with up to 500 keys, which is *Leave them all where they are* on the page. One
  folder that got another name is an entry here for each file in it, and for a
  file *keep* leaves both copies, the old one and the new one.
- **nothing** — a move that is undone on the source drops off the list by itself,
  on the next pass that can tell. An event or a contact put back under the address
  it had before is listed there as one that never left, so its entry stays until its
  other calendar or address book is listed whole; *keep* closes it before that.
  Moving the same item somewhere *else* reopens it, because agreeing to one
  arrangement is not agreeing to the next.
- **apply** (`POST /mappings/{id}/moves/{hash}/apply`) — offered on a
  **relocation only**: a file whose move or rename changed its path-shaped
  natural key, so the same bytes are already on the target under the new one
  (ADR-0030). Applying removes the target's OLD copy — the second and last
  destructive operation this product has, with no switch in front of it (as a
  deletion apply, since alpha.21) and behind the same gates, plus one
  of its own: **the target itself is asked whether the new copy is really
  there**, at the moment of acting, and a target that cannot answer is refused.
  A mail or calendar move never shows this button — their keys survive a move,
  so there is no second copy to point at and nothing here may be removed.
  Both editions offer it: the appliance answers synchronously; the managed
  edition queues `run-apply-relocation` and the outcome lands on the
  relocation's own receipt, which the screen polls — its own, because the same
  item can have a deletion receipt open at the same time.

  Refusals come back as sentences, and two are worth recognising rather than
  re-asking about: **`already_kept`** means somebody answered `keep` first —
  that decision holds, and is not re-opened here; **`mass_relocation_suspected`**
  means more than a fifth of the domain's items have open relocations at once,
  which is what a connector mis-deriving every path looks like, so every apply
  is refused while it is true. A relocation whose old copy was already removed
  through Deletions is not open: it reads *Old copy removed* under *Already
  decided*, and is not counted (workplan 0164). If the reorganisation is real (you moved a big
  folder), *all at once* below is for it. Where that is not offered, press *Leave them all where they
  are*, which closes the entries with `keep`, and remove the old copies in the target system yourself.
- **apply, all at once** (`POST /mappings/{id}/moves/old-copies`, *Remove all old copies* on the page;
  workplan 0058 T31) — for the rows with `sameFile`: both copies are this migration's, the old account
  gives the file one number, and what is in them is the same. The body says what was on the page:
  `count`, how many of those rows, and `upTo`, the latest `recordedAt` among them. It is an order: the
  next passes remove them at the end of their reading, a few at a time, each through the checks of the
  press for one but the breaker above. A pass gives it a quarter of an hour, and where that was too
  short the next pass follows at once, whatever the schedule says (0058 T32). An old copy goes only while the new one is as we wrote it, here and
  for the press for one: one that somebody changed or replaced there is `relocation_unconfirmed`. So is
  one whose two names can be one file there, on a server that does not keep names apart which differ only
  in capitals, as a Windows or a Mac disk: then the old copy is the new one. `GET` on the same path says how far it is, and
  `POST …/old-copies/stop` ends it after the few that are going. What is refused stays on the list, and the answer counts
  it by its code; `no_answer` is a file about which the target said nothing. Folders that are left
  empty stay. The appliance's log and the managed run's own log have a line for each pass.

**Starting over** is another removal, and not of this queue (`…/start-over`, *Start over* low on a migration's page; workplan 0190,
[ADR-0024](./adr/0024-explicit-owner-deletion-apply.md), amended 2027-01-02). It takes everything out of the new account that one migration wrote
there, as far as the old account still has it, and makes the migration a draft. `POST …/start-over` with `kinds` pauses the migration and has it
counted. `POST …/start-over/confirm` with `countedAt` and `goes`, as `GET …/start-over` told them, has it removed. `POST …/start-over/places` says
which empty folders may go at the end, and `POST …/start-over/stop` ends it at any step. It runs in the place of a pass, so the run history has a
row for each run, and its line says how many went. While it stands every other press on that migration gets `starting_over`, and so does another
address for one of its accounts (*Reconnect*). On managed an owner orders and confirms, and anybody of the organisation may stop it. A count that nobody
has confirmed yet is under *Needs you*, in both editions, and in no mail. Where one of the accounts
gives no answer it is tried again after a quarter of an hour, ten times, and then it ends with `no_answer` and nothing more goes.

Three things worth knowing. For **files** the item is keyed by its path, so the
pass that first sees the move has already copied the file to its new path — the
target then holds both, and the old one is what `from` points at (and what
**apply** removes, once you decide that). For **mail**, a
message that lies in two folders, as one you sent to yourself does, has a copy in
each, and is no entry here. Up to and including alpha.57 it was copied once, and
the second folder was listed here as a move nobody had made. The next passes make
that second copy and take the entry back, unless you had answered it. While an entry
stands, open or kept, the message is not offered on *Deleted on the old system*,
whatever happens to one of the two: the copy here is the only one of both.

An **appointment** in two calendars has a copy in each, by the same rule. And one
that moved to another calendar goes on being followed: its copy stays in the
calendar it was copied to, and a change made after the move is written there. When
it is then deleted in the old account, it goes from this page to *Deleted on the
old system*. A **task** goes by the same rules, from one list to another, and so does
a **contact**, from one address book to another. Where the new account has one address
book, as Cirrux has, a contact that changes books is no entry here: it did not move there.

**After the switch nothing new comes on this page.** What somebody moves in the old
account from then on is on record, so that it is not copied twice, and asks nobody
anything. What was here before the switch stays, until you answer it with *keep*.

A **file** that somebody moves or renames after the switch keeps its one copy, where it is.
That goes for Google Drive, OneDrive, Dropbox and Box, which number their files. One on a
server that is read over WebDAV is copied once more, at its new place. Where a new file takes
the name that the other one had, it is on *Could not be copied*, which says whose copy has that
name. Give one of the two another name, and press *Try again*. And a folder that is made in the
old account by then comes along once something new is in it, not before.

## Finishing a migration — cutover and cleanup

A shadow sync runs indefinitely by design: it keeps the new system current while
people still use the old one. At some point the old system stops being the one
that matters, and the sync should stop with it — otherwise the appliance goes on
polling a source nobody uses and reporting drift nobody will act on.

> **This sequence is also a screen** (`/ui/finish`, ADR-0026), which walks
> the same five steps and will not offer the finish button until step 4 has been
> confirmed. Step 4 is the one the appliance cannot check for itself, and the
> reason the order matters at all: **while a mapping is active, items still
> arriving on the old system are being copied across, and finishing stops that.**
> Finish before delivery has moved and everything that arrives afterwards is
> never copied — with nothing reporting it, because the appliance has stopped
> watching. The steps below the button the tool checks; that one it has to ask.

The order that works:

```sh
# 1. Prove the copy is complete. §20 checks counts, checksums and bytes per
#    domain and tells you whether it is safe to proceed. Start the scan, then
#    poll the report to a terminal state (there is no synchronous GET /verify;
#    the scan holds no HTTP request open):
curl -sX POST http://127.0.0.1:8081/verify/start | jq
curl -s http://127.0.0.1:8081/verify/report | jq   # repeat until state is done/failed
curl -s http://127.0.0.1:8081/verify/report | jq '.report[].canProceedToCutover'

# 2. Clear the decision queues. Anything here is a real question:
#    /failures = could not be copied, /moves and /deletions = the owner changed
#    something. Nothing outstanding should be a surprise at this point.
curl -s http://127.0.0.1:8081/failures  | jq
curl -s http://127.0.0.1:8081/moves     | jq
curl -s http://127.0.0.1:8081/deletions | jq

# 3. Run one last pass, so the target reflects the source as of right now.
curl -sX POST http://127.0.0.1:8081/mappings/<mappingId>/run

# 4. Move mail delivery to the new system (MX/DNS, client reconfiguration —
#    outside this tool; `openmig runbook` generates the DNS steps).

# 5. Finish. The mapping stops syncing and stops reporting.
curl -sX POST http://127.0.0.1:8081/mappings/<mappingId>/finish
```

**What `finish` does and does not do.** It sets the mapping to `done` and
unschedules it: no more copying, and no more drift, deletion or move reporting.
It changes **nothing** on either system — everything already on the target stays
exactly as it is. It is a statement about what the tool does next, not an action
on anyone's data.

**It refuses while items are still awaiting a decision** in the failure queue,
because finishing over those quietly turns "we are still working on this" into
"this is what you got". Resolve them first (retry, or accept to leave them
behind), or say so explicitly:

```sh
curl -sX POST 'http://127.0.0.1:8081/mappings/<mappingId>/finish?force=true'
```

The response then reports `leftUnmigrated`, so the choice is on the record.

Finishing is idempotent — a second call says `alreadyDone` rather than pretending
to do work. Afterwards the decision queues still return what was outstanding when
the migration ended, marked `reportingClosed`: kept as a record, no longer a list
of things to do. The sharing checklist is the exception: it is worked after
finishing, so *Needs you* goes on naming a finished migration while it has open
rows (2026-12-23; `/attention`, `finished: true`). The digest does not. To copy again, keep a data type copying on the Finish screen
(`POST /mappings/{id}/domains/{kind}/keep`): it runs in the continuous lane, where
deletions at the old provider are no longer mirrored. To take the migration back
before its cutover, set `mailbox_mapping.status` back to `active` and restart the
appliance. Its data types' own rows (`path_lifecycle`) still say that they switched
over, so *Start over* stays refused. To retire the mapping for good, remove it from
the config directory.

**Keeping copying after the cutover.** A migration past its
cutover (`cutover` or `done`) can go on copying in the continuous lane, all of
it: `PUT /mappings/{id}` with `{"status": "continuous"}`. Deletions at the old
provider are no longer mirrored there, and the appliance bills nothing for it.
The Finish screen keeps each data type on its own instead (see *Ending or
keeping one data type* below). The door takes a status and nothing else, and
enters the lane only:

- before a cutover it answers 409 `before_cutover`: the source is still the
  authority there;
- every other move answers 409 `own_door`: Start, Finish and the operator CLI's
  cutover each have their own.

The move is recorded as the operator's. The lane is ended by Finish
(`POST /mappings/{id}/finish`), all of it; open failures refuse it unless you
force it, as they refuse a finish. The Finish screen ends each data type on its
own.

**A note on the pass in step 3.** `POST /mappings/{id}/run` runs a pass and
answers when it has finished — useful any time, not just at cutover (after fixing
a credential, say). Runs are single-flight per mapping, so it can never start a
second concurrent pass; if one is already running, your call joins it and returns
when that one ends. That also means the pass you get back may have started before
you asked, so if you need one that definitely saw a specific change, check the
result and run it again if not.

**A data type switched off is not in that pass.** Setting
`domains.<kind>.enabled: false` in a mapping file after it copied something
removes nothing and is not refused at startup. The copies and their ledger rows
stay; they just stop following the source. The appliance says so in three places:

- at startup, one line per such data type: *"acme-mail: domains.calendar is
  switched off. Its 412 copies stay on the target and no longer follow the
  source; switching it back on continues where it stopped."*;
- `/status` gives it the state `stopped`, with those copies as `itemsSynced`
  (`skipped` means switched off with nothing copied);
- the Finish screen's step 3 names it, because the final pass leaves it out.

If those copies must be current when you finish, switch it back on and restart:
the next pass continues where it stopped (new items are copied, edits are picked
up, deletions at the source are reported), and then finish.

**Stopping one data type without editing the file.** On a
running migration, `POST /mappings/{id}/domains/{kind}/stop` stops one data type
and `…/resume` starts it again; the managed edition has the same pair under
`/api/migrations/{id}/domains/{kind}/`. The stop is kept in the database, not in
the mapping file, so a restart keeps it. It means what a switch-off means: the
copies stay and no longer follow the source, and a resume continues where it
stopped. Three differences:

- `/status` says `stopped` even when nothing was copied yet;
- the last data type still copying cannot be stopped: end the migration instead;
- the check that everything arrived skips it, *stopped by you*.

The migration's page offers the same pair as a Stop or Resume button beside
each data type, on both editions, exactly where the door accepts the press.
`/status` carries what it offers, as each mapping's `stops`, and marks a data
type stopped this way with `stoppedByOwner: true` beside `stopped`. One the
file switched off has no such mark, and the page says *switched off* for it.

Each stop and resume is in the audit log as `path.status`, with who pressed it.

**Ending or keeping one data type.** Where a migration ends,
each data type can be ended or kept copying on its own:
`POST /mappings/{id}/domains/{kind}/end` makes it `done` (its passes stop, and
what is copied stays), and `…/keep` puts it in the continuous lane, where
deletions at the old provider are no longer mirrored. The managed edition has
the same pair under `/api/migrations/{id}/domains/{kind}/`. From before its
cutover either press is its cutover too, so move mail delivery first (step 4
above). The migration follows its data types:

- with every data type ended it is `done`: the appliance stops scheduling it
  and says so once, as `finish` does, and a data type kept later brings the
  schedule back;
- End refuses while that data type's own items are awaiting a decision, as
  `finish` does, unless you add `?force=true`; the record then says it was
  forced;
- a stopped data type cannot be kept (resume it first), but it can be ended,
  which clears the stop;
- neither is accepted while the migration copies only the last 90 days
  (`recent_only`, 2026-12-23), and nor is `finish`, forced or not: it is not
  switched over before it copies everything (workplan 0170 D8).

Each move is in the audit log as `path.phase`, with who pressed it, and the
migration's as `mapping.status` when it moved.

The Finish screen offers the same pair beside each data type, each in two
presses (End since 2026-12-23): the first says what it does, the second does it.
They stand in its last step while the migration is before or in its cutover,
where step 4, moving mail delivery, is asked for mail only and only mail's
buttons wait for it; and in *Each data type* once it is `done` or `continuous`.
An End is not taken back: a rollback refuses a finished migration
([rollback-mechanisms.md](./rollback-mechanisms.md)), and *Keep* after it copies
new items only.
`/status` carries what it offers, as each mapping's `endings`: every data type
with its phase and the presses the door accepts now.

A data type still in its cutover when its grace period ended stopped copying
then, and waits on its owner. Its line on the Finish screen
says when it ended (`graceEndedAt` on its `endings` row), and the digest names
it until it is ended or kept copying.

## Health & troubleshooting

When a status row goes red, an alert arrives, or a tester says something happened to their
data, start with [`incident-runbook.md`](./incident-runbook.md): one row per alert, and the
steps for a tester's report. The items below are causes it points to.

- **API won't connect / RLS errors on every query:** confirm the API's `APP_DATABASE_URL` is set
  and points at `app_user` (not the owner), and that migration `0001_baseline` ran (the role
  exists). The per-tenant jobs read it too: a pass, discovery,
  verification, confirmation, apply, cutover or rollback run that fails at once with
  *"APP_DATABASE_URL is required"* is a worker started without it, or with it blank, which
  `managed.yml` hands it. **So do the digest, the drift detector and group discovery**, each at
  the start of its daily run. Every job needs `SYSTEM_DATABASE_URL` too, for its audit key, and
  the jobs that span organisations for everything: a run that fails at once with
  *"SYSTEM_DATABASE_URL is required"* is a worker without it; re-run the bring-up's `app` phase,
  which sets the role's password and recreates the worker with it. A run that fails with
  *"password authentication failed for user "ownpace_system""* holds a URL from before the
  password last changed: the same phase sets `.env`'s value on the role and recreates the worker.
  Retention and the purge of closed organisations connect with `SYSTEM_DATABASE_URL` alone, and a
  failure there naming *"permission denied for table …"* is a statement the system role was not
  granted (managed migration 0033 lists what it was, and 0035 the one table made after it,
  `person_link`). A split job that fails with *"The list of organisations was asked on a
  connection that row security binds"* was handed a `SYSTEM_DATABASE_URL` whose role lacks
  `BYPASSRLS`, which the bring-up refuses before the worker starts.
- **A migration on a daily schedule runs a pass every hour or so:** expected while an order for old
  copies goes on (0058 T32; *Remove all old copies*), and while its first copy is unfinished. A pass stops itself at 50 minutes, and
  until every data type it copies has completed a pass (`migration_status.completed_at` set on
  each), the tick starts the next one 15 minutes after the last one started, or at the tick after
  it ends, whatever the schedule says. The tick's summary line counts them as `firstCopies`. Once
  every data type has completed a pass the schedule applies again. Three things still hold a first
  copy back: a pass still running (never two at once), the back-off after passes in which nothing
  got through (`failing-backoff.ts`; since 2026-12-23 a pass that got one data type through does
  not count, whether it then failed on another or was cut off), and the caps
  (`MAX_PASSES_IN_FLIGHT`, `MAX_PASSES_PER_ORGANISATION`). Failed items do not keep it going: the
  pass that parks them still completes. A data type waiting for a provider's daily download ceiling
  waits until its window resets, and one with a collection its source would not list, or its
  destination would not make, follows the
  schedule (`FIRST_COPY_UNFINISHED` in `apps/worker/src/jobs/managed-sync-tick.ts`). The appliance
  has no pass deadline, so a first copy there runs in one pass however long it takes.
- **A migration says it waits its turn, or somebody says it does not move:** as many passes run as
  may (`MAX_PASSES_IN_FLIGHT` on the stack, `MAX_PASSES_PER_ORGANISATION` for one organisation), and
  the longest-waiting starts first, on a later minute. The tick's summary line counts them as
  `heldForCapacity` and names none; `operator.sh jobs` shows the passes that run. The page's line is
  up to a minute behind the tick, and says nothing when the tick has not run for three minutes.
- **A run says it was cut off:** its process was killed, by a deploy that outlasted the worker's
  grace, a worker or a run out of memory, or the hour a job has. What it had copied or read is kept,
  and there is nothing to repair. Its row is closed as `failed`, with `stats.cutOff`, by the same
  job's next attempt or by the tick, about a minute after pg-boss says the job is over
  (`closedCutOff` in the tick's summary line), and the migration gets its next pass by the ordinary
  rules. A row the runner cannot say anything of is closed when it is two hours old. Nothing closes
  the row of a job that still runs, on any worker (`apps/worker/src/jobs/cut-off-runs.ts`).
- **A read-back goes on for hours:** expected on a large account. *Read everything back* reads in
  parts of 50 minutes, each a `run-confirmation` job and a run row of its own; the next one is put on
  the queue by the one before it. A read-back does not hold the migration's passes, and shares the
  provider's rate with them. One part runs at a time on the whole stack, so the others wait, and it
  takes one of the two places the worker has beside its passes (`MAX_PASSES_IN_FLIGHT` + 2). The
  other serves the tick and a cutover's final sync: while that sync runs too, the next tick starts
  once a run ends. A read-back is not counted among the passes, on purpose: where one pass at a time
  may run, it would hold every migration for hours.
- **A read-back while a deploy's hold is on:** a part that runs is waited for as a pass is, for its
  hour at most. The next one puts itself back every five minutes. That is a job that waits for its
  time, which `deploy-live.sh` and `deploy-check.sh` do not wait for: it stays in the queue, and the
  worker after the deploy takes it, so the read-back goes on within five minutes or so of the hold's
  end. Its page says that a read-back was cut off only once no part of it waits or runs.
- **A list of who writes says *Waiting to start* or *Reading* for a long time** (workplan 0188; only
  where `OWNPACE_WHO_WRITES=true`): expected on a large mailbox, and while another organisation's
  scan runs. A scan reads in parts of 50 minutes, each a `run-correspondent-scan` job; the next one
  is put on the queue by the one before it, on the mailbox's own lane
  (`correspondents:<mappingId>`, or `correspondents:<accountId>` for a list made from an account,
  whose job names the account in the place of a migration). One part runs at a time on the whole stack, and it takes one of
  the two places the worker has beside its passes, as a read-back does. Under a hold, of the
  platform or of one organisation, a scan reads nothing and puts itself back every five minutes,
  which a deploy does not wait for. Its page says a scan stopped only once it waited four hours
  untouched, or read for 75 minutes untouched. A scan that stopped on access that is not there, or
  on a kind of mailbox that cannot be read this way, failed once on purpose and is not tried
  again: its event in the log has the category, and the person's page says which.
- **"fail-closed" errors with no tenant context:** expected when a query runs without
  `app.current_tenant` set — that's RLS doing its job, not a bug. The request path must go through
  `withTenantDb`/`withTenant`.
- **Seed prints tokens but sign-in fails:** `JWT_SECRET` used by the seed must equal the API's —
  and the token's `sub` must be a seeded `tenant_member` (the tenant-membership gate; arbitrary
  subs get 403).
- **Verify/apply enqueues land `failed` with "Could not enqueue":** the job queue could not be
  reached (the door says so), or the worker never made its queues on this database — check
  `docker compose ps worker` and `./deploy/compose/operator.sh jobs`, then `smoke-managed.sh` (on
  live `live-pass-check.sh`).
- **A failed job's run says only a category and a reference:** by design. pg-boss keeps a
  run's error and output in its schema for days, so no tester's words go there. The error reads, for example, `email sync failed
  (source_refused). Reference 1a2b3c4d.`, and discovery's output keeps a category and a
  reference for a data type it could not count. Find the reference on the operator log page
  (`sync.<data type>.failed`, `discovery.<data type>.failed` or `task.<task id>.failed`), and the
  words in the migration's own run history, where most failures are also written. A job's own
  lines go to the worker's output only: `docker compose -f deploy/compose/managed.yml logs -f
  worker`, gone with the worker's container.
- **A pass failed once and was not tried again after a few seconds:** by design where a data type
  met a sign-in the provider refused, a rate limit or a spent daily allowance (`auth_expired`,
  `rate_limited`, `quota_exceeded`; since 2026-12-23). The answer is the same ten seconds later, and
  a provider may lock an account that is asked too often. The tick starts the next pass in its
  turn. Most other failures of a pass are tried three times, 5 and 10 seconds apart.
### Which services the managed gate actually speaks for

`smoke-managed.sh` says `unhealthy: none`, and that sentence is narrower than
it sounds: **two of the nine long-running services define no healthcheck**,
so `docker compose ps` can only say they are *running*. If a red gate points at
a service, this is the map of what proved it and how:

| service | how it is proven |
|---|---|
| postgres, pgbouncer, worker, mailpit, nextcloud | compose healthcheck — `--wait` blocks on them |
| api, web | the image's own HEALTHCHECK — `--wait` blocks on them |
| zitadel | no healthcheck by design (managed.yml): readiness is asked from the host by `wait_for_idp_ready`, and the smoke checks the issuer |
| gatus | no healthcheck by design (a `FROM scratch` image): the smoke probes `/health` over the published port |

The smoke also checks, at its start and at its end, that no container of
Trigger.dev's plane is on the stack (alpha.18 removed its eleven services, and
their rows here, workplan 0167 T9).

### What the database spends its time on

The managed stack's postgres loads `pg_stat_statements`: each statement's
calls, time and rows since the last reset, with its literal values replaced by placeholders.
Utility statements are not kept, so a password change never reaches the view. The ten
statements with the most total time:

```bash
docker compose -f deploy/compose/managed.yml exec -T postgres psql -U openmigrate -d openmigrate -c \
  "SELECT round(total_exec_time) AS total_ms, calls, round(mean_exec_time::numeric, 1) AS mean_ms,
          rows, left(regexp_replace(query, '\s+', ' ', 'g'), 160) AS statement
     FROM pg_stat_statements
    ORDER BY total_exec_time DESC
    LIMIT 10;"
```

Read it for the statement whose time grows with the number of passes, not for one slow call.
Before a measured sitting (0143 T9), `SELECT pg_stat_statements_reset();`, as the same owner,
starts the count again. *"pg_stat_statements must be loaded via shared_preload_libraries"* means
the database container still runs without the preload: it takes it when the bring-up's data
phase recreates it.

## Related docs

- Architecture (source of truth): [`architecture/solution-architecture.md`](./architecture/solution-architecture.md) — §4 roles, §16 cost drivers, §17 security/GDPR, §22.1 releases.
- RLS details: [`rls-guide.md`](./rls-guide.md).
- Workplans: [`0018`](./workplans/0018-trigger-task-deployment.md) (task deployment) and
  [`0020`](./workplans/0020-managed-stack-productionization.md) (this stack's productionization).
- Deployment overview: [`deployment.md`](./deployment.md).
