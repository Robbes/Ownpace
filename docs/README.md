# Documentation

All project documentation lives here.

- **`architecture/solution-architecture.md`** — the source of truth. Read this first.
- **`feature-matrix.md`** — what migrates per object type, per source and target, mirrored from the
  code; when it and the code disagree, the code is right.
- **`LESSONS.md`** — GENERATED (`node scripts/lessons.mjs --write`). Every cross-cutting guard in
  `scripts/`, indexed **by the file it constrains**, with the one sentence its header opens with.
  Grep it for a path before editing that path: the guards record defects that actually happened.
- **`adr/`** — Architecture Decision Records. `0000-template.md` is the template; decisions are
  numbered and append-only (supersede, don't delete).
- **`workplans/`** — numbered build slices (one vertical slice per plan). Each workplan carries a
  **Status block** at the top that agents must keep current at session end; it is the single place
  to see what is done, in flight, or open for that slice. The index table in
  [`workplans/README.md`](./workplans/README.md) is generated from each plan's first line,
  one-line summary and Status block (`node scripts/workplan-index.mjs --write`).
- **`design/`** — design proposals and per-task ground-truth reports that back the workplans
  (e.g. `domain-sync.md`, `migration-status.md`, the `0011-t*` analyses). These are working
  documents; once a task lands, its outcome is captured in the workplan Status block and the
  design note is kept for the reasoning trail.
- **`stalwart-integration-fix.md`** — the authoritative operational reference for the Stalwart
  Testcontainers setup, at the pinned v1.2.2, its Alpine build (two-phase startup, provisioning, TLS-only listeners,
  hard-won rules).
  Read it before touching anything Stalwart-related; do not re-litigate its settled findings.
- **`testing.md`** — canonical testing doc (pyramid, how to run, CI mapping).
- **`deployment.md`** — canonical deployment doc (editions, dev/e2e stack, release controls).
- **`performance.md`** — performance levers and guardrails (do not optimize speculatively).

Operational how-tos already live at the docs root: the runbooks (`operator-runbook.md`,
`cutover-runbook.md`, `selfhost-quickstart.md`, `managed-bring-up.md` (standing the
managed edition up on a new machine — the executable half is
`deploy/compose/bootstrap-managed.sh`), `windows-appliance-runbook.md`,
`release.md`, `test-tenant.md`, `TROUBLESHOOTING.md`, `breach-procedure.md` (what the
operator does when a tester's personal data may have leaked)), connector guides
(`dav-sync.md` — CalDAV, CardDAV and WebDAV in one), `o365-setup.md`,
`o365-application-access.md` (the admin-consent + Application Access Policy steps
that let the source read a mailbox other than the signed-in user's) and
`shared-mailboxes.md` (SAD §14.1 Pattern S: how a shared mailbox becomes an
ordinary mapping, and why a distribution list cannot be one),
`grant-links.md` (how the person being migrated connects their own account —
issuing, sending, revoking, and what to say when somebody's link does not
work; **not** the same thing as an invitation, and that difference is stated
there), `dns-management.md`,
`rls-guide.md`, `rollback-mechanisms.md`, `target-providers.md`,
`desec-provider-assessment.md`, `i18n-prose-boundary.md` (what the bilingual
UI may and may not translate, per prose class — read it before adding
user-facing strings), the cutover comms templates
(`cutover-communication-templates.md`), and the one-off audit note
`test-fixture-uuid-collision-audit.md` (its remediation shipped as the
`fixture-uuid-check` CI job).

**Connecting each source** — one setup guide per provider: `microsoft-setup.md`,
`google-workspace-setup.md` (with `google-oauth-verification.md` for the operator's own Google
client), `apple-setup.md`, `dropbox-setup.md`, `box-setup.md` and `archive-setup.md` (export
archives such as Google Takeout); `non-eu-platform-gaps.md` lists the large platforms not yet
covered. **Live runs:** `owner-test-runbook.md`, `first-live-run.md`, `soverin-supervised-run.md`,
`apple-supervised-run.md`. **Operating:** `status-page.md`, `incident-runbook.md` (what to do when
an alert arrives or a tester says something is wrong), `security-fix-fast-path.md` (a security fix that
must reach live today: every wait the owner can waive, and the order), `cryptography.md` (what is
encrypted, with what, and what a quantum computer changes), `ending-the-alpha.md` (what emptying
`OWNPACE_STAGE` on live switches, what must be true first, and how to tell it reached every
process), `billing-rehearsal-on-ota.md` (the whole billing chain walked once on the OTA stack,
before live invoices anybody) and `selfhost-ending-the-service.md`.

A dedicated `guides/` / `runbooks/` split can come later if
the root grows unwieldy; don't add empty placeholder directories.

Historical notes are banner-marked in place rather than deleted: e.g.
`unified-sync.md` (⚠️ superseded by `design/domain-sync.md`), `dav-integration-status.md`
(📄 resolved in 0007), `caldav-sync.md` / `carddav-sync.md` / `webdav-sync.md`
(⚠️ merged into `dav-sync.md`), and `imapsync-bulk-sync.md`
(⚠️ withdrawn — the wrapper it documents is deleted).

## Root Markdown allowlist
To keep the repo root clean, only these `.md` files are allowed there:
`README.md`, `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, `CODE_OF_CONDUCT.md`, `TRADEMARK.md`.
Everything else is documentation and belongs in `docs/`.
