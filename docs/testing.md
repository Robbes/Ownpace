# Testing

Canonical doc. Summarises the testing approach; full rationale in
`architecture/solution-architecture.md` §22 / §22.1. For everything Stalwart-specific
(two-phase startup, provisioning, TLS-only listeners, known traps) the authoritative reference is
`docs/stalwart-integration-fix.md` — read it before changing the integration setup.

## Where tests live

**Tests colocate with their subject.** `billing-service.unit.test.ts` sits beside
`billing-service.ts`; `Billing.unit.test.tsx` beside `Billing.tsx`. This holds for unit AND
integration tests — `packages/ledger/src/rls.integration.test.ts` is next to the code it exercises.

Two exceptions, both because the subject is not a single file:

- **`test/`** at the repository root holds `e2e/` and `ui/` — the two tiers that belong to no
  package. Nothing else lives there.
- **A `__tests__/` directory is FIXTURES ONLY**, never tests. `apps/api/src/__tests__/` holds
  `seed-membership.ts`, a shared seed helper (see `docs/rls-guide.md`).

## Test pyramid
- **Unit** (vitest): pure logic — reconcile decisions, idempotency keying, special-use/folder
  mapping, Pattern S/D resolution. No I/O.
- **Connector contract tests**: each source/target adapter against a recorded/standard contract.
- **Integration** (Testcontainers for Node): the global setup spins up the full stack
  programmatically — **Postgres**, **Stalwart v1.2.2 (official image, its Alpine build, two-phase
  startup: recovery-mode provisioning, then normal serving)**, and **Nextcloud** (CalDAV/CardDAV/
  WebDAV target). No env vars or pre-running dev stack required; ports are dynamic. Tests exercise
  the ledger, the IMAP/JMAP/imap-dav mail path, and the CalDAV/CardDAV/WebDAV
  **target-write** path (see "Multi-domain target-write coverage" below), all with the
  idempotency + delta property (first pass creates N, second pass creates 0).
- **UI** (vitest + real Chromium): a browser smoke over the **built** web bundle, served from an
  in-process http server with `/api` answered from fixtures. It exists for defects that are
  invisible to every tier above and ship silently — an uncompiled stylesheet, a bundle calling the
  wrong origin, a dead row — each of which has actually reached production here. It runs on
  **every pull request**, not nightly, because it is cheap and those defects are expensive.
  In it axe-core reads the screens people meet first, in Dutch, at a desktop's width and a
  phone's, and the sign-in page and a person's grant link open as an Android phone (Chromium with
  a Pixel's screen, touch and user agent) and as an iPhone (WebKit for Linux with an iPhone's);
  neither is the phone itself (workplan 0145 T8).
  Kept out of `pnpm test` because it needs two things the unit gate must not require: a Chromium
  binary and a production `pnpm build` of the web app.
- **E2E** (on the self-hosted arm64 runner): nightly black-box gates against a
  running self-host appliance (`e2e.yml`, both persistence backends) and the managed stack
  (`e2e-managed.yml`), a nightly soft lane against a target we do not host
  (`e2e-live-target.yml`). The real SMB O365 source is read by hand only, never in CI
  (`test/e2e/o365-scenario.e2e.test.ts`): read-only, least-privilege, a dry run that lists what
  Graph returns and writes to no target; `docs/test-tenant.md` says how. See "CI mapping" below.

## A feature is tested where it runs

The owner, 2026-12-24: *"Make sure you add features into the E2e and/or integration tests."* So a
feature, or the fix of something somebody could meet, is not done with the unit test beside it. The
pull request that makes it also tests it where it could be proved wrong:

| What could prove it wrong | Its test |
|---|---|
| The database: a role's rights, row security, its own clock, a type the driver hands on as text | An integration test beside the code, on PostgreSQL, as `app_user` |
| A server we copy from or to: mail, calendars, tasks, contacts, files | An integration test, on the Stalwart or the Nextcloud the suite starts |
| What somebody sees and presses: two tabs, a phone's width, a page that was left open | `test/ui/`, the built app in a real browser |
| The hosted service as it is deployed: its images, nginx, the jobs' queue, the tick, a link that starts a copy | A section of `deploy/compose/smoke-managed.sh`, which E2E (managed) runs |
| The appliance, and a restart halfway | `test/e2e/selfhost-*.e2e.test.ts`, which E2E (self-hosted) runs |

The unit tests stay what they were: they hold every case and every fault, and fast. The test above
holds that it works outside them, so one case that goes all the way through is enough.

**What the API's start puts together is tested on the start.** The other suites import the API's
`app`, and `index.ts` starts nothing under a test. So a setting it reads at its start, a limit in
front of every route, or what an empty database gets is asked of the process itself, in
`apps/api/src/the-api-as-the-service-starts-it.integration.test.ts`.

**A section of the smoke comes with a guard.** No pull request runs the smoke, so a test in
`scripts/` runs the section as it is written against stand-ins, once as it should be and once per
fault (`scripts/a-setting-only-its-file-was-asked-for.unit.test.ts` is a small one). The pull
request names the E2E run in which the section ran for real.

**What no test can reach is said by name**, in the pull request and in the list of untested seams at
the end of this file. A sign-in at Microsoft, Google or Dropbox needs a person with an account there.

## Running tests locally

### Unit tests (no dependencies)
```bash
pnpm test
```

### Integration tests (requires Docker only)
```bash
pnpm test:integration
```
Testcontainers manages everything: fresh Postgres (the base of the stacks' build,
`deploy/compose/postgres/Dockerfile`, started as its postgres user, uid 70, as the stacks start
it), fresh Stalwart (two-phase: recovery-mode
provisioning of `dev.local` + `source@dev.local` / `target@dev.local` via `stalwart-cli apply`,
then a normal-mode container on the same data volume), schema migration, and teardown including
volume cleanup. In normal mode Stalwart binds IMAPS 993, HTTPS 443, SMTPS 465 and POP3S 995,
unencrypted management/JMAP HTTP on 8080, and plain SMTP on 25 and ManageSieve on 4190; it does
not bind IMAP 143, POP3 110 or submission 587, so there is **no plaintext IMAP**. The tests
publish only 8080, 993 and 465, and the IMAP client connects to 993 with
`rejectUnauthorized: false` for the self-signed test certificate.

Every image comes from Docker Hub, which now and then refuses one. The set-up then asks again,
five times in all with 5, 15, 45 and 135 seconds between them, and says which image and what Docker
answered (`packages/testing/src/patient-pulls.ts`). *No test files found* at the end of a log means
that the set-up failed, not that the tests are gone: the reason stands above it. A Nextcloud that
does not start is a warning on your own machine, and the suites that need it skip. Under CI it ends
the run.

The optional `deploy/compose/dev.yml` stack (Postgres + Nextcloud) remains available for manual
exploration, but the integration suite does not depend on it. Its Postgres is `managed.yml`'s
build, so its first `up` builds `deploy/compose/postgres` (a few seconds: the official image's Alpine
3.24 build with gosu removed, and busybox, busybox-binsh and ssl_client 1.37.0-r35 or later taken
from Alpine's mirror, from Docker Hub and that mirror; libxml2 and OpenSSL's two came that way too
until alpha.34).
`dev.yml` does **not** include Stalwart — its two-phase startup can't be expressed as one
`docker compose` service; bring it up with `deploy/selfhost/setup-stalwart.sh` instead (joins
`dev.yml`'s `ownpace_dev-network`, so it's reachable from anything else on that network too).

### UI smoke (requires Chromium, no Docker)
```bash
pnpm test:ui
```
Builds the web app and drives the real bundle in Chromium. `PLAYWRIGHT_BROWSERS_PATH` must point
at a Chromium install; CI caches one by version. Because it builds first, a cold run is slower
than the whole unit suite — but it is the only tier that sees what a user sees.

Its two iPhone cases need WebKit as well. Where it is not installed they are skipped, and the
output says so; with `UI_WEBKIT=required`, which CI sets on GitHub's runner, they fail instead.

### E2E tests (manual, requires Docker and real O365 credentials)
```bash
# The tenant's rules and every variable the suite reads: docs/test-tenant.md
pnpm test:e2e test/e2e/o365-scenario.e2e.test.ts
```

### Self-host restart-resume e2e (`.github/workflows/e2e.yml`, nightly and on dispatch, self-hosted runner only)

Black-box gate against a real running appliance (`deploy/selfhost/compose.yml`): seed real
sources, start the appliance, run a pass, `docker compose restart app`, run again, assert the
per-domain ledger item count did **not** grow (zero duplicates). It covers mail, **calendar**,
**contacts** and **WebDAV files**: the fixture enables **all four domains**, the DAV ones against
a real cross-account Nextcloud pair (`e2e-source` → `e2e-target`, provisioned by
`deploy/selfhost/setup-nextcloud-users.sh`, seeded by `test/e2e/seed-dav-source.mjs`) — proving
the restart-resume property for the DAV domains, not just that they *can* write (that's
`packages/core/src/dav-sync.integration.test.ts`, proven in CI).
`test/e2e/selfhost-restart-resume.e2e.test.ts` iterates over whatever domains are enabled in
`test/e2e/fixtures/selfhost-restart-resume.mapping.json` (`E2E_DOMAINS` env overrides the
list).

The workflow takes two **dispatch inputs**: `seed_count` (items seeded per domain; default 5)
and `persistence` (`postgres` | `pglite` — the latter runs the whole gate on the appliance's
embedded-PGlite shape via `deploy/selfhost/compose.pglite.yml`; both backends are expected to
agree domain-for-domain).

On the Postgres backend the appliance's database is the build of
`deploy/selfhost/postgres/Dockerfile`, started as uid 70. The workflow
builds `app` by name and runs `up` without `--build`, so the database's image is built only when
the runner has no image of its name, which is the run after its Dockerfile changed; the backup and
restore drill then starts it on a new volume, which initialises as uid 70.

## Testcontainers invariants (enforced by the setup; see stalwart-integration-fix.md for rationale)
- Exactly **one Stalwart container per data volume at any moment** (RocksDB exclusive lock);
  phase 1 is fully stopped and confirmed gone before phase 2 starts.
- **Fresh, uniquely named volume per run**, removed in teardown — never reuse dirty volumes.
- Per-phase server logs are streamed to `test-logs/stalwart-phase{1,2}.log`; the log consumer is
  attached to the container instance actually started (retry-loop trap).
- **Test isolation via mailbox cleanup**: Integration tests that share Stalwart accounts must
  clean ALL target mailboxes and database state before each test. This prevents data leakage
  between tests without the overhead of unique accounts per test. See `apps/worker/src/jmap-reindex.integration.test.ts`
  for the canonical pattern: `cleanTargetMailboxes()` + `cleanDatabaseState()` in `beforeEach`.
- Ledger **cursors are isolated between tests**; no test may read another test's cursor.
- After every mirror run the tests **assert the source INBOX count is unchanged**
  (cross-account-pollution guard).

## Property Testing Patterns

The sync implementation is `packages/core/src/domain-sync.ts` — `runDomainSync`
plus the per-domain wrappers (`runCalendarSync`, `runContactSync`, `runFileSync`;
design in `docs/design/domain-sync.md`) — and the canonical property test for it
is `packages/core/src/dav-sync.integration.test.ts`.

### The idempotency property — the shape that is actually tested

Every domain proves the same three-part property, using the real sync loop
(never a bespoke engine):

1. **First pass creates N** (N > 0, from seeded source data).
2. **Second pass creates 0** — every item classifies as `skip`; re-running
   with no source change has no side effects.
3. **Read-back**: the items are read from the target via the real source
   connector, not inferred from the ledger.

