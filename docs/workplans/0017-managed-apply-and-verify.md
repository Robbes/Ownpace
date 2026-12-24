# Workplan 0017 — `apply` and `verify` in the managed edition

> **In one line:** Managed verify and apply-deletion as start-and-poll: the verify pair shared with self-host, `run-verification` and `run-apply-deletion` Trigger.dev jobs, the `verification_run` table, `allow_apply_deletions`, apply receipts and a polling Verify screen.

## Status — 2026-12-24 (update this block at the end of every session)

**2026-12-24: a removal that happened is no longer said to have failed (T4).** The job removes the
copy, writes that on the item, and lands the receipt, in that order (ADR-0024). When our own database
failed right after the first, the receipt said *failed* while the copy was gone. The job's next try
then met a mail server that could only say that the message was not in its folder, and the receipt
said that nothing had been changed; over JMAP it met an error. Now:

- **The record is tried again** for some ten seconds in core, for both editions
  (`apply-deletion.ts`, `writeItDown`), and the removal is not sent twice for it.
- **The receipt keeps that the removal is sent,** right before it is (`removal_sent` in its `code`,
  which is served of no receipt that is under way or failed). When our database does not take that,
  nothing is removed. A next try, or the next press, that finds it takes a copy which is gone as
  removed by our own hand, and writes it down. No migration was needed.
- **Until then the receipt stays under way.** On the queue's last try it is refused with the new code
  `removed_record_pending`, which says that the copy is gone and that the next press only writes that
  down, in English and Dutch. *Delete all of these here too* and the unattended moves stop at it.
- **The appliance** answers the same as a 500, and keeps it in its process for the next press.
- **Proved** on a real PostgreSQL that takes no write from the moment the copy is gone, with the job
  (`a-removal-our-own-database-did-not-write-down.integration.test.ts`) and over the appliance's own
  HTTP (`a-removal-the-appliance-did-not-write-down.integration.test.ts`); in core by
  `a-removal-that-was-not-written-down`; and each rule broken once.

