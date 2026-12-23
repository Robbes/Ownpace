# Deployment

Canonical doc. Summarises how the stack is deployed; full rationale in `architecture/solution-architecture.md` §7, §18, §22.1.

## Editions (one core)
- **Managed:** one Docker Compose stack on one host, [`deploy/compose/managed.yml`](../deploy/compose/managed.yml): Postgres 18 with RLS behind PgBouncer, the `worker` service, which runs every managed job on pg-boss in the ledger's Postgres (ADR-0054; the self-hosted Trigger.dev plane that ran them until alpha.16 was removed in alpha.18, workplan 0167 T9), Zitadel as the OIDC issuer (ADR-0042), the API and web app, Gatus as the status page, and Mailpit catching outbound mail. Secrets are AES-256-GCM under `SECRET_ENCRYPTION_KEY`, held in the host's `deploy/compose/.env` (a vault — OpenBao/Infisical — is the intended step, NOT built; 0026 T3 row 10, 2026-08-05; ADR-0037 names the plaintext key an open gap). SAD §18's managed Postgres, S3-compatible object storage and IaC/GitOps (OpenTofu + Helm + Argo CD/Flux) are the intended platform and are **not built**. Dependabot keeps the npm dependencies, the actions, the application Dockerfiles (`apps/api`, `apps/web`, `apps/selfhost`, `apps/worker`), the two databases' Dockerfiles (`deploy/compose/postgres`, `deploy/selfhost/postgres`, workplan 0146 T15 and T15b), PgBouncer's and GoAccess's current. Until alpha.18 the Trigger.dev tasks ran on a prebuilt base, `ghcr.io/robbes/ownpace-task-base`, which `images.yml` built from `apps/worker/task-image`; both went with the plane (workplan 0167 T9). Dependabot reads no compose file in `deploy/compose`, so the stack's images and `packageManager` are compared with their upstream every Monday by `.github/workflows/idp-pin-watch.yml`, which keeps an issue open while one is behind and moves nothing (workplan 0146 T8); it compares the managed databases' FROM too. Every day `.github/workflows/security-scan.yml` scans every image the stacks run with Trivy, report only, and keeps an issue open for each one whose operating system is past its end of life; a release is refused while an image it ships has a critical or high finding with a fixed version that the owner has not accepted ([release.md](./release.md) §1).
- **Self-host:** Docker Compose (the Home Assistant add-on was retracted 2026-08-05, 0026 T3 row 17 — SAD §7.1); **in-process scheduler** (no Trigger.dev); Postgres-only (ADR-0023): a small bundled Postgres by default, or embedded **PGlite** with no database server at all (`SELFHOST_PERSISTENCE=pglite`, `deploy/selfhost/compose.pglite.yml`, ADR-0028); secrets AES-256-GCM under `SECRET_ENCRYPTION_KEY` (OS keystores deferred, ADR-0037). Targets remain managed EU/CH platforms (self-hosted email is permitted but user-operated, ADR-0011).

For managed day-2 operations (start/stop, seed, backup, tenant offboarding, what the operator can and cannot see) see the **[Operator Runbook](./operator-runbook.md)**; the stack is [`deploy/compose/managed.yml`](../deploy/compose/managed.yml).