The canonical pattern (`dav-sync.integration.test.ts`): a **synthetic
in-memory source** (isolating the leg under test) feeds seeded items through
`runCalendarSync` / `runContactSync` / `runFileSync` into a **real**
`CalDAVTargetWriter` / `CardDAVTargetWriter` / `WebDAVTargetWriter` writing
to Nextcloud, with no manual `connect()` — the lazy-connect path is part of
what is under test (it masked bugs #112/#113; see below).

**The IMAP/DAV mail family has an integration-tier test** in a different shape
from the DAV domains':
`packages/orchestration/src/imap-dav-target.integration.test.ts` drives
`buildDeps` to an `imap-dav` target, writes a message to a real Stalwart, and
checks BY COUNT on the server, with an independent IMAP client, that a second
`upsertEmail` adopts rather than appends. The same property is asserted one tier
down in `packages/connectors/src/imapflow-dav-target.unit.test.ts` ("adopts on a
second pass instead of appending a duplicate"), against a **fake imapflow
client**, and the e2e gate adds real-server evidence
(`test/e2e/selfhost-restart-resume.e2e.test.ts`,
`test/e2e/selfhost-apply-deletion-mail.e2e.test.ts`, both against a real
Stalwart).

Reindex/adoption (ADR-0020 — wiped ledger, target reindex, next pass adopts
instead of duplicating) is covered by `apps/worker/src/jmap-reindex.integration.test.ts`
and the reindex legs of the target-writer suites. The restart-resume flavor
of the same property — kill the process between passes — is the e2e gate
above.

### Domain-Specific Test Files

Use the `*.unit.test.ts` / `*.integration.test.ts` naming convention:

- `caldav-source.unit.test.ts` / `caldav-source.integration.test.ts` - CalDAV **source** connector
  (discovery, listSince, cursor round-trip) against Nextcloud.
- `carddav-source.unit.test.ts` / `carddav-source.integration.test.ts` - CardDAV **source**
  connector, same shape.
- `webdav-source.unit.test.ts` / `webdav-source.integration.test.ts` - WebDAV **source** connector,
  same shape.
- `packages/core/src/dav-sync.integration.test.ts` - **target-write** coverage for all three DAV
  domains (see "Multi-domain target-write coverage" below).
- `apps/worker/src/jobs/a-shared-calendar-left-to-its-owner.integration.test.ts` - a calendar one
  Nextcloud account shares with another: what the count says of it and what a pass copies, with and
  without *Copy anyway* (workplan 0171 T6).
- `apps/api/src/routes/migrations/a-calendar-shared-again-at-nextcloud.integration.test.ts` - who a
  Nextcloud account shares its own calendars with, read from that server, and the copies shared again
  by a press after the switch, as the people they are shared with then see them (workplan 0171 T7).
  `a-calendar-shared-again.integration.test.ts` beside it presses one row twice at the same moment,
  on PostgreSQL.

### Multi-domain target-write coverage

The DAV source-only tests above never exercise the **write** side (`upsertCalendarEvent`/
`upsertContact`/`upsertFile`) against a real target, and the only other test that does
(`o365-scenario.e2e.test.ts`) runs `dryRun: true` and is secret-gated (never in CI). Two
"target was never connected" bugs (`JmapTargetWriter` #112, `ImapDavMailTarget` #113) shipped
through that gap. `packages/core/src/dav-sync.integration.test.ts` closes it: a synthetic
in-memory source (isolating the untested leg) feeds N seeded
calendar events / contacts / files through `runCalendarSync` / `runContactSync` / `runFileSync`
into a **real** `CalDAVTargetWriter` / `CardDAVTargetWriter` / `WebDAVTargetWriter` writing to
Nextcloud, with **no manual `connect()`** (there's no `connect()` on the `*TargetWriter`
interfaces — this is what masked #112/#113). Each domain asserts: first pass creates N (N>0),
second pass creates 0, and the items are read back from Nextcloud via the real source connector.
The IMAP/DAV mail equivalent (the second mail family, alongside JMAP) is at this tier too:
`packages/orchestration/src/imap-dav-target.integration.test.ts` parses a mapping
with an `imap-dav` mail target, lets `buildDeps` dispatch it, and writes through `ensureMailbox` +
`upsertEmail` to a real Stalwart. It checks with an INDEPENDENT IMAP client that the message
landed, and BY COUNT on the server that a second `upsertEmail` adopts rather than appends — one
message, not the N-item pass shape above. `packages/connectors/src/imapflow-dav-target.unit.test.ts`
carries the same N / 0-on-rerun property one tier down — "adopts on a second pass instead of
appending a duplicate", asserting `created: false`, `adopted: true`, and a mailbox still holding one
message — against a **fake imapflow client**.

**Contacts and files over JMAP** meet a real Stalwart three times (workplan 0031):

- the writers, in `packages/connectors/src/jmap-contact-target.integration.test.ts` and
  `jmap-file-target.integration.test.ts`: written, read back, written again without a second copy, an
  item that changed, one that somebody edited or deleted there, what the server refuses, and an item past
  the most the server gives in one answer. What stands there is asked of the server itself (`askJmap`);
- the loop over them, in `packages/core/src/jmap-contact-sync.integration.test.ts` and
  `jmap-file-sync.integration.test.ts`: the N-item pass shape above, and what reaches the ledger;
- the managed pass whole, in
  `apps/worker/src/jobs/contacts-and-files-into-a-jmap-account.integration.test.ts`: out of a small
  CardDAV and WebDAV server of the test's own, with both accounts' rows as the create door stores them.

They run on every pull request. The nightly gates write JMAP mail alone.

**A folder the new account will not make** (workplan 0055 T3 (e)) meets both servers, in a file each:
`packages/core/src/a-folder-the-destination-will-not-make.integration.test.ts` asks Nextcloud for a name
it keeps to itself, and `a-mail-folder-the-destination-will-not-make.integration.test.ts` asks Stalwart
for one longer than it takes, over JMAP and over IMAP. It stands between two others, which the pass has
to copy and keep in step, and the note on the status row names it. The first also runs on the second
major of Nextcloud, where no mail server is started.

### Native Connector Property Tests

The native CalDAV, CardDAV, and WebDAV connectors support the following property tests:

#### CalDAV-Specific Tests

```typescript
describe('CalDAV Source Properties', () => {
  it('should normalize UIDs to lowercase (case-insensitive)', async () => {
    const source = new CalDAVSource({ /* config */ });
    const { items } = await source.listSince(folder);
    
    // All UIDs should be lowercase
    items.forEach(item => {
      expect(item.item.uid).toBe(item.item.uid.toLowerCase());
    });
  });

  it('should support sync-token and CTag fallback', async () => {
    const source = new CalDAVSource({ /* config */ });
    
    // First sync returns sync-token
    const { nextCursor: cursor1 } = await source.listSince(folder);
    expect(cursor1.value).toMatch(/^sync-token:/);
    
    // Simulate server that doesn't support sync-token
    // Should fall back to CTag format
  });
});
```

#### CardDAV-Specific Tests

```typescript
describe('CardDAV Source Properties', () => {
  it('should preserve UID case (case-sensitive)', async () => {
    const source = new CarddavSource({ /* config */ });
    const { items } = await source.listSince(folder);
    
    // UIDs should preserve their original case
    items.forEach(item => {
      // UID casing should match source exactly
      expect(item.item.uid).toBe(originalUid);
    });
  });

  it('should parse vCard 3.0 and 4.0 formats', async () => {
    const source = new CarddavSource({ /* config */ });
    const { items } = await source.listSince(folder);
    
    // Should handle both vCard versions
    items.forEach(item => {
      expect(item.vcard).toMatch(/^BEGIN:VCARD/);
      expect(item.vcard).toMatch(/VERSION:(3\.0|4\.0)/);
    });
  });
});
```

#### WebDAV-Specific Tests

```typescript
describe('WebDAV Source Properties', () => {
  it('should detect changes via ETag', async () => {
    const source = new WebdavFileSource({ /* config */ });
    
    const { items: items1, nextCursor: cursor1 } = await source.listSince(folder);
    const { items: items2 } = await source.listSince(folder, cursor1);
    
    // No changes should result in empty delta
    expect(items2).toHaveLength(0);
  });

  it('should fall back to size/mtime when ETag unavailable', async () => {
    const source = new WebdavFileSource({ /* config */ });
    
    // When ETag is missing, should use size and mtime for change detection
    const { items } = await source.listSince(folder);
    items.forEach(item => {
      expect(item.item.size).toBeDefined();
      expect(item.item.modifiedAt).toBeDefined();
    });
  });

  it('should normalize paths consistently', async () => {
    const source = new WebdavFileSource({ /* config */ });
    
    // Different path formats should normalize to the same value
    const path1 = source['normalizePath']('/Documents//Reports/');
    const path2 = source['normalizePath']('Documents\\Reports');
    expect(path1).toBe(path2);
  });
});
```

## Test Isolation Patterns

### Mailbox cleanup (recommended for shared accounts)

When multiple tests share the same Stalwart accounts, clean ALL target mailboxes and database
state before each test:

```typescript
// packages/testing/src/imap-test-client.ts (the package's `./imap-test-client` export);
// today's callers import it by relative path.
import { withImapTestClient, purgeAllMailboxes } from '../../../packages/testing/src/imap-test-client.ts';

async function cleanTargetMailboxes(): Promise<void> {
  const { failed } = await withImapTestClient(
    { host: STALWART_IMAP_HOST, port: STALWART_IMAP_PORT, user: TARGET_ACCOUNT, password: TARGET_PASSWORD },
    (client) => purgeAllMailboxes(client),
  );
  for (const [mailbox, reason] of Object.entries(failed)) {
    console.warn(`Could not clean mailbox ${mailbox}: ${reason}`);
  }
}

async function cleanDatabaseState(tenantId: string, mappingId: string): Promise<void> {
  await db.sql`DELETE FROM cursor WHERE mapping_id = ${mappingId}`;
  await db.sql`DELETE FROM item WHERE tenant_id = ${tenantId}`;
  await db.sql`DELETE FROM mailbox WHERE tenant_id = ${tenantId}`;
}

// In beforeEach:
beforeEach(async () => {
  await cleanTargetMailboxes();
  await cleanDatabaseState(TENANT_ID, MAPPING_ID);
  await seedTestData(); // Optional: seed fresh test data
});
```

**Why this approach?**
- ✅ Simple: No complex account provisioning or container management
- ✅ Fast: No container startup overhead (~10-15s saved per test file)
- ✅ Reusable: Works with the existing shared Stalwart infrastructure
- ✅ Standard: Follows the "clean slate" pattern common in integration testing

**When to use unique accounts instead:**
- Tests that need to run truly in parallel (same Stalwart instance)
- Tests that modify account-level settings (not just message data)
- Tests that verify account-specific behavior

### Unique accounts per test (advanced)

For true isolation, a test file would start its own Stalwart container with unique accounts.
**No helper for that exists today.** What `@openmig/testing` does export is `startTestEnvironment` / `stopTestEnvironment`
(`packages/testing/src/testcontainers-setup.ts`), which start the whole shared stack, not one
Stalwart per file.

**Trade-offs:**
- ✅ Complete isolation: No shared state at all
- ❌ Complex: Each test file manages its own container lifecycle
- ❌ Slow: ~10-15 seconds overhead per test file for container startup
- ❌ Resource intensive: Multiple containers if tests run in parallel

Generally, **mailbox cleanup is preferred** unless you have a specific need for complete isolation.

## Tests that failed on timing

A test that fails once and passes on a re-run failed for a reason, and the reason is found before
the test is changed: run it in a loop, under load, or with a delay injected where the cause is
thought to be, and record what reproduced and how often. A test is never skipped, retried or
loosened to get green. What it measures changes only when the old measurement was wrong, and the
test says why.

- **2026-12-02, `scripts/a-jobs-role-that-owns-only-its-queue.integration.test.ts`**
  (integration-tests on arm64, once). Every test passed, and the run failed on an unhandled
  *terminating connection due to administrator command*. The file dropped the database it copies
  into `WITH (FORCE)` straight after stopping its last job runner, whose pool's `end()` had
  resolved before the server let the connection go. FORCE ended that connection on its way out,
  and the error reached the runner's own pool, which had no `'error'` listener then (it has since
  2026-12-03: a connection the server ends is logged, and the runner goes on). Reproduced in 6 of
  40 runs under CPU load, and in 2 of 2 with that connection's server process held still
  (SIGSTOP) until the drop. It drops the database without FORCE now: none of 40 runs under the
  same load failed, and 2 of 2 held runs passed.
- **2026-12-02, `packages/scheduler/src/pg-boss/job-runner.integration.test.ts`, point 1**
  (integration-tests on arm64, once). One run read as started 188 ms before the run before it on
  the same key ended. The test compared pg-boss's `started_on` with `completed_on`, and pg-boss
  writes each with `now()`, the start of the writing statement's transaction: a fetch is stamped
  when it arrives, before it waits for its locks and takes the snapshot in which it finds the key
  free. One that arrived before the other run's completion claimed its run after that completion
  had committed, as the singleton index requires, and was stamped before it. Reproduced by
  holding every fetch at its parse while one pass completed (a lock on the jobs schema's `queue`
  table, which a fetch reads and a completion does not): in that run a fetch's `started_on` read
  896 ms before the other run's `completed_on`, while the database's own order of the changes,
  recorded by a trigger, had it claim the run after that completion. Points 1, 4 and 5 now
  compare each pass's own start and end, read where it runs. Under the same hold the whole file
  passes, and with the queue made to let two runs of one key overlap, the comparison fails.
- **2026-12-02, the same run, E2's case *fires no schedule … while the worker is stopped***
  (`expected 1 to be +0`). It followed from point 1, whose failed assertion skipped the stop of its
  two workers: they went on firing the schema's schedules, and E2 counted what they sent as the
  producer's. The held run above failed E2 the same way. Every case now stops what it started,
  its runners and the worker processes it forked, in an `afterEach`; with point 1 made to fail,
  E2 passes.
- **2026-12-02, `packages/shared/src/runs-at-the-ends.unit.test.ts`, *in time that grows with
  the text*** (unit-tests on a shared runner, once: `expected 90.29… to be less than 50`). The
  case held one call on a 50,000 character run under 50 ms of wall clock, for work well under a
  millisecond: the budget also measured whatever the machine did meanwhile. Not reproduced in 30
  runs with the test's process given a small share of four busy cores; reproduced in 2 of 30
  with its process stopped for 80 ms out of every 90, as a runner whose processor is taken away
  stops it (82 ms both times). It now compares the time for a run of 500 characters with that
  for one of 8,000, each the least of five tries, and holds the growth under 64 (16^1.5, between
  the 16 of linear time and the 256 of quadratic): none of 30 runs failed under either load, the
  growth read at most 12, and a scan that backtracks as the pattern does reads about 200 to 300.
  With the functions put back to such a scan, the case fails (247).
- **2026-12-03, the nine files the first entry left open** (not seen to fail in CI; examined for
  the same race). None of them ends a connection on purpose: each drop or terminate only cleaned
  up, after the file had ended its own pools. With each connection's server process stopped from
  its pool's `end()` until 300 ms after the drop or terminate was sent, all nine failed with every
  test passing: 2 to 18 unhandled *terminating connection due to administrator command* each,
  FORCE and terminate alike. Each now drops without either; held the same way, all nine pass, and
  a pool left open fails the drop (*is being accessed by other users*).
  `scripts/a-drop-that-cut-a-connection-on-its-way-out.unit.test.ts` keeps it so: no integration
  test drops `WITH (FORCE)`, and only `packages/scheduler/src/pg-boss/job-runner.integration.test.ts`,
  which ends its runner's connections on purpose on a pool that listens for the error, calls
  `pg_terminate_backend`.
- **2026-12-03, `scripts/a-pattern-that-reads-in-proportion.unit.test.ts`** (not seen to fail in
  CI; the last wall-clock bound). It held one read of a 100,000 character text under 1,500 ms,
  for reads of about a millisecond. With its process stopped for 1.6 s out of every 1.625 s it
  failed 7 runs of 8 (1,600 to 1,610 ms). It now measures growth as `runs-at-the-ends` does,
  between texts of 500 and 8,000, each try the least of five and each timing enough calls to take
  the shorter text 0.02 ms, and holds it under 64; a case shows the measure reads a scan that
  backtracks as the runtime sums' old pattern did as quadratic (about 250 unloaded). Under the
  same stops none of 8 runs failed, nor any of 30 stopped for 80 ms out of every 90, nor of 20
  sharing one core with three busy processes; the linear reads grew at most 24. A first draft
  that timed tries of a few milliseconds read 1,474 once for a process given a small share of four
  busy cores: a try longer than the slice a busy machine hands out can be cut in all five tries,
  so each try now stays well under a millisecond.
- **2026-12-08, `apps/api/src/routes/a-grant-link-for-a-microsoft-account.unit.test.ts`**
  (unit-tests on a hosted runner, the push run of `main`, once). No test failed: the `beforeAll`
  that starts PGlite and applies both migration chains ran out of its 30 seconds. #2371 gave that
  hook and two beside it 120 seconds. On 2026-12-18, of the 269 hooks that migrate, 242 had 120
  seconds, those three among them, twelve had 180, and fifteen had less: four had 30 seconds and
  eleven 60. Reproduced that day with a suite's own processes stopped for part of every 100 ms, on
  a machine doing other work:
  `support-paging`'s hook ran out of its 30 seconds in 4 runs of 4 when stopped for 90 ms, and
  `a-voice-per-person`'s out of its 60 in 4 of 4 when stopped for 97, after passing its one run at
  96. Unstopped, each file runs from start to end in under ten seconds. All fifteen now have 120
  seconds, and 3 runs of 3 of each of those two passed under the same stops.
  `scripts/a-fixture-with-ten-seconds.unit.test.ts`, which asked only that such a hook name a
  limit, now holds every one to at least 120 seconds, as a number it can read.

What they teach, for any test against a database or a clock:

- **A `pg` pool's `end()` does not wait for the server.** It resolves once it has asked each
  connection to close. A test drops a database of its own without `WITH (FORCE)`: Postgres then
  waits up to five seconds for each connection to end by itself, and refuses when one was left
  open, which names a leak instead of hiding it. A FATAL sent to a connection on its way out
  becomes its pool's `'error'` event, and a pool with no listener throws it past every test.
  None is left open: a test ends a connection only on purpose, as what it tests, on a pool that
  listens for the error (`scripts/a-drop-that-cut-a-connection-on-its-way-out.unit.test.ts`).
- **A timestamp written with `now()` is when its transaction began,** not when the row changed. Two
  such stamps do not order the changes they stand for; a test orders passes by what each pass reads
  of itself, on one clock.
- **A case stops what it started whether it passes or fails** (`afterEach`, or `try`/`finally`), so
  a failure is reported once, where it happened.
- **A wall-clock budget measures the machine as well as the code.** A test that holds a growth
  rate compares two sizes on the same machine a moment apart, each at its least of several tries,
  and shows that its measure tells the two rates apart.
- **A fixture's time limit is not a measurement.** It says when to give up on a hook, and what a
  hook costs is the machine's as much as the code's: a hook that starts a database has at least
  120 seconds, and one that runs out fails a run in which every assertion would have held.

## CI mapping (.github/workflows)
- `ci.yml` — `detect-changes -> migration-lint + lint + unit-tests + ui-tests + integration-tests`,
  each beside the others, with `docs-hygiene`, `fixture-uuid-check` and `deploy-files` waiting for
  nothing. Until 2026-12-23 `ui-tests` waited for `lint` and `integration-tests` for `unit-tests`,
  though neither read anything of what it waited for, and a pull request took about 24 minutes to
  its verdict.
  On a pull request two suites are split over hosted runners: `unit-tests` over eight (`vitest
  --shard=N/8`; four until that day), and `integration-tests` over three for each of its two
  architectures, each runner with containers of its own, and the files dealt over the three by the
  seconds they take (`vitest.shards.ts`; *How long a pull request waits*, below). A push runs on
  arm64 like every push job. On GitHub's `ubuntu-24.04-arm`, where it runs during the alpha, it has
  the same eight and the same three since 2026-12-26, and a release reads every one of those legs
  (*How long a push to `main` takes*, below). On the self-hosted runner each suite is one run (see
  Runners below). `scripts/a-shard-nobody-ran.unit.test.ts` runs the steps and holds that a split
  suite is run whole;
  **`detect-changes`** says whether the change needs the tests at all: every file git tracks does,
  but the workplans (since 2026-12-23; until then a list of paths that had missed twelve files
  unit tests read). `scripts/a-doc-a-test-reads-that-ci-skipped.unit.test.ts` holds the filter to
  the tree, and `vitest.unit-reads.ts`, a setup file of both unit projects, fails a unit test that
  opens a file the filter leaves out;
  docs-hygiene enforces the root `.md` allowlist and
  that the canonical docs exist, and runs, on every change, the unit tests that do read a
  workplan (`scripts/readers-of-what-ci-skips.mjs`); **`deploy-files`** reads what runs on the
  machine, on GitHub's runner on every change, with nothing installed: Docker Compose reads every
  compose file in `deploy/`, in each set it is used in, with settings made on the spot, and fails
  on a variable that is not set (`scripts/compose-files.mjs`; a new compose file has to be named
  there), and ShellCheck reads every shell script and every `run:` block bash runs, against
  `scripts/shellcheck-known.json`, a list of what it finds by file and rule, with a reason for
  each rule. A finding more fails, and one fewer too: fix the line, or change the list's count to
  the one the job prints (`scripts/shellcheck-report.mjs`); **`fixture-uuid-check`** enforces unique test-fixture UUIDs
  across the tree (the remediation from `docs/test-fixture-uuid-collision-audit.md` — a colliding
  tenant or mapping UUID pasted into a new test fails CI by name rather than causing cross-test
  bleed); **`migration-lint`** replays BOTH migration chains —
  `packages/ledger/migrations`, then `packages/managed/migrations` renumbered above it, staged as
  one directory in the order a managed deployment applies them — with Atlas against a disposable
  dockerized Postgres (the base the stacks build on, `deploy/compose/postgres/Dockerfile`'s FROM
  by tag and digest) and fails on destructive schema changes — runs only when either migration
  directory (or the workflow) changes, on a pull request on hosted amd64 and arm64 (the Atlas
  each runs is its own download, pinned by its SHA-256) and on a push on arm64;
  **`commit-convention`** reads the commit subjects a pull request ADDS and requires the
  Conventional Commits prefix CONTRIBUTING.md and the pull-request template mandate. It runs on
  `pull_request` only and never re-judges history, so older prose subjects on `main` stay as
  they are and no branch is rewritten to go green; merge commits are exempt by parent count,
  because merging the base branch in is how a conflict is resolved here;
  **`gitleaks`** reads every line the commits of a pull request add (`base..head`) with gitleaks
  8.30.1, pinned by the SHA-256 of both architectures' archives, its default rules and
  `.gitleaks.toml`, whose one allowlist holds unit and integration test files and
  `docs/o365-setup.md` (workplan 0163 T6, the owner's decision D4 of 2026-11-20). A finding fails
  the pull request, its file, line, rule and commit named and its value never printed; a value a
  later commit removes is still found, since the history keeps it. A merge is read as git's
  remerge diff, so what a merge wrote itself, a conflict's resolution or a file added beside it,
  is judged, and the lines it brings from `main` are not judged again. No line excuses itself:
  `gitleaks:allow` comments are ignored, and the report refuses to run while a `.gitleaksignore`
  exists. Like `commit-convention` it runs on `pull_request` only and never judges `main`'s
  history. Held by `scripts/a-secret-a-pull-request-could-add.unit.test.ts`, which runs the report
  against a stubbed gitleaks and git.
- `ui-tests` (ci.yml job; real Chromium over the built bundle; every code-changing pull request
  and on main) — `pnpm test:ui`, beside the other suites. On GitHub's runner, a pull request's
  always and a push's while the switch is off, it also installs WebKit, with its system packages,
  and requires it; the self-hosted runner never gets it (0145 D3). Held by
  `scripts/an-iphone-check-that-skipped-itself.unit.test.ts`.
- `security-scan.yml` — pnpm audit + osv-scanner (fails on a package OSV records as malicious, lists
  the rest) + Trivy (SARIF) + CycloneDX SBOM; daily + PR + push + manual;
  SBOM attached to release tags. On the daily run (06:00 UTC; Mondays alone until 2026-12-02) and
  on dispatch only, and on GitHub-hosted runners, it also scans every container image the stacks run:
  the `image:` lines of `managed.yml`, `dev.yml`, `www.yml` and the appliance's compose file, the
  images the scripts name, and Ownpace's images at `:edge` and at the
  newest release tag, all as linux/arm64 (`scripts/image-scan.mjs list`). So it reads what `main`
  and the newest release name: while live is on an older release, a pin of it that `main` has moved
  since is read by no scan. (Until alpha.18 it
  also scanned the Trigger.dev tasks' image, `trigger-task-base`, and the plane's images.) A leg that builds an image a script or a compose file builds
  here checks out under `src/`: Trivy reads a `.trivyignore` and a `trivy.yaml` from its working
  directory unless told otherwise, so on that leg too it reads none of the repository's, and a file
  at the root can never drop a finding from code scanning. Report only: each image's findings go to code scanning under
  `trivy-image-<name>` and fail nothing; an image whose operating system Trivy calls past its end
  of life gets a warning, a line in the run's summary and one issue, closed when that ends. A scan
  that left no report fails the run. An issue the report job could not keep does not: each `gh`
  call is tried three times, seconds apart, and one that still fails is a warning and a line in
  the summary, which the next run on `main` puts right. The list asks for the repository's tags,
  where it reads the newest release, three times before it fails (both since 2026-12-19; on
  2026-12-08 one refused request for the tags cost that day's scheduled scan). An image is named
  after its repository's last part, with
  its stack (`managed` for `deploy/compose`, `selfhost` for `deploy/selfhost`) added where both
  stacks run that name, so a pin that moves, or two stacks' pins that meet on one reference, keep
  their names. An image that leaves the stacks, or is renamed, leaves its `trivy-image-<name>`
  configuration behind in code scanning with its alerts open; delete it on the code scanning tool
  status page (the Security tab, Code scanning, Tool status). An image a compose file builds here,
  `localhost/<name>` from `<name>/Dockerfile` beside it (the Postgres of `managed.yml` and
  `dev.yml`, and the appliance's), has no
  registry to be read from: its leg checks the commit out under
  `src/`, builds the directory natively on GitHub's arm64 runner and scans what it built, under
  the name the pulled image had (`postgres-managed`, `postgres-selfhost`). The legs of the images
  alpha.18 removed (`trigger.dev`, `supervisor`, `trigger-task-base` and the plane's pulled ones)
  leave their `trivy-image-<name>` configurations, and their alerts, in code scanning until
  someone deletes them there. **What a release would refuse** (the owner's *"Scan 2: a"* of
  2026-12-02, workplan 0119): the report job's summary opens with each critical or high finding
  with a fixed version in an image of a production tier or the shipped tier, what
  `scripts/image-scan-accepted.json` accepts and to when, and what has no fix yet, and keeps the
  same reading as the run's artifact `image-gate`, which Release's preflight reads for the commit
  it tags (`docs/release.md` §1). It fails nothing there. **On a pull request that changes an
  image** (an image's pin line, a build context of an image built here, or an app's Dockerfile),
  three jobs scan that image as the daily legs do and fail on a finding a release would refuse,
  naming it, by the same rule and the accept list of the branch it merges into; a pull request that
  changes no image ends at the first of them, in seconds. Nothing of it goes to code scanning. Their
  one check is `image-gate`. **What code scanning is not sent** (since 2026-12-23, workplan 0119): a
  finding `scripts/image-scan-accepted.json` has judged, through its last day, so that code
  scanning's list holds what still needs somebody. Those are the findings the owner accepted, and
  the ones on the file's other list, `unfixed`: no version fixes them yet, and each was read and
  found out of reach, with why, the day it was read and its last day, at most 30 days later. One of
  these is sent again as soon as Trivy names a fixed version for it. `image-scan.mjs list` writes
  each image's judged findings into its leg's matrix entry, by id and package, and the leg takes
  them out of a copy of its report before that copy becomes SARIF; the summary, the gate and the
  artifact read the whole report. Held by `scripts/a-fixable-high-nobody-handled.unit.test.ts`.
- `e2e.yml` — nightly (23:30 UTC on the Postgres stack, 01:30 UTC on PGlite) and on dispatch, on
  `[self-hosted, linux, arm64]` (the machine); brings up Stalwart via
  `deploy/selfhost/setup-stalwart.sh` (the two-phase recovery→normal bring-up — not a
  `docker compose` service, since compose can't express that transition for one service), seeds
  the source over IMAPS, builds + starts the self-host appliance, and runs the restart-resume
  idempotency gate, then tears down. Installs `stalwart-cli` itself (same install
  step as `integration-tests`, see below) since it drives `setup-stalwart.sh`'s provisioning phase.
  **The upgrade gate** (workplan 0179 T5), after every gate that reads the targets it writes to,
  on both nights and every dispatch, Postgres and PGlite (workplan 0181 T4; the Postgres night
  alone until alpha.27):
  `scripts/previous-release.mjs` names the release to upgrade from (the newest `CHANGELOG.md`
  release whose tag is published and is not this commit, so on the tagged commit itself it is the
  release before; one whose image was published without a signature is named in the script's
  `PUBLISHED_UNSIGNED`, and passed over), the step reads its index digest from GHCR and runs both
  `cosign verify` calls of `scripts/release-verify.mjs` on that digest, and
  `test/e2e/selfhost-upgrade.e2e.test.ts` starts that appliance by digest in a compose project of
  its own (`deploy/selfhost/compose.upgrade.yml`: its own container names and config directory),
  lets it copy the seeded sources under a target folder of its own, starts this build's image on
  the same volumes, and checks that the migrations apply on top and end at this build's newest,
  that the ledger's counts per data type and state are the ones read before, and that a pass
  after the upgrade completes and changes none of them, but for three scans under one Message-ID
  that it put in the source: a release before alpha.61 has one row for them, and the upgrade
  brings each (workplan 0092 T17). Every status is read through
  `statusAfterAPass`. It says when the two sides carry the same migrations: the upgrade is then
  of the code only. On the PGlite night the database is a directory the appliance holds open, so
  the gate stops the appliance and reads the directory in a one-off container of its project with
  the image's own Node and PGlite (`PGLITE_READ` in `test/e2e/upgrade-gate-lib.ts`): the released
  image's engine before the upgrade, this build's after it, the same two queries as on Postgres.
  Not covered: a newer Postgres server and the managed edition. Windows has a gate of its own,
  `windows-payload.yml`'s `smoke` (0181 T5, below). `scripts/upgrade-drill.sh` stays the by-hand
  check of the released image swapped in place. Its
  pure parts are held by `scripts/the-release-an-upgrade-starts-from.unit.test.ts` and
  `test/e2e/upgrade-gate-lib.unit.test.ts`.
  **The owner-flows gate** (workplan 0179 T6), after the archive gates and before the upgrade
  gate, on both backends: `test/e2e/selfhost-owner-flows.e2e.test.ts`, three mappings of its own
  (`test/e2e/fixtures/selfhost-owner-flows-*.mapping.json`), each a folder of its own, every
  status read through `statusAfterAPass`, each flow's run time printed. One line per flow:
  - **G9, a retry:** a file blocked by a folder on the target fails until it waits on a decision;
    with the folder gone, a pass leaves it parked; `/failures/:h/retry` then gets it copied with
    the source's bytes, off both lists, and a second retry answers 404.
  - **G9, a move:** a copied file renamed on the source is queued with its new key;
    `/moves/:h/apply` leaves it at its new place and not at the old one; a second apply answers 404.
  - **G7, stop and resume:** files stopped, a file made then is not copied by a pass that
    completed (the calendar's); resumed, it is copied.
  - **G7, end and keep:** the calendar seen copying, then ended, and files kept copying: a file
    made then is copied, an event made then is not; a second End changes nothing.
  - **G8, the sharing queue:** a share made on the source is listed by the rescan, refused before
    its data type's cutover, applied after it with the address a person confirms, and on the
    target once; after a second pass, rescan and one-go press, still once.
  - **G6, the one person:** `/people` lists one implicit person holding every mapping; adding a
    person or a migration answers 409 `one_person_here` with its reason (ADR-0050).
  Its logic is held off the stack by `test/e2e/owner-flows-lib.unit.test.ts`, against a fake
  appliance and Nextcloud (`test/e2e/owner-flows-fake.ts`), one break at a time.
  **The ending gate** (workplan 0179 T12), the last thing the run does to its appliance, on both
  nights and every dispatch: `test/e2e/selfhost-ending.e2e.test.ts` follows
  `docs/selfhost-ending-the-service.md` to its end, by the four commands of the page, read from
  the page. On PGlite first a dry run beside the running appliance, which must refuse and give the
  page's command to stop it (over a minute: it watches the other container's lock that long);
  then the appliance stopped; the dry run, which must read the organisation from the database and
  exit 0; the run, which must end in *Done* with the page's command to delete the data; `down -v`;
  and the run again, as after a wipe, which must end *WITHOUT THE DATA*, exit 2, and never *Done*.
  The data is deleted only after *Done*. The run has no Google token, so Google is never asked,
  and the gate stops before the real run if the dry run names one. It stands after the
  diagnostics, which read the container and the database it deletes, and runs only when every
  gate before it passed. It does nothing without `ENDING_GATE_DELETES_THE_DATA=yes`, which that
  step alone sets, so `pnpm test:e2e` on a machine with an appliance of somebody's own leaves it
  alone. Its log is a line per step, and an error shows what the command said without the
  machine's addresses, ports, name and home folder. Its logic is held off the stack by
  `test/e2e/ending-gate-lib.unit.test.ts`, against a stand-in for compose and the appliance, one
  break at a time. Not covered: that Google withdraws a token, which the revoker's own unit tests
  hold. Windows runs the same program from the zip in `windows-payload.yml`'s `smoke`.
- `e2e-managed.yml` — nightly (asked for at 03:30 UTC; GitHub starts it hours later: the fourteen
  of 10 to 23 December 2026 began between 09:29 and 23:35 UTC) and on dispatch, on the machine: the
  managed-edition gate, run against a long-lived configured stack, so it does not prove bring-up
  from scratch.
  The jobs run on pg-boss, in the `worker` service (ADR-0054); alpha.18 removed Trigger.dev's
  plane and the `job_runner` input that chose it (workplan 0167 T9). After the bring-up it runs
  **the restore drill on the identity provider's database**, `dump-idp.sh --drill`: a dump of
  the provider's database (`zitadel`), restored with `pg_restore --exit-on-error` into a database
  of its own beside it, `<db>_drill`, whose table counts must equal the live database's (at
  least ten tables) and whose event store, `eventstore.events2`, must hold rows and no more than
  the live one; the drill database and the dump are removed whatever happens, and on live the
  drill is refused. It replaces the drill that dumped and restored Trigger.dev's own database,
  the one database whose loss the gate used to prove survivable: the identity provider's is the
  database the stacks cannot rebuild from anything else (who can sign in). Last, after the smoke,
  it runs **the restore drill on the app's database** (workplan 0134 T5), `restore-drill.sh`: a
  dump made with the command the copy before an update runs (`copy-before-update.sh`), with the
  rows of every table counted in the same snapshot, since the stack goes on working meanwhile;
  read back; restored with its owners and grants into a second database on the same server,
  `ownpace_restore_drill`, stopping at the first error; both migration chains run on it from the
  API's image, which must find nothing to do; and every table compared by its rows. The second
  database and the dump are removed whatever happens, the one in use is only read, the log never
  says how many rows there are, and on live it is refused. It does not drill the last step of the
  way back, `pg_restore --create` over the database in use with the stack stopped. What is done
  again after it, by the file `copy-before-update.sh since` writes, is drilled on a PostgreSQL by
  `apps/api/src/routes/what-was-withdrawn-stays-so-after-the-way-back.integration.test.ts`.
  `scripts/a-copy-no-gate-had-restored.unit.test.ts` runs the script against a stub `docker`, once
  as it should be and once per fault. And when all of that passed, it brings **the stack's own
  site** to the same commit (workplan 0132 T1g), `www-ota.sh`: built with this stack's settings,
  kept in a directory of its own beside the persisted `.env`, brought up, and asked for its version
  and for every page the build wrote. `scripts/a-test-site-that-stayed-behind.unit.test.ts` runs the
  script with the site's real build. Before the smoke the gate also runs
  `remove-trigger-plane.sh --yes`, which removes by name whatever Trigger.dev's plane left on the
  OTA stack (its volumes and networks), and on every run after the first says there is nothing
  to remove. `smoke-managed.sh` checks:
  - no container of Trigger.dev's plane is on the stack, by the Compose labels, at its start and
    again at its end;
  - every job in `pgboss.job` since the smoke's start completed, read by queue (the catalog's
    names), and at least one the run asked for. *No job ran* fails;
  - each `runId` it followed is a pg-boss job that completed;
  - `ownpace_jobs` is fit and owns `pgboss`;
  - the worker runs the API's Node as uid 65532, with no shell and its health 200, and holds
    no owner's URL;
  - the tick beat as `managed-sync-tick-pg-boss`;
  - how the app's files are sent, asked of the image's own nginx (workplan 0145): the app's script
    compressed and kept for a year, one that is gone a 404 that nobody keeps, the page and
    `version.json` asked for again each time, and no answer of the API compressed;
  - how many connections the running PostgreSQL takes, against `managed.yml`'s `max_connections`
    (workplan 0138): a database that was not made again since that line changed keeps its old number;
  - what Microsoft is asked when an account is connected: which account, and none is named beside the
    question (workplan 0108 T8 (e)). `scripts/a-setting-only-its-file-was-asked-for.unit.test.ts`
    runs these three, and the operator's times below, against stand-ins;
  - an operator's walk over an organisation they are no member of, in which every time in the answers
    is in the form the API's description promises, and never in PostgreSQL's own (workplan 0143 T2d);
  - signing in by the cookie, as a browser does (workplan 0158 T2; 0179 T9), through the web's
    own address: the token handed to `POST /api/session` once, and the cookie it answers with
    `__Host-`, HttpOnly, Secure, SameSite=Lax, on `/` and for no other host; who is signed in,
    read with the cookie alone; a change another site sends with it refused (403 `cross_site`),
    by its `Sec-Fetch-Site` and by its `Origin`, with nothing written; one from a page somebody
    else opened refused (409 `somebody_else_signed_in`, 0099), which a proxy that drops that header
    would let through; the same change from the app's own page made; and the sign-out, whose cookie
    must carry the same attributes, since a browser throws another away and keeps the one it holds,
    after which the next read is 401.
    Neither the token nor the cookie is printed. Every other section signs its requests by header.
    `scripts/a-sign-in-the-gate-never-made.unit.test.ts` runs the section with the real `curl`
    against the API's own session routes, once as they are and once per fault. No browser runs in
    this gate (0179 T7);
  - a recommendation's code at its own door (workplan 0179 T2): the demo owner makes one, the
    door checks it and refuses a code nobody made (410), lets an address in with it (the request
    granted, an organisation with an owner's invitation and the gift spent, together), and
    refuses the spent code; the code goes on stdin only, and the gift, the request and the
    organisation are taken back;
  - a person's one link, from their first grant to a password that stopped working (workplan 0179
    T3, T4; 0176 T4): the owner starts a person's first migration and makes their link, the one kind
    the app makes since alpha.54. The person types their destination's password on it, an app
    password that this run made at the demo Nextcloud. Their second migration starts by itself and
    its first pass completes. **The same link is then their page**, asks nothing, and speaks Dutch
    with *je*. On it they stop copying to the destination: the migration is held, the owner's Start
    answers `grant_withdrawn`, a second stop is refused in the *je* twin of its sentence, and the
    link does not ask for what they stopped. The owner presses *Ask again*, and the same password
    sets the migration going at once: the hold is gone and a pass completes, which the tick would not
    have started for an hour (0153 T5 (b)). **Then the password stops working by itself.** The run
    takes the app password back at the Nextcloud and puts an event in the source, so that the next
    pass has something to write. The pass says that the sign-in ended at the destination
    (0150 T1), the same link asks again with nobody pressing anything, and with a password that works
    it asks nothing from that moment, while the pass with it still has to run, and the event is
    copied. The job of the pass that was refused ends failed, as it is meant to: the run hands its id
    to the check of every job, which leaves out that one and wants it failed. The copies the passes
    made are removed from the demo target by their ledger ids before the rows go, and the event from
    the source.
    `scripts/a-door-and-a-grant-the-gate-walks.unit.test.ts` runs both sections and the next against
    a fake API, database and DAV server, this one with eighteen ways to go wrong;
  - an owner invites somebody by mail, and they join (workplan 0156 T3): the demo owner invites the
    run's own person as an admin, as the Team page does. The mail reaches that person and no other,
    in the inviter's name, with the address to sign in with and nothing in it that signs anybody in.
    A second invitation of that address is refused, and so is *Send again* right after it. They are
    offered the organisation with who invited them, join it, and stand on the Team page as an admin.
    Then the owner takes them out, and that organisation is shut to them;
  - an account its owner reconnects, and what was failing on it carries on (workplan 0094 T5): the
    owner saves an account at the demo Nextcloud, with an app password this run made there, and
    a migration of the demo calendar into it copies. Then the run takes that password back at the
    server. The next pass says that the sign-in ended at the destination, and *Accounts* says it of
    that account and of no other. The owner presses *Report a problem* under that failure (workplan
    0130), through the web app's own server and with a picture as large as the form takes. The mail
    that reaches support is read back: their words, every line of facts the form showed them first,
    their own address to answer to, and the picture byte for byte. That one mail is deleted again.
    Then the owner replaces the password there, as *Reconnect* and *Replace credentials* do: the
    answer names the migration as carrying on, *Accounts* says it no more, and the event that was
    waiting is copied. Its refused pass is told to the check of every job too, and what it added is
    taken back;
  - a person's own passwords on their grant link (workplan 0174 T8): five wrong ones and the lock
    after them, the right ones on a new link, and none of them in a log, an audit row or a try row.
    The owner then counts that mailbox, as *Review and start* does, and reads how much is in it with
    none of its folders named (ADR-0035 decision 5).
    `scripts/a-password-link-the-gate-types.unit.test.ts` runs the section against stand-ins;
  - one data type ended, one kept, and everything read back (workplan 0179 T10), on two
    migrations of its own from the demo CalDAV source: a task the run puts in the source is
    copied, *Read everything back* says it is done with that task verified and nothing missing.
    The task changes in the source and *Sync now* writes its copy again, and *What is confirmed*
    says that it was not checked until everything is read back once more (0117 T2), by its export,
    which names every item. *End* for one
    migration's calendar and *Keep copying* for the other's tasks are each read back from the API,
    and on the next tick the kept tasks run again and the ended calendar does not, while the tasks
    beside it do. Their runs are dated two days back in the database, so the tick, which comes
    every minute, finds both due. The task has changed in the source a second time by then: what is
    kept is past its switch, so that pass meets the change and overwrites nothing (ADR-0048). Each
    wait has a limit and says what it waited for; it takes one to two minutes, most of them the
    tick's. What it added is taken back, the copies before the migrations. That ends the last data
    type of both, so each is finished, and the owners of their organisation are mailed about it
    (workplan 0189 T22).
    `scripts/an-ending-nobody-pressed-on-a-real-stack.unit.test.ts` runs the section against a
    stand-in that keeps state, once as it should be and once per fault;
  - the mails that what it did has to cause, read from the stack's own mail catcher, which
    delivers nothing: a request for access, the two finished migrations above, and the close of an
    organisation of its own, which mails the operator (workplan 0144 T8) and its own owner
    (workplan 0189 T22). The catcher keeps what earlier runs sent, so all that is searched for is
    this run's own: made from the clock to the second, or the id of something the run made.
    `scripts/the-mail-the-issuer-could-not-send.unit.test.ts` reads every search for that, and
    `scripts/a-mail-an-earlier-night-answered-for.unit.test.ts` runs the close and its mails
    against stand-ins, with earlier nights' mails in the catcher.

  The worker's log from the start is kept as `smoke-managed-<run>-worker.log` and redacted with
  the rest of the evidence. `scripts/smoke-managed-verdict.unit.test.ts` runs each of these
  branches against stubs. **The stack's memory** is sampled from the smoke's start with
  `docker stats --no-stream`, every 15 s (`SMOKE_MEM_EVERY`), for the containers named after
  the compose project. Before the verdict the smoke prints each container's highest value and
  when it was sampled, and the sum. Only the used part of each reading is kept, never the limit,
  which for a container with no cap is the host's memory. The readout never decides the verdict.

  **A branch's migration stays on the stack after its run** (workplan 0179, §2.3). The gate
  brings the branch's own stack up on the long-lived stack, and the API applies both migration
  chains at start, the shared one (`packages/ledger/migrations`) and the managed one
  (`packages/managed/migrations`) (`apps/api/src/index.ts`). From then on, `main`'s nightly and
  every other branch's run carry an older highest migration than the database, and their API
  refuses to start on the downgrade guard (`packages/ledger/src/migrate.ts`) until the migration
  is on `main` and they take `main` in. So a pull request that adds a migration to either chain
  runs its managed E2E last, when it is otherwise ready, and merges soon after: before the next
  03:30 UTC nightly, and before another branch's managed E2E is dispatched. Two branches that
  each add a migration run theirs one after the other, the second after merging the first. It
  is the same order as a Nextcloud pin's move
  ([managed-bring-up.md](managed-bring-up.md), *Nextcloud's pin moves one way*).
- **Before a release tag, and so before a deploy to live** (workplan 0141 T14): the newest
  two *scheduled* runs of `e2e-managed.yml` on `main` both ran the commit being tagged and are green on every attempt,
  with no night missing, and the four scheduled `e2e.yml` runs of those nights ran it and are
  green too. A dispatched run does not count, and a red scheduled run starts the count again.
  T14 is the one statement of it; `scripts/release-nights.mjs` reads it, and the Release
  workflow refuses to tag a commit it does not hold for. Where the owner waives those nights,
  Release still refuses a commit without one green run of each of the two, for which a dispatched
  run counts (`docs/release.md` §1, since 2026-12-23). A tag pushed by hand is the owner's
  break-glass, with the acceptance written in the deploy log.
- `e2e-live-target.yml` — nightly (04:30 UTC) and on dispatch, on the machine: the soft lane against
  a target we do not host. Red means investigate; it never runs on a pull request, so it blocks
  nothing. It runs only when the repository variable `LIVE_TARGET_ARMED` is `true`. Unarmed, its job
  is skipped and the run ends *skipped*, never green (until 2026-12-23 it found nothing configured,
  said so in its log and ended green); armed with nothing configured, it is red. Step H of
  `docs/soverin-supervised-run.md` arms it. Held by
  `scripts/a-lane-that-stood-down-is-not-green.unit.test.ts`.
- `clock-watch.yml` — daily (06:41 UTC) and on dispatch, on a GitHub-hosted runner: the clocks
  nothing else warns about. It reads the certificates `app.`, `id.` and `status.ownpace.eu`
  serve; `www.ownpace.eu`'s and its `security.txt` `Expires` once the repository variable
  `CLOCK_WATCH_SITE` is `required`; and the Entra client secret's date from
  `CLOCK_WATCH_ENTRA_EXPIRES`. It keeps one issue open while a certificate has fewer than 14
  days left or does not verify, while `security.txt` lacks exactly one `Expires`, while
  either of the others has fewer than 30, or while the outside probe's last green run on `main`
  (`exposure-probe.yml`, below) is older than 14 days, and closes it when none of that holds.
  While the secret has no date recorded, every run fails and the issue says so (both since
  2026-12-23). With fewer than 7 days left on a date, and once it has passed, the run fails too,
  every day until a later date is read (since 2026-12-30). The OTA names
  are reported, never counted, and a clock it could not read fails the run and leaves an open
  issue as it is. Its log names names and dates, never an address.
- `exposure-probe.yml` — dispatch only, never scheduled, on a GitHub-hosted runner: the probe
  from outside, run once after each deploy of live. It tries every port the two stacks, the site and the demo publish, derived from
  the files, on the addresses the production and OTA names resolve to, and passes when only 443
  answers on the production names, over TLS, with live's issuer, and each of `app.`, `id.`,
  `status.` and `www.ownpace.eu` answers a visitor's first page itself, not a sign-in page in
  front of it, and live's form that founds an organisation, `/ui/login/register/org` at
  `id.ownpace.eu`, answers 404. A port that answers on the front is asked what it is (since
  2026-12-25), and fails when the answer is one of live's own services: PostgreSQL, a certificate
  from Caddy's own local CA (the one the Trigger.dev dashboard's TLS front presented until
  alpha.18), a build stamp as the app and the API give one, the sign-in service's own issuer,
  the status page's own list, or a page that names Ownpace; any other answer is a note, since the
  front is a shared proxy that holds ports for others. Its log names names and ports, never an address.
- `idp-pin-watch.yml` — weekly (Mondays 06:23 UTC) and on dispatch, on a GitHub-hosted runner:
  every pin Dependabot cannot see, each against its upstream. The
  identity provider's pin in `managed.yml` against upstream's newest release of the same major;
  `packageManager` against the newest pnpm of its major; and the TypeScript split's exit. (The
  rows for Trigger.dev, ClickHouse and the tasks' Node went with alpha.18: each now reports
  current once, with a sentence that says why, so its issue closes, and then nothing.) Each of those keeps one issue open while it is behind, says a newer
  release in a comment, and closes the issue when the pin catches up. Every other image line of
  `managed.yml`, `dev.yml` and `www.yml` (Dependabot reads no file in `deploy/compose`), the
  busybox copies in its scripts, Stalwart's copies, GoAccess, the Trivy and the osv-scanner the scan
  runs, the gitleaks `ci.yml`'s `gitleaks` job runs (against upstream's git tags), the Atlas
  release `ci.yml`'s migration-lint downloads by URL and checks by its SHA-256 (against the community
  image's tags on Docker Hub, since upstream's git tags miss most releases), the stalwart-cli
  release `ci.yml`, `e2e.yml` and `e2e-managed.yml` install the same way (against upstream's git
  tags), the BuildKit and SBOM generator images `images.yml` names in its actions' inputs
  (against the digest of the channel each action ran before, `buildx-stable-1` and `stable-1`;
  binfmt's too, against `latest`, until the emulator left on 2026-12-06), the hadolint
  image `hadolint.yml` runs (against Docker Hub's tags of its shape and major), the Semgrep image
  `semgrep.yml` runs (the same way), the Schemathesis image `schemathesis.yml` runs (the same
  way), the zizmor image `zizmor.yml` runs (against ghcr.io's tags of
  its shape and major), the squawk release `migration-locks.yml` installs (against upstream's
  git tags), and `github/codeql-action`, every copy `codeql.yml`, `semgrep.yml` and
  `security-scan.yml` run, held to one commit, named with the CodeQL bundle that release ships
  (against upstream's git tags; Dependabot proposes the move) share one summary issue (the MinIO row in it, and the tasks' prebuilt base's, went
  with alpha.18); another image a script there
  runs is not compared (none today: `db-roles.sh` reads its client from `managed.yml`). Against a registry a tag is compared, never a digest: a
  rebuild under the same tag is the image scan's to report. The exception is `www.yml`'s nginx,
  which is compared with `apps/web/Dockerfile`'s FROM by tag and digest, so a digest-only move of
  the web image's base lists `www.yml` too; since 2026-12-02 that nginx is a build here, and the row
  reads its Dockerfile's FROM (`deploy/compose/nginx/Dockerfile`), which Dependabot moves in an
  entry of its own. It moves nothing: each issue gives the route for the
  move. A row that cannot read its upstream, or finds its pin ahead of every
  tag listed, fails the run and never closes an issue.
  The cosign `images.yml` signs with, and `release.yml`'s verify job and `e2e.yml`'s upgrade gate
  check with, is a routine row too, since each step names it (`cosign-release:`) and Dependabot
  moves only the installer: the three copies are held together. Left to cosign-installer's
  default, it would be a status line in the summary issue and open nothing.
- `nextcloud-second-major.yml` — Mondays 05:17 UTC, on a push to `main` that touches the code
  the Nextcloud suites exercise, on a pull request that changes the leg or an integration test, and
  on dispatch; on a GitHub-hosted runner, never a required check: the suites that talk to Nextcloud against the
  major the demo does not run (see "The second Nextcloud major" below).
- `images.yml` — the four application images (api, web, selfhost and the worker), each platform
  on a runner of its own, `ubuntu-24.04` and `ubuntu-24.04-arm`, with nothing emulated (since
  2026-12-06; a pull request built amd64 alone until then): a build-only check of both on a pull
  request that touches a Dockerfile, `deploy/` or the workflow; on `main` and on `v*` tags each
  platform pushed by digest, and `publish` joins the two under the image's tags, signs the index
  and reads its SBOMs back. On such a pull request only, `build (postgres, amd64)` and
  `build (postgres, arm64)` also bring up `dev.yml`'s postgres and then the appliance's, each on a
  runner of its own platform without their images, so compose builds `deploy/compose/postgres` and
  `deploy/selfhost/postgres` there, and check that each is that platform's and runs as uid 70
  without gosu; they publish nothing. The appliance's starts on the
  volume an existing appliance has, one the official image initialised as root, and must read
  back the row written there. (On both platforms since 2026-12-18, when Alpine's aarch64 index did
  not yet serve a version its x86_64 index did: until then one amd64 leg built them, and of a pull
  request's checks only the image scan's legs built them on arm64.) `pgbouncer` builds the pooler's
  image the same way, and `nginx` the
  website's (`deploy/compose/nginx`, since 2026-12-02), each started as its compose file runs it and
  asked with its healthcheck, on amd64 and arm64. (Until alpha.18
  the workflow also built Trigger.dev's webapp and supervisor, the plane's socket proxy, TLS front
  and Redis, and the tasks' prebuilt base, with a job that checked its pin; they went with the
  plane, workplan 0167 T9.)
- `script-images.yml` — the images a script builds for itself (today GoAccess, which
  `deploy/compose/site-visits.sh` builds from `deploy/compose/goaccess/Dockerfile`): an
  arm64 build-only check, `Build (<directory>)`, on a pull request that touches that directory or
  the workflow, Dependabot's move of its Alpine pin included. It pushes nothing.
- `hadolint.yml` — on every pull request, on a push to `main` and on dispatch, on a GitHub-hosted
  runner, a required check by its job's name, `hadolint`, in the repository ruleset that holds
  `main`'s required checks since 2026-12-12: hadolint 2.16.1, by the tag and index
  digest `HADOLINT_IMAGE` names, over every Dockerfile git lists (found as
  `a-dockerfile-that-ends-as-root` finds them), one run per file with no network and the checkout
  read-only, with `.hadolint.yaml`, which ignores DL3008 and DL3018 (no exact apk or apt versions,
  the owner's decision of 2026-11-19) and nothing else. `hadolint` writes each file's findings to
  its summary, a finding that guard's EXCEPTIONS or `KNOWN_FINDINGS` explain (both in
  `scripts/hadolint-report.mjs`) marked known with its reason. **A finding neither explains fails
  it**, on every event, with an error annotation at its file and line: fix the line, or record
  why it stands. It was report only until the two Trigger.dev Dockerfiles had had their pass;
  alpha.18 removed them, and it blocks since alpha.31. A Dockerfile left unlinted is a warning on
  a pull request and fails the run on a push or a dispatch, where the run is the record.
  Held by `scripts/a-dockerfile-that-ends-as-root.unit.test.ts`, which runs the report against a
  stubbed docker.
- `semgrep.yml` — on every pull request, on a push to `main` and on dispatch, on a GitHub-hosted
  runner, a required check by its job's name, `Semgrep`, in the repository ruleset that holds
  `main`'s required checks (workplan 0163 T3 and T5, the owner's decision D3 of 2026-11-20):
  Semgrep 1.190.0, by the tag and index digest `SEMGREP_IMAGE` names, over the checkout, mounted
  read-only, with eight rules fetched from Semgrep's registry by id (`RULES` in
  `scripts/semgrep-report.mjs`; no copy of a rule is kept here) for the classes an outside,
  read-only check of 2026-11-20 listed: a regular expression built at run time, a path joined from
  a value, the browser sent to an address a function returned, a React link to an address from a
  value, and three more that found a spot each when workplan 0163 measured Semgrep on this tree.
  `Semgrep` writes each rule's spots to its summary, a spot `KNOWN_FINDINGS` explains marked known
  with its reason. **One rule blocks** (T5): a spot of `run-shell-injection`, which reports nothing
  on `main` and, a YAML rule without taint mode, never reaches the taint analysis's time limit,
  fails it on every event, marked as an error on its line. Nothing in the tree can excuse or hide
  one: no `KNOWN_FINDINGS` entry, no inline `nosemgrep` comment (Semgrep runs with
  `--disable-nosem`), and no `.semgrepignore`, which the checkout may not track at any depth. Every
  workflow and action file the checkout tracks must be among what Semgrep scanned, so one its
  built-in ignore list leaves out (`build/`, `vendor/`, `test/` and the rest, at any depth), one
  over its size limit, a link or an upper-case extension is a scan that did not finish, by name.
  Semgrep's per-file time limit and a file it could not parse are notes in its report; a note on a
  workflow or action file, or on no file naming the rule that blocks, is a scan that did not
  finish, and a note on other YAML (the lock file, compose files) is a note. The other rules report
  only: a spot of one that may block, which no entry explains, is a warning on its line and fails
  nothing. `react-href-var` reports nothing on `main` either and does not block yet: it is a taint
  rule over JavaScript and TypeScript, and `main`'s runs read places only in part where it timed
  out. It runs Semgrep with `--time` and lists each place Semgrep's taint analysis timed out in,
  where a spot can be missing, marked on its line where a rule that may block can have timed out;
  a place counts against the rule Semgrep names when it names one alone, and otherwise against each
  rule whose languages include the file there. A scan that did not finish fails it on every event,
  since on a pull request it vouches for the rule that blocks: so does a place where a rule that
  blocks can have timed out, a report without the timing section, and a registry that does not
  answer when the rules are fetched, which fails a pull request until a re-run. The rules are
  fetched by id and not pinned, so a rule renamed or withdrawn upstream fails every pull request
  and a re-run does not help, and an upstream edit to `run-shell-injection` changes what blocks
  with no change in this repository. On a push to `main`
  the spots of the six rules that may block go to code scanning, also when the rule that blocks
  failed the job, and the two ReDoS rules' spots stay in the summary only; never from a pull
  request. Each other rule becomes blocking, one at a time, once it reports nothing on `main` and
  its time-outs leave `main`'s runs finished; the two ReDoS rules, `detect-non-literal-regexp` and
  `detect-redos`, never do. Held by `scripts/a-finding-only-an-outside-check-saw.unit.test.ts`,
  which runs the report against a stubbed docker.
- `codeql.yml` — on a push to `main`, weekly (Wednesday) and on dispatch, **never on a pull
  request**, on a GitHub-hosted runner, **report only and never a required check: it blocks
  nothing** (workplan 0178 T5, the owner's D1 (a) and D8 (a) of 2026-11-26). CodeQL's default suite
  for JavaScript and TypeScript, by `github/codeql-action` at the commit `semgrep.yml` and
  `security-scan.yml` upload with, and the CodeQL bundle that release ships (`tools: linked`, never
  the runner's cached CodeQL). It follows a value
  from a request across files and functions, which Semgrep's free engine cannot, and uploads every
  alert to code scanning beside Trivy's and Semgrep's. No alert fails it, the two ReDoS queries'
  included, until workplan 0178 T6 has read the first list; a query blocks later only through a
  report that fails on that query alone (T9). `scripts/codeql-report.mjs` writes the alerts to
  the summary as counts by query only (a run's summary is public here, and each alert, with its
  file and line, belongs in code scanning, which only people with write access can read), and fails a scan that did not finish: no SARIF, a file CodeQL could not
  extract, or a source file the checkout tracks that is not among the files CodeQL says it
  extracted, since CodeQL parses TypeScript with its own compiler and not this repository's
  TypeScript 7. The tests are left out since 2026-12-24 (`.github/codeql/`): they type bad input on
  purpose, and none ships. **Its proof:** dispatched with `proof`, it also reads the known-bad fixture in
  `scripts/fixtures/codeql-known-bad` (which the ordinary run leaves out,
  `.github/codeql/codeql.yml`), uploads nothing, and is red unless `js/sql-injection` and
  `js/reflected-xss` are both reported there. Held by
  `scripts/a-flow-across-files-nothing-followed.unit.test.ts`.
- `schemathesis.yml` — **Schemathesis against the API: on every pull request and on dispatch,
  where an operation either of two checks flags fails the job; nightly on `main`, report only**
  (workplan 0178 T7 and T8, the owner's decisions D3 (a) and D4 (a) of 2026-11-26). A leak the
  second identity reads (below) fails it on the same runs. The two are
  `ignored_auth`, an operation the description secures that answered without a valid sign-in, and
  `not_a_server_error`, an operation that answered with a server error. They block on a pull
  request since 2026-12-19: D4 asked for 14 quiet nights on `main` first, and the nineteen scheduled
  runs there from 2026-11-29 to 2026-12-18 flagged no operation under either. The scheduled run on
  `main` alone fails on nothing it finds. A dispatch fails as a pull request does, so that one
  reading has one verdict under the one check name: the job is `Schemathesis` on every event, a
  required check is matched by its name, and a dispatch on a pull request's branch reports on that
  pull request's own commit, where a green one would lie over the pull request's red one. The two
  conformance checks and the second identity's other verdicts fail nothing on any event. Its job's name,
  `Schemathesis`, is to be a required check
  (below), so its `pull_request` trigger has no `paths:` filter, and a docs-only pull request runs
  it too; what the scan reads is not one directory either, since it runs the API from the
  checkout. A pull request is scanned as the night is, with the same checks, phases and cap: the
  whole job took about two minutes in the last twelve scheduled runs, inside the five the plan
  allows a pull request, so the smaller cap the plan foresaw there is not taken. On a GitHub-hosted
  runner only, never the self-hosted one, and never against the managed E2E's stack, the live
  service or the acceptance stack. The job composes its own stack, every container of it in one network namespace
  with nothing but loopback (Postgres with `--network none`, the rest joined to it), so nothing
  reaches past the runner: Postgres from `deploy/compose/postgres/Dockerfile`'s base, the API from
  the checkout on `apps/api/Dockerfile`'s base, both migration chains and the demo seed's two
  organisations (`apps/api/src/scripts/seed-managed.ts`), the API connected as `app_user`, local
  sign-in with a signing secret the run makes and masks, and tokens it signs for the seeded
  owners. The API is started with `API_MAX_REQUESTS_PER_MINUTE` raised for the scan
  (`SCAN_API_REQUESTS_PER_MINUTE`): it limits every `/api` request per address, 1,200 a minute by
  default (workplan 0178 T6), and the scan sends about ten thousand a minute from one, so at the
  default most of it would be answered 429 and test nothing. Raised, not switched off: the limiter
  runs as it ships. It reads no repository secret. The API needs nothing else to start, so no fake is
  composed. Its jobs database is the same Postgres: the jobs role from
  `deploy/compose/jobs-role.sql`, as the bring-up makes it, with a password of the run's own, and
  pg-boss's queues installed by the worker's own runner, so a sync or a cutover is enqueued for real
  (the jobs wait; nothing works them). Schemathesis 4.36.5, by the tag and index digest `SCHEMATHESIS_IMAGE` names, scans
  every operation of `apps/api/docs/openapi.yaml`, with a token and without, for `ignored_auth`,
  `not_a_server_error`, `status_code_conformance` and `response_schema_conformance`, at most 100
  cases per operation. One answer from 500 up is right there and is no finding (`OUT_OF_REACH` in the
  script): the VAT check's 503, since it asks a service of the European Commission and this stack has
  no way out. A 500 there still is one. **The proof runs first**: the same scan against
  `scripts/fixtures/schemathesis-known-bad/`, a server with one secured operation that answers
  without a token and one that answers 500, must flag both, or the API's scan is not believed. A
  scan that did not finish fails the job on every event (an image unpulled, the stack not up, a
  report missing or stopped early, an operation untested, or the proof not holding): on a pull
  request the job vouches for the two checks, and a scan that did not finish vouches for nothing,
  so a registry that does not answer fails a pull request until a re-run. Its summary counts
  each check and names no operation of the API under any of them, since the summary is public:
  an operation `ignored_auth` flags may be a door that answers without sign-in, and the rest are
  put to the owner first. A blocked pull request's summary says so first, with the count under each
  check that blocks and the run's seed, and names no operation either. **To see them**, run
  `scripts/ask-every-door.mjs`: with a Postgres on the machine and no containers it makes the same
  stack (`eval "$(./scripts/local-pg.sh up)"`), asks every operation with made-up requests, and names
  what answered from 500 up, with the request and the line of code. It is a search of our own, so
  `--seed` is not the run's. To have the run's own requests, run Schemathesis on a stack like that one
  with `--seed <the run's seed>`. Hand a real one to the maintainer privately. `--doors` names the
  operations that no request got through: those the scan tries for their refusals alone. A dispatch of the workflow with `seed` repeats a run and gives its verdict again, and
  names no operation either: it says whether a fix took, not which operation to fix. **A re-run is
  another scan**: only a dispatch can give a seed, so a re-run of a pull request's job draws a new
  seed and may not reach the input that found the fault, and a green re-run is not a fix. The
  other way round, a fault already on `main` that one seed in many reaches can fail a pull request
  that did not make it; that one is the maintainer's to hear privately (SECURITY.md). **The second
  identity** (workplan 0178 T10, D7 (a)) runs in the same job, on the
  same stack, before Schemathesis scans the API (whose deletes, signed as the first organisation's
  owner, take its seeded rows away): `scripts/another-organisations-ids.mjs` asks every secured
  operation that takes an id for the first organisation's ids with the second organisation's
  owner's token, by the path and by the `x-ownpace-tenant` header, and each must refuse (401, 403
  or 404). An answer whose body carries one of the first organisation's ids or its owner's address
  is a leak; an answer without any is counted as answered without refusing; anything else (a 400
  on a body checked first, a 409, a 429) is neither. An operation with a path parameter the seed
  makes no id for is not asked, and is listed as such. Its proof runs first, against the fixture's
  `another-organisation.yaml`: a door that serves whichever organisation the path names must be
  read as a leak, and one that refuses as a refusal. **A leak fails the job as the two checks do**,
  on a pull request and on a dispatch, since 2026-12-23 (workplan 0178 §7: once quiet, and the 26
  scheduled runs on `main` from 2026-11-27 to that day read none; until then it was a warning in a
  green job). At night on `main` it is a warning. What it asks comes from the description and the
  seeded rows, not from the seed, so a re-run asks the same, and to see which door it was, run
  `scripts/another-organisations-ids.mjs` on the stack of your own described above. Every verdict is
  counted and no operation of the API is named in the summary.
  Held by `scripts/a-scan-that-tried-the-running-api.unit.test.ts`, which runs the report against
  a stubbed docker; its pin is the pin watch's row `schemathesis/schemathesis`.
- `migration-locks.yml` — on a pull request and a push to `main` that touch either migration chain,
  the workflow or its script, and on dispatch, on a GitHub-hosted runner, never a required check
  (workplan 0165): squawk 2.75.0, the static musl build from its GitHub release, checked by its
  sha256 for both architectures before it runs, over every file of both chains, one run per file,
  each read as one transaction (`--assume-in-transaction`, as `runMigrations` applies it) on
  Postgres 18. `squawk (report only)` lists in its summary every finding in a migration file the
  change adds or changes, with a warning on its line, and counts the rest per rule as history,
  since an applied migration never changes. The two CONCURRENTLY rules are marked as rules no
  migration here can meet. No finding fails it, nor a file squawk could not read, which is listed
  and warned about. Held by `scripts/a-lock-a-migration-takes.unit.test.ts`, which runs the report
  against a stand-in squawk, and `scripts/a-pin-that-knows-it-is-behind.unit.test.ts`, which runs
  the install step.
- `zizmor.yml` — on every pull request (since 2026-12-23; until then only one that touches
  `.github/` or an action file), on a push to `main` that touches either and on dispatch, on a
  GitHub-hosted runner, a check that could be required and is not (below): zizmor 1.33.1 since
  2026-11-23 (1.32.0 from 2026-11-21), each moved to on purpose, where the outside check of GEN-26
  runs 1.30.1, by the tag and index digest `ZIZMOR_IMAGE` names, over the whole checkout (every
  workflow, any action file, `dependabot.yml`), offline (`--offline`, no network, no token) and
  read-only, with `--config .github/zizmor.yml`, whose one setting holds `dependabot-cooldown` to
  Dependabot's three days, and `--no-ignores`, so nothing in the tree can turn a rule or a location
  off.
  `zizmor` is BLOCKING: any finding fails it, and it writes zizmor's report to its summary. Held
  by `scripts/a-workflow-zizmor-would-flag.unit.test.ts`, which also holds every cache-aware step
  in a workflow a tag starts to turning its cache off the way zizmor's `cache-poisoning` audit
  reads it. After the audit, and after a red one too, the same zizmor runs once more with
  `--persona auditor` and `--format json-v1`, REPORT ONLY (workplan 0163 T1, the owner's D2):
  `scripts/zizmor-secrets-report.mjs` lists each secret a job reads while it names no GitHub
  environment (`secrets-outside-env`, shown only under that persona since zizmor 1.24.0) in the
  summary and as a warning on its line. The persona's other findings are counted, not listed, and
  the step fails only when zizmor did not finish. Held by
  `scripts/a-secret-no-environment-holds.unit.test.ts`.
- `windows-payload.yml` (dispatch, and on v* tags; builds the Windows appliance payload). Its
  `smoke` job runs Phases 1 and 2 of `docs/windows-appliance-runbook.md` on a hosted
  `windows-2025` runner, against the very upload `build` made. Then it upgrades the previous
  release's payload to it in place (workplan 0181 T5). It finds the newest published release not
  above this build's version and not this build, on every page of the releases API, with the
  job's read-only token. It holds that release's zip to the digest GitHub lists for it, so to the
  zip the release carries now. It writes 1,000 items beside that release's own mapping rows with
  that release's own `node.exe` and PGlite, and has this build start on the same data root. This
  build reads the same items with its own engine, by a digest of every column they are written
  with, and each engine is held to its directory's PostgreSQL version. The step summary says
  which path ran, read from `PG_VERSION`: the plain upgrade, or a carry-over to a newer
  PostgreSQL, where the kept directory and the way back are checked too. Held by
  `scripts/a-zip-no-windows-had-started.unit.test.ts`, which reads the steps as they run,
  comments left out.
- `release.yml` — dispatch only, from `main`, on GitHub-hosted runners only; never a required
  check, since it has no pull-request trigger. It cuts a release tag and publishes it in order
  (`docs/release.md`): a preflight that reads the record, the owner's approval, Security Scan on
  exactly the commit, the tag, Security Scan, `images.yml` and `windows-payload.yml` dispatched on
  the tag, and a verify. It dispatches `security-scan.yml` with `image_scans: false`, so those runs
  are the repository scan alone; a hand dispatch keeps the image scans.
- `no-committed-artifacts.yml` — PR guard against committed `node_modules/`, build outputs, local
  DBs, and `.env`.

**Required status checks** on `main`, as this repository intends them, are eight: `ci-complete`,
`security-scan`, `Trivy`,
`Check for committed artifacts`, `Semgrep`, `image-gate`, `hadolint`, and `Schemathesis`.
A repository ruleset on `main` holds the first seven, not classic branch protection, whose required
checks are off: `Trivy` from GitHub Advanced Security, the other six from GitHub Actions, with
branches up to date before merging. Semgrep (workplan 0163 T5) and `image-gate`
(`security-scan.yml`, the owner's *"Scan 2: a"* and *"6. Yes"* of 2026-12-02, workplan 0119) were in
it by 2026-12-02, and `hadolint` (`hadolint.yml`, blocking since alpha.31) joined on 2026-12-12,
each the owner's step in that ruleset. `Schemathesis` (`schemathesis.yml`, two of its checks
blocking on a pull request since 2026-12-19, workplan 0178 T8) joins them the same way: the owner
adds it to that ruleset, with GitHub Actions as its source, once the change that made it block has
merged, and until then a red `Schemathesis` shows on a pull request and does not stop its merge.
Each reports on every pull request, with no `paths:` filter, as a required check must: one that
never reported would leave every merge waiting.
`ci-complete`
aggregates every job in `ci.yml`, so require it rather than the individual jobs — but it can only
`needs:` jobs in its own file, which is why the other seven (from `security-scan.yml`,
`no-committed-artifacts.yml`, `semgrep.yml`, `hadolint.yml` and `schemathesis.yml`) have to be
required separately. Requiring `ci-complete` alone silently un-gates them.

**What `ci-complete` requires: every gate that should have run, run and passed.** For each job in
its `needs`, `SHOULD_RUN` in `ci.yml` states whether that job should have run for this event and
this change — the job's own `if:`, and `true` for a job with none. A job that
should have run must end in `success`; a job that had no reason to run must end in `skipped` (or
`success`); anything else fails the run, whatever GitHub calls it. `detect-changes` is always
expected, because when it does not succeed everything it gates is skipped for the wrong reason;
and when it does succeed, each of its outputs (`any_changed`, `migrations_changed`) must say
exactly `true` or `false`, because a missing or empty one reads as "nothing changed" to
`SHOULD_RUN` and to every gated job's own `if:` alike. So a docs-only change, where
`detect-changes` succeeded and said `false`, passes with the test jobs skipped and named in the
summary, and so does a push, where `commit-convention` does not run. A list of failure words
would not do: GitHub has reported a job no runner picked up as **`abandoned`**, a value its
documentation for `needs.<job_id>.result` does not list. `ci-complete` carries no
`continue-on-error` and its deciding step no `if:`, and a guard refuses either. Changing a job's
`if:` or `needs:`, adding a job, or adding an output to `detect-changes` means changing
`ci-complete` in the same commit:
`scripts/a-run-that-was-cancelled-and-called-green.unit.test.ts` runs `ci-complete`'s steps
against recorded runs, that `abandoned` one among them, and every event and change, and goes
red when the two disagree.

Do **not** require `integration-tests (ubuntu-24.04, 1)` or another of its legs, nor
`build (api|web|selfhost|worker, amd64|arm64)`, `publish (api|web|selfhost|worker)`,
`build (postgres, amd64|arm64)`, `build (pgbouncer, amd64|arm64)` or
`build (nginx, amd64|arm64)` from `images.yml`, nor `DAV suites on the second Nextcloud major` from `nextcloud-second-major.yml`,
nor `Build (deploy/compose/goaccess)` from `script-images.yml`.
None is reported at all on some
pull requests —
a skipped matrix job reports once under its `name:` as the file writes it, `${{ … }}` and all,
and the other three workflows have a `paths:` filter — so a docs-only PR blocks forever on "Expected — waiting
for status to be reported", with nothing queued in Actions to explain it. Full rationale is the
`SCOPE:` comment above `ci-complete` in `ci.yml`. `Semgrep` from `semgrep.yml`, `hadolint`
from `hadolint.yml` and `Schemathesis` from `schemathesis.yml` are to be required, by the same rule
turned round: each reports on every pull request, with no `paths:` filter, and fails on a finding
(since workplan 0163 T5 for one of Semgrep's rules, since alpha.31 for a hadolint finding that is
not known, since workplan 0178 T8 for an operation either of Schemathesis's two blocking checks
flags, and since 2026-12-23 for a leak its second identity reads). `zizmor` from `zizmor.yml` could
be required as well: since 2026-12-23 it has no `paths:` filter either, so it reports on every pull
request, in about seventeen seconds, and any finding fails it. Nobody has decided that it is; that
is the owner's step in the same ruleset.

**Every job says when to give up.** Each job of each workflow names a `timeout-minutes`, a whole
number in the file, and none names more than 90, except `release.yml`'s `publish-images`, which
waits up to 140 minutes for the Images run on a tag. A job that names none has GitHub's 360. Fifteen
had none until 2026-12-18: every job of `ci.yml`, `e2e.yml`'s gate, `images.yml`'s `build`, the
`security-scan` job and the artifact check. On 2026-12-13 the push run of `main` lost
`integration-tests` 51 minutes into a job that takes 13, and it ended then only because GitHub
noticed that its runner had stopped answering. Each of the fifteen now has about three times what
it usually takes, at least twice its longest run that passed, and never under ten minutes, read
from the runs created from 2026-12-08 to 2026-12-18; the comment beside each limit gives the two
figures and what else the limit leaves room for. Ten and not five, because a connection to GitHub
can wait five minutes and then succeed: on 2026-12-18 a checkout and two downloads of a release's
archive did, `git` or `curl` gave the connection up after five minutes, the next attempt had its
answer within seconds, and each job passed. A limit of five minutes cancels a job in that wait.
`gitleaks` and `security-scan`, which fetch two archives and four that way, have 15, which outlasts
two. At its limit GitHub cancels the job, which no gate reads as passed, and the steps that say
`if: always()` still run.
`scripts/a-job-with-six-hours-to-hang.unit.test.ts` fails on a job with no limit, on one over the
ceiling, and on one of the fifteen moved under its measured room, so a new job arrives with its
number.

**No `pull_request` trigger filters by base branch**, and a guard holds that —
`every-pr-gets-checked.unit.test.ts`. A `branches: [main]` filter gives a pull request opened
against any other branch *no checks at all*. That is the same "Expected — waiting for status to be
reported" trap as the paragraph above, reached from the other direction and harder to see: a
stacked pull request reports nothing, and when the branch beneath it merges GitHub retargets it
to `main` with a `pull_request.edited` event, which is not in the default activity set — so still
nothing runs, and only a fresh push escapes. A `paths:` filter stays allowed because a workflow it skips is one whose
subject the PR did not touch, and the honest response is to leave that check out of branch
protection. A `branches:` filter cannot be rescued that way: the check is required and unreportable.

Removing it does not widen what runs on the self-hosted runner. Every `runs-on` in `ci.yml` sends
only a push there, never a pull request, whatever its branch, so pull requests from anywhere still
run on GitHub-hosted runners — and `push` keeps its `branches: [main]` filter, which is what makes
that true.

Runners: on a pull request every `ci.yml` job is GitHub-hosted, with integration on both
`ubuntu-24.04` and `ubuntu-24.04-arm` for every code-changing pull request, three runners each;
after merge to `main`
the same jobs run on arm64 alone, the two suites in the same shards (one run of each on the
self-hosted runner). During the alpha that is GitHub's hosted `ubuntu-24.04-arm`, for
`security-scan.yml`'s push scan too, and a
dispatch of either on a branch runs its push jobs there, to prove that path before a merge. The
repository variable `CI_PUSH_ON_SELF_HOSTED`, set to `true`, sends the push jobs back to the
self-hosted arm64 runner; `scripts/a-merge-that-ran-beside-the-socket.unit.test.ts` holds both
states. Image builds are
GitHub-hosted, and e2e runs only on the self-hosted runner, which executes trusted workflows only.
The `integration-tests` job,
`e2e.yml` and `e2e-managed.yml` install `stalwart-cli` as a host binary for their provisioning
phases, by one step word for word: a named release (v1.0.14), each architecture's archive checked
by its SHA-256 before anything is unpacked, and the version the binary prints.

**When Docker Hub refuses a runner.** Of the 237 CI runs from 5 October to 24 December 2026 that
failed or needed a second attempt, three did so because Docker Hub gave a runner no image, and no
test had run: once on 25 November, and twice on 24 December, with a page meant for a browser. Two
things stand against it since that day. On GitHub's own machines `integration-tests`,
`migration-lint` and the second Nextcloud major have Docker ask Google's copy of Docker Hub first
(`scripts/docker-hub-copy-first.sh`), and Docker Hub for what the copy has not got. The images are
named by their digest, so the copy can give no other one. The script restarts Docker, so it refuses
on the self-hosted runner, whose Docker also runs the live service. And the set-up asks again
(*Integration tests*, above). A leg in which a test skipped itself is red: each leg's report is read
after its tests.

**How long a pull request waits (read on 2026-12-23).** For `ci-complete`: the other required
workflows end within two and a half minutes, in the median of the last twelve passing runs of each.

| What was read | What it took |
|---|---|
| CI, ten pull requests while the suites still waited for each other | 23m43s in the median, 20m54s to 24m53s |
| CI, the first three after the suites started together | 10m24s, 11m42s and 11m57s |
| The longest path of those three | `detect-changes`, 20 s; then the first of three integration shards, 9 to 11 minutes where the other two took 3 to 4 |
| The three integration shards with their files dealt by the seconds they take (1, below) | 5 to 6½ minutes each |
| The longest test files | integration: 260 s and 180 s, both in that first shard, of some 630 s for all 127; unit: 279 s, 155 s, 139 s and 129 s |
| Setting up, in every job that installs | 25 to 30 s: checkout 3 to 8, pnpm 5 to 7, Node 5, the store 3, `pnpm install` 5 to 8 |
| Pulling and starting the containers, on every integration runner | 45 to 75 s |
| *Upload coverage* and *Upload reports*, on each of the 14 runners | 14 to 34 s, nearly all of it a search of the whole tree for `**/coverage/` and `**/reports/`; the second found nothing on any of them |
| Jobs of one push to a pull request | 32 and 43, in 84 and 91 minutes of runner time; at most 20 of this repository's jobs ran at once |

What helps most, in this order:

1. **The integration tests, dealt by the seconds they take** (`vitest.shards.ts`, done that day).
   vitest deals files by the hash of their paths, as many to each shard, and had put the two longest
   into one. No runner was added.
2. **The longest unit test, cut in two.** `scripts/a-deploy-from-a-named-tag.unit.test.ts` takes
   279 of the seconds of its shard by itself, so no split of the files goes below it.
3. **The two upload steps, by a folder's name.** `coverage/` is where vitest writes, and nothing
   writes a `reports/`. That is 15 to 30 s off every runner of the two suites. (Since 2026-12-24 the
   integration tests write `reports/integration.json`, and their step names that folder.)

More shards are not free. GitHub runs at most 20 jobs of this repository at once, and one push
starts more than that. Of 2,270 jobs on GitHub's runners from 22 to 23 December, one that was
created while 20 others ran waited 47 s in the median and up to 105; on an idle repository, 3 s.
With the suites over 14 runners it can be minutes: on a pull request pushed that evening while
others and `main` ran too, eight of the 14 waited about three to five. A runner more also pulls
and starts its own containers, or installs, before its first test.

**How long a push to `main` takes, and a release waits for it (read on 2026-12-25 and 26).** A
release is cut on a commit whose own CI run on `main` is green, and its preflight waits for that
run (`docs/release.md`). No run on `main` is cancelled for a newer one, because the run of a
commit is what proves it. Until 2026-12-26 they also went one after another: all pushes to `main`
shared one concurrency group, in which GitHub runs one build and keeps one waiting, and a newer
merge takes the waiting one's place. Since that day every merge has a group of its own while
pushes run on GitHub's runners, so its run starts at once and no other can take its place
(`ci.yml`, above `concurrency:`). On the self-hosted runner, one box, they share the one group as
before.

| What was read | What it took |
|---|---|
| The run of alpha.48's commit, from its merge to `ci-complete` | 47m52s |
| Of that, waiting for the run of the commit before it to end | 18m36s |
| Its three longest jobs: `unit-tests (all)`, `integration-tests (ubuntu-24.04-arm)`, `ui-tests` | 28m53s, 16m24s and 7m50s |
| The same path with each suite in its shards: a dispatch on the branch that split them (run 51871309280) | 8m12s |
| Its eight unit shards, its three integration shards, and `ui-tests` | 3m32s to 5m38s, 4m56s to 5m24s, and 7m39s |
| The first run on `main` in shards (51874178302), from its first job to `ci-complete` | 7m55s, after 1m51s of waiting for the run before it |
| Two merges 2m29s apart, each with a run of its own (51876240334 and 51876515077) | both started at once; the second ended 5m40s before the first |
| The run of alpha.49's first fold (51879129877), from its merge to `ci-complete` | 8m14s, with nothing to wait for |

Until 2026-12-26 a push ran each suite as one leg. The one leg was for the self-hosted runner, one
box that also serves production, where several copies of a suite at once had workers killed. A
push has run on GitHub's arm64 runner since 2026-11-08, and there the one leg only cost time. A
push now runs the eight unit shards and the three arm64 integration shards of a pull request, and
Release's preflight takes a commit when every one of them ran and passed. A push that the switch
sends back to the machine has one leg of each again, which the preflight takes as well.
`scripts/a-merge-that-ran-beside-the-socket.unit.test.ts` holds ci.yml's two lists of shards and
the preflight's to each other, in both states of the switch, and holds that no job of a push has
more than one leg on the machine, and that every merge has a group of its own. What it costs is
in the paragraph above: after `detect-changes` a push starts 14 jobs at once where it started 5, of
the 20 that run at one time, and two merges close together now start theirs side by side.

**The second Nextcloud major.** The integration tier, the dev stack and the demo run Nextcloud
35, and the leg runs 34, which a customer who has not upgraded still runs.
`nextcloud-second-major.yml` runs the suites that read a `NEXTCLOUD_` variable (found by `scripts/nextcloud-suites.mjs`: WebDAV,
CalDAV, CardDAV, the DAV sync, the chunked upload and the share verb) against the image its
`NEXTCLOUD_IMAGE` names, pinned by tag and digest, without Stalwart, on a GitHub-hosted runner: on a
push to `main` that touches `packages/**`, `apps/**` or the test setup, weekly, on demand, and on a
pull request that changes the leg itself or, since 2026-12-24, an integration test. A Nextcloud asked for by name that does not start fails
the run (as the default does under CI since 2026-12-24), the version `status.php` reports must be
the one the tag names, and a report with a skipped test fails it too. Locally, the same with
`NEXTCLOUD_IMAGE=<ref> SKIP_STALWART=true pnpm exec vitest run --project integration
--no-file-parallelism $(node scripts/nextcloud-suites.mjs)`.

## Appendix — untested seams (verified against the tree, 2026-09-24; the first entry, the pages, the services and what needs an account or a machine again on 2026-12-24)

What has **no** dedicated test, stated here so it is a fact in the repo rather
than a rediscovery. This list is the honest complement to the coverage above;
each entry is a candidate for a workplan, not a promise.

- **The jobs' run entries end to end against real providers** (`apps/worker/src/jobs/*.ts`).
  The logic inside them is tested through extracted seams —
  `packages/orchestration/src/sync-due.unit.test.ts` proves the tick's
  due-evaluation, `cutover-preparation.integration.test.ts` drives
  `prepareCutover`'s body against a real ledger, the colocated suites in
  `jobs/` drive exported pieces such as `buildTask` and `runDigest`, and
  apply/verify logic lives in `@openmig/core` with its own suites. Against
  real servers two of them run whole: the count
  (`a-real-mailbox-counted-without-trash-and-spam.integration.test.ts`) and
  the pass, for mail (`a-real-folder-the-pass-may-not-open.integration.test.ts`)
  and, over JMAP, for contacts and files
  (`contacts-and-files-into-a-jmap-account.integration.test.ts`), all three
  against Stalwart. The Finish check and both removals run whole on PostgreSQL,
  with a small file server for the new system
  (`what-a-failed-run-keeps.integration.test.ts`), and a removal once more with
  that database failing under it
  (`a-removal-our-own-database-did-not-write-down.integration.test.ts`). The rest
  meets real mail and DAV servers only in the smoke
  (`deploy/compose/smoke-managed.sh`, which `e2e-managed.yml` runs nightly).
  The runner that wraps them, `apps/worker/src/runner/` (workplan 0167 T6),
  is tested: `worker.integration.test.ts` runs the worker against a real
  Postgres, each job in its own process, and holds the payload schemas (a
  refused payload fails once), the run context (a pass enqueued by the tick's
  schedule, a cutover's wait, the purge's verdicts), the error paths (a
  process killed from outside failed once, a worker that died retried, a time limit, a cancel, a
  stop) and a real `run-discovery`;
  `worker.unit.test.ts` holds that every queue has its entry, and
  `the-catalog-is-the-jobs.unit.test.ts` that the catalog and the run entries
  are one for one. (Until alpha.18 the Trigger.dev task wrappers around the
  same entries were live-only; alpha.18 removed them, workplan 0167 T9.)
- **What Google, Microsoft and Dropbox say of who signed in.** Every test of
  the account check stands in for their answers: the API's and the page's
  `a-sign-in-that-was-somebody-elses`, `a-saved-sign-in-asked-whose-it-is`,
  `an-address-put-right`, and the grant links' own. No test signs in at a
  provider. That is a walk with two Google accounts, `owner-test-runbook.md`,
  Stage 8, steps 2 and 6; Microsoft and Dropbox are not in it. What Microsoft is
  asked is held on the running stack (`smoke-managed.sh`: which account, and
  none named beside the question).
- **What only an account at the provider can show**: a contact deleted in
  Microsoft 365, and a change link that Microsoft no longer takes (workplan
  0114); who a calendar is shared with, as Google's access list and Apple's
  calendar server say it (0171 T7); Cirrux's own answers (0160); an answer that says to wait zero seconds,
  and the next page of one of Microsoft's lists (0006 §X); and the lowest TLS
  version at a provider we name (0185 T2). Their tests answer in the provider's
  place.
- **A target that gives only weak versions**, and a character that its answer
  writes as a number (0006 §X). Nobody has seen whether the Nextcloud and the
  Stalwart of the suites give one (0149 D4), so
  `target-edit-protection.unit.test.ts` and `dav-multistatus.unit.test.ts`
  answer in a server's place.
- **The scripts that run on the machine itself**: a deploy, a deploy that goes
  back, the copy before it, and the box's daily checks (`deploy/compose/`).
  Their tests run them against stand-ins for Docker, git and the database. The
  restore is the exception: every night's E2E (managed) does one, and what is
  done again after it runs on a real PostgreSQL
  (`what-was-withdrawn-stays-so-after-the-way-back.integration.test.ts`).
- **The list of who writes to a mailbox, on the stacks that run** (workplan 0188;
  ADR-0056; off by default). Its tables, its scan and the system
  role's clean-up run on PostgreSQL as `app_user`
  (`a-list-that-goes-with-its-yes`, `a-scan-started-twice-counts-once`,
  `a-system-role-that-is-not-the-owner`), its read of header lines on Stalwart
  (`a-list-made-from-a-real-mailbox.integration.test.ts`), its page in the
  browser (`test/ui/`, its two pages read by axe among them), and its doors on
  the real appliance on PGlite (`who-writes-on-the-appliance.unit.test.ts`).
  The worker's job runs its own code over a real ledger on PGlite, with the
  mailbox, the clock and the runner stood in
  (`a-scan-that-goes-on-by-itself.unit.test.ts`): its next part, an operator's
  hold, what is tried again, and no read after a close. **Not yet asked of the stacks
  themselves:** the scan's job taken off the real queue by the worker, which
  is a section of `smoke-managed.sh` nobody has written, and the appliance's
  scan across a restart, which is a `selfhost-*.e2e.test.ts` nobody has
  written. Both need the switch set in their stack and mail with list headers
  seeded where other gates count messages. **What only an account at the
  provider can show:** Microsoft's `internetMessageHeaders` on a listing, and
  what Gmail and Outlook.com write in `Authentication-Results`, are answered
  by fakes.
- **A web page with no test of its own**: `NotFound`. `AppRoutes.unit.test.tsx`
  holds that an unknown address leads to it. Every other page is rendered by a
  unit test or by the browser suite.
- **Web services with no suite of their own**: `mapping-cache`,
  `organisation-closure` and `progress-poll`, among others, run only inside the
  suites of the pages that use them.
- **Mollie billing**: the webhook handler IS covered
  (`invoice-billing.integration.test.ts`, incl. double-delivery no-op) — but
  against a **mocked Mollie client**; no test speaks the real Mollie API.