**2026-12-18, index pass (0147 T3):** *Follow-ups this plan now owns*, below, still reads as if two
of them were open: retiring the appliance's synchronous `GET /verify`, and deploying the Trigger.dev
tasks. Both are closed. The route went with 0019 T6 (*"There is deliberately no synchronous `GET
/verify` any more (0019 T6)"*, `apps/selfhost/src/index.ts`:2165). The tasks were deployed by
workplan 0018, closed on 2026-08-01. Since alpha.18 there is no task plane to deploy to: the two
jobs run on pg-boss in the `worker` service (`apps/worker/src/jobs/run-verification.ts` and
`run-apply-deletion.ts`; 0167 T9, #2083). The section is left as written.

| Task | Status | Evidence |
|---|---|---|
| T0 Decide the shape (sync, poll, or stream) | ✅ **Decided: start + poll, one contract, both editions** | Below. The alternatives and why they lose are recorded rather than re-litigated. |
| T1 Contract: `VerificationRunReport` + `VerifyStartResponse` in `@openmig/shared` | ✅ **Done** (verify half) | `operating-contract.ts`: the four-state run report and the idempotent-start response. `ApplyReceipt` waits for T4, where its real shape will be dictated by the job. |
| T2 Self-host serves the new pair (keeping today's behaviour working) | ✅ **Done** | `POST /verify/start` (202 new run / 200 joined — the `activated: false` shape) + `GET /verify/report`; one run at a time, report swapped whole so a poller never sees a hybrid; `failed` carries the reason (hard rule 9). Synchronous `GET /verify` kept for one release — the e2e verification gate still uses it. 7 lifecycle tests against a real appliance on PGlite, with a silent-TCP-server target so "a second start joins the run" is deterministic rather than raced. |
| T3 `run-verification` Trigger.dev job + managed routes | ✅ **Done** | `apps/worker/src/jobs/run-verification.ts` runs the SAME gate as the cutover job (per-domain reindexers, ledger reader, read-only) and lands the outcome on the `verification_run` row — done with the wire-shaped report as jsonb, failed with the reason, never left 'running' forever (an enqueue failure lands the row failed from the route, so a poller never waits on a job that was never queued). Routes: `POST /:mappingId/verify/start` (202 / 200-joined, the short-circuit answers before any enqueue) + `GET /:mappingId/verify/report`, same wire shapes as the appliance. 5 registration tests (verify now asserted PRESENT as the pair and absent as a sync endpoint), 7 integration tests over every row shape incl. latest-wins and tenant scoping. Live enqueue follows the discovery suite's precedent — needs a Trigger.dev backend CI does not run. |
| T4 `run-apply-deletion` job + managed routes | ✅ **Done — its own change, as ordered** | The route answers every LEDGER-side gate synchronously via `evaluateApplyDeletion` — the same 403/404 + code + reason the appliance sends — and only a permitted removal gets a receipt and a job. The evaluator deliberately duplicates the destructive path's gates rather than reordering them, and `apply-deletion-evaluate.unit.test.ts` is the drift-lock: both functions run against the same ledger for every ledger-side case, same code required, target-spy asserted untouched on every refusal (9 tests). `0004_managed_apply.sql` gives the flag a home (`mailbox_mapping.allow_apply_deletions`, DEFAULT FALSE — the safety property, tested end to end: a confirmed item is still 403 while the column is unset) and the receipt a table (self-lying rows refused by CHECK). The job re-runs ALL gates freshly and lands applied/refused/failed on the receipt — never left queued, incl. the enqueue-death branch, which the integration suite reaches by fault-injecting the ONE seam (a Trigger.dev client whose enqueue throws) and asserting real route code: 502, receipt landed `failed` with the reason, mapper serving it. 9 integration tests; the live (successful) enqueue stays untested per the discovery/verify precedent. Self-review caught the first push's suite failing in CI — the seeds invented `item_type`/`target_id` columns, so all 8 tests skipped; seeds now match the real schema (`domain` doubles as the type, the handle lives in `target_ref` jsonb) and are validated against the migrated schema on PGlite before push. Racing double-POSTs can still double-enqueue (the joined short-circuit is read-then-insert): accepted — both jobs re-run every gate and gate 7's conditional UPDATE lets exactly one record, the same convergence the appliance relies on for concurrent requests. |
| T5 The Verify screen starts and polls instead of blocking | ✅ **Done** | `Verify.tsx` POSTs `/verify/start` and polls `/verify/report` every 3 s; the 15-minute single-request GET is gone from the client. The loop stops on every terminal state (mutation-verified), `failed` renders as not-a-result with the reason, a mid-run appliance restart (`never-run` while polling) is said out loud instead of spun against forever, and a missed poll keeps polling — the run's state is authoritative, not the network. 5 jsdom tests. |
| T6 `verification.status` cannot hold two of the five statuses | ✅ **Done — and the run table with it** | `0003_verification_fits_the_contract.sql`: the CHECK now admits all five statuses (`skipped`, `not_verifiable` were unstorable — exactly the two the UI refuses to soften), and `verification_run` exists for the run-level truth managed must persist (state/started/finished/error/report jsonb), with a CHECK that refuses rows that lie about themselves (running-with-finish, terminal-without). RLS + FORCE + grants match every other table; the `force-rls` catalog audit covers it by name (mutation-verified — dropping FORCE fails naming `verification_run`). 6 schema tests. |

## Post-merge validation — closure (2026-08-01)

The "designed 502" caveat below is CLOSED: with 0018's execution plane
deployed (arm64 image, deploy 20260801.4), the live smoke on the machine ran
`POST /verify/start` → 202 → **`done` in 1.7 s** with the real per-domain
report (mail PASS, 3/3 matched, 3/3 checksums clean, 0 missing on target) —
route → queue → supervisor → runner → job → row → poller, end to end. The
apply half's first live run then caught a real job bug (all-domain deps
opening, fixed with `enabled-domains.ts`); its green re-run is tracked as
0018 T5's last step. Everything below stands as the record of the pre-deploy
state.

## Post-merge validation (2026-07-31)

- **e2e, both backends, first real boot through the squashed chain.** `E2E
  (self-hosted)` dispatched twice on merged main (75-message corpus):
  `persistence: postgres` and `persistence: pglite`, 46/46 each (UI smoke 5,
  restart-resume 9, verification 14, apply-deletion 12, finish 6). Both boot
  logs show `[migrate] applying 0001…0004` → `applied 4 migration(s); now at
  0004_managed_apply.sql`, and the restart gate later reports `schema up to
  date`. Migrations 0002–0004 had never run in a real container before this.
- **Live managed smoke (the machine, 2026-07-31).** Fresh stack (volume reset per the
  migrator's own remedy — the old volume was pre-squash), migrations 0001–0004
  on a real managed database, both seeded mappings showing
  `allow_apply_deletions` FALSE by default. `POST /verify/start` over real auth
  and RLS answered 502 and the run landed `failed` **3 ms later** with the
  enqueue reason attached; five polls of `/verify/report` all served that
  terminal state — never `running`, exactly the never-left-running property T3
  promised. The enqueue error itself pins down the deploy follow-up's first
  job: the SDK asks for `TRIGGER_SECRET_KEY`, while `managed.yml` supplies
  `TRIGGER_API_KEY`/`TRIGGER_API_URL` and `trigger-client.ts` reads
  `TRIGGER_DEV_ACCESS_TOKEN`/`TRIGGER_DEV_BASE_URL` — three disagreeing env
  namings that the task-deployment follow-up owns reconciling. The apply half
  of the same smoke: with the flag at its migrated default, a POST answered
  403 `not_enabled` with the operator prose intact and left NO receipt behind
  (refusals are answers, not jobs); after `UPDATE mailbox_mapping SET
  allow_apply_deletions = true`, the same unknown hash became 404 `not_found` —
  gate 1 passing, the domain loop falling through honestly. The permitted →
  enqueue-dies → receipt-lands-failed path was NOT exercised live (the fresh
  demo corpus had no migrated items yet); it stays covered by the
  fault-injection integration test until the trigger deploy lands, after which
  the same curl pair becomes the real loop's smoke. Flag returned to FALSE and
  smoke rows removed afterwards.
- **The managed compose stack could not have booted the new chain from a fresh
  volume**: `managed.yml` still mounted the migration files into
  `docker-entrypoint-initdb.d`, so initdb applied them with no
  `schema_migrations` bookkeeping and the API's boot-time migrator would
  re-apply the non-idempotent squashed baseline and crash. Fixed by removing
  the mount and having `seed-managed.ts` run the migrator itself (the demo run
  order seeds before the API ever boots). A live stack whose volume predates
  the squash still needs the migrator's own documented remedy: drop and
  recreate — the ledger is a rebuildable cache (ADR-0020).

## Follow-ups this plan now owns

- **The managed Verify screen.** ✅ Done — `verifyPathFor(edition, action,
  mappingId)` in `services/edition.ts` (flat pair on the appliance, per-mapping
  on managed, refusing a managed call with no id), the screen reads
  `:mappingId` from the route, and App.tsx mounts `mappings/:mappingId/verify`
  beside the flat `verify` — the same two mount points the queues have. Tests:
  4 on the pure path function, 1 routed jsdom test pinning that the URL's id
  reaches BOTH service calls (start one mapping's scan, poll another's, is the
  bug it exists for). What remains true, unchanged by this: NO per-mapping
  screen (queues included) is linked from any navigation — they are
  URL-reachable only, a pre-existing posture that belongs to a
  managed-navigation piece of work, not to this wiring.
- **Retiring the appliance's synchronous `GET /verify`** — T2 kept it for
  exactly one release. Its precondition is now MET and proven: PR #200 moved
  the e2e verification gate onto the start + poll pair, and the first
  post-merge run (2026-07-31, postgres backend, 46/46 incl. the 14-test gate)
  produced its report through the pair on a real appliance. Nothing in the
  repo calls the synchronous route any more; remove it (and its lifecycle
  tests) in the next release.
- **Deploying the Trigger.dev v4 tasks.** T3/T4 give managed its jobs
  (`run-verification`, `run-apply-deletion`) and the routes enqueue them — but
  the repo still has no `trigger.config.ts` and no `trigger deploy` step
  (recorded since 0011 T7 in `managed-scheduler.ts`'s header), so on a live
  stack every enqueue takes the designed failure branch: the run/receipt lands
  `failed` with "Could not enqueue …" and the caller gets a 502. Syncs have the
  polling `managed-scheduler` as an interim; verify and apply have no interim —
  they are the first operator-visible features whose happy path NEEDS the
  deployment step (a `trigger.config.ts`, a deploy registry the compose stack
  references but does not run, and `trigger deploy` against `trigger-api`).
  Until that lands, the live stack proves the routes, migrations, state
  machines, and the never-left-running/queued property — not the job loop.

## Why this exists

[ADR-0026](../adr/0026-one-operating-ui-one-contract.md) closed the gap between
the two editions' operating surfaces — one React UI, one contract, served by
both — and left exactly two holes, on purpose:

> **`apply` and `verify` are deliberately not in the managed API.** Both touch
> the target … They need a job and an async result shape, which is a deliberate
> piece of work rather than a line in a route file; until then the managed
> edition has no `apply` and no `verify` screen, which is an honest gap rather
> than a broken button.

An honest gap is still a gap, and it is the *last* one. Concretely, today:

- `apps/web/src/pages/Verify.tsx` calls `GET /verify` with a **15-minute HTTP
  timeout**. That works on the appliance, where verification runs in the same
  process. On managed there is no such route, so the screen cannot be shown at
  all.
- `/mappings/{id}/deletions/{hash}/apply` — the one destructive route in the
  product (ADR-0024) — exists only on the appliance. A managed customer who
  confirms a deletion has no way to act on it.

This workplan is what turns "deliberately not there" into "there", and it is
written down so the decision does not get re-taken from scratch every time
somebody notices the missing screen.

## T0 — the shape, decided

**Start + poll. `POST` begins the work, `GET` reports on it, both editions
implement both verbs, and the response says which of the three states it is in.**

```ts
type VerificationReport =
  | { readonly state: 'never-run' }
  | { readonly state: 'running'; readonly startedAt: string }
  | {
      readonly state: 'done';
      readonly startedAt: string;
      readonly finishedAt: string;
      readonly report: ByMapping<VerificationResult>;
    }
  | { readonly state: 'failed'; readonly startedAt: string; readonly error: string };
```

### Why not keep the synchronous `GET /verify`

It is the smallest change and it is wrong on managed for three separate reasons,
any one of which is sufficient:

1. **Connector credentials in the API process.** Managed's API holds none today;
   target I/O lives in the worker behind Trigger.dev (ADR-0004). Verification
   opens every enabled domain's target. Doing it in a request thread moves
   secrets into a process that has deliberately never had them.
2. **A 15-minute request is not a request.** Verification counts and samples
   every domain of a real mailbox. Any load balancer, ingress, or browser in the
   path will cut it, and the failure mode is a blank screen with no way to know
   whether the work is still running.
3. **The two editions would differ in the operation that decides cutover.** §20
   is the gate somebody points at when asked "did everything arrive?". A gate
   that behaves differently per edition is worse than a gate that is absent.

### Why not stream (SSE/WebSocket)

It reads better and buys nothing here. The result is one report at the end, not
a progress feed anybody acts on mid-flight, and it would add a long-lived
connection to an appliance whose whole design story is "no moving parts". Poll
every few seconds; the work takes minutes.

### Why `POST` starts it, and `GET` never does

The Verify screen already encodes this and the reasoning is in its header:
opening the page must not start a target-wide scan. Keeping the verbs honest —
`GET` is safe and idempotent, `POST` is the thing with a cost — is what lets the
screen be a normal page instead of a trapdoor.

### What self-host does with it

Runs it in the background in-process and holds the last report. Self-host has no
job queue, and does not need one: it is single-tenant and the appliance is the
only thing running. **Today's synchronous `GET /verify` stays** for one release,
returning the same body, so the e2e gates and any operator script that curls it
keep working (hard rule 5) — with the new pair alongside. Remove it only once
nothing calls it.

The report survives a restart on managed (it is a row) and does **not** on
self-host (it is a field). That asymmetry is fine and should be stated in the
contract: `never-run` after a restart is truthful, and re-running is cheap
relative to a migration.

## T4 — `apply`, which is not just "verify but destructive"

`applyMappingDeletion` refuses for eight distinct reasons, and **most of them
are decided against the ledger, not the target**: not confirmed, evidence merely
inferred, already applied, the mapping did not opt in
(`allowApplyDeletions`), the item is not ours, the target owner has since
edited it, the mass-deletion breaker is open. Only the removal itself is target
I/O.

That matters for the UX. A refusal is an *answer to the operator's question* and
must come back on the request they made — `403` with the reason, exactly as the
appliance does today. Deferring a refusal into a job result would turn "you may
not do that, here is why" into "check back later", for the one operation where
being told immediately is the point.

So: **the managed route evaluates every ledger-side gate synchronously and only
enqueues once it has decided the removal is permitted.** The job's job is the
target call. The receipt is polled the same way as verification, per item.

Do this after T3, in its own change, with its own review. It is the only route
in the product that destroys data.

## The schema does not fit the contract (T6)

`verification` already exists in `0001_baseline.sql` — per-domain rows with
counts, bytes, sample counts and a status. Two problems:

```sql
CONSTRAINT verification_status_check CHECK ((status = ANY (ARRAY['pass','warn','fail'])))
```

- `DataTypeVerificationStatus` has **five** members. `SKIPPED` (the domain is
  turned off) and `NOT_VERIFIABLE` (the domain is on and the target cannot be
  read) do not fit, and they are the two the Verify screen is most careful
  about — the page explicitly refuses to render `NOT_VERIFIABLE` as a warning,
  because nobody checked.
- There is no room for the run-level state (`running`, `failed`, `startedAt`),
  only per-domain results.

Widening the CHECK is a migration and it touches the managed edition, so it is
its own task rather than a line inside T3. Persisting a `NOT_VERIFIABLE` domain
as `fail` to fit the existing constraint would be the exact softening the UI was
written to avoid — do not do it as a shortcut.

## Hard rules that bite here

- **Rule 5 — self-host must keep working.** No `@trigger.dev` import may reach
  `apps/selfhost` or `packages/*`. `no-managed-leakage.unit.test.ts` enforces
  this; the background runner for T2 belongs in `apps/selfhost`, not in a shared
  package that then imports a scheduler.
- **Rule 9 — never mask errors.** `state: 'failed'` carries the reason. A
  verification that could not run must not read as a verification that found
  nothing wrong.
- **Rule 2 / ADR-0024 — non-destructive by default.** T4 changes nothing about
  what `applyMappingDeletion` permits. It gives the managed edition a way to
  reach the same gates, not a second set of them.