## Windows 11 (ADR-0019, ADR-0027, ADR-0028)
- **Native:** a Task Scheduler task (At-Startup, `LocalService`) plus a Start-menu shortcut, shipping its own pinned Node runtime and running on embedded PGlite — no Docker and no Postgres. Proven on real Windows 11 (`docs/windows-appliance-runbook.md`); what remains is the MSI and code signing.
- **Also works:** the self-host container under Docker Desktop + WSL2 (web UI in a browser).
- **Tauri tray app:** deferred — ADR-0027 revisits it only when "must look native" becomes a stated requirement.
- **The whole sync path is binary-free**, not just the JMAP one. Every domain runs on pure JS (`imapflow` for IMAP, `jmap-jam` for JMAP, and this repository's own DAV client over `fetch`); the imapsync/vdirsyncer/rclone wrappers ADR-0019 kept as an option were never wired in and have been deleted. No Perl, no Python, no external binaries.

## Dev / e2e stack
`deploy/compose/dev.yml` — Postgres (ledger) + Nextcloud (secondary DAV/files target). **Stalwart** (the reference target: JMAP **and** IMAP/SMTP/CalDAV/CardDAV/WebDAV) is deliberately not a service in it — its two-phase startup cannot be one compose service — and joins the same network via `deploy/selfhost/setup-stalwart.sh` (see the file's header and `docs/stalwart-integration-fix.md`). Light by design — no job worker here; the managed stack, `deploy/compose/managed.yml`, runs **every managed job — including the sync-starting `managed-sync-tick` — on pg-boss in its `worker` service** (ADR-0054, workplan 0167; `docs/managed-bring-up.md` is the bring-up, `docs/operator-runbook.md` the day-2 operations).

## Release controls (see §22.1)
- SemVer; one release train; `CHANGELOG.md` + upgrade guide per release.
- **Migrations on startup behind a lock** (hand-written SQL applied by `runMigrations`, ADR-0045; Atlas lint in CI); the app refuses to start if the schema is newer than it understands.
- **Multi-arch images (amd64+arm64), signed (cosign keyless, by digest)**, SBOM in **CycloneDX** (per-commit CI artifact; attached to each release — first: `v0.1.0-rc.1`, 2026-08-04), and from `0.2.0-alpha.20` each image's own **SPDX** SBOM, with its OS packages, as an attestation in its index and a copy per platform on the release ([release.md](release.md) §3); consumers pin by digest. Verify a pull with `cosign verify --certificate-identity-regexp '^https://github\.com/Robbes/(open-migrate|ownpace|Ownpace)/' --certificate-oidc-issuer https://token.actions.githubusercontent.com ghcr.io/robbes/ownpace-selfhost:edge`.
- **A deploy replaces the web app's files, and a tab may be open across it** (workplan 0145). Each file is named by its contents: a browser keeps it for a year, a name that is gone is a 404, and the page itself is asked again every time ([`apps/web/nginx.conf.template`](../apps/web/nginx.conf.template); the appliance's `static-ui.ts` does the same). The app says in the page that Ownpace was updated and offers a reload, and reloads by itself, once in a tab, only where nothing can be lost (`apps/web/src/components/FaultBoundary.tsx`). nginx compresses these files, and never an answer of the API.
- **The API image carries production dependencies only** (`pnpm install --prod` in [`apps/api/Dockerfile`](../apps/api/Dockerfile)). Node runs `apps/api/src/index.ts` by erasing its types, so no compiler, bundler or test runner is in the image, and a package that a runtime file loads must be in its own package's `dependencies`, which `scripts/an-image-that-shipped-what-it-never-runs.unit.test.ts` holds. The operator scripts (`deploy/compose/operator.sh`) and the demo seed (`deploy/compose/seed-managed.sh`) run on the host, from the checkout, not in the container.
- **Release channels** (the real ones — see deploy/selfhost/README.md): `edge` per merge, `sha-<commit>`, `X.Y.Z` per tag, `latest` only once a non-prerelease exists; self-host updates via image tags; back up the ledger before upgrading; never run two app versions against one database. The release procedure is docs/release.md.
- Managed: roll-forward preferred over schema rollback (the app refuses a schema newer than it knows). Not built today: staged/canary rollout (the stack is one compose host). The DB backup before migrate is built for `ownpace-live`, the stack testers use: [`deploy-live.sh`](../deploy/compose/deploy-live.sh) copies its databases right before each update and does not move it without that copy (the [runbook](./operator-runbook.md#the-copy-before-an-update-ownpace-live)). On any other stack a backup is a manual step ([`managed-bring-up.md`](./managed-bring-up.md), *What this does not cover*).

## Connection pooling (managed)

**PgBouncer, transaction mode, in front of Postgres** (workplan 0082 T4). The
app and the worker connect through it; **migrations always connect direct**, via
`DIRECT_DATABASE_URL`.

The worker is the reason it exists: every managed sync pass opens unbounded
`pg.Pool`s (node-postgres default `max` 10; the job's own plus one per domain
while it runs), so the server-connection ceiling was concurrent-passes × up to
20 against a managed Postgres whose connection limit is far
below what its CPU allowance suggests. Pooling removes that as a *class* of
problem rather than as an incident.

Transaction mode is safe here because of a property the code already had, not
one added for it: `withTenant` opens a transaction, sets the role with
`SET LOCAL` and the tenant with `set_config(…, true)`, and commits — both
transaction-scoped, so nothing survives the COMMIT that hands the server
connection to the next borrower. That matters more than it sounds:
`app.current_tenant` **is** the RLS boundary, and a session-scoped version of it
under transaction pooling would be a cross-tenant read. Nothing on the Postgres
path uses LISTEN/NOTIFY, temp tables, session-level `SET`, or named prepared
statements.

Migrations are the one exception and the reason `DIRECT_DATABASE_URL` exists.
`migrate.ts` holds `pg_advisory_lock` — session-scoped — across every
migration's own transaction. Through a transaction pooler the lock would be
taken on one server connection and the migrations applied on others, so two
replicas booting at once would stop excluding each other. Nothing errors when
that happens: both read an empty `schema_migrations` and both start applying
`0001`.

**Bring-up:**

1. `deploy/compose/ensure-env-secrets.sh` — generates `PGBOUNCER_AUTH_PASSWORD`
   and writes `pgbouncer/userlist.txt` (gitignored), or the file
   `PGBOUNCER_USERLIST` names when the `.env` sets it, as the OTA stack's does
   ([managed-bring-up.md](managed-bring-up.md#pgbouncers-userlist-lives-in-the-persisted-directory)).
2. `psql "$DIRECT_DATABASE_URL" -v pw="'<that password>'" -f deploy/compose/pgbouncer/setup-auth.sql`
   — creates the powerless lookup role and its `SECURITY DEFINER` function, so
   PgBouncer can authenticate every other role via `auth_query` instead of
   keeping a second copy of each password.
3. `docker compose -f managed.yml up -d`.

**Verify:** `psql -h <host> -p 6432 -U pgbouncer_auth -d pgbouncer -c 'SHOW POOLS'`
should list pools with `pool_mode` `transaction`, and the API's boot log says
`a connection pooler is in front of Postgres; migrations bypass it`.

**Rollback:** set `DB_HOST=postgres` and `DB_PORT=5432` in `.env`, then
`compose up -d`. Every service reads those two variables.

## EU/CH provider options
Scaleway, OVHcloud (incl. SecNumCloud), Exoscale, StackIT, IONOS, Open Telekom Cloud, UpCloud, Elastx, Leafcloud; Aiven for managed data; Hetzner for cheap IaaS.
