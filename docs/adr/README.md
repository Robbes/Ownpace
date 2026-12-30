# Architecture Decision Records

Every decision this project has committed to, with its **current** status — which is
not always the status the ADR's own heading suggests. Several were amended or
retracted after they were accepted, and an ADR is append-only (hard rule 7:
supersede, don't delete), so the heading is a historical artefact and this table is
the register.

**This is the only register — for STATUS.** `docs/architecture/solution-architecture.md`
§24 used to restate the whole list in prose and drifted from it — on 2026-08-13 it still
described ADR-0027 as a Windows Service eight days after it became a scheduled task,
and named two retracted ADRs as live. It now links here instead. If you find yourself
writing a second list of ADRs somewhere, that is the mistake this file exists to stop.

**For the RULES, load [`OPERATIVE.md`](./OPERATIVE.md)** — generated from every ADR's own
`## Operative rules` section (`node scripts/adr-operative.mjs --write`, drift-guarded by
a unit test, so it is build output rather than a second source; ADR-0038). Rows here are
deliberately one sentence: the substance the long rows used to carry lives in the
operative sections now, where the drift guard can see it.

**An ADR reads as it stands** (ADR-0051): a consolidated one is rewritten under the same number
and file as the decision holds today, with a dated amendment log; others had only their operative
rules cut to the budget. Either way the text as it read before is kept word for word in
[`history/`](./history/) — the record, frozen, never assembled into `OPERATIVE.md` and not for
routine reading.

New decision? Copy [`0000-template.md`](./0000-template.md) to the next free number.
Read [`CONTRIBUTING.md`](../../CONTRIBUTING.md#architecture-decision-records-adrs)
first.

## The register

| ADR | Decision | Status |
|---|---|---|
| [0001](./0001-license-apache-2.0.md) | License is Apache-2.0 | Accepted; reaffirmed 2026-12-25 |
| [0002](./0002-language-typescript.md) | Implementation language is TypeScript | Accepted |
| [0003](./0003-two-editions-one-core.md) | Two editions from one core (self-host + managed) | Accepted |
| [0004](./0004-orchestration-triggerdev-and-inprocess.md) | Orchestration via Trigger.dev (managed) + in-process scheduler (self-host) | Accepted — managed half superseded by 0054 (accepted 2026-11-22, in force since workplan 0167 T7; Trigger.dev removed from managed in alpha.18, 0167 T9); the in-process scheduler for self-host stands |
| [0005](./0005-idempotency-ledger-nondestructive.md) | Idempotency via a ledger; non-destructive by default | Accepted |
| [0006](./0006-o365-access-model.md) | O365 access model | Accepted — amended three times; the central multi-tenant app retired as the only model 2026-08-09, a managed deployment's own registration recorded 2026-12-25 |
| [0007](./0007-reuse-engines-graph-extractor.md) | Reuse proven engines + a Graph rich extractor; no commercial SharePoint tools | Accepted 2026-06-20 — both halves since moved; only "no commercial SharePoint tools" survives |
| [0008](./0008-pluggable-target-provisioner.md) | Pluggable TargetProvisioner (manual + API) | **Retracted 2026-08-02** (never built) |
| [0009](./0009-repo-strategy-public-monorepo.md) | Public Apache-2.0 monorepo; ops/secrets private | Accepted — amended by 0039: no-open-core reaffirmed and CLOSED; the "private ops/IaC" clause corrected |
| [0010](./0010-persistence-postgres-sqlite.md) | Persistence — Postgres+RLS (managed) / SQLite or small Postgres (self-host) | Accepted — superseded in part by 0023/0028; Postgres+RLS for managed survives |
| [0011](./0011-targets-managed-eu-no-selfhosted-mail.md) | Targets default to managed EU/CH; self-hosted targets are user-operated | Accepted |
| [0012](./0012-graph-over-ews-davmail.md) | Prefer Microsoft Graph; avoid EWS/DavMail | Accepted |
| [0013](./0013-i18n-english-dev-bilingual-ui.md) | English for development; bilingual (EN+NL) end-user UI | Accepted — bilingual UI built 2026-08-02 |
| [0014](./0014-cost-recovery-billing.md) | Managed billing | Accepted; amended 2026-08-20 (two axes), 2026-09-24 (Tiny is free), 2026-10-03 (steps up consented), 2026-11-30 (four plans), 2026-12-06 (people), 2026-12-29 (1,024 MB a GB; picks rest); **consolidated 2026-10-03**. Price list of 2026-09-29 **in force 2026-10-03**: Free, no setup fees, a year = six months (never refunded or renewed) |
| [0015](./0015-backup-scope.md) | Backup scope — stack DR vs end-user data vs optional extra backup | Accepted — extra-backup bullet retracted 2026-08-02 |
| [0016](./0016-ledger-schema-v1.md) | Ledger schema v1 | Accepted — access-layer clause superseded by 0023; managed tables moved by 0036 |
| [0017](./0017-migration-tooling.md) | Migration tooling — Drizzle Kit (+ Atlas lint), not Liquibase | Accepted — authoring/applying half superseded by 0045 (2026-09-09); Atlas lint (built 2026-08-02) and the Liquibase/Flyway rejection stand; two chains since 0036 |
| [0018](./0018-jmap-primary-target.md) | JMAP is the primary target protocol; IMAP/DAV is the parallel second family | Accepted — per-domain sequencing settled 2026-08-05/06; calendars stay CalDAV |
| [0019](./0019-packaging-runtime-targets.md) | Packaging & runtime targets — container-first, optional Tauri tray, prefer JS-native engines for portability | Accepted — Tauri deferred by 0027; no shell-out engines since 2026-07-30 |
| [0020](./0020-ledger-rebuildable-cache-recovery.md) | The ledger is a rebuildable cache — recovery via target reindex (natural-key adoption) | Accepted; amended 2026-09-27 (the reindex is run by hand) and 2026-10-03 (mail without a Message-ID is keyed by a hash of the message normalised, with a lookup by its old key) |
| [0021](./0021-knowledge-enrichment-okf-addin.md) | Optional knowledge-enrichment add-in (OKF) — a parallel, opt-in `KnowledgeSink` | **Retracted 2026-08-05** (never built) |
| [0022](./0022-imap-dependency-security-strategy.md) | IMAP Dependency Security Strategy | Accepted — the vulnerable chain removed 2026-08-06; the override stays; records the Stalwart pin's moves since 2026-10-25 (v0.16.27; v1.1.1 on 2026-11-20; v1.2.0's Alpine build on 2026-11-23; v1.2.2's on 2026-11-30) |
| [0023](./0023-persistence-postgres-only.md) | Persistence — Postgres-only across both editions | Accepted — amended by 0028 (PGlite appliance engine) |
| [0024](./0024-explicit-owner-deletion-apply.md) | `apply` — an explicit, gated exception to non-destructiveness | Accepted |
| [0025](./0025-proton-drive-target-deferred.md) | Proton Drive as a files target — deferred on authentication, not on effort | Accepted (deferred) — extended 2026-08-02 to the whole Proton destination |
| [0026](./0026-one-operating-ui-one-contract.md) | One operating UI, one contract, both editions | Accepted |
| [0027](./0027-windows-packaging-shell.md) | The Windows appliance ships as a service with a shortcut, not a native shell | Accepted — amended thrice: a **scheduled task**, not a Service, with bundled Node, premises measured 2026-08-09; **consolidated 2026-10-03**; its Node follows the self-host image since 2026-10-21 |
| [0028](./0028-pglite-appliance-persistence.md) | PGlite as the appliance's embedded persistence (amends ADR-0023) | Accepted |
| [0029](./0029-public-site-is-server-rendered-and-legible.md) | The public site is server-rendered, and legible to assistants | Accepted; amended 2026-12-06 (sitemap and JSON-LD) |
| [0030](./0030-relocation-is-positive-evidence.md) | A correlated relocation is positive evidence, and may be applied | Accepted 2026-08-15 — gates hardened the same day; pairing by Drive id (2026-09-23) and Dropbox id (2026-09-28); **consolidated 2026-10-03** |
| [0031](./0031-auto-apply-relocations.md) | Auto-applying relocations — what unattended would require | Accepted 2026-08-16 — built the same day |
| [0032](./0032-sharing-queue-target-native-invites.md) | The sharing queue — re-sharing on the target as an owner decision, invites through the target's own messaging | Accepted 2026-08-16 — first slice built |
| [0033](./0033-domain-wide-delegation.md) | Whole-tenant Google migration — domain-wide delegation, opt-in and stated | Accepted 2026-08-17 — first slice built |
| [0034](./0034-appliance-configuration-surface.md) | Personal / Organisation / Managed — naming the deployments, and giving each the configuration door it needs | Accepted 2026-09-20 (owner: "yes on all 3"); open questions resolved 2026-08-19; **consolidated 2026-10-03** |
| [0035](./0035-who-signs-in-and-who-gets-a-link.md) | Who signs in, and who just gets a link | Accepted 2026-09-20; **amended**: one link per person (2026-09-29, 0153 T5 (b)); *start when granted* (2026-10-03); error text and item names follow whose data it is (2026-10-03); Microsoft grant links (2026-11-24, 0171 T3); one link for the journey (2026-12-29, 0176 T4); **consolidated 2026-10-03** |
| [0036](./0036-the-managed-edition-is-its-own-package-and-its-own-chain.md) | The managed edition is its own package and its own migration chain | Accepted 2026-08-19 — its parked two-repo options closed by 0039; the enforced boundary stands |
| [0037](./0037-keys-credentials-and-transport-floors.md) | One credential store, two key providers, and TLS floors | Accepted 2026-08-19; amended by 0052 (a rotating refresh token is written back through it) |
| [0038](./0038-operative-rules-and-the-growing-record.md) | Operative rules — keeping a growing decision record loadable | Accepted 2026-08-19 (this convention); amended by 0051 |
| [0039](./0039-no-open-core-and-what-ops-privacy-means.md) | No open-core — closed with a trigger; and what "private ops" means | Accepted 2026-08-19 (resolves the 0009 vs 0036 conflict) |
| [0040](./0040-the-service-is-ownpace.md) | The service is Ownpace; the project keeps its own name | Accepted 2026-08-20 — repository renamed and the mark asserted in NOTICE; amended 2026-10-03: the mark is Archico B.V.'s, the copyright stays The Ownpace authors', an EU application follows, and the backup has no brand of its own |
| [0041](./0041-who-owns-the-oauth-client.md) | Who owns the OAuth client — managed brings its own, the appliance never does | Accepted 2026-08-26; **consolidated 2026-10-03**; option B (the deployment's `.env`) confirmed 2026-10-03; amended by 0052 (Cirrux's client: public, one per deployment) |
| [0042](./0042-who-holds-the-passwords.md) | Who holds the passwords — an issuer we can replace | Accepted 2026-08-22 on the owner's condition (confirming replaceability found the key-set URL guessed); **consolidated 2026-10-03**; amended seven times (latest 2026-10-05: on managed, the app's policy names the issuer, so it has no path and its token endpoint is on its own origin) |
| [0043](./0043-a-migration-is-silent-by-default.md) | A migration is silent by default — outward mail is a human-pressed action | Accepted 2026-08-25 |
| [0044](./0044-the-books-are-not-ours.md) | The books are not ours — an external bookkeeping system is the record for invoices | Accepted 2026-08-28; pending: on erasure the mirror is purged and the Moneybird invoice numbers kept (decided 2026-08-29, confirmed 2026-10-03; not built) |
| [0045](./0045-migrations-are-hand-written-sql.md) | Migrations are hand-written SQL, applied by our own runner | Accepted 2026-09-09 — supersedes 0017's authoring-and-applying half, which credited a tool this repository has never used for it |
| [0046](./0046-a-rendering-is-compared-by-its-parts.md) | A rendering is compared by its parts, not by its bytes | Accepted 2026-09-16; **built (0042 T7), not yet reaching the ledger** (0042 T8 (e)); amended 2026-09-23: no combination is refused for what it measured; **consolidated 2026-10-03**; amended 2026-12-28: the screens start on an editable format |
| [0047](./0047-a-rollback-is-a-setback.md) | A rollback is a setback — one implementation, both callers, and the mapping resumes | Accepted 2026-08-23 (the owner's definition); built 2026-09-19 — `performRollback` in core, the CLI and the job over it, gated against a real ledger |
| [0048](./0048-the-mapping-hears-the-cutover.md) | The mapping hears the cutover — `execute` and `complete` write the lifecycle they change | Accepted 2026-09-19; built 2026-09-20; amended through 2026-09-27 (the grace period copies; a cutover per data type); **consolidated 2026-10-03**; amended 2026-10-05 (a pass that straddles `execute`; after cutover nothing is overwritten) |
| [0049](./0049-a-door-that-asked-nobody.md) | A door that asked nobody — the mapping update route consults the lifecycle | Accepted 2026-09-20 — `updateTransition` in shared; `PUT /api/migrations/:id` answers 409 `lifecycle_refused` before any write; the cutover and create doors ask too; amended through 2026-09-26 (the Finish page presses per data type) |
| [0050](./0050-a-move-is-a-persons-migrations.md) | A move is a person's migrations | **Accepted 2026-09-28**, by the owner, as proposed; **amended 2026-09-28** (the name in code is *person*) and **2026-11-19** (a person may be the member's own account). Built: the tables and API (0153 T2, #1332), the pages (T3, #1341; T5, #1353), the member's own person (T4) |
| [0051](./0051-an-adr-reads-as-it-stands.md) | An ADR reads as it stands — a budget for the operative layer, and consolidation in place | Accepted 2026-10-03; amends 0038 |
| [0052](./0052-a-rotating-refresh-token-is-written-back.md) | A rotating refresh token is written back, one refresh at a time | **Accepted 2026-11-19** by the owner, for Cirrux Drive in alpha.12 (0160 T5); amends 0037 and 0041; built, not yet run against a live Cirrux client (0160 T2b) |
| [0053](./0053-a-test-organisation-copies-only-what-is-marked.md) | A test organisation copies only what is marked | **Accepted 2026-11-20** by the owner, as workplan 0162 §2 proposed it; built in 0162 (T2 the marker at the source, T3 never finished or switched over, T1 the organisation and its marker); not yet run on live (0162 T4) |
| [0054](./0054-the-managed-editions-jobs-run-on-pg-boss.md) | The managed edition's jobs run on pg-boss, on our own Postgres | **Accepted 2026-11-22** by the owner (workplan 0167 T4), in place of self-hosted Trigger.dev; supersedes 0004's managed half. In force since 0167 T7 turned the switch on (`pg-boss` by `managed.yml`'s default); Trigger.dev removed in alpha.18 (0167 T9) |
| [0055](./0055-a-new-address-is-a-declared-change.md) | A new address is a declared change, applied to cards and calendars, never to mail | **Accepted 2026-11-22** by the owner, as workplan 0168 proposed it; built in 0168 (T1–T9), merged as #2067 on 2026-11-23 at about 06:31 UTC (`04e455d9`), first released in alpha.17 and amended for alpha.18 (the CHANGELOG's two sections) |
| [0056](./0056-who-writes-to-a-mailbox.md) | Who writes to a mailbox is read from header lines, after a yes, and nothing is sent | **Accepted 2026-12-26** by the owner (workplan 0188); behind a switch that is off by default. Two amendments of 2026-12-26 wait for the owner (no wait for the first copy; a list from an account). |

## Reading the statuses

- **Accepted** — in force. The tree should match it; if it does not, one of the two is a bug.
- **Retracted** — decided, then un-decided before or instead of being built. `0008` and `0021`
  are both retracted-never-built, and both keep their reasoning below the retraction note
  because the analysis stays useful if anyone revisits.
- **Amended / partially superseded** — the decision holds but a named part of it moved. `0010`
  → `0023` (SQLite dropped), `0023` → `0028` (PGlite for the appliance), `0019` → `0027`
  (Windows packaging), `0006` (the one-multi-tenant-app half retired 2026-08-09), `0015` and
  `0016` (one clause each). **`0027` was amended three times** and its title still says
  "service": it is a scheduled task, which its consolidated text (2026-10-03) says first.
- **`0007` is the trap.** Its heading still reads "Reuse proven engines + a Graph rich
  extractor" and both halves have moved: the rich extractor is retracted, and there are no
  shell-out engines left at all (`0019`'s update). Read its status line before its Decision.

**`0022` uses the older bare-bold template** — its status is a `**Status:**` line rather than a
list bullet, and its row above is maintained from that line. The decision itself (a pnpm override for the `semver` chain rather than migrating off
`imap-simple`) has since been overtaken: [workplan 0032](../workplans/0032-imapflow-migration.md)
did the migration, and the vulnerable chain is absent from the lockfile rather than overridden.
The `semver` override remains in `pnpm-workspace.yaml`. Since 2026-10-25 ADR-0022 also records
the owner's decisions on the Stalwart test fixture's pin, which AGENTS.md has long sent here.
