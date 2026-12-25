# Workplan 0006 — Intermediate remediation: repo integrity & findings outside the plan

> **In one line:** Repo-integrity fixes outside the feature plans: vitest test-file suffixes and a guard, the `DEPLOYMENT.md` case collision, workplan 0003-0005 status blocks, root deps, CI runner and action pinning, compose consolidation, `no-unused-vars`, worker `--config`, swallowed errors, blocking calls.

## Status — 2026-12-25: A to Z, AA, AB, AC, AD and AE done, AF answered with its proposals for alpha.39, AG read with its fixes for alpha.39, AH built for alpha.42, AI read with its fix for alpha.43, AJ fixed for alpha.43, AK read with its fixes for alpha.48; P, Q and R merged for alpha.20, U and V for alpha.21, W for alpha.25, X for alpha.26, Y for alpha.27, Z for alpha.29, AA and Q's follow-up for alpha.31, AB for alpha.32, AD for alpha.34 (rows corrected 2026-08-01, the work having landed long before)

| Item | Status | Owner decision |
|---|---|---|
| A — Test-selection gap (17 test files never run) | ✅ Done — files renamed to `*.unit.test.ts` so every vitest project picks them up | approved |
| B — Docs case collision `DEPLOYMENT.md` vs `deployment.md` | ✅ Done — single `deployment.md` remains | approved |
| C — Workplan & docs integrity (0003/0004/0005 status, broken links, stale README) | ✅ Done — index rows carry supersession notes | approved |
| D — Root dependency & shim cleanup (`mollie-api-node`, stale `.d.ts`) | ✅ Done — dependency and shim removed | approved |
| E — CI hardening (self-hosted runner on `pull_request`, unpinned actions) | ✅ Done — PRs run on `ubuntu-latest`, the self-hosted runner only on push | approved |
| G — Compose duplication & Postgres version drift (root vs `deploy/compose`) | ✅ Done — root compose removed; `deploy/compose/managed.yml` is the one source | approved |
| H — Re-enable `no-unused-vars` lint rule | ✅ Done — `eslint.config.js` enables `@typescript-eslint/no-unused-vars` | approved |
| I — Worker CLI config-path bug | ✅ Done — `--config` resolves against `process.cwd()` (`apps/worker/src/index.ts`) | approved |
| J — Errors caught and dropped: 25 sites a read-only check for swallowed errors (ERR-1) named on `646b9de2` | ✅ Done 2026-11-19, merged in #1944 (`cd1ff1bc`): 23 sites changed, 2 left as they were (nothing swallowed). See §J | asked for, 2026-11-19 |
| K — Errors caught and dropped, again: the 12 spots the same check (ERR-1) named on `75d7949d`, 2026-11-21 | ✅ Done 2026-11-21, merged in #2022 (`a01edafe`) from branch `claude/ownpace-public-readiness-y7orc6-err1-nov21`: no real bug; 7 spots narrowed or made to say their failure, all in tests and their set-up; 5 swallow nothing, of which 3 are left as they were, one gains a test (the Cirrux connector) and one a single parse; nothing in the product changes. See §K | asked for, 2026-11-21 |
| L — Blocking calls in async code: 25 spots a read-only check (PERF-1) named on `75d7949d` | ✅ Done 2026-11-21, merged in #2023 (`5ba9688a`) from branch `claude/ownpace-public-readiness-y7orc6-perf1-nov21`; read again 2026-11-24, unchanged (§L): none of the 25 sits on a request or a pass; one the check did not name did (`buildIdentity`, `GET /version`), and its file is now read once per process. One more on a pass is left as it is, and so are the 24 test spots: the owner's D1 and D2. See §L | asked for, 2026-11-21; D1 and D2 decided 2026-11-21: leave as is |
| M — A comparison that is not a secret: the line a read-only check (JS-07) named in `caldav-source.ts`, 2026-11-24 | ✅ Read 2026-11-24: a false positive, a CalDAV sync token compared with the client's own (§M); nothing changed | the owner was given a reason to paste |
| N — The web image's base: the line a read-only check (IMG-4) named, `apps/web/Dockerfile:94`, `nginx:1.31.9-alpine-slim`, 2026-11-24 | ✅ Fixed in alpha.20's image pins (#2127, §N): `nginx:1.31.10-alpine-slim` in `apps/web/Dockerfile` and `deploy/compose/www.yml` | the owner, for alpha.20: *"yes on all"* |
| P — Two support lists that served every row: the routes a read-only check (PERF-2) named in `apps/api/src/routes/support.ts`, 2026-11-24 | ✅ Done 2026-11-24 on branch `claude/ownpace-public-readiness-y7orc6-a20-support-paging`, merged as #2130 on 2026-11-25 (`272bcf2e`), in alpha.20: both routes page by keyset, a hundred rows a page, and both screens have *Show more*; every page is its own `support_read` row. See §P | 2026-11-24: page both, with *Show more*, in alpha.20 |
| R — An import cycle (CQ-06), a swallowed test error (ERR-1) and the assistant's start-up hook (AIR-2b): three findings of an outside, read-only check on `20038a66`, 2026-11-24 | ✅ Done 2026-11-24 on branch `claude/ownpace-public-readiness-y7orc6-outside-n`, merged as #2129 on 2026-11-25 (`b8e76eac`): the cycle broken by moving the re-measuring family to `qualify-and-remember.ts`, with a guard; the test's catch, which let go nothing, replaced by an assertion; the hook judged false and kept, with a guard that pins it. Nothing in the product changes. See §R | asked for, 2026-11-24 |
| O — The same list read again in a loop (PERF-4, five spots) and "green in CI proves less than it seems" (QUAL-3): a read-only check on `20038a66`, 2026-11-24 | ✅ Read and done 2026-11-24 (§O): one PERF-4 spot true, the pin watch listing the open issues once per row, now once per run; four PERF-4 spots and QUAL-3 false, nothing changed | asked for, 2026-11-24 |
| Q — The release's SBOM lists what the product runs: the gap a read-only check (SBOM-1) named in alpha.18's `bom.json`, 2026-11-24 | ✅ Fixed 2026-11-24 on branch `claude/ownpace-public-readiness-y7orc6-a20-sbom-lockfile`, merged as #2133 on 2026-11-25 (`3a4ca1ae`), in alpha.20: `pnpm sbom` from the lockfile, and `scripts/sbom-complete.mjs` after it. Of the check's two findings one is explained and one was real (§Q). Its first proof in CI, Security Scan's push run on `main` at the merge (run 45537860598), passed. **Its follow-up, alpha.31:** the `@cyclonedx/cyclonedx-npm` devDependency is dropped, with the three overrides that were there for it alone (`fast-uri`, `js-yaml`, `libxmljs2`) and `js-yaml@4.3.2`'s cooldown exception (§Q, *Left for later*) | asked for, 2026-11-24 |
| S — A path from the command line (JS-06) and an address checked before it is followed (JS-10): two findings of an outside, read-only check on `49672bab`, 2026-11-25 | ✅ Read 2026-11-25: both false positives (§S); the worker CLI's own `--config`, already known to Semgrep's summary, and a consent address followed only on its provider's own host; nothing changed | the owner was given a reason to paste for each |
| T — An error dropped where free space is read (ERR-1), two lists of packages (SBOM-1, twice), two doors open on purpose (GEN-33, twice) and a page built from constants (JS-02): six findings of an outside, read-only check on `49672bab`, 2026-11-25 | ✅ Done 2026-11-25 (§T): ERR-1 true and fixed in `destination-space.ts`, every dropped failure now a log line, with tests; SBOM-1 already fixed by §Q and #2137, and read again against alpha.20's published lists on 2026-11-25: the same as the lockfile's at C; GEN-33 both and JS-02 false positives, nothing changed | asked for, 2026-11-25 |
| U — The api, worker and appliance images' runtime: `libzstd1` 1.5.7+dfsg-1, CVE-2026-124851 (IMG-5), code scanning alert #2098 on `ownpace-worker` at alpha.20 and `:edge`, 2026-11-25 | ✅ Fixed 2026-11-25 on branch `claude/ownpace-public-readiness-y7orc6-zstd-cve`, merged as #2172 the same day (`76244379`), in alpha.21 (§U): the distroless `nodejs26-debian13:nonroot` digest `ffa8a754…` → `a84242e7…` in the api, worker and appliance Dockerfiles, which carries `libzstd1` 1.5.7+dfsg-1+deb13u1 and moves nothing else; not reachable in the images it was found in. The first image scan after the merge (run 45720739726, on `7b3b43a0`) reads the three `:edge` images without it; the alert's legs on alpha.20's images close with alpha.21's tag | asked for, 2026-11-25 |
| V — Errors dropped in three tests' resets between cases (ERR-1, four spots) and two jobs written twice (CODE-3): an outside, read-only check on `7b3b43a0`, 2026-11-26 | ✅ Done 2026-11-26 (§V): one ERR-1 spot already fixed by #2174 (`e0c271ab`); the three in tests by #2177 (`98f3b720`), whose resets now fail the case instead of passing silently; CODE-3 by #2178 (`515417ef`), where the deletion and relocation jobs share one run, each handing in its core call and its words, with E2E (managed) green; the other copies the check listed read and left | asked for, 2026-11-26 |
| W — The appliance's own body reader held whatever a request sent: the class of EX-06 (an outside, read-only check on `c839c7a7`, 2026-11-30), which named the API's parsers | ✅ Done 2026-11-30 on branch `claude/ownpace-public-readiness-y7orc6-a25-selfhost-body` (§W): `readJson` reads at most 100 kB, as the API's `API_BODY_LIMIT`, stops collecting past it, and the appliance answers 413 and closes the connection; every door that read an unusable body as empty or as none still refuses one over the limit | asked for, 2026-11-30 |
| X — Twenty-nine places an outside, read-only check quoted on `963b84f0`, 2026-12-01 (RSK-01, and `auth.ts:1033`) | ✅ Done 2026-12-01, in alpha.26 (§X): seventeen true in full or in part, each fixed with a test that failed first; nine more changed all the same; F6, T2 and M1 read and left. Merged as #2273 (`888b4cb3`), #2276 (`8a8a3c0c`), #2275 (`b9ee0ecb`), #2274 (`345abede`) and #2277, the last, with managed migration 0070 | asked for, 2026-12-01; F2's Dutch, F12's retirement and F11's migration decided 2026-12-01 |
| Y — Five places an outside, read-only check quoted under "data", 2026-12-01 at 01:00 (RSK-09) | ✅ Done 2026-12-01, in alpha.27 (§Y): D2 true, a scan whose job could not be queued answered and stored the job queue's own error, fixed in #2288 with the four more doors the sweep found, with a test that failed first; D3 fixed before by #2276; D1, D4 and D5 read and left. The worker's own failed scan is left for alpha.28 | the owner parked alpha.27 for D2, 2026-12-01: *"B"* |
| Z — Thirty places an outside, read-only check named on `ed35a459`, 2026-12-05 (IMG-1, GEN-28, GEN-21, RSK-02, RSK-01, RSK-09) | ✅ Read 2026-12-05 (§Z): GEN-21 true and fixed in #2321, for alpha.29: the website's nginx runs as its own user, uid 101, from its first process, with no capability; IMG-1's fifteen fixed in the builds or in a test-only image nothing builds; GEN-28's two the names of settings; RSK-02 and both RSK-01 fixed before the check read them; RSK-09's nine §Y's five and four of the same kinds, read and left. The appliance's start-up that clears `app_user`'s password (E1) is #2324, in alpha.29; Stalwart `v1.2.3-alpine` was read and is not cleaner, so the test-only pin stays | asked for, 2026-12-05; E1's start-up decided the same day, *"Yes, I am happy with that"*, and Stalwart's move only if its scan is cleaner |
| AA — The appliance asked public DNS servers for every name it looked up: the `dns:` list `deploy/selfhost/compose.yml` gave its `app` container from 2026-07-20, an outside question of 2026-12-06 | ✅ Done 2026-12-06 on branch `claude/ownpace-public-readiness-y7orc6-a31-appliance-dns`, for alpha.31 (§AA): the list removed, a guard that no compose file names a DNS server and nothing under `deploy/` passes Docker one | the owner, 2026-12-06: *"Remove the appliance's public DNS servers in alpha.31? Yes."* |
| AB — The same sixteen findings under RSK-01, the risks found by reading the code, listed again by an outside, read-only check on 2026-12-07 at 01:01 | ✅ Read 2026-12-07 (§AB): nothing new. Twenty-three of the twenty-five quoted lines no longer stand at their lines on `main` at `856e04f6`; the two that do were read as not risks in §X. The comment at `confirmed.ts:162` no longer quotes the Dutch it replaced (branch `claude/ownpace-public-readiness-y7orc6-a32-confirmed-comment`, for alpha.32) | the owner, 2026-12-07: *"Yes on rewording the code"* |
| AC — Twenty-two vulnerabilities with a fix in six base images, listed under IMG-1 by an outside, read-only check on 2026-12-20 at 01:01, on `3166e9a9` | ✅ Read 2026-12-20 (§AC): nothing new. Twenty are the BusyBox and krb5-libs findings the owner accepted to 2027-01-02 (#2418), whose fix waits on Alpine's aarch64 index (#2400, #2429); the web image's two OpenSSL findings, and GoAccess's ssl_client among the twenty, are not in the images the builds make | the owner, 2026-12-20, asked what to mark: *"list for each what (temporarily) resolution I need to do"* |
| AD — Fourteen findings in twenty-five places under RSK-01, the risks found by reading the code, listed by an outside, read-only check on 2026-12-20 at 11:04 | ✅ Read and fixed 2026-12-20 (§AD), for alpha.34, on `main` at `70e9dcd7`: thirteen true, in full or in part, each fixed with a test that failed first. The appliance's start-up line names no recipient; the route that stored a payment method nobody checked is retired; the retired delete says a window of 0 cannot be undone; a new person is made once when the link fails; the IMAP writer reads a folder once, not once per message; the IMAP source refreshes its token for a refused login only; a link share is stored without what opens it; refusals are read by number only as a status; a provider whose addresses are published keeps no typed address or port, and a DAV address only https on 443; a failed measure's body stays out of the Test; a JSON body nested deeper than 64 levels is refused; and two development scripts. Twelve read and left: not risks as quoted, by design, or the owner's to decide (P7). No migration: an old row loses a link's key at its next sharing scan | asked for, 2026-12-20 |
| AE — A base image read again under IMG-1, and thirty places in the history under DATA-4 (dumps, exports and personal data), listed by an outside, read-only check on 2026-12-21 | ✅ Read 2026-12-22 (§AE): nothing to change. IMG-1 is fixed in the build (#2447); DATA-4's places are the ledger's first schema migrations, in the history only, schema statements and no data. A real family's name in five tests replaced by an invented one (#2454) | read, owner advised |
| AF — Fourteen questions of an outside, read-only check on 2026-12-22: three documents reviewed on 2026-11-20 with files changed since, the API's instances, the erasure receipts, closures with one date, an exception a pull request adds, skipped items in billing, the purge's role, the audit log, the runner's stored configuration, live's Moneybird administration, and the organisation's sector and size | ✅ Answered 2026-12-22 (§AF): two documents corrected in this pull request; six proposals for alpha.39, two of them database privileges; the runner's is the owner's decision, decided 2026-12-22 and built for alpha.40 as the runner's own list; sector and size are the owner's to answer | answered, owner advised; the runner's list decided (*"A, B: yes."*) |
| AG — Twenty-nine findings of an outside, read-only check on 2026-12-22 at 17:53, on `d4aee5be`: RSK-11 (7), IMG-1 (1), SBOM-1 (2), RSK-02 (3), MIG-1 (2), CQ-15 (3), RSK-07 (1), QUAL-4 (10, measured) | ✅ Read 2026-12-22 (§AG): seven true and fixed for alpha.39 in one pull request (an env check's whitespace, a refused pair printed, Zitadel's masterkey on its command line, the demo Nextcloud's known admin password, a doubled status code, an unused optional sign-in, a DNS wait that read only SPF); two true and left for alpha.40 (the sign-in token in the browser's storage, 0158 T2; Microsoft's rotated refresh token, built for alpha.40 on 2026-12-22, ADR-0052 amended on the owner's *"A, B: yes."*), both fixed in it (#2469, #2465; §AG, 2026-12-23); the rest on purpose or not right | read, owner advised; ADR-0052's amendment decided |
| AH — A sweep of what the alpha still needed, on 2026-12-23, at `974caed5`: 35 things to fix or build at once, 26 for during the alpha, 21 gaps in CI, 22 records out of date and 14 questions for the owner | ✅ Built 2026-12-23, for alpha.42 (§AH), in #2481 to #2501: the 35 but for what waits for the owner's word, and most of the 26. The records are corrected | asked for, 2026-12-23; what waits for the owner is listed in §AH |
| AI — Eight places under ERR-1 (errors caught and dropped), listed by an outside, read-only check on 2026-12-24 at 01:00, on `b36dd013` | ✅ Read 2026-12-24 (§AI): one true and fixed for alpha.43 (the appliance's *Attention* page could leave out a finished migration), three on purpose and narrowed to one named failure, four where nothing is dropped | read, owner told |
| AK — Thirty-five places and a count on a page of an outside, read-only check on 2026-12-25 at 15:22, on `c5ff1a4d`: CODE-3 (19 copied places, measured), ERR-1 (15), JS-10 (1), SBOM-1 (96 packages, none named) | ✅ Read 2026-12-25 (§AK): one copy had drifted and is fixed for alpha.48 (ten small HTTP clients, eight of which sent a body that is not text as no body at all: one rule refuses it now); one catch that let go of anything narrowed to a request that failed, and two tests that did the same; the other thirty places as they should be; JS-10 as in §S; SBOM-1 names no package | read, owner told |
| AJ — The API ended with a database connection it lost, and did not end when it was asked to: two faults found on 2026-12-24 | ✅ Fixed 2026-12-24, for alpha.43 (§AJ): a lost connection is one log line in every process, held by a guard over every pool; at SIGTERM the API takes no new request, answers those that run within five seconds, closes what it holds and exits 0 | none needed |

> This workplan was produced by an assessment session on 2026-07-09 (clean clone of `main`,
> `f1acd4a`). It collects **verified findings that fall outside the architecture/feature plans**.
> Per the owner's instruction it must be **validated by the owner item-by-item before an agent
> executes it**. Every finding below quotes its evidence; re-verify paths before editing
> (AGENTS.md: don't trust paths blindly).

> **SBOM-1, the images (2026-11-24, branch `claude/ownpace-public-readiness-y7orc6-a20-image-sbom`,
> merged as #2137 on 2026-11-25, `526ba8d4`, in alpha.20).** The owner decided, for alpha.20, that every published image carries its own
> SBOM, its base's OS packages included, and that the release carries a copy per image and
> platform. `images.yml` builds the four images with a BuildKit SBOM attestation, reads it back by
> digest (`scripts/image-sbom.mjs`), keeps it with every `main` run and attaches it on a tag;
> `release-verify.mjs` checks it. Held by `scripts/an-image-that-carries-no-list-of-itself.unit.test.ts`.
> The first proof on GitHub's runners is the first push to `main` after the merge.

## Why this plan exists
The feature workplans (0007+) assume the test suite tells the truth and the docs don't mislead
agents. Several findings undermine that assumption — most critically, **the core idempotency
property tests are currently not executed by any test command**. Fixing these first makes every
subsequent workplan trustworthy.

---

## A — CRITICAL: test-selection gap — 17 test files match no vitest project

**Evidence.** `vitest.config.ts` defines exactly three projects with includes
`**/*.unit.test.ts`, `**/*.integration.test.ts`, `**/*.e2e.test.ts`. Root scripts run
`vitest run --project unit --passWithNoTests` (and `--project integration`). Files named plain
`*.test.ts`/`*.test.tsx` match **none** of the three patterns, so they are silently skipped —
locally and in CI (`ci.yml` unit job runs `pnpm test -- --coverage`). Affected files:

- `packages/core/src/reconcile.test.ts` — **the idempotency/delta/lost-ledger property tests** (hard rule 1 calls these sacred)
- `packages/core/src/reindex.test.ts`, `packages/core/src/unified-sync.idempotency.test.ts`
- `packages/shared/src/hash.test.ts`, `config.test.ts`, `cursor.test.ts`, `keywords.test.ts`, `specialUse.test.ts`, `concurrency.test.ts`, `index.test.ts`
- `packages/ledger/src/ledger.test.ts`, `index.test.ts`, `rls.test.ts` (also: its header says `pnpm test:rls`, a script that does not exist in the root `package.json`)
- `packages/connectors/src/imap-source.test.ts`, `packages/scheduler/src/single-flight.test.ts`
- `apps/api/src/__tests__/billing-service.test.ts`, `apps/web/src/__tests__/Dashboard.test.tsx`

**Consequence.** Workplan status blocks cite "unit tests green" for suites that no longer run.
`--passWithNoTests` masks the hole (AGENTS.md hard rule 9: never mask).

**Fix (proposed).**
1. Rename each file to the correct suffix: pure-logic tests → `*.unit.test.ts`;
   DB-backed tests (`rls.test.ts`) → `*.integration.test.ts`. Prefer renaming over widening the
   globs so the unit/integration split stays explicit.
2. Run `pnpm test` and `pnpm test:integration`; **fix whatever surfaces** (these files have not
   gated changes for some time — assume drift; quote failures verbatim before fixing).
3. Add a guard so this cannot recur: a tiny unit test or CI step that fails when a file matching
   `*.test.ts?(x)` exists that matches no project include.
4. Remove `--passWithNoTests` from `test` and `test:integration` (keep it only for `test:e2e`
   while `test/e2e` is empty).

**Acceptance.** All listed files execute in `pnpm test`/`pnpm test:integration`; gates green;
guard in place; CI run linked in this status block.

---

## B — Docs case collision: `docs/DEPLOYMENT.md` and `docs/deployment.md` both tracked

**Evidence.** `git ls-files | grep -i deployment` returns both. On case-insensitive filesystems
(Windows, macOS — the owner develops on Windows 11) `git clone` warns and materializes only one
file. Contents differ: lowercase is the canonical short doc; uppercase is a longer guide added
with the 0005 work. CI docs-hygiene requires `docs/deployment.md` to exist. Symptom on affected
checkouts: `git status` permanently shows a phantom `M docs/DEPLOYMENT.md` that cannot be
discarded — agents must not commit or "fix" it; resolve via this item only.

**Fix (proposed).** Merge any still-valuable content from `DEPLOYMENT.md` into `deployment.md`
(canonical, per its own header), then `git rm --cached "docs/DEPLOYMENT.md"` (use `--cached` on a
case-insensitive checkout), commit from one machine. Add a CI docs-hygiene step that fails when
two tracked paths differ only by case (`git ls-files | sort -f | uniq -di`).

**Acceptance.** One tracked deployment doc; fresh clone on Windows shows no collision warning;
CI guard rejects future case collisions.

---

## C — Workplan & docs integrity (agents are being misled)

**Evidence.**
1. `docs/workplans/0003-caldav-carddav-webdav.md` lists engines/writers under "Completed Tasks",
   but `packages/core/src/unified-sync.ts` says in its header *"NOTE: This is a stub
   implementation"* and all four `sync*` functions return zeros; the ledger has **no item-type
   support** (`packages/ledger/migrations/` contains only `0001_init.sql` and
   `0002_multi_tenant_rls.sql`); the worker CLI wires **mail only** (`apps/worker/src/build-deps.ts`).
2. `docs/workplans/0004-cutover-dns.md` contradicts itself: the header says *"Phase 3 -
   IN_PROGRESS"*, the body says *"Phase 3 ✅ COMPLETED"*, and Success Criteria still show
   Phases 2–3 as pending. Phase 4 (integration) is genuinely open.
3. The actual **workplan 0005 document was deleted** (commit `f1acd4a` removed
   `.agents_tmp/PLAN.md`); only `0005-implementation-summary.md` survives and it links to the
   deleted file and to ADR filenames that don't exist (`0004-orchestration-strategy.md`,
   `0010-persistence.md` — actual names differ).
4. Root `README.md` is stale: the worker note says dependency wiring is pending (it exists:
   `apps/worker/src/build-deps.ts`), and the README's mapping-config JSON example does not match
   the actual schema in `packages/shared/src/config.ts` / `mapping.example.json`
   (`type: "imap"`+inline token vs `type: "imap-oauth2"`+`tokenFromEnv`).
5. AGENTS.md instructs agents to **trust workplan status blocks** — so these inaccuracies
   propagate into future sessions.

**Fix (proposed).**
- Correct the Status blocks of 0003 and 0004 to verified reality (0003: models/hash/interfaces/
  writers exist, orchestration+sources+ledger-extension open → superseded by workplan 0007;
  0004: Phases 1–3 unit-level done, Phase 4 open → superseded by workplan 0009).
- Restore the 0005 plan from git history (`git show f1acd4a^:.agents_tmp/PLAN.md`) as
  `docs/workplans/0005-managed-edition.md`; fix links in the summary; mark honest status
  (schema/RLS SQL done; API routes are TODO shells — see 0011).
- Refresh README quickstart to the real config schema and current worker state.

**Acceptance.** Every workplan Status block matches code (spot-checked with the evidence above);
no dead links in `docs/workplans/`; README example parses with `parseMappingConfig`.

---

## D — Root dependency & shim cleanup

**Evidence.** Root `package.json` declares `mollie-api-node: ^1.4.0` (ancient major; current is
v4 under a different name) while the API app correctly uses `@mollie/api-client: ^4.6.0`.
`apps/api/src/types/mollie-api-node.d.ts` hand-declares types for the module nobody imports.
Root also carries `imap-simple`/`@types/imap-simple` (ADR-0022 already records the imapflow
migration path — no action beyond placement).

**Fix (proposed).** Verify with `grep -r "from 'mollie-api-node'"` that nothing imports it;
remove the root dep and the stale `.d.ts`. Move `imap-simple` (and its types) from the root
manifest into `packages/connectors` where it is actually consumed, honoring workspace hygiene.
Regenerate the lockfile; `--frozen-lockfile` green.

**Acceptance.** `pnpm install --frozen-lockfile`, lint, typecheck, tests green with the root
manifest free of unused deps.

---

## E — CI hardening (supply chain)

**Evidence.** `ci.yml` runs **all** jobs (`lint`, `unit`, `integration`) on `runs-on: self-hosted`
and triggers on `pull_request`. AGENTS.md safety notes: the self-hosted runner has docker socket +
root, *trusted workflows only*. ADR-0009 targets a **public** monorepo — once public, an external
fork PR would execute on that runner. Several actions are unpinned (`pnpm/action-setup@v4`,
`actions/setup-node@v4` carry `TODO: pin` comments). The architecture (§22) prescribes
GitHub-hosted runners for lint/unit and the machine only for integration/e2e.

**Fix (proposed).** Move lint+unit jobs to `ubuntu-latest`; keep integration/e2e on the machine but
gate them (run on `push` to `main` and on PRs from branch authors with write access, e.g.
`github.event.pull_request.head.repo.full_name == github.repository`). Pin the two actions to
commit SHAs. Document the policy in `docs/testing.md`.

**Acceptance.** A PR from a fork cannot reach the self-hosted runner; all actions SHA-pinned;
pipeline still green end-to-end.

---

## G — Compose duplication & Postgres drift

**Evidence.** Root `docker-compose.yml` (added with 0005) runs `postgres:15-alpine` and a
Trigger.dev stack; `deploy/compose/dev.yml` is the canonical dev stack (CHANGELOG records
PostgreSQL 18 there; AGENTS.md and e2e.yml reference only `deploy/compose/dev.yml`). Two compose
entry points with different Postgres majors will diverge silently. The root file also mounts
`packages/ledger/migrations` as initdb scripts — a second, unmanaged migration path alongside the
Drizzle flow (§22.1).

**Fix (proposed).** Move the managed/Trigger stack to `deploy/compose/managed.yml`, align the
Postgres major with the dev stack, drop the initdb mount in favor of the migration runner, and
keep the repo root compose-free (docs updated).

**Acceptance.** One compose directory; both stacks boot; documented in `docs/deployment.md`.

---

## H — Re-enable `no-unused-vars`

**Evidence.** Commit `04fcf33` ("fix: disable no-unused-vars lint rule and clean up test")
switched the rule off repo-wide in `eslint.config.js` to get CI green — a masking fix.

**Fix (proposed).** Re-enable as `@typescript-eslint/no-unused-vars` with
`argsIgnorePattern: '^_'`, `varsIgnorePattern: '^_'`; fix the fallout (expect it concentrated in
the 0005-era API/web code).

**Acceptance.** Rule active; `pnpm lint` green without blanket disables (file-local
`eslint-disable-next-line` with a reason is acceptable where genuinely needed).

---

## I — Worker CLI config-path bug

**Evidence.** `apps/worker/src/index.ts` `loadConfig()` does `join(__dirname, configPath)` — the
config is resolved relative to the **compiled module's directory**, not the invoker's cwd, and an
absolute `--config C:\...\mapping.json` gets mangled. The README's documented invocation
(`--config ./mapping.example.json` from the repo root) therefore cannot work.

**Fix (proposed).** `resolve(process.cwd(), configPath)`; add a unit test
(`index.unit.test.ts` already exists as a home for it); verify the README quickstart command runs
against the dev stack.

**Acceptance.** `--config` works with relative-to-cwd and absolute paths; quickstart verified.

---

## J — Errors caught and dropped (a check for swallowed errors, 2026-11-19)

**Evidence.** The owner ran a read-only check for errors that are silently swallowed (ERR-1: an
empty `catch`, a broad catch that neither logs nor passes the error on, an async call nobody
awaits, a promise without error handling) on `main` at `646b9de2`. Its findings were handed on
as 26, and the list names 25: seven in product code, five in `scripts/jmap-target-spike.ts` and
thirteen in tests. Each was read again on `81558fd5`, whose one change since (#1940) touches none
of those files, and judged a real bug, an error that is expected, or nothing swallowed. A comment
beside an empty catch was not taken as a fix, and nothing was suppressed.

**Done (2026-11-19).** By site, with the line on `646b9de2`:

| Site | What it was | What changed | Shown by |
|---|---|---|---|
| `apps/web/src/pages/Confirmed.tsx:674` | A real bug. A failed read of the runs before *Read everything back* read as "no pass before this one", the pass started, and the watch could take the last pass for it | The failure reaches the press's own catch: the screen's error, and nothing started | `Confirmed.unit.test.tsx`, *says a read of the runs that failed* |
| `packages/core/src/domain-sync.ts:143` | A real bug. A window the ledger could not read was dropped without a word: the pass slowed to a round trip per item with nothing saying why | The same fallback, and a `[sync] <domain>:` warning with the error | `copied-items-asked-a-window-at-a-time.unit.test.ts`, *says in the log why* |
| `apps/selfhost/src/index.ts:2931`, `:3589` | Expected: a body that is not JSON (`SyntaxError`), answered by the door's own 400. But a body the client cut short was answered 400 too, to nobody, and logged nowhere | `readJsonOrNone`: only the `SyntaxError` reads as no body; anything else reaches the handler's catch, which logs it | `a-body-cut-short-on-the-appliance.unit.test.ts` |
| `apps/web/src/pages/MappingDetail.tsx:172` | Expected: a visit that was not recorded, which 0157 T7 does not show | Only a failed request (`axios.isAxiosError`) is let go; anything else is thrown | `MappingDetail.unit.test.tsx`, *throws a failure that is not the request's* |
| `apps/web/src/pages/StartMigration.tsx:1587` | Expected: a removal the server did not make, which leaves the row in the list read again | The same, for a failed request only; anything else is thrown | `StartMigration.unit.test.tsx`, *when the account a failed check left is not removed* |
| `apps/web/src/services/unreadable-answer.ts:67` | Expected: a report the network did not carry (`TypeError`), which is not kept | Only that; anything else is thrown | `an-answer-the-page-could-not-read.unit.test.tsx`, *throws a failure to send* |
| `scripts/jmap-target-spike.ts:364`, `:459`, `:947`, `:1124`, `:1135` | Expected: a clean-up that never reached the server (`TypeError`) | `cleanUpNotReached`: said on an `ERROR` line, since the account may keep what the step made; anything else is thrown | Run against a stand-in server that drops every destroy: five clean-ups said, where none were |
| `apps/web/src/pages/an-acceptance-before-the-first-connection.unit.test.tsx:164` | Expected: the door's 409 the test makes | Only `isConditionsNotAccepted`; anything else fails the test | its two door tests; a 500 from the door now fails them |
| `packages/connectors/src/imapflow-source.unit.test.ts:487`, `:519` | Expected: the failed fetch each test sets up | `expect(...).rejects.toThrow(...)`, by the message the tests beside them match | the two tests |
| `packages/managed/src/claim-invitation-under-rls.unit.test.ts:205`, `:391` | Expected: the policy refusing. Both UPDATEs resolve with 0 rows, and a statement that never ran passed as well: with a misspelt table all 21 tests passed | Only `violates row-level security policy`; anything else fails the test | the two tests; the misspelt table now fails |
| `packages/core/src/apply-relocation.unit.test.ts:571` | Expected: nothing, as the in-memory ledger only resolves | The catch goes | the test |
| `packages/connectors/src/jmap-contact-target.integration.test.ts:122`, `jmap-file-target.integration.test.ts:107`, `:108` | Expected: nothing that can be thrown, as an id already gone comes back inside the server's 200 | The catch goes: a clean-up that did not happen fails the hook | CI's integration job |
| `packages/connectors/src/jmap-mailbox-creation.integration.test.ts:125`, `:126` | Expected: a DELETE the server refuses (`imapRefusalDetail`) | Only that, per mailbox; the outer catch goes | CI's integration job |
| `apps/api/src/routes/connection-delete-revokes.integration.test.ts:332`, `apps/api/src/routes/tenants/members.integration.test.ts:563` | Nothing swallowed: the requests are awaited by `Promise.all` a few lines on, which rejects with their error | Nothing | — |

Each product-code test failed with its fix undone and passed with it. Where a catch was narrowed,
throwing everything instead fails the test of the expected path too. Gates: the unit and web test
projects, both type checks, eslint on every changed file, and the index and history checks.

**Not done.** The same shapes stand where the check did not name them, and are left as they
were: 24 more one-line `.catch(() => undefined)`, `null` or `{}` (most drain a response body or
close a handle, as best effort), the five `readJson(req).catch(() => ({}))` and the catch of
`POST /unreadable-answers` in `apps/selfhost/src/index.ts`, the spike's CardDAV `DELETE`
clean-up (its `.catch(` and `() => undefined` stand on two lines), the poll's catch in
`Confirmed.tsx`, and the two comment-only catches in `unreadable-answer.ts`. And
`destroyJmapFixtures` reads only the HTTP status, so a destroy the server refuses inside its 200
(`notDestroyed`) still passes unsaid.

---

## K — Errors caught and dropped, again (the same check, 2026-11-21)

**Evidence.** The same read-only check (ERR-1) ran again on `main` at `75d7949d` (2026-11-21
08:40) and named 12 spots: one in product code (the Cirrux Drive connector), one in its test
fake, and ten in tests and the integration tier's set-up. Each was read at `75d7949d` and on
`main` at `f5c013e`. Only two files changed in between: `cirrux-fake.ts` (a tag length named, 50
lines below its spot) and `a-binary-the-stack-never-runs.unit.test.ts`, whose spot moved from
line 755 to 701. Two of the spots are ones §J judged "nothing swallowed", and are again.

**Done (2026-11-21).** By site, with the line on `75d7949d`:

| Site | What it is | Kind | What changed | Shown by |
|---|---|---|---|---|
| `packages/connectors/src/cirrux-drive-api.ts:377` | `.then(...)` with no `.catch` in `partUrls` | Nothing swallowed. The promise is returned; `askUrls` in `cirrux-drive-target.ts` awaits it inside the upload's `try`, which aborts the staged upload and throws on. A person would see the file fail in the pass with "Cirrux answered …/part_urls without part_urls", no file in Cirrux, and the next pass try it again | The code: nothing. A test, as none covered the path | `cirrux-drive-target.unit.test.ts`, *part URLs Cirrux answers without part_urls fail the file*; with `.catch(() => [])` added to `partUrls` it fails |
| `packages/connectors/src/__testing__/cirrux-fake.ts:83` | `this.tail = run.catch(() => undefined)` | Nothing swallowed. The caller gets `run`, with its error; the catch only keeps the lock usable for the next rotation, as the database's store is | Nothing | With `this.tail = run`, three tests fail: the 5xx that keeps the token, the answer that never arrived, and connecting again |
| `apps/api/src/routes/connection-delete-revokes.integration.test.ts:332` | `.then((res) => res)`, the request started and not awaited at once | Nothing swallowed, as §J found: both are awaited by `Promise.all` a few lines on | Nothing | — |
| `apps/api/src/routes/tenants/members.integration.test.ts:563` | `answer.catch(() => undefined)` | Nothing swallowed, as §J found: `Promise.all(answers)` awaits the same promises and rejects with their error; the catch only keeps one from being unhandled while the test waits | Nothing | — |
| `packages/orchestration/src/imap-dav-target.integration.test.ts:197` | `client.logout().catch(() => undefined)` in a `finally` | Expected: a clean-up that must not throw, as a throw from a `finally` replaces the error that brought it there | The failure is said with `console.warn` | CI's integration job; a log line only |
| `packages/testing/src/testcontainers-setup.ts:73`, `:124` | An empty catch around the log file's last line; the four `data` and `err` handlers beside them the same | Expected: a stream's event handler must not throw, or the run ends. But a log that stopped short said nothing | `appendToTestLog` (`container-chores.ts`), for all six: a failed write said once per file | `container-chores.unit.test.ts`; with the old silent catch, and with it said every time, a test fails |
| `packages/testing/src/testcontainers-setup.ts:735` | `docker rm -f <id>` with `.catch(() => {})` | Expected: a container already gone. But any other failure was taken as removed, and the next Stalwart started on the same data volume | `removeContainerOrGone`: only `No such container` is let go, anything else thrown | `container-chores.unit.test.ts`; letting everything go, or nothing, a test fails |
| `scripts/a-binary-the-stack-never-runs.unit.test.ts:755` | An empty catch round a second `dockerfileBase` call | Nothing swallowed: the same call's error is said a few lines above | The FROM is parsed once and its tag kept, so the second call and its catch go | The guard's 94 tests pass |
| `scripts/a-duty-the-gate-used-to-do.unit.test.ts:642` | An empty catch round `process.kill(-pid, 'SIGKILL')` | Expected: a group gone meanwhile (`ESRCH`) | Only `ESRCH` is let go quietly; anything else, a group left running, is said (a throw from the `finally` would replace the test's own failure, and `no-unsafe-finally` refuses one) | `node`: a reaped child's group answers `ESRCH`; the test passes |
| `test/e2e/selfhost-backup-restore.e2e.test.ts:213` | An empty catch round reading the app's logs for the failure message | Expected: a diagnostic that must not throw over the real failure. But a read that failed said "(no logs)" | The message says the logs could not be read, and why | E2E (self-hosted); a message only |
| `test/e2e/selfhost-ui.e2e.test.ts:216` | `waitForFunction(...).catch(() => {})` | Expected: the wait running out, after which the checks say what the screen shows. A page gone was taken for that too | Only Playwright's `TimeoutError` is let go; anything else thrown | Real Chromium: a wait that runs out is a `TimeoutError`, a closed page a `TargetClosedError`, which is not |

Nothing was suppressed, and no comment or marker was added for the check's sake. Gates: the
changed tests and the guards that read the changed files, both type checks, eslint on the
changed files, and the docs checks. The integration and E2E files changed are CI's to prove:
there is no container runtime where this was built.

**Not done.** In `startStalwart`, the `docker ps` loop's `catch { break; }` just above line 735
takes a failed `docker ps` for a container gone, the same shape the check did not name. The 24
one-line catches §J left, and its other follow-ups, stand.

---

## L — Blocking calls in async code (an outside, read-only check, 2026-11-21)

**Evidence.** An outside, read-only check (PERF-1, "Blocking calls in async code", status
"Needs attention") read the code on `75d7949d` for calls that make everything else wait inside
async code: in Node, a `*Sync` call inside an async function or a request handler. Fixed
patterns, nothing run. The owner's copy lists 25 calls in 19 files, line 135 of
`notifier-wiring.unit.test.ts` twice: that line holds two calls, a `writeFileSync` of a
`readFileSync`. Each was read on `75d7949d` and again on `main` at `f5c013e`.

**Sorted.** Three kinds: (a) product code on a path that serves requests or runs passes, where
the call holds up other work; (b) product code that runs once, before anything is served; (c)
test code and test set-up, where the call holds up only that test's own worker.

| Spot on `75d7949d` | On `f5c013e` | Call | Kind | Why |
|---|---|---|---|---|
| `packages/ledger/src/migrate.ts:225` | `:258`, unchanged | `readFileSync` of one migration file | (b) | `runMigrations` runs at start-up: the appliance's `start()` awaits it before it schedules anything and long before `server.listen`; the API calls `app.listen` only in the `.then` after both chains; `seed-managed` is a CLI. Nothing is served while it reads, and each read is one small file before a database round trip far longer than the read. `listMigrationVersions`' `readdirSync` (`:131` now) is the same case |
| `vitest.global-setup.ts:73`, `:78` | the same lines | `readdirSync`, `readFileSync` of the migrations | (c) | vitest's global set-up, once per run, before any test |
| `apps/api/src/a-body-that-would-not-parse.unit.test.ts:274` | same line | `gzipSync` of a small JSON body | (c) | the test's own request body |
| `apps/api/src/routes/migrations/a-failure-said-in-our-words.unit.test.ts:496`, `:508`, `:510` | same lines | `readFileSync`, `readdirSync` | (c) | the test reads the appliance's source to check its wording |
| `apps/api/src/routes/ready.unit.test.ts:59` | same line | `readFileSync` of `ready.ts` | (c) | the test reads the route's source |
| `apps/selfhost/src/a-body-cut-short-on-the-appliance.unit.test.ts:49` | same line | `writeFileSync` | (c) | the mapping file of the test's temporary config directory |
| `apps/selfhost/src/a-download-that-resumes.unit.test.ts:56` | same line | `writeFileSync` | (c) | the same |
| `apps/selfhost/src/a-log-the-appliance-serves.unit.test.ts:47` | same line | `writeFileSync` | (c) | the same |
| `apps/selfhost/src/a-name-it-answers-to.unit.test.ts:105` | same line | `writeFileSync` | (c) | the same |
| `apps/selfhost/src/a-page-on-another-site.unit.test.ts:46` | same line | `writeFileSync` | (c) | the same |
| `apps/selfhost/src/a-press-that-meets-the-share-limit-on-the-appliance.unit.test.ts:110` | same line | `writeFileSync` | (c) | the same |
| `apps/selfhost/src/an-apply-pressed-after-cutover.integration.test.ts:75` | same line | `writeFileSync` | (c) | the same |
| `apps/selfhost/src/apply-flag.unit.test.ts:80`, `:83` | same lines | `writeFileSync` | (c) | two mapping files of the test |
| `apps/selfhost/src/decisions-routes.unit.test.ts:50` | same line | `writeFileSync` | (c) | the test's mapping file |
| `apps/selfhost/src/first-pass-on-activation.unit.test.ts:62` | same line | `writeFileSync` | (c) | the same |
| `apps/selfhost/src/notifier-wiring.unit.test.ts:59`, `:135` (two calls) | same lines | `writeFileSync`; `writeFileSync` of a `readFileSync` | (c) | the test copies its mapping file into a second config directory |
| `apps/selfhost/src/one-person-on-the-appliance.unit.test.ts:47` | same line | `writeFileSync` | (c) | the test's mapping file |
| `apps/selfhost/src/runs-route.unit.test.ts:54` | same line | `writeFileSync` | (c) | the same |
| `apps/selfhost/src/selfhost-queues.integration.test.ts:179` | same line | `writeFileSync` | (c) | the same |

None of the 25 is of kind (a): one (b), counted with its `readdirSync`, and 24 (c).

**Searched for what the check did not name.** Product code in `apps/api`, `apps/selfhost`,
`apps/worker` and `packages/*`, for `readFileSync`, `writeFileSync`, `existsSync`, `statSync`,
`mkdirSync`, `readdirSync`, `execSync`, `execFileSync`, `spawnSync`, `Atomics.wait`, the
synchronous `node:zlib` calls and `pbkdf2Sync`/`scryptSync`, on `f5c013e`:

| Spot on `f5c013e` | Call | Kind | What is done |
|---|---|---|---|
| `packages/core/src/build-identity.ts:26` | `readFileSync` of the root `package.json`, on every call | (a) | **Fixed.** `buildIdentity()` answers `GET /version` on both editions, on every request, and is called for each problem report and each unreadable-answer line. The read was small and cached by the system, so the wait was short, but it was on a request path. The file is now read once per process; the env stamp is still read on every call and still wins. Shown by `build-identity.unit.test.ts`, *reads package.json once*: three more calls make no more reads; with the old file it saw four reads |
| `packages/shared/src/container-hash.ts:181` | `inflateRawSync` of each member of a zip | on a pass | **Left as it is (D2 below).** Reached only for a rendering this product asked Google Drive to export (ADR-0046), during the file pass and when a WebDAV target is read back. On the appliance, passes share the process with the web server, so an inflate holds up its requests while it runs. Measured here: 1.5 ms for 1 MB of inflated content, 16 ms for 10 MB, 52 ms for 50 MB; Drive refuses to export past a size of its own (`exportSizeLimitExceeded`), which bounds it. The sha256 that every file of every pass already gets is as long again, and is synchronous too, so moving the inflate alone off the event loop would halve the wait, not end it; ending it means making the reconcile core's `contentHash` hook async |
| `apps/selfhost/src/config-dir.ts:77`, `:87` | `readdirSync`, `readFileSync` of the mapping files | (b) | `loadConfigDir` runs once in `start()`, before anything is scheduled or served |
| `apps/worker/src/index.ts:93` | `readFileSync` of `--config` | (b) | the worker CLI's first step, before its first pass |
| `packages/testing/src/testcontainers-setup.ts`, `packages/connectors/src/zip-test-writer.ts`, the `__tests__/` helpers in `apps/api`, `packages/ledger` and `packages/managed` | many | (c) | test support, never imported by product code |

Nothing else turned up: no `existsSync`, `statSync`, `mkdirSync`, `execSync`, `spawnSync`,
`Atomics.wait` or synchronous key derivation in product code. `zip-archive.ts`, which reads
customers' archives, already inflates with the streaming `createInflateRaw`.

**Not done, on purpose.** No test was changed to quiet the check (D1), and nothing was added
whose only purpose is to make it quiet. Test code on `f5c013e` holds about 3,500 synchronous
file, process or zlib calls in some 470 files, most of them the guards in `scripts/` reading the
source they check.

**Decided (the owner, 2026-11-21).** Both as advised:

- **D1, the 24 test spots: leave them as they are.** Each blocks only its own test worker.
  Moving them, or the other test calls of the same shape, to the async variants gains nothing
  at run time.
- **D2, `inflateRawSync` in `container-hash.ts`: leave it as it is.** The stall is bounded by
  the size Drive will export, and the sha256 every file already gets is as long and as
  synchronous. Moving the inflate alone would halve the wait for renderings only; moving all
  hashing off the event loop would change the reconcile core's `contentHash` hook. Neither is
  planned.

**2026-11-24, a second reading (the same check, on `c482f8fd`).** The check came back with the
status "Needs attention" and 25 spots, line 135 of `notifier-wiring.unit.test.ts` again counted
twice. Read on `main` at `7dfe58d9`: twenty-four are spots of the table above, on the lines it
gives. One is new: `apps/selfhost/src/a-fault-the-appliance-answers-with-a-reference.unit.test.ts:45`,
a `writeFileSync` of the test's own temporary mapping file, in a test added on 2026-11-23, kind
(c). `selfhost-queues.integration.test.ts:179` is not on the new list, though its call is still
there. Nothing changed: D1 and D2 stand, and the owner was given the same reason to paste.

## M — A comparison that is not a secret (an outside, read-only check, 2026-11-24)

**Evidence.** An outside, read-only check (JS-07) flagged `packages/connectors/src/caldav-source.ts:744`,
unchanged on `main` since `c482f8fd`, as a comparison of a secret that does not take constant
time. The line is `page.syncToken === next`.

**Read.** It compares the sync token a CalDAV server returned for a page of a `sync-collection`
report (RFC 6578) with the token the client sent for that page, so that a server that keeps
handing back the same token cannot make the sync loop for ever. A sync token is an opaque bookmark:
it travels in plain responses and marks where the next sync starts, and it is not a password, a
key or a code. Both values are the client's own, so a difference in timing reveals nothing. The
check most likely matched the word *token*.

**Decided.** A false positive, read on 2026-11-24; nothing changed. The owner was given a reason
to paste.

## Q — The release's SBOM lists what the product runs (an outside, read-only check, 2026-11-24)

**Evidence.** An outside, read-only check (SBOM-1) compared the `bom.json` attached to
`v0.2.0-alpha.18` with the packages it found in this repository, and reported two findings:
"2 packages in both lists with another version" and "194 packages not in our list". Read again
here against the published `bom.json` and `pnpm-lock.yaml` on `main` at `cdd6e89`.

**The cause.** Security Scan's "Generate CycloneDX SBOM" ran `cyclonedx-npm`, which builds the
SBOM from `npm ls` at the repository root. This is a pnpm workspace, and the root `package.json`
names 3 dependencies and 25 devDependencies and no `workspaces`, so `npm ls` saw nothing of the
14 workspace projects but what the root itself pulls in.

| Finding | Kind | What it is |
|---|---|---|
| 2 packages in both lists with another version | Explained | `magic-string` (1.4.5 and 1.4.3) and `ansi-styles` (4.3.0 and 5.2.0) each have two versions in the tree, and the old BOM listed one of each (1.4.5, 4.3.0). Both second copies are dev tooling of `apps/web`. The new BOM lists all four, each `scope: excluded` |
| 194 packages not in our list | **Real; fixed here** | alpha.18's BOM held 545 distinct name@version pairs and lacked **56 production packages** the apps import, among them `jose` (`apps/api/src/middleware/auth.ts`), `helmet` (`apps/api/src/index.ts`), `@mollie/api-client`, `pg-boss` (`packages/scheduler`), `axios`, `follow-redirects` and `react-router`. It marked nothing as dev, though 344 of its pairs are dev tooling, and named no `@openmig/*` package. On today's lockfile, 208 of its 753 entries are not in that BOM; the check counted 194 on the commit it read |

**Fixed.**

- The step runs `pnpm sbom --sbom-format cyclonedx --out bom.json` (pnpm 11.29.0, pinned in
  `packageManager` and already installed in the job), keeping its name and its fatal-on-a-tag
  handling. It reads every workspace project from the lockfile: 643 components, a license on each,
  the 257 production packages `required` and the 386 dev ones `scope: excluded`.
  `metadata.component` stays `ownpace@<version>`, so `release-verify.mjs`'s `checkBom` passes as
  before. Not `--lockfile-only`, which lists no license at all.
- A step right after it, *The SBOM lists every production package*, runs
  `scripts/sbom-complete.mjs`: every package in pnpm's own production set (`pnpm ls -r --prod
  --depth Infinity`, read separately from the SBOM) must be a component and not excluded, and the
  set must hold `jose`, `helmet`, `pg-boss` and `axios`, so an empty answer cannot pass. Run on
  alpha.18's `bom.json` it refuses with the 56; on the new one it passes, 257 of 257.
  `scripts/a-bill-of-materials-that-read-one-package-json.unit.test.ts` holds it on a fixture cut
  from both outputs, and refuses each production package by name when it is deleted or marked dev.
- `scripts/a-pin-that-knows-it-is-behind.unit.test.ts` is anchored on the new command, and still
  refuses an npx that may install, put back on the line.

**What the new BOM still leaves out.** 110 of the lockfile's 753 entries: all optional, and all
installed only on another platform (105 bound by `os`, `cpu` or `libc`, such as `@esbuild/*` and
`@rollup/rollup-*`, and 5 WebAssembly fallbacks such as `@napi-rs/wasm-runtime`). The SBOM
describes the tree installed on the runner that builds it.

**Left for later.**

- ~~Dropping the `@cyclonedx/cyclonedx-npm` devDependency, and any override that exists only for
  it, once the new step has run on a tag.~~ **Done for alpha.31** (2026-12-06): `pnpm sbom` has
  written every tag's `bom.json` since alpha.20, and nothing ran the tool. Read before removing,
  on `main` at `10494e06`: `pnpm why -r` finds `fast-uri@3.1.9` only under `ajv@8.20.0` and
  `js-yaml@4.3.2` only under `xmlbuilder2@4.0.3`, both only under
  `@cyclonedx/cyclonedx-library@10.5.0` <- `@cyclonedx/cyclonedx-npm@7.0.1`; and of every
  installed package's manifest, only those two name `libxmljs2` (the library as an optional
  peer). So the devDependency went, and with it `fast-uri@<3.1.8`, `js-yaml@<4.3.2`,
  `libxmljs2: "-"` and the cooldown exception `js-yaml@4.3.2`. `pnpm install --lockfile-only`
  with pnpm 11.29.0, the version `packageManager` pins, took 325 lines out of `pnpm-lock.yaml`
  and added none: 35 packages, the two CycloneDX packages and the 33 they alone pulled in,
  `libxmljs2` nowhere among what is left. Every other override still names a package the lockfile holds.
  `pnpm sbom` on the new tree writes 610 components where `main`'s wrote 645, the 35 gone all
  dev-only, and `scripts/sbom-complete.mjs` reads it as listing all 259 production packages,
  none excluded. `a-bill-of-materials-that-read-one-package-json` now holds that none of them
  comes back unnoticed.
- An SBOM per image, for the operating-system packages of the base images, which no npm or pnpm
  BOM lists.

## O — A list read again in a loop, and green CI (an outside, read-only check, 2026-11-24)

**Evidence.** An outside, read-only check read `main` at `20038a66` (#2123) and named five spots
under PERF-4, "the same data read or parsed again inside a loop", and one finding under QUAL-3,
"green in CI proves less than it seems". Each was read on `main` at `20038a66`, where all six
still stand as the check gives them.

**PERF-4.**

| Spot on `20038a66` | Verdict | Why |
|---|---|---|
| `scripts/idp-pin-watch.mjs:1876` | **True, fixed** | `main()` kept the issue of each of the report's seven rows with `keepIssue(row, gh, row.title)`, and each call ran `gh issue list --state open --limit 1000 --json number,title,body`: seven requests to GitHub for the same list, each parsed again. Now `keepIssues` lists the open issues once (`openIssues`) and hands that list to `keepIssue` for every row. `keepIssue` takes it as an optional fourth argument and, left without it, lists them itself as before, so its existing callers and tests are unchanged. One list can serve every row because every row has a title of its own: the seven `TITLES` are distinct, and the guard's *the routine pins* test already holds that `watch()` gives seven distinct titles. A row opens, edits or closes only issues under its own title, so nothing one row writes changes what the next row finds. `keepIssues` refuses two rows under one title, a row without one counting as the identity provider's, as `keepIssue`'s default does. A list that cannot be read is every row's error, as it was when each row read it. Shown by `a-pin-that-knows-it-is-behind.unit.test.ts`, *every row from one list of the open issues (PERF-4)*: five rows, one `issue list`; with the list not handed on, the test fails |
| `scripts/lessons.mjs:184` | False | `collect()` maps over `guardFiles(dir)`, and each pass reads a different guard file, once |
| `scripts/lessons.mjs:259` | False | Not in a loop: the one read of `docs/LESSONS.md`, in `--check` mode |
| `scripts/release-verify.mjs:442` | False | `asJson` parses bom.json's bytes once per release check. Its one caller is `checkAssets` (`:429`), whose one caller, `main` (`:597`), runs it once |
| `scripts/workplan-index.mjs:304` | False | `check()` reads the README once per run; its one caller is the CLI's `--check` (`:359`) |

**QUAL-3.** The check took `main` at `20038a66`, whose push run of CI skipped the test jobs, for
green that proves little. False:

- `20038a66` (#2123) changes two files, both under `docs/workplans/`. Its push run,
  45415351286, ran `detect-changes`, `docs-hygiene` and `fixture-uuid-check`, skipped `lint`,
  `unit-tests`, `ui-tests`, `migration-lint` and `integration-tests`, and `ci-complete` passed.
  That is by design: `detect-changes` found no code change, and `ci-complete` fails any gate
  that was owed and skipped.
- The code in that tree is the code of its parent, `8f46f61c` (#2118). That commit's push run,
  45411654993, ran and passed `unit-tests (all)`, `lint`, `ui-tests` and
  `integration-tests (ubuntu-24.04-arm)`.
- Every pull request must be up to date with `main` before it merges, and `ci-complete` is
  required on it (`docs/testing.md`), so each tree that lands was validated on its pull request
  too.
- No step in `.github/workflows/ci.yml` has `continue-on-error`, and each run read its own
  commit (`head_sha` of both runs), not an earlier one.
- `ci.yml` already explains the docs-only skip and the cancelled middle runs of a burst of
  merges (the comments at lines 141 to 190), and
  `a-run-that-was-cancelled-and-called-green.unit.test.ts` guards them.

No workflow changed.

**Decided.** PERF-4 at `idp-pin-watch.mjs` fixed; the other four PERF-4 spots and QUAL-3 read
as false on 2026-11-24, and nothing changed for them.

## P — Two support lists that served every row (an outside, read-only check, 2026-11-24)

**Evidence.** An outside, read-only check (PERF-2) named two operator-only routes in
`apps/api/src/routes/support.ts` that answer with every row they can see. Read on `main` at
`20038a6`:

| Spot on `20038a6` | Route | What it read |
|---|---|---|
| `apps/api/src/routes/support.ts:223` | `GET /support/tenants` | every organisation, from `public.support_tenants`, `ORDER BY tenant_name`, no `LIMIT` |
| `apps/api/src/routes/support.ts:944` | `GET /support/retained-invoices` | every invoice an erasure kept, from `public.support_retained_invoices`, `ORDER BY purged_at DESC NULLS LAST, period_start DESC`, and every erasure's invoice numbers, from `public.support_erased_invoice_numbers`, `ORDER BY purged_at DESC NULLS LAST`; no `LIMIT` on either |

Both lists grow with the platform: one row per organisation, and one per erasure and per
invoice kept, which are never deleted. Neither does harm at today's size; both would answer
slower, and send the browser a larger table, every year.

**Decided (the owner, 2026-11-24).** *"page both (Show more) in alpha.20; a plain maximum would
hide rows from the operator."*

**Done.**

- **Keyset paging on both routes**, a hundred rows a page (`SUPPORT_PAGE`), in
  `apps/api/src/support-page.ts`. Each list keeps its order and gains a last key that gives every
  row one place: `tenant_id` after `tenant_name`, which is not unique; `invoice_id` after
  `period_start`; `tenant_ref` after the erasure's `purged_at`. Only a purge writes
  `retained_invoice_ids` and `invoice_numbers`, and a tenant is purged once, so one `tenant_ref` is
  one row of the numbers list. The response carries `next`, an opaque cursor (base64url of a small
  JSON object), and `null` on the last page; `?after=` continues. Times in a cursor are text to
  the microsecond, as the log's are, so rows stamped in the same millisecond are not skipped. A
  NULL `purged_at`, which sorts last, is paged with the rest. On `/retained-invoices` one cursor
  says where each list goes on or that it has ended; a later page reads only a list that has more.
- **A cursor that does not parse is a `400`** naming `after`, before any read and with nothing
  recorded: not base64url, not JSON, an extra or missing field, an id that is not a uuid, a day
  or a time that does not exist, a time cut to milliseconds, the other route's cursor, or the
  parameter given twice.
- **Every page is its own `support_read` row.** *Show more* is the operator choosing to look at
  rows they had not seen, and the log records what was looked at, as each page of `/log` already
  is; a row for the first page alone would let an operator read every organisation past the first
  hundred with nothing to show for it. The row carries no query and no count: the database refuses
  both for these views (managed migrations 0019, 0025, 0026), and this change does not widen that.
  Said in the comments above both routes.
- **The screens** (`apps/web/src/pages/Support.tsx`) read the routes with `useInfiniteQuery` and
  show **Show more** under the list only while the last page said there is more, so a list of one
  page looks as it did. Pressed, it fetches the next page and adds it below. On the retained
  invoices screen one button continues both lists. The filter on the organisations list counts the
  organisations shown so far.
- `apps/api/docs/openapi.yaml`: `after`, `next`, the `400`, and the `numbers` list the spec had
  never described.

**Shown by.** `apps/api/src/routes/support-paging.unit.test.ts`, against PGlite with both
migration chains: 202 organisations, five of them with the same name across the first page
break, come back as 100, 100 and 2, each once, in the database's order; 104 kept invoices and 250
erasures with numbers come back as pages of (100, 100), (4, 100) and (0, 50), the first invoice
page ending inside the rows with no purge time and the numbers' breaks between two purge times
one microsecond apart; three pages write three rows; an empty list is one page with `next` null;
fourteen kinds of bad cursor are each a `400` with nothing recorded. Two mutations were each
caught: dropping the id from the organisations' keyset, and cutting the numbers' cursor time to
milliseconds. `apps/web/src/pages/a-list-shown-a-page-at-a-time.unit.test.tsx`: *Show more*
appears only when there is more, fetches with the cursor given, adds below, and goes on the last
page.

## N — The web image's base (an outside, read-only check, 2026-11-24)

**Evidence.** An outside, read-only check (IMG-4) named `apps/web/Dockerfile:94`, the web image's
base: `nginx:1.31.9-alpine-slim`.

**Read.** `nginx:1.31.10-alpine-slim`, pushed on 2026-11-24, moves nginx 1.31.9-r1 to 1.31.10-r1,
and libssl3 and libcrypto3 3.5.9-r0 to 3.5.9-r1, on the same Alpine 3.24 root filesystem (0119's
Status, 2026-11-24, read from Docker Hub's registry).

**Decided.** Fixed by alpha.20's image pins (#2127): `apps/web/Dockerfile` and
`deploy/compose/www.yml` move to `1.31.10-alpine-slim`, on the owner's *"yes on all"* for alpha.20.

## R — An import cycle, a swallowed test error and the start-up hook (an outside, read-only check, 2026-11-24)

**Evidence.** The same outside, read-only check named three findings on `main` at `20038a66`,
each read there and still present on that commit.

**CQ-06, an import cycle: true, fixed.** `apps/api/src/routes/connections.ts:106` (the import
statement that ends at `:113`) imports `./migrations/index.ts` for the shape builders, and
`migrations/index.ts:133` mounts `./cirrux-oauth-routes.ts`. The Cirrux Drive consent there
reached back into the connection routes with `await import('../connections.ts')`
(`cirrux-oauth-routes.ts:251`) for `requalifyStoredConnection`, and its comment said it was lazy
only because of the cycle. Done:

- The family that measures a stored account again moved, word for word, to
  `apps/api/src/routes/qualify-and-remember.ts`: `requalifyStoredConnection`,
  `qualifyAndRemember`, `qualifyAndRememberNow`, `cirruxQualifyDeps`, the door budget and the
  qualification floor. It imports neither `connections.ts` nor `migrations/index.ts`, directly or
  through anything it imports. The database pool moved with it and `connections.ts` uses the same
  one, so the process still opens one pool for both, as before.
- `connections.ts` and `cirrux-oauth-routes.ts` import it statically. The dynamic import and its
  comment are gone; the try/catch and the warn log around the call stay.
- Nothing else changes: the same functions, logs, budgets and audit events.
- `an-organisation-closed-at-every-door.unit.test.ts` counts the three uses of the stored access
  that moved (the decrypt, `qualifyAccount` and the inner `qualifyAndRemember`) in the new file,
  14 rather than 17 in `connections.ts`, and says why the new file asks no close of its own: it
  opens no door, and each caller (the create, the Test and the rotation in `connections.ts`, and
  the Cirrux Drive consent) asks before it.
- `a-qualifier-wired-to-a-guard-that-never-lets-it-run.unit.test.ts`, which reads the qualifying
  guard and dispatch as text, reads them in the new file, and
  `scripts/a-client-the-worker-never-got.unit.test.ts` looks there for the API's
  `cirruxDeploymentClient(` call.
- Guard: `apps/api/src/routes/no-way-back-to-the-connection-routes.unit.test.ts` walks the
  relative static and dynamic imports reachable from `connections.ts` within `apps/api/src` and
  fails on any path back to it. With the old lazy import put back it fails, naming the path
  through `migrations/index.ts` and `cirrux-oauth-routes.ts`. It claims that and no more; it is
  not a survey of other cycles.

**ERR-1, a swallowed test error: true, fixed.**
`packages/orchestration/src/a-dav-source-through-the-managed-door.unit.test.ts:143` ended a
CalDAV and a CardDAV `listFolders()` against the test's fake server with
`.catch(() => undefined)`, and asserted only on the requests that arrived, so any failure at all
was let go. Run, the fake server causes none: it answers every request with an empty
multistatus, and both listings resolve to `[]`. So there was no expected failure to let go, and
the catch is replaced by asserting that outcome, `toEqual([])`. A listing that throws now fails
the test. Nothing else in the test changed. As with the test catches of §K, the catch was made to
let go nothing it cannot name.

**AIR-2b, the assistant's start-up hook: judged false, kept, and guarded.** `.claude/settings.json:3`
registers a `SessionStart` hook that runs `.claude/hooks/session-start.sh`. It stays, because:

- it is the repository's own script;
- its first action is to exit unless `CLAUDE_CODE_REMOTE` is `true`, so on anyone's own computer
  it does nothing;
- in a Claude Code on the web container it runs `pnpm install --frozen-lockfile`, which installs
  exactly the lockfile's versions; without it a fresh web session starts with an incomplete
  workspace, as the script's header explains;
- no setting redirects the model's address, and no MCP server is configured.

Guard: `scripts/a-start-up-hook-read-as-a-risk.unit.test.ts` pins all of that, so a later change
cannot quietly add one. `.claude/settings.json` holds only `hooks.SessionStart` with that one
command; no `env` sets a `*_BASE_URL`, an `ANTHROPIC_*` variable or a proxy; there is no
`apiKeyHelper`, `mcpServers`, `enableAllProjectMcpServers` or `enabledMcpjsonServers`; there is
no `.mcp.json` at the root; the hook's first action is the `CLAUDE_CODE_REMOTE` exit, and every
install it runs uses `--frozen-lockfile`. The hook and the settings file are unchanged.

**Not done, on purpose.** No other import cycle was looked for, and nothing was added for the
check's sake alone. No CHANGELOG entry: nothing a person running Ownpace sees changes.

## S — A path from the command line, and an address checked before it is followed (an outside, read-only check, 2026-11-25)

**Evidence.** An outside, read-only check of `main` at `49672bab`, 2026-11-25, reported two
findings. Both lines are unchanged on `main` at `0c4a17d8`.

- **JS-06**, a file path built from input: `apps/worker/src/index.ts:92`,
  `const absolutePath = resolve(process.cwd(), configPath);`, read by `readFileSync` on the next
  line.
- **JS-10**, a redirect to an address from input: `apps/web/src/pages/Grant.tsx:498`,
  `globalThis.location.assign(consent);`.

**Read.**

- **JS-06.** `configPath` is the worker CLI's own `--config` argument (`parseArgs`, in the same
  file), typed by whoever runs the command; no request, page or job hands it in. The command
  reads the file with that person's own rights and parses it as a mapping config, so a path
  outside any folder gives them nothing they could not read already. Resolving against
  `process.cwd()` is item I's fix: the path used to be resolved against the script's own folder.
  Workplan 0163 §4.3 read the same line when Semgrep's `path-join-resolve-traversal` reported it,
  and `KNOWN_FINDINGS` in `scripts/semgrep-report.mjs` gives that reason, so Semgrep's summary
  calls the spot known on every run, as on `0c4a17d8`.
- **JS-10.** `consent` is not the address the API answered but what
  `consentToFollow(provider, url)` returned (`apps/web/src/services/address-to-follow.ts`,
  workplan 0163 T4): the address as parsed, `https:`, on exactly the one host `CONSENT_HOSTS`
  names for that provider, or null; on null the page opens nothing and says the address is not
  the provider's own page. That is the check's own advice, a fixed list of allowed destinations.
  `apps/web/src/pages/a-grant-button-that-goes-only-to-google.unit.test.tsx` holds it on both of
  the page's buttons, this one and the person's link's (`Grant.tsx:285`): `http:`, another host, a
  lookalike, `javascript:`, no address and a path of our own are each refused, and taking the
  check out of either button fails it. Semgrep's `js-open-redirect-from-function` does not report
  this line.

**Decided.** Both false positives, read on 2026-11-25; nothing changed. The owner was given a
reason to paste for each.

## T — An error dropped where free space is read, two lists of packages, two doors open on purpose, and a page built from constants (an outside, read-only check, 2026-11-25)

**Evidence.** An outside, read-only check of `main` at `49672bab`, 2026-11-25, reported six
findings. The four files it names are unchanged on `main` at `5c073989`.

- **ERR-1**, `packages/orchestration/src/destination-space.ts:60`:
  `void asked.finally(() => target.disconnect?.()).catch(() => undefined);`.
- **SBOM-1**, medium: 100 packages in the check's reading of the code are not in our bill of
  materials.
- **SBOM-1**, low: 53 packages in our bill of materials are not in the check's reading of the code.
- **GEN-33**, `apps/api/src/routes/access-requests.ts:162`: `POST /api/access-requests` changes
  data with no sign-in in front of it.
- **GEN-33**, `apps/api/src/routes/billing/webhooks.ts:60`: `POST /api/billing/webhooks/mollie`,
  the same.
- **JS-02**, `site/build.mjs:899`: data put into the page as HTML.

**Read.**

- **ERR-1: true.** The chain lets a writer's connection go after its free-space answer, and its
  `catch` dropped two failures that nothing else sees: a connection that would not close, and a
  read that failed after its ten-second limit, by which time the race had answered `not_answered`
  and logged only the timeout. A read that fails within its limit is the race's, and `readOne`
  logs it. The same file dropped a third the same way: the `close()` of what was opened to ask
  (`:86`).
- **SBOM-1, both: the list read is not this code's.** The bill of materials on the latest
  release is alpha.19's `bom.json`, made from alpha.19's C, `909e6d74`, not from `49672bab`, and
  by `cyclonedx-npm`, which §Q replaced. Against the lockfile's SBOM of `main` (`pnpm sbom`, 643
  components: 257 production, 386 dev-only), alpha.19's lacks 98 packages, 56 of them production
  ones (§Q's gap), and lists 344 dev-only packages without marking them dev. Neither list holds a
  package of the images' operating systems: only each image's own SBOM does (SBOM-1, #2137). The
  check's counts, 100 and 53, match none of these sets exactly, and it named no package, so none
  was read one by one. alpha.20 is the first release that publishes both lists made the new way.
- **GEN-33, the access request: open on purpose.** The asker has no account yet. The file's
  header and the API description (`security: []`) say who may call it and what makes a public
  write safe: an INSERT-only grant under row security, every field capped, a refusing rate limit,
  the same answer whatever happens, and a trap field. It takes no id from the request. Held by
  `access-request-under-rls.unit.test.ts`, `access-requests.integration.test.ts`,
  `access-requests-rate-limit.integration.test.ts`, `access-request-duplicates.unit.test.ts` and
  `a-knock-no-person-made.unit.test.ts`.
- **GEN-33, Mollie's webhook: open on purpose.** Mollie calls it and cannot sign in. Of the body
  it trusts nothing but a payment id: the payment is fetched from Mollie with this service's own
  key, so only this account's payments are found, and the change is made from the payment's own
  metadata under that organisation's row security; a repeat changes nothing. A forged call can
  at most make the service read again the true state of one of its own payments. The API
  description marks it `security: []`; `invoice-billing.integration.test.ts` holds the repeat and
  the payment that names no invoice.
- **JS-02: a static page built from constants.** `site/build.mjs` has no `innerHTML`,
  `outerHTML`, `document.write` or `insertAdjacentHTML` anywhere. Line 899 opens `searchLinks`,
  which writes a page's canonical and `hreflang` `<link>` tags into the static HTML when the site
  is built, in Node, before anyone visits. Every value in it is a constant: `PUBLIC_SITE_URL` is
  the literal `https://www.ownpace.eu` (`site/security-txt.mjs`), the locales come from
  `LOCALES`, and the paths from `urlFor`'s fixed page keys. No visitor's input reaches it, and
  nothing is written into a page in a browser.

**Fixed: ERR-1.** Each failure is now one log line naming the migration, the data type and the
destination: a connection that did not close after the answer, a read that failed after its
limit, and what was opened to ask and did not close. The answers do not change. In
`destination-space.unit.test.ts`, four new cases: three fail on the old code, and the fourth holds
that a failure within the limit is logged once, not twice.

**Decided.** SBOM-1: already fixed on `main` by §Q (#2133) and the images' own SBOMs (#2137); read
again against alpha.20's published lists, and package by package if the check names them.
GEN-33, both, and JS-02: false positives; nothing changed. The owner was given a reason to paste
for each.

**Read again, 2026-11-25, against alpha.20's published lists**, as decided. Read from the release
`v0.2.0-alpha.20`, each file's sha256 the one GitHub lists for it:

- **`bom.json`** is CycloneDX 1.7, made by pnpm 11.29.0, for `ownpace` 0.2.0-alpha.20: 643
  components, each listed once, 257 production and 386 dev-only (marked `scope: excluded` and
  `cdx:npm:package:development`), all npm. Made again from the lockfile at C (`70582df2`) on a fresh
  install, with the release's own command (`pnpm sbom --sbom-format cyclonedx`): the same 643
  components and the same dependency graph; only the timestamp, the serial number and the order of
  12 components differ. It names no commit; the release that carries it does. It lists what installs
  on linux-x64 with glibc: the lockfile's 110 other entries are optional builds for other platforms
  and WebAssembly fallbacks, none of them production.
- **The eight image SBOMs** are SPDX 2.3, by syft 1.51.0 through BuildKit 0.35.1, one per image and
  platform, each naming its image by the digest GHCR's `0.2.0-alpha.20` tag points to; amd64 and
  arm64 list the same packages. api: 236 packages, 15 of them Debian 13.8's and 219 npm; worker: 149
  (15 and 132); selfhost: 18 (15 and 1); web: 22, 21 of them Alpine 3.24.4's, nginx 1.31.10 among
  them. The api, worker and selfhost images also list Node 26.13.1.
- **Between the two:** 203 of the images' 219 npm packages are in `bom.json`, all as production; the
  other 16 are the 13 workspace packages, the root, and two test fixtures' `package.json` files. 54
  production packages in `bom.json` are in no image SBOM: all come only from `apps/web`, whose code
  the web image carries bundled, where a scanner cannot see it, which is what `bom.json` is for
  (`docs/release.md`).
- **So SBOM-1 stays fixed:** alpha.20's list is this code's, made the new way, and each image lists
  its own operating system. The check named no package, so none was read one by one. The Windows zip
  carries no SBOM of its own.
- One sentence was wrong and is put right here: `scripts/image-sbom.mjs` and `docs/release.md` said
  nothing in an image's document is changed but its name; the script also adds a one-line `comment`
  naming the image by digest and the platform.

## U — The runtime's zstd library (code scanning, IMG-5, 2026-11-25)

**Evidence.** Code scanning alert #2098, Trivy, rule `CVE-2026-124851`, high: *Zstandard
information disclosure via uninitialized buffer*, in `libzstd1` 1.5.7+dfsg-1, fixed in
1.5.7+dfsg-1+deb13u1. First seen by Security Scan run #6637 at `70582df2` (alpha.20's release
commit), in `trivy-image-ownpace-worker-release` (`ownpace-worker:0.2.0-alpha.20`) and
`trivy-image-ownpace-worker-edge`.

**Read, 2026-11-25.**

- **The advisory.** NVD, Debian's security tracker, OSV, cve.org, GitHub's advisory database and
  zstd's repository were all refused to this reading, so the CVE's own text was not read beyond
  the alert's. What was read: the fixed package's own Debian changelog, in the new image at
  `/usr/share/doc/libzstd1/changelog.Debian.gz`. Its one entry is `libzstd (1.5.7+dfsg-1+deb13u1)
  trixie-security; urgency=medium`, `* CVE-2026-124851`, dated 24 Nov 2026. So Debian 13's fix is
  a security upload of that one CVE.
- **Where it is.** The package comes from the runtime stage,
  `gcr.io/distroless/nodejs26-debian13:nonroot`, pinned at `ffa8a754…` in
  `apps/api/Dockerfile`, `apps/worker/Dockerfile` and `apps/selfhost/Dockerfile` (held equal by
  their guards). So `ownpace-api` and `ownpace-selfhost`, at alpha.20 and `:edge`, carry the same
  package as the worker. The build stage's `node:26.13.1-trixie-slim` does not ship. The
  other images carry no Debian `libzstd1`: `ownpace-web`'s nginx base has no zstd at all, but
  `postgres:18.7-alpine` (`0115267a…`, both database builds, read on arm64) carries Alpine's
  `zstd-libs` 1.5.7-r2, which PostgreSQL links. Alpine's security database was refused to this
  reading, so whether Alpine counts 1.5.7-r2 as affected is not known here; the tag has no newer
  digest. If a scan names it, the precedent is the libxml2 step both database builds once had
  (CHANGELOG, CVE-2026-86144): an exact `apk add` of Alpine's fixed release.
- **The fix.** The `nonroot` tag's index is now `a84242e7…`. Each platform's layers were read
  from the registry, against their digests: on amd64 (`b9652610…`) and arm64 (`2d4b3d13…`) the
  15 Debian packages are the old ones but `libzstd1`, now 1.5.7+dfsg-1+deb13u1; the image's
  annotation still says Node 26.13.1, and the last layer, Node's, is the same size.
- **Reachable? No.** `/nodejs/bin/node` links neither `libzstd.so.1` nor `libcrypto.so.3` (its
  `NEEDED`: libatomic, libdl, libm, libstdc++, libgcc_s, libpthread, libc, the loader); Node's
  zlib, zstd and OpenSSL are its own, built in. Of every ELF file in the image, the one that links
  `libzstd.so.1` is Debian's `libcrypto.so.3`, which nothing loads (0166, 2026-11-24, for
  OpenSSL). The worker's production closure (125 packages) has no native addon; the API's has one,
  `better-sqlite3`, which links neither library. The image has no shell, apt, curl or git. To
  reach the bug an attacker would need a process in the container that loads the system library
  on data they shape, and none exists.
- **What stays.** `libssl3t64` is 3.5.9-1~deb13u1 in both digests, so the two OpenSSL alerts per
  image stay (0166 §B).

**Done.** The three Dockerfiles move to `a84242e7…`. No open Dependabot pull request moved it.
Closes when Security Scan's image scan reads images rebuilt from it; the alert is not dismissed.

**Merged, 2026-11-25,** as #2172 (`76244379`), in alpha.21. The first image scan on `main` after it,
Security Scan run 45720739726 on `7b3b43a0`, read the api, worker and appliance images at `:edge`
without `CVE-2026-124851`; what they still carry is the two OpenSSL alerts of 0166 §B, which have no
fixed package yet. Both database builds read 0 high; Alpine's `zstd-libs` 1.5.7-r2 was not
flagged. The scan's legs on alpha.20's own images keep the alert until alpha.21's tag, the next
release whose images a scan reads.

## V — Errors dropped in three tests' resets, and two jobs written twice (an outside, read-only check, 2026-11-26)

**Evidence.** The check read `main` at `7b3b43a0` on 2026-11-26. It named four spots under ERR-1
(an error caught and dropped) and, under CODE-3 (copied code, measured with jscpd, tests left
out), the largest copies with every place they occur; the owner asked for
`apps/worker/src/jobs/run-apply-deletion.ts:125` to be fixed.

**Read and done, 2026-11-26.**

- **ERR-1, `apps/api/src/routes/grant-server-domain.ts:83`.** Already fixed on `main` by #2174
  (`e0c271ab`), merged after the commit the check read: the MX read's `.catch` now logs through
  `log.warn`, with a test that a fault is logged once and names no domain.
- **ERR-1, three test files**: `a-destination-the-person-takes-back.unit.test.ts:147` and
  `a-password-the-link-never-says.unit.test.ts:118` (a `DELETE FROM audit_log` reset with
  `.catch(() => undefined)`) and `a-password-the-person-removes.unit.test.tsx:78` (an empty
  `try`/`catch` around `localStorage.clear()`). Real: a reset that broke would let a case pass on
  the rows of the case before. Merged as #2177 (`98f3b720`). With a fault put in on purpose, the
  old resets let 4, 8 and 5 cases pass; the bare ones fail every case, each naming the cause.
- **CODE-3, `run-apply-deletion.ts:125`.** Its partner is `run-apply-relocation.ts`: the two jobs
  were the same body, line for line, but for the core function each calls and the words each
  logs. Merged as #2178 (`515417ef`): `apps/worker/src/jobs/apply-one-item.ts` holds the run both
  share, and each job hands in `applyDeletion` or `applyRelocation` and its words. Every gate
  stays in core; every log line and receipt write is as before. jscpd: 7 clones of 164 lines
  between the two became 1 of 22 (each job's imports, its schema and its pools, which the
  worker's and the pool's guards require per job). E2E (managed), run 45808221622, applied a
  deletion through it.
- **The other places the check listed, read and left.** `packages/core/src/apply-deletion.ts:315`
  is a deliberate copy of the ledger-side gates, held to the original by
  `apply-deletion-evaluate.unit.test.ts`. Worth bringing together later: the token refresh that
  `box-token-provider.ts:74` and `dropbox-token-provider.ts` share (about 46 lines), the Graph
  paging and delta loop of `graph-calendar-source.ts:365` and `graph-todo-source.ts` (about 80),
  and `escapeXml`, written in six files. Not worth it: the CalDAV and CardDAV protocol helpers,
  `jmap-contact-target.ts`'s constructor, the item-shape literals in `caldav-target-writer.ts`,
  `box-file-source.ts:163`, and `scripts/drive-export-stability.ts:214`, a measurement script.


## W — The appliance's own body reader gets the API's limit (the class of EX-06, 2026-11-30)

An outside, read-only check found the API's request size limited only in part (EX-06,
`apps/api/src/index.ts`; #2257 states every parser's limit there). The appliance is not Express:
its routes read JSON through `readJson`, which collected whatever a request sent.

- **What changed.** `apps/selfhost/src/request-body.ts` holds `readJson` and `readJsonOrNone`,
  moved from `index.ts`. They read at most `APPLIANCE_BODY_LIMIT_BYTES`, 100 kB, as the API's
  parsers. Past it the reader drops what it held, stops listening, lets the rest drain unread and
  rejects with `BodyTooLarge`; a declared length over it is refused before a byte is read. The
  server's catch answers it 413 `body_too_large`, with `Connection: close`, and logs one warning
  line, not a fault. An empty body is still `undefined` and a body that is not JSON still the
  parse's `SyntaxError`.
- **Every caller read.** Each takes a small object (a state, a note of at most 1,000 characters,
  a decision, an address pair, a digest, a report of an unreadable answer), and the same routes on
  the managed edition sit behind the API's 100 kB parser, so none gets a larger limit. Seven doors
  read a body they could not use as empty (`.catch(() => ({}))`, five), as none
  (`/unreadable-answers`), or as their own 400 (a decision's resolve). Each now passes
  `BodyTooLarge` on (`unlessTooLarge`), so a body over the limit is refused and never acted on as
  an empty one. `address-changes.ts` and `readJsonOrNone` already passed on all but a parse error.
- **Tests.** `a-body-over-the-appliance-limit.unit.test.ts` (the reader: exactly the limit read,
  one byte over refused, refused before the body ends with no listener left, a declared length
  refused unread, the empty and non-JSON answers as before);
  `a-body-over-the-limit-on-the-appliance.unit.test.ts` (the real appliance over PGlite: 100 kB
  reaches the door, one byte more is 413 with the connection closed, declared or in chunks, and
  each swallowing door refuses it too; with the old `.catch(() => ({}))` put back on apply-all,
  its case fails). `drain` discards and keeps no limit.

## X — Twenty-nine places an outside, read-only check quoted, read one by one (2026-12-01)

**Evidence.** An outside, read-only check of 2026-12-01 quoted twenty-five places in the code
under RSK-01 (risks found by reading the code), with sixteen findings among them, and four more
under a second heading with one finding, `apps/api/src/middleware/auth.ts:1033`. Every quote
stands word for word at its line on `main` at `963b84f0`, alpha.26's fold, and each place was read
there. They are numbered here in the check's own order, F1 to F25 for the first list and AUTH, T1,
T2 and M1 for the second; alpha.26's changelog cites these numbers. The owner asked on 2026-12-01
for the findings to go into alpha.26, which was parked for them.

**Read.** Of the twenty-nine, seventeen are true, in full or in part (F24 as part of F7). Twelve
are not risks as quoted: nine of those got a small change all the same, the hardening the check
suggested or an edge the reading found beside the line (F4, F8, F9, F10, F12, F14, F18, F21, F22),
and three are left as they are (F6, T2, M1). F6's suggested fix would have broken every Stalwart
contacts target.

| # | Where (at `963b84f0`) | Read | Done in |
|---|---|---|---|
| F1 | `apps/selfhost/src/forget-me.ts:154` | True on the appliance, and wider than quoted | #2276 |
| F2 | `apps/web/src/i18n/strings/confirmed.ts:162` | True, the Dutch alone | #2277 |
| F3 | `apps/selfhost/src/index.ts:2066` | In part, both editions | #2276 |
| F4 | `packages/connectors/src/graph-directory.ts:94` | Not a risk; hardened | #2274 |
| F5 | `packages/connectors/src/http-rate-limit.ts:195` | True | #2274 |
| F6 | `packages/connectors/src/jmap-contact-target.ts:273` | Not a risk | nothing changed |
| F7 | `packages/connectors/src/jmap-target.ts:274` | True, narrow | #2274 |
| F8 | `packages/ledger/src/cutover-store.ts:507` | Not a risk; hardened | #2275 |
| F9 | `packages/ledger/src/pg-rate-budget.ts:100` | Not at the line; beside it, in part | #2275 |
| F10 | `packages/ledger/src/retention.ts:276` | Not a risk; hardened | #2275 |
| F11 | `packages/managed/src/offboarding.ts:448` | In part, managed | #2277 |
| F12 | `packages/managed/src/tenant-pricing.ts:69` | Not as quoted; the route retired | #2277 |
| F13 | `packages/orchestration/src/run-confirmation-pass.ts:221` | In part, both editions | #2275 |
| F14 | `packages/shared/src/first-copy.ts:56` | Not as quoted; its edge fixed | #2275 |
| F15 | `scripts/windows/uninstall-task.ps1:77` | True, the Windows appliance | #2276 |
| F16 | `scripts/check-fixture-uuid-collisions.sh:33` | In part, development only | #2276 |
| F17 | `apps/web/src/services/address-change-service.ts:117` | True, narrow | #2276 |
| F18 | `packages/connectors/src/graph-calendar-source.ts:825` | Not a risk; hardened with F4 | #2274 |
| F19 | `packages/engines/src/carddav-target-writer.ts:885` | In part, weak ETags only | #2273 |
| F20 | `packages/ledger/src/group-def-store.ts:105` | True, both editions | #2275 |
| F21 | `apps/api/src/routes/support.ts:1398` | Not a risk; its edge fixed | #2277 |
| F22 | `apps/selfhost/src/config-dir.ts:163` | Not a risk; hardened | #2276 |
| F23 | `packages/connectors/src/imap-conventions.ts:190` | In part | #2274 |
| F24 | `packages/connectors/src/jmap-target.ts:299` | Part of F7 | #2274 |
| F25 | `packages/engines/src/dav-multistatus.ts:181` | In part | #2273 |
| AUTH | `apps/api/src/middleware/auth.ts:1033` | True as a default; live and OTA cannot reach it | #2277 |
| T1 | `packages/connectors/src/token-revoker.ts:72` | In part | #2274 |
| T2 | `packages/core/src/secrets.ts:133` | Not a risk | nothing changed |
| M1 | `packages/managed/migrations/0064_a_password_tried_on_a_link.sql:95` | Not a risk | nothing changed |

**Done, by pull request.** Each fix began with a test that failed on the old code, and alpha.26's
changelog has one entry for each. Each pull request ran E2E (managed) and E2E (self-hosted) on
Postgres and on PGlite, one at a time, on the commit it merged.

- **#2273, the DAV writers and reader** (merged as `888b4cb3`).
  - **F19.** On a target that answers with weak ETags, a rewrite reads the copy first (0149 D4),
    and a read that found nothing, or failed, counted as "no version to compare": an event, card
    or file the person had deleted on the target was written there again. `rewritePrecondition`
    now reports 404 and 410 as gone from the target, as the strong path does (0168), fails the
    item on any other answer outside 2xx, and writes a copy still ours with `If-Match: *`. The
    WebDAV upload in pieces sends no `*` on its MOVE, which Sabre checks against the pieces; there
    the read before the upload is the protection.
  - **F25.** The reader decoded character references in decimal only, decoded `&#38;amp;` twice
    and threw past U+10FFFF, so a target that writes CR as `&#xD;` left it in every UID. One pass
    now reads each reference once, in either form.
- **#2276, the appliance and the page** (merged as `8a8a3c0c`).
  - **F1.** The appliance keeps its credentials in its environment, and `forget-me` read only its
    database: it withdrew nothing, while the guide said Google's tokens were withdrawn; it listed
    what only the operator can remove from the kinds the appliance writes whatever the source is;
    and it said *Done* after a failure. It now withdraws each of the four Google refresh tokens
    set where it runs, takes its list from the mapping files, and ends in *NOT DONE*, with a
    non-zero exit, when anything failed; the guide says how to run it with the appliance's
    environment. It withdraws a token no mapping reads any more too, on purpose: that token still
    works at Google. Left as it was then: run after the data is wiped, it refused and sent the
    operator to each provider by hand, though the tokens in `.env` survive a `down -v`. #2282
    closes that for alpha.27: after a wipe it withdraws the tokens in its environment all the
    same, lists what only the operator can remove from the mapping files, or every provider's page
    when those are gone too, and ends *WITHOUT THE DATA*, exit 2, never *Done*.
  - **F15.** `uninstall-task.ps1 -IncludeData` said it asked first and did not: the script
    declared no `ConfirmImpact`, and PowerShell asks only at High. It now asks, removes by literal
    path, and refuses a data root without the appliance's own `pglite` and `config` folders before
    it changes anything.
  - **F17.** Over plain http on a home-network address the browser has no `crypto.subtle`, and
    every press of the address table failed. The page now takes the same SHA-256 without it,
    pinned to the published vectors and to `crypto.subtle` byte for byte.
  - **F3.** Both editions' export waited for `drain` alone, so a download the client left never
    settled and was never logged. Both now share one helper that also ends the wait on `close`
    and `error`.
  - **F16.** The fixture UUID guard read lower-case UUIDs under `packages/` and `apps/` only; it
    now reads the whole repository, in either case. No collision exists.
  - **F22.** Hardening: the legacy-row claim names its organisation in every statement.
- **#2275, the ledger and the passes** (merged as `b9ee0ecb`).
  - **F20.** The morning discovery of shared addresses wrote "no pattern" over the pattern the
    owner had chosen for an address it could not classify, then asked again: a fresh question and
    a fresh mail every morning, in both editions. It now keeps a stored pattern, group id and name
    when it has none to give, and asks only about an address that still has no pattern.
  - **F13.** A confirmation closed its run as succeeded before its last batch of findings was
    written; a list read at that moment could miss up to 499 answers, and a failed last write was
    only logged. The pass now writes them before the run closes, and a failed write closes it
    failed.
  - **F14.** The mail that everything has arrived waited on a data type ended before its first
    copy, which never finishes one. Such a type now counts as a stopped one does.
  - **F9.** At the quoted line nothing is wrong: the rate is checked, and no caller passes a
    burst. Beside it, an appliance mapping file could set `maxConcurrent` or `requestsPerSecond`
    below 1, and the limiter then never let a request through; such a value is now refused when
    the file is read, and the shared budget refuses a burst below 1.
  - **F10 and F8.** Hardening: a dated prune of runs must name its organisation, in the type and
    when it runs; a cutover step's details set only the two grace fields of its ledger row, and
    the event trail keeps every detail.
- **#2274, the connectors** (merged as `345abede`).
  - **F5.** `Retry-After: 0`, a negative number or a date already past was a wait of 0 ms that
    spent none of the two-minute budget: the JMAP target's writes, a JMAP server's first read and its
    quota read, and the Dropbox source asked again without end. Such an ask now takes the rising backoff, no wait
    is under a quarter of a second, and the budget ends it. The Microsoft 365 files source's own
    retry gets the same floor and budget; its contacts source, which looped the same way without a
    limiter, now waits once and reports the 429, as its siblings do.
  - **F7 and F24.** The JMAP mail target picked the first account whose name, followed by `@`,
    the login's address contained, and checked its pick with the same test: `shared` passed for
    `target-shared@…`. An account now matches only exactly, by its full address or by the
    address's whole local part, which is how Stalwart names one; the login's primary mail account
    wins, and a match that is not it is refused before anything is written.
  - **F23.** A Message-ID of `<>` or `< >` normalised to nothing, so every such message in a
    mapping shared one key: the first was copied and the rest recorded as already there. It now
    counts as no id, and the message is keyed by the id derived from its own bytes, which replaces
    the empty one in the copy. A mapping that already copied one such message copies it once more,
    under its new key; the ones that were skipped arrive.
  - **T1.** A Google revocation had no time limit of its own; it now stops after thirty seconds,
    as `failed` with the reason, and never throws.
  - **F4 and F18.** Nine Graph listings followed `@odata.nextLink` and `@odata.deltaLink`, a
    stored cursor included, with the token and no check of where they pointed. Nothing could reach
    that: the links come only from Graph's own answers over TLS, and the fetch drops
    `Authorization` on a redirect to another origin. `graph-link.ts` now holds every one to the
    origin of the connection's base URL, so a national cloud keeps working.
- **#2277, the API and the managed edition**, the last to merge: alpha.26's C.
  - **AUTH.** With neither `JWT_ISSUER` nor `JWT_SECRET` set, the API read a token without
    verifying it whenever `NODE_ENV` was anything but exactly `production`: `Production`, `prod`
    or none at all accepted a token anybody could write. Live and OTA cannot reach it, since
    `managed.yml` requires `JWT_SECRET` and sets `JWT_ISSUER`. Now only `development` and `test`,
    exactly, read a token that way; under any other value the API refuses to start, and refuses
    every token at the door, with one sentence naming the three settings.
  - **F11.** A reopen marked the withdrawn erasure request by writing -1 over its window, a mark
    the purge never read: after a close, a reopen, a second close and the purge, the withdrawn
    request was completed too, and the operator's lists of what an erasure kept named its invoices
    twice. The term itself was never lost: the request's dates still give it. Managed migration
    0070 adds `erasure_record.withdrawn_at`, which a reopen sets while the promised window stays,
    and the purge completes only a request that stands, an old -1 read as withdrawn too. The two
    edges this left are closed for alpha.27 (#2280), without a migration. A close of an
    organisation that is closed already wrote a second open record; it is now refused at every
    door, as the support page's Close always refused it: the window stands until a reopen undoes
    it, and a close after the reopen asks again. Moving the first request instead would have
    changed a promise the customer was given, and marking it withdrawn would have said the
    organisation reopened; the owner chose the refusal on 2026-12-01: *"2280: refuse"*. And
    `copy-before-update.sh since` carried no `withdrawn_at`, so a rollback brought a withdrawal
    made after the copy back as a request that stands; it carries it
    now, as a window of -1, the mark of a reopen before 0070, into a database restored from before
    0070. Beside it, `since` carried no `invoice_numbers` either (managed 0054): a rollback after
    an erasure lost the Moneybird numbers the erasure kept. It carries every column of the record
    now, which its test holds, and gives an organisation erased after the copy the closure time of
    the request that stood rather than of one withdrawn before it.
  - **F12.** The quoted line re-pins an organisation's agreed prices when the stored ones cannot be
    read, which sounded like an invoice changing unseen. No invoice and no payment read them: the
    one reader was `POST /api/billing/estimate`, which no screen called and whose description said
    it matched the invoice, which none has done since the plans. The owner retired the route; it
    went with `resolveTenantPricing` and the cost calculator only it used. The table and its rows
    stay, so this takes no migration.
  - **F21.** Both audit-export downloads handed back the cursor as it was sent, and one sent with a
    line break around it, which the parser accepted, made the header's write throw: a 500. Both
    now hand back the cursor as read.
  - **F2.** The Dutch help for *Ontbreekt* said the item *is weg*, where reading it back only knows
    it was not found; a file moved or renamed at the destination lands there too. The owner
    approved the new Dutch on 2026-12-01: *"Wij hebben het geplaatst, maar bij het teruglezen is
    het niet gevonden. Bewaar uw origineel."* The English stays.

**Not changed, and why.**

- **F6.** The contacts target falls back to the login's primary contacts account when no account
  carries the login's address. That is the target's own account, and on Stalwart, which names an
  account by its bare local part and gives it no address, the fallback is the normal path: the
  suggested refusal would stop every Stalwart contacts target.
- **T2.** Every secret gets a fresh 96-bit random nonce; the key's length, the tag's length
  (pinned on both sides) and the format's version are checked. One key and no associated data is
  by design: row security keeps organisations apart.
- **M1.** `person_granted_connection.link_id` records which link a grant came through and decides
  nothing. A grant belongs to its person, organisation and connection, under row security, so a
  link deleted later (`ON DELETE SET NULL`) leaves the grant where it was.

**Decided.** The owner, 2026-12-01: the findings into alpha.26 (*"take on the four review
findings i this alpha"*, the findings of the four reviews); and F2's Dutch as written, F12's route
retired, and F11's managed migration, which keeps live's deploy one-way (*"1, 2, 3: ok"*).

## Y — Five places an outside, read-only check quoted under "data", read one by one (2026-12-01)

**Evidence.** An outside, read-only check of 2026-12-01 at 01:00 quoted five places under its
"data" heading (RSK-09). Each was read on `main` after alpha.27's fold, `6d1dc39d`; one had changed
since the check read it (D3). They are numbered here in the check's own order, D1 to D5; alpha.27's
changelog cites D2. The owner parked alpha.27 for D2 on 2026-12-01.

**Read.** One is true, D2, and it is fixed, with four more doors the sweep below found saying the
same. D3 was fixed before this read. D1, D4 and D5 are not risks as quoted, and nothing changes
for them.

| # | Where | Read | Done in |
|---|---|---|---|
| D1 | `packages/ledger/migrations/0001_baseline.sql:19` | Not a risk on live | nothing changed |
| D2 | `apps/api/src/routes/migrations/operating-routes.ts:1508` | True, and at four more doors | #2288 |
| D3 | `apps/api/src/routes/migrations/operating-routes.ts:2194`, before #2276 | Fixed before this read | #2276 |
| D4 | `packages/ledger/migrations/0045_the_answer_the_target_gave.sql:88` | Not a risk | nothing changed |
| D5 | `packages/managed/migrations/0045_the_invoice_mirrors_the_books.sql:60` | Not a risk as quoted | nothing changed |

**D2, done in #2288.** When the job queue refused a verification's job,
`POST /api/migrations/{mappingId}/verify/start` landed the run it had opened as failed, with
`Could not enqueue the scan: ` and the error's message, and answered 502 with the message itself.
The report route and the Check page read the run back through the failure rule (0136 T3), which
reads a sentence that carries no server's answer as ours, so the message reached them as it was
stored. What a job queue's driver says names what it could not reach or read: a host, a port, a
role, a table, or a setting. The door now says one sentence, in its answer and on the run: the one
a fault on our side is said in everywhere (`faultSentence`, beside `serverFault` in
`server-fault.ts`), with a reference that finds the error in the server's log and the fault on the
operator's log page. A queue that could not be reached keeps the sentence written for that,
`QUEUE_UNREACHABLE`, which names no address. The 502, its `error` label and the run's `failed`
stay, so the Check page reads them as before. `enqueueFailedSentence` (`enqueue-unless-held.ts`)
holds the rule for every door, and `apps/api/src/a-door-whose-enqueue-failed.unit.test.ts` presses
all eight doors that start work with an enqueue that throws such words: ten of its eighteen cases
failed on the old code.

**The sweep.** The API's request paths under `apps/api/src` on `main`, the tests and the
command-line scripts under `apps/api/src/scripts` aside: every place that reads an error's text with
`.message` or `String(…)` (45, in 21 files), every answer written out with a status from 500 up (30,
in 10 files), and `serverFault`, which the other 5xx answers go through. Each was read.

- **The same, at four more doors, fixed with D2.** A door that starts work and has something to
  unwind catches a failed enqueue itself. A deletion and a relocation followed through answered 502
  with the message and stored it on the receipt (`Could not enqueue the removal: `), which the
  receipt routes read back; a confirmation pass answered 502 with it; and Start, whose activation
  stands when its first pass is not queued, answered it as `firstRun.reason`, a setting's name and
  the jobs schema's included. Each now says what D2 says.
- **Fine, and why.** The other three doors that start work, *Sync now*, a cutover's preparation and
  a discovery count, let a failed enqueue reach `serverFault`, as every other 5xx on these paths
  does, the API's last error handler included: a 500 with a reference, never the error. Two 500s
  answer a configuration sentence of ours on purpose, `AuthNotConfiguredError`'s and the VIES
  requester's: each names a setting to fix, not an error's text, the kind
  `every-500-carries-a-reference.unit.test.ts` allows. The VIES check's 503 quotes Node's own words for a request to VIES's public address,
  which never name an address. The two report doors' 502s, the grant links' endings and the consent
  callbacks of Google, Cirrux Drive and Dropbox answer fixed sentences of ours, and log the token
  endpoint's or the ticket system's words. The support page's close and reopen, and an owner's
  reopen, read the message only to tell a refusal of ours from a fault. The 401s that carry jose's
  words (`Token verification failed: …`) speak of the caller's own token. The Drive sharing list's
  `not_discoverable` reason quotes Google's own words, from Google's fixed host, the rule the
  failures queue keeps for a provider's fixed host (0080, 0115 T5).
- **Read, and left for alpha.28.** A scan that fails in the worker
  (`apps/worker/src/jobs/run-verification.ts`) lands its run with the error's message, which the
  report says through the failure rule: the target's words as an error document of a kind we know,
  and anything else as written. A fault of the worker's own, at its database say, would read there
  as it was thrown. It is no request path of the API, and telling the worker's own faults from the
  target's is a change of its own; it goes with the API's one error field, which is alpha.28's.
- **Not swept.** The appliance (`apps/selfhost`), whose only user is its owner, who reads an
  error's full text by design (0136 T3).

**Not changed, and why.**

- **D1.** The baseline creates `app_user` with a password this repository publishes only when no
  role of that name exists. On live it always exists first: the bring-up's data phase sets both
  roles from `.env` over the socket before anything migrates, and creates `app_user` from
  `APP_DB_PASSWORD` when it is absent (`database_roles_match_env` in
  `deploy/compose/bootstrap-managed.sh`, `db_roles_set` in `deploy/compose/db-roles.sh`), so 0001
  finds it and leaves it alone. A value this repository publishes is refused on a real address
  before any phase from `data` on runs (`refuse_shipped_passwords`, which reads
  `deploy/compose/shipped-passwords.sh`, where the migration's literal is listed), and
  `ensure-env-secrets.sh` generates `APP_DB_PASSWORD` for a new stack. And the file cannot change:
  the migrator never reads an applied file again, and a migration a release shipped stays byte for
  byte (`scripts/a-chain-that-only-grows.unit.test.ts`, ADR-0045).
- **D3.** The export of the confirmed list waited for `drain` alone, in `send()`; #2276
  (`8a8a3c0c`, alpha.26, §X F3) replaced it with `writeWithBackpressure`, which also ends the wait
  when the client goes away. The check read the code from before that merge.
- **D4.** `ix_item_mapping_confirmed` is built without `CONCURRENTLY`, which holds writes to `item`
  while it builds. The file shipped in `v0.2.0-alpha.1`, every database has applied it, and it
  cannot change (D1). A new migration that builds an index this way is named in the lock report
  (`scripts/migration-locks-report.mjs`, held by `scripts/a-lock-a-migration-takes.unit.test.ts`):
  squawk's `require-concurrent-index-creation`, which the report says cannot be met here, since
  every migration file runs in one transaction and `CREATE INDEX CONCURRENTLY` cannot run inside
  one.
- **D5.** A credit note's `credited_invoice_id … ON DELETE CASCADE` takes the credit note with the
  invoice it corrects. The one `DELETE FROM invoice` is the erasure's purge (`purgeTenant` in
  `packages/managed/src/offboarding.ts`), which deletes, on purpose, every credit note and invoice
  of the organisation that the books hold, and every draft, the credit notes first; managed 0054's
  trigger lets the service's roles delete an invoice only then, while the organisation is being
  erased. Moneybird keeps the documents, and `erasure_record.invoice_numbers` keeps their numbers.
  An issued invoice the books do not hold is detached and kept, and the operator's clean of an
  empty organisation refuses one that holds an invoice (`operator-housekeeping.ts`).

**Decided.** The owner, 2026-12-01, asked *"A: release alpha.27 now, B: park alpha.27 and add the
fix now"*: *"B"*. alpha.27 was parked at its first C, the fold's squash `6d1dc39d`; its C is now
#2288's squash (0146).

## Z — Thirty places an outside, read-only check named, read one by one (2026-12-05)

**Evidence.** An outside, read-only check of 2026-12-05 at 12:57 read `main` at `ed35a459`
(#2317's squash, 2026-12-03 at 23:15 UTC) and named thirty places: fifteen under IMG-1 (a
vulnerability in a base image that has a fix), two under GEN-28 (a secret in a workflow file),
one under GEN-21 (a container that works as root), one under RSK-02 and two under RSK-01 (risks
found by reading the code), and nine under its "data" heading, RSK-09. Each was read on `main` at `36cf00bb`, where
nothing it names had changed since `ed35a459` (#2319 brought documents only). The nine under
"data" are numbered E1 to E9 here, in the check's own order; five are §Y's D1 to D5 again.

**Read.** One is true, GEN-21, and it is fixed: the website's image ended as root. Ten of IMG-1's
fifteen are fixed in the images built here, and the check reads only the public base they start
from; the other five are in a test-only image nothing builds. GEN-28's two are the names of two
settings, not their values. RSK-02 and both RSK-01 were fixed before the check read them, in
alpha.26 and alpha.27. Of the nine under "data", two were fixed before (§Y D2, D3), and seven are
read and left: §Y's D1, D4 and D5, and four of the same kinds.

| # | Where (at `ed35a459`) | Read | Done in |
|---|---|---|---|
| IMG-1 ×5 | `apps/web/Dockerfile:100` | Fixed in the build; its base not rebuilt upstream | nothing changed |
| IMG-1 ×5 | `deploy/compose/goaccess/Dockerfile:116` | Fixed in the build; its base not rebuilt upstream | nothing changed |
| IMG-1 ×5 | `packages/testing/fixtures/stalwart/Dockerfile:8` | Test-only, and nothing builds it | nothing changed |
| GEN-28 ×2 | `.github/workflows/windows-payload.yml:1129`, `:1130` | Not a secret: two settings' names | nothing changed |
| GEN-21 | `deploy/compose/nginx/Dockerfile` | True: the website's image ended as root | #2321 (alpha.29) |
| RSK-02 | `apps/api/src/middleware/auth.ts:1033` | Fixed before the check (§X AUTH, alpha.26) | nothing changed |
| RSK-01 | `apps/selfhost/src/forget-me.ts:154` | Not so since alpha.27 | nothing changed |
| RSK-01 | `apps/web/src/i18n/strings/confirmed.ts:162` | Aligned before the check (§X F2, alpha.26) | nothing changed |
| E1 | `packages/ledger/migrations/0001_baseline.sql:19` | §Y D1: not a risk on live | nothing changed here; the appliance's start-up, #2324 (alpha.29) |
| E2 | `apps/api/src/routes/migrations/operating-routes.ts:1508` | §Y D2: fixed before the check | #2288 |
| E3 | `apps/api/src/routes/migrations/operating-routes.ts:2194` | §Y D3: fixed before the check | #2276 |
| E4 | `packages/ledger/migrations/0045_the_answer_the_target_gave.sql:88` | §Y D4: not a risk | nothing changed |
| E5 | `packages/managed/migrations/0045_the_invoice_mirrors_the_books.sql:60` | §Y D5: not a risk as quoted | nothing changed |
| E6 | `packages/ledger/migrations/0023_the_tick_stops_reading_all_of_history.sql:70` | As D4 | nothing changed |
| E7 | `packages/managed/migrations/0025_a_log_the_operator_can_read.sql:69` | On purpose: the owner's decision | nothing changed |
| E8 | `packages/ledger/migrations/0027_the_target_handle_was_a_string_of_itself.sql:22` | A repair that ran once everywhere | nothing changed |
| E9 | `packages/ledger/migrations/0045_the_answer_the_target_gave.sql:65` | As D4 | nothing changed |

**GEN-21, done on its branch, for alpha.29.** `www` ran upstream's user model: nginx's master
as root, which bound port 80, chowned its temp directories to nginx and started its workers as
nginx, and `www.yml` kept CHOWN, NET_BIND_SERVICE, SETGID and SETUID for it. The web app's image
runs all of nginx as `nginx` on the same base (workplan 0119, 2026-11-19), and the website's build
now does the same, the same way (`deploy/compose/nginx/Dockerfile`'s header, AS NGINX'S OWN
USER): a RUN after the packages' one takes `user  nginx;` out of nginx.conf, moves its pid file
to `/tmp` and gives uid 101 `/var/cache/nginx`, each line read before it is changed, and the file
ends `USER 101:101`. `www.yml` keeps no capability, and opens port 80 to an ordinary user with
`net.ipv4.ip_unprivileged_port_start=0`, as `managed.yml` does for the web app. The image's name
moves with its instructions, so each machine builds it at its next `up` and the site restarts
once. images.yml's `build (nginx, amd64)` and `build (nginx, arm64)` start the build on the pull
request as `www.yml` runs it, ask it with `www.yml`'s healthcheck, and read process 1 and its
workers as uid 101; nothing else starts the site before live's deploy. One thing changes for a
machine: the master now reads `www-nginx.conf` as uid 101, as the workers always read the site's
build, so both must be readable by others, which a checkout under the usual umask (022) leaves
them. `scripts/an-nginx-upstream-has-not-rebuilt.unit.test.ts` runs the new RUN on a stand-in
nginx.conf, and `a-privilege-no-service-uses` holds `www` to no capability.

**IMG-1.** The check reads the public base each Dockerfile names on the quoted `FROM` line, not
the images built from it. Both bases carry Alpine's busybox, busybox-binsh and ssl_client
1.37.0-r31 and OpenSSL's libcrypto3 and libssl3 3.5.9, with fixes in 1.37.0-r32 and 3.5.10-r0;
the builds take them. The web image's runtime stage installs busybox, busybox-binsh and ssl_client
at 1.37.0-r32 or later, and libcrypto3 and libssl3 at 3.5.9-r2 or later, which Alpine's mirror
serves as 3.5.10-r0 since 2026-12-01. GoAccess's runtime stage installs busybox and busybox-binsh
at 1.37.0-r32 or later and removes OpenSSL, ssl_client and apk altogether. The scheduled image
scan of 2026-12-04 on `ed35a459` itself (Security Scan run 47283256360), which builds and reads
the images, lists nothing a newer package fixes in the web images or GoAccess. Upstream has not
rebuilt either base (Docker Hub, read 2026-12-05): `nginx:1.31.10-alpine-slim` was last pushed on
2026-11-24, at the digest both nginx Dockerfiles pin, and `alpine:3.24.4` on 2026-11-08, at the
digest GoAccess's runtime stage pins; there is no 3.24.5. Each of those RUNs refuses a base that
carries its fix already, so the build says when it can go. The Stalwart fixture's Dockerfile is
built by nothing: the integration tests and `setup-stalwart.sh` start the upstream image, which
the image scan reads as test-only. Stalwart `v1.2.3-alpine` (index `sha256:17c7530fe32c…`, pushed 2026-12-03 at
20:25:19 UTC), read on 2026-12-05 from Docker Hub's own package lists, carries the same 32
packages as `v1.2.2-alpine`, version for version, on the same Alpine 3.24.4 base: busybox,
busybox-binsh and ssl_client 1.37.0-r31, libcrypto3 and libssl3 3.5.9-r0. Only the Stalwart
binary is new. It is not cleaner, so by the owner's condition of 2026-12-05 (move it if its scan
is cleaner) the pin stays at `v1.2.2-alpine`, and the five wait for upstream to rebuild on a
fixed Alpine.

**GEN-28.** Lines 1129 and 1130 of the Windows workflow write the mapping its in-place upgrade
test starts the previous release with: a source on `imap.upgrade.invalid` and a target on
`jmap.upgrade.invalid`, whose credentials the appliance reads from the environment variables
named there, `UPGRADE_SOURCE_TOKEN` and `UPGRADE_TARGET_PASSWORD`. The file holds those two names
and no value; nothing in it sets either.

**RSK-02 and the two RSK-01.**

- **RSK-02**, `auth.ts:1033`, the server reading tokens without a check. Fixed in alpha.26 (§X
  AUTH, #2277): a server with no verifier reads a token unverified only under `NODE_ENV` exactly
  `development` or `test` (`READS_UNVERIFIED_UNDER`); under any other value, unset or written
  another way, it refuses to start (`assertTokenVerifierConfigured`, which `index.ts` calls) and
  refuses every token at the door. The API's and the appliance's images set `NODE_ENV=production`,
  and `managed.yml` requires `JWT_SECRET` and sets `JWT_ISSUER`, so live and the test stack always
  verify. Line 1033 is the blank line after `__setMembershipLookupForTests`, a seam only the unit
  tests call.
- **RSK-01**, `forget-me.ts:154`, that the tool always says the data may go. Not so since
  alpha.27 (#2282): when any withdrawal failed, it says `NOT DONE`, *Do not delete the data yet*,
  and exits 1; *Done. You may now delete the data* comes only when nothing failed, and it still
  names what only the person can remove. Line 154 is `messageOf`, a helper.
- **RSK-01**, `confirmed.ts:162`, the Dutch for *Missing* saying an item is gone. Aligned in
  alpha.26 (§X F2) with the owner's Dutch: *Wij hebben het geplaatst, maar bij het teruglezen is het
  niet gevonden. Bewaar uw origineel.*, beside *We placed it and the re-read cannot find it. Keep
  your original.* Line 162 is the comment that quotes the old words to say they are not used.

**The nine under "data" (RSK-09).** Each was quoted with *since 1 Dec*.

- **E1**, `0001_baseline.sql:19–23`, `app_user`'s published password: §Y D1, and not a risk on
  live, for D1's reasons, which hold: the roles are set from `.env` before anything migrates, a
  published password is refused on a real address, and the file cannot change. On the appliance
  nothing sets the role first, so 0001 makes it with that password, and nothing logs in with it:
  the appliance's database publishes no port (`deploy/selfhost/compose.yml`), and the app reaches
  it as the database's owner and drops to `app_user` with `SET LOCAL ROLE` in each request's
  transaction (`SERVING_ROLE` in `apps/selfhost/src/index.ts`). A start-up step that clears `app_user`'s
  password on the appliance, so that a port somebody opens still takes no published password, the
  owner asked for on 2026-12-05 (*"Yes, I am happy with that"*); it is made in a pull request of
  its own for alpha.29, #2324.
- **E2**, `operating-routes.ts:1508`, a failed scan's start answering the queue's own words: §Y
  D2, fixed in #2288 (alpha.27). The quoted line is not in the code at `ed35a459`: line 1508 asks
  the queue through `enqueueUnlessHeld`.
- **E3**, `operating-routes.ts:2194–2196`, the export waiting for `drain` alone: §Y D3, fixed in
  #2276 (alpha.26) with `writeWithBackpressure`. The quoted wait is not in the code; the lines are
  the comment that says why.
- **E4**, ledger 0045's `ix_item_mapping_confirmed` without `CONCURRENTLY`: §Y D4.
- **E5**, managed 0045's `credited_invoice_id … ON DELETE CASCADE`: §Y D5.
- **E6**, ledger 0023's `ix_item_last_synced` without `CONCURRENTLY`: as D4. The file shipped in
  `v0.2.0-alpha.1`, byte for byte as it is, every database has applied it, and it cannot change; a
  new migration that builds an index this way is named in the lock report.
- **E7**, managed 0025's `support_log` showing a member's address as the actor: on purpose. The
  owner decided what the operator's log page shows (0129 D1, D3): metadata only, and for the audit
  log, *"do add the actor in auditlog page"*. The view reads nothing of `audit_log.detail` but a
  migration's id, checked to be one, and shows an actor that is not a member's address only when it
  is an identifier, the identity provider's subject or a process's own name; anything else, as
  nothing.
- **E8**, ledger 0027's one-time repair of target handles stored as a string of themselves:
  shipped in `v0.2.0-alpha.1` and applied everywhere. It touches only rows that hold a string whose
  decoded text starts with `{`, so running it again changes nothing, and the file cannot change.
- **E9**, ledger 0045's `item_confirmed_answer_check`: as D4, shipped in `v0.2.0-alpha.1`, applied,
  and the file cannot change.

None of the nine is true at `ed35a459`, and nothing changes for them here.

**Decided.** The owner fetched the check's findings on 2026-12-05 and asked for each to be checked;
GEN-21's fix goes into alpha.29. The same day, offered the appliance's start-up that clears
`app_user`'s password (E1) and Stalwart `v1.2.3-alpine` for the test-only image if it reads
cleaner, the owner wrote *"Yes, I am happy with that"*, and *"And i waive the nights and all
waiting"*: the start-up goes into alpha.29 in a pull request of its own, #2324; Stalwart `v1.2.3-alpine`
reads no cleaner (IMG-1 above), so its pin stays.


## AA — The appliance asked public DNS servers for every name it looked up (an outside question, 2026-12-06)

An outside party asked on 2026-12-06 whether it was deliberate that the self-host appliance falls
back on public DNS servers outside the network it runs on for name resolution, and whether the
migrations' hostnames may really leave that network.

- **What was there.** From 2026-07-20, `deploy/selfhost/compose.yml` gave the `app` service a
  `dns:` list: Docker's own address, then Google's and Cloudflare's public resolvers. It came in
  with an unrelated change, with no comment, and no decision or plan names it. On a network of its
  own, a container asks Docker's embedded resolver, which answers the stack's own names
  (`postgres`, `app`) and passes every other name on: by default to the resolvers the machine
  uses, and with a `dns:` list to that list instead.
- **What it did.** Every name the appliance looked up beyond the stack's own, the migrations'
  servers included, went to those public resolvers rather than the network's own. A name only that
  network knows (a NAS, `nextcloud.lan`, a name its resolver answers differently inside) did not
  resolve, and on a network that lets no DNS out but its own resolver's, nothing did. So the answer
  to both questions was no: it was not deliberate, and the names should not leave the network that
  way.
- **What changed (alpha.31).** The list is gone, and a comment in its place says why.
  `scripts/a-name-looked-up-outside-its-network.unit.test.ts` holds that no tracked compose file
  names a DNS server, a search domain or a resolver option for any service, that nothing under
  `deploy/` passes Docker one by flag, and, as its control, that the removed block is caught by the
  same rule. It failed on `deploy/selfhost/compose.yml` before the change and passes after. The 20
  guard files that read the appliance's compose files pass unchanged. The quickstart says how names
  are looked up, and the CHANGELOG tells an appliance that keeps an older `compose.yml` to take the
  new one with the image.
- **What leaves on purpose, unchanged.** On Finish's step 4 the appliance asks three public
  resolvers over HTTPS for the MX records of the person's own, public domain, to see what the rest
  of the world sees (`packages/core/src/dns-verify-only.ts`, `packages/shared/src/finish-mx.ts`).
  That asks about one public name, when the person asks for it.
- **Decided.** Offered the removal for alpha.31, the owner answered on 2026-12-06: *"Remove the
  appliance's public DNS servers in alpha.31? Yes."*

## AB — The same sixteen findings under RSK-01, listed again (an outside, read-only check, 2026-12-07)

**Evidence.** An outside, read-only check of 2026-12-07 at 01:01 listed, under RSK-01 (risks
found by reading the code), the same sixteen findings in the same twenty-five places as on
2026-12-01 (§X, F1 to F25), each marked as found since that day. Each place was read again on
`main` at `856e04f6`, alpha.31's waiver on its C.

**Read.** Nothing new.
- Twenty-three of the twenty-five quotes no longer stand at their lines: each was fixed or
  hardened in alpha.26 (§X), and F1 was completed in alpha.27 (#2282).
- Two stand word for word at their lines, F6 (`jmap-contact-target.ts:273`) and F9
  (`pg-rate-budget.ts:100`). §X read both as not risks; F9's edge beside the line was fixed in
  #2275.
- F1's sentence, *"Done. You may now delete the data …"*, still stands in `forget-me.ts`, a few
  hundred lines on. Since alpha.27 it is printed only after every withdrawal worked; otherwise the
  tool ends *NOT DONE*, with a non-zero exit.
- F2's Dutch stood only in the comment that said why the Dutch for *Missing* no longer uses it
  (`apps/web/src/i18n/strings/confirmed.ts:162`). That comment now says the same without
  quoting it, so the check finds nothing there to match. What the page shows is unchanged: the
  owner's Dutch of 2026-12-01.

**Decided.** Asked whether to reword that comment, the owner answered on 2026-12-07: *"Yes on
rewording the code"*.

---

## AC — Twenty-two vulnerabilities in six base images (an outside, read-only check, 2026-12-20)

**Evidence.** An outside, read-only check of 2026-12-20 at 01:01 read `main` at `3166e9a9`
(#2427's squash, 2026-12-19) and listed, under IMG-1 (a high or critical vulnerability with a fix
in a base image), twenty-two findings on six `FROM` lines: three each on
`deploy/compose/goaccess/Dockerfile:106`, `deploy/compose/nginx/Dockerfile:137` and
`deploy/compose/pgbouncer/Dockerfile:171`, four each on `deploy/compose/postgres/Dockerfile:88`
and `deploy/selfhost/postgres/Dockerfile:77`, and five on `apps/web/Dockerfile:100`. As in §Z,
the check reads the public base each line names, not the image built from it.

**Read.** Nothing new. The counts are those of one finding per package:
- busybox, busybox-binsh and ssl_client on each of the six lines, and krb5-libs on the two
  Postgres lines, twenty in all: BusyBox's CVE-2026-38754 and CVE-2026-124747, and krb5-libs'
  CVE-2026-137717. These are the findings the image scan reads in the six images built from those
  lines, which the owner accepted to 2027-01-02 on 2026-12-19 (#2418, *"Accept, tag now"*).
  Alpine's x86_64 index serves the fixes; its aarch64 index did not yet on the morning of
  2026-12-20, so an arm64 build cannot take them. #2400, with Alpine's packages at minimum
  versions, and #2429 take them once it does.
- One of the twenty, ssl_client on GoAccess's line, is not in the image GoAccess's build makes:
  its runtime stage removes it with OpenSSL and apk (§Z).
- OpenSSL's libcrypto3 and libssl3 on the web image's line, the other two: its base carries
  3.5.9-r1, and the build installs 3.5.10-r0 (§Z).

**Advised.** Asked for a resolution per line, the owner was advised on 2026-12-20 to mark the
BusyBox and krb5-libs findings as accepted to 2027-01-02, with the aarch64 index and #2400 as the
reason, and the web image's OpenSSL pair and GoAccess's ssl_client as fixed in the build. Once
#2400 merges, the built images carry the fixed BusyBox, and the check, which reads the bases, may
go on listing it until upstream rebuilds them.

---

## AD — Fourteen findings in twenty-five places under RSK-01, read one by one (an outside, read-only check, 2026-12-20)

**Evidence.** An outside, read-only check of 2026-12-20 at 11:04 listed, under RSK-01 (risks
found by reading the code), fourteen findings in twenty-five places. Thirteen came with a place
and a risk, numbered F1 to F13 in the check's order. The fourteenth was cut off in the copy of
the check's page that was read, so each of the twelve other places the check quoted, P1 to P12,
was read for a risk of its own. Every place was read on `main` at `70e9dcd7` (#2430). §X, §Z and
§AB read none of them; the nearest, `jmap-contact-target.ts:273` (§X F6), is not P3's line.

**Read.** Thirteen are true, in full or in part, and each is fixed in this change with a test that
failed on the old code first. Twelve are left as they are: not risks as quoted, by design, or a
choice that stays the owner's (P7).

| # | Where (at `70e9dcd7`) | Read | Done |
|---|---|---|---|
| F1 | `packages/connectors/src/notifier-from-env.ts:65` | True on the appliance: its start-up line named the owner's own recipients | the count and the domains, never an address |
| F2 | `apps/api/src/routes/billing/index.ts:1892` | True: stored as active with Mollie never asked; no screen called it and nothing charges it | the route retired |
| F3 | `apps/api/src/routes/tenants/index.ts:437` | True: a window of 0 cannot be undone | a reopen promised only above 0 |
| F4 | `apps/web/src/components/MappingLinksPanel.tsx:766` | True: each retry made another person | the person made is the one chosen |
| F5 | `packages/connectors/src/carddav-source.ts:866` | Not true: nothing reads the field, and both writers send the card as read | nothing changed |
| F6 | `packages/connectors/src/imapflow-dav-target.ts:379` | True: each new message read the whole destination folder, n(n-1)/2 envelopes for a first copy of n; slow, nothing lost or doubled | read once per folder and connection, then only newer messages |
| F7 | `packages/connectors/src/imapflow-source.ts:930` | In part: a NO to a command whose UIDs held `401` cost a token refresh | the server's words only, 401 only as a status |
| F8 | `packages/connectors/src/nextcloud-share-scan.ts:163` | In part: a link share's key kept in `share_grant.raw`, which the sharing door returns and no page shows; Graph's scan the same (`graph-permissions.ts:202`) | left out by both scans; a rescan rewrites `raw` |
| F9 | `packages/managed/src/platform-pause.ts:137` | Not true: the one caller passes the verified subject | nothing changed |
| F10 | `packages/shared/src/failure-category.ts:443` | True, the label only: 403, 409, 412, 422 and 507 matched as bare numbers | only as a status, or by reason phrase |
| F11 | `packages/shared/src/provider-endpoints.ts:249` | In part: Apple's typed host kept with its port, a typed port beside any published host, an `http://` DAV address | Apple from the table, no typed port, https on 443 only |
| F12 | `scripts/machine-product-name.mjs:152` | True, development only | a file with a byte-order mark read as text |
| F13 | `scripts/shoot-the-app-screen.mjs:28` | True, development only | the five files written together, or none |
| P1 | `apps/api/src/unreadable-body.ts:125` | True: a NUL nested past 64 levels went on to its handler | a body nested deeper refused, 400 |
| P2 | `packages/connectors/src/dav-removals.ts:75-77` | Not a risk: a response-level 404 has no propstat, and the status is read with them stripped | nothing changed |
| P3 | `packages/connectors/src/jmap-contact-target.ts:537` | By design: a row without a version is rewritten unchecked, the owner's D3 (0149) | nothing changed |
| P4 | `packages/connectors/src/webdav-archive-store.ts:348-353` | Not a risk: each read keeps its own window; at worst one more range request | nothing changed |
| P5 | `packages/ledger/src/audit-export-sink.ts:36-38` | Not a risk: one key survives, and `app_user` cannot read it | nothing changed |
| P6 | `packages/ledger/src/cutover-store.ts:445-446` | Not a risk as read (§X F8's function); two transitions at once not traced to two callers | nothing changed |
| P7 | `packages/ledger/src/group-def-store.ts:117-118` | §X F20's fix holds; a failed read leaves no members, marked not known, until the next good pass | nothing changed: the owner's to decide |
| P8 | `packages/managed/src/people.ts:405-410` | Not a risk: decided in 0174 §7.5 | nothing changed |
| P9 | `packages/orchestration/src/account-qualification.ts:1798` | True, display only: a failed measure's raw message, a Drive error's body included, reached the Test's result; the same at `:898`, `:1466` and `microsoft-account-test.ts:450` | `withoutABody` at all four |
| P10 | `apps/api/src/routes/connections.ts:898-900` | Not a risk: the WebDAV fallback cannot be reached | nothing changed |
| P11 | `apps/web/src/pages/PersonGrant.tsx:152` | Not a risk: only the link's id keys the stored yes | nothing changed |
| P12 | `scripts/windows/uninstall-task.ps1:64` | §X F15's fix holds; a failure read as no task is narrow | nothing changed |

**Done in this change**, each with a test that failed on the old code first.
- **F1.** The appliance logs one line at start-up, and it read `notifications: ON →` with every
  address in `NOTIFY_TO`. On Windows that log keeps ProgramData's permissive defaults, and
  `collect-evidence.ps1` pastes its last sixty lines into a file meant for chats and issues. The
  line now gives the count and the domains, each once, and keeps the relay, its port and the
  language: `notifications: ON → 2 recipients at example.nl, example.org (en, via
  smtp.example.nl:587)`. A value that is not an address is counted and never echoed. The OFF
  lines are as they were.
- **F2.** `POST /api/billing/payment-methods` stored what it was sent as an active payment
  method, with a Mollie id made up from the clock when none was sent, and asked Mollie nothing.
  No screen has called it since 0039 T4, nothing charges a stored method, and the Alpha invoices
  nothing. It is retired as §X F12 retired the estimate: an add answers 404 `route_not_found` and
  writes nothing. Its description and the web client's unused `addPaymentMethod` went with it;
  the list and the default stay. A breaking change for any caller outside this repository; none
  inside it calls the route.
- **F3.** The retired `DELETE /api/tenants/:tenantId` named windows of 0, 7, 30 or 90 days, then
  said of all of them that the close "can be undone until then". At 0, `reopenTenant` finds no
  window still open and refuses. The sentence now takes the windows from `CLOSE_WINDOWS_DAYS`,
  promises `POST /api/tenants/:tenantId/reopen` for those above 0, and says that 0 erases at the
  next purge and cannot be undone, as the close route's own refusal does.
- **F4.** *Who is this for?* made the new person, then added the migration to them. When that
  failed, the form still said somebody new, so every press made another person: once per press
  against a 409 `granted_by_another_person`. The person made is now the one chosen, and the list
  of people is read again whether the link worked or not.
- **F6.** The IMAP writer read the whole destination folder for every message it wrote. It now
  keeps each folder's Message-IDs and UIDs, read once, adds a UID an APPEND reports, confirms a
  known one by fetching its envelope, reads only `<newest + 1>:*` for one it does not know, and
  reads the folder again when UIDVALIDITY changes; never SEARCH HEADER (0032). A failed fetch
  still throws. `a-folder-read-once-not-once-per-message.unit.test.ts`: 5 of 11 failed before
  (200 upserts read the folder 200 times, where once is expected).
- **F7.** The IMAP source took a `401` anywhere in a refusal's text, the UIDs of the command
  included, for a refused login, and refreshed its token. It now reads the server's NO or BAD
  line, not the command, and 401 only as a status. `a-uid-that-reads-like-a-401.unit.test.ts`: 5
  of 9 failed before.
- **F8.** A link share was stored with what opens it. Nextcloud's `token`, `url`, `password` and
  a link's `share_with` (its password's hash), and Graph's `link.webUrl`, `link.webHtml` and
  `shareId`, are now left out of `raw`, and a rescan rewrites `raw`. ADR-0032's operative rule
  names what is left out. `a-link-shared-without-its-key.unit.test.ts`: 4 of 6 failed before;
  `packages/ledger/src/a-key-a-rescan-left-behind.unit.test.ts` (PGlite): 2 of 2.
- **F10.** A failure's label read 403, 409, 412, 422 and 507 wherever they stood in its message,
  a count or a size included. They now count only as a status (`with status 412`, `HTTP 412`,
  `answered 403`, `API 403`, `(403):`) or by their reason phrases.
  `a-count-that-reads-like-a-refusal.unit.test.ts`: 5 of 15 failed before.
- **F11.** For a provider whose addresses are published, a typed host or port could stay: Apple's
  typed host with its port, a typed port beside any published host, and a DAV address over
  `http://`, checked by its host alone. Apple's addresses now come from the table, no typed port
  is kept beside a published host, and a DAV address stays only over https on 443.
  `a-port-typed-beside-a-published-host.unit.test.ts`: 8 of 13 failed before.
- **F12.** A file that starts with a UTF-16 byte-order mark, in either byte order, is decoded and
  read; git's test for binary passed over it. PowerShell 5.1 writes UTF-16 by default. None is in
  the tree today, and a file with a NUL and no mark is still passed over.
- **F13.** The script that photographs the app for the home page wrote each picture as it went,
  and looked for missing answers once a page: a refusal halfway left some pictures replaced, with
  `screen.json` describing the old ones. It now keeps the pictures in memory, looks again after
  the loop, and only then writes the five files together.

- **P1.** The walk for a NUL stopped at depth 64 and answered "none", while Express 5's JSON
  parser, `JSON.parse`, sets no depth of its own: a NUL nested deeper reached its handler and
  could end in a 500, and the comment said a parser's limit came first. A JSON body nested
  deeper than 64 levels is now the caller's 400, `body_unreadable`, before any handler, with a
  NUL at the bottom or without one, and the API's description says so.
- **P9.** A failed measure's raw message, a provider's response body included, reached the Test's
  result, at the four places the table names. Each now goes through `withoutABody`.
  `a-measure-that-failed-shows-no-body.unit.test.ts`: 4 of 5 failed before.

**No migration.** A row stored with a link's key keeps it until the next sharing scan of its
migration rewrites it, or until the migration or the organisation is deleted.

**Not changed, and why.** F5: an address with an empty part is left out of `Contact.addresses`,
which nothing reads, and both writers send the card as it was read. F9: the one caller passes
`req.userId`, the verified subject that the query's row security checks; the body carries only
the message. P7 writes an honest "not known"; keeping the old list instead is the owner's call.
The other nine places are as the table reads them.

**Left open.** imapflow answers an APPEND to the selected mailbox on a server without UIDPLUS with
a UID it looked up by sequence number, without a UIDVALIDITY, and `upsertEmail` records it as the
copy's UID, though its comments say only APPENDUID is certain. The new lookup files no such UID, and
checks a UID it holds by its envelope, but the recorded id is unchanged: a question for its own
change.

---

## AE — A base image read again, and thirty places in the history read as dumps (an outside, read-only check, 2026-12-21)

**Evidence.** An outside, read-only check read `main` twice on 2026-12-21. At `0ad2341f` (alpha.36's
fold, #2448) it listed, under IMG-1 (a high or critical vulnerability with a fix in a base image),
`deploy/compose/goaccess/Dockerfile:151`, the `FROM alpine:3.25.1` line of GoAccess's runtime stage.
At 22:50, at `6100ffa9` (alpha.37's fold, #2451), it listed, under DATA-4 (database dumps and
exports, and real personal data in test data and seed files), thirty places, of which it showed
twenty-five: `packages/ledger/migrations/0001_init.sql` to `0024_item_absent.sql`, both 0007s among
them. It counts per file and per kind, and shows no value.

**Read.**
- IMG-1: fixed in the build. GoAccess's runtime stage takes BusyBox at 1.38.0-r12 or later, Alpine
  3.25's fix (#2447), and the image scan of alpha.36's commit, Security Scan run #7709, reads no
  finding in GoAccess's image. `alpine:3.25.1` is the newest 3.25 base, and the check reads the
  base, not the image built from it. Nothing changed.
- DATA-4: none of the places is a dump, an export or personal data. The files shown are the ledger's
  first schema migrations, squashed into one generated baseline on 2026-07-30 (`0001_baseline.sql`);
  they are in the history only. Every one of their 37 versions in the history holds schema
  statements only (tables, indexes, row-security policies, roles): no `INSERT` or `COPY`, no dump
  header, and no e-mail address, phone number, IBAN or citizen number. The five places not shown
  were not read; the old chain had twenty-nine files. Nothing to remove, and nothing gained by
  rewriting the history.
- Read alongside it, a real family's name served as a made-up organisation in six lines of five
  tests. An invented name replaces it (#2454); the history keeps the old lines.

**Advised.** On 2026-12-22 the owner was given a one-paragraph reply for the check: DATA-4 is a
false positive, the files being schema-only migrations that exist in the history only.

---

## AF — Fourteen questions of an outside, read-only check, answered (2026-12-22)

**Evidence.** On 2026-12-22 an outside, read-only check asked fourteen questions: three about
documents last reviewed on 2026-11-20 with files changed since, nine about the code and its
configuration, and two about the organisation, its sector and its size, which are the owner's to
answer. Read at `main` (`d4aee5be`, after alpha.38's tag) the same day, with nothing run against a
stack.

**Read.**
- **Live's Moneybird administration:** none. Live runs the alpha with no `MONEYBIRD_*` key and
  invoices nobody; the OTA stack uses Moneybird's sandbox. Before the alpha ends live takes its own,
  real administration, never the sandbox (docs/managed-bring-up.md, *8i*; docs/ending-the-alpha.md).
  `operator.sh moneybird check` reads it on live without writing.
- **"Incident response plan"** (docs/incident-runbook.md, with docs/breach-procedure.md): four of
  the six files flagged were deleted with Trigger.dev on 2026-11-23 (alpha.18), and the worker's and
  the site's images are those the plan's rows describe. One sentence of the breach procedure still
  described Trigger.dev's task runs, and the incident runbook named "the task runner": both
  corrected here.
- **"Runbooks"** (docs/operator-runbook.md): still correct; it says nothing of the site's image.
  That image's procedure, in docs/managed-bring-up.md, still spoke of five packages and of OpenSSL's
  updates stopping the build; since alpha.35 the build takes BusyBox's three alone, at a floor.
  Corrected here, with `www.yml`'s comment.
- **"Logging"** (the operator runbook's *Whose address a log line names*): still correct. The
  Dockerfile's changes touched nginx's user and pid lines, not its log format or where its logs go.
- **The API's instances:** one process in one container. The in-memory consent store, of single-use
  states that last ten minutes under a key each process makes, relies on that, which only comments
  say. Proposed: a guard that says it.
- **Erasure receipts (`erasure_record`):** a fixed record, kept with no end date, which `app_user`
  cannot delete but can still update in every column. Proposed: its update narrowed to what a reopen
  and the purge write, and none after the purge.
- **An organisation with one of the two dates:** the closure table holds both as NOT NULL. The
  one-time carry-over from the old columns skipped half-set rows by design, and the purge skips a
  status and a closure that disagree without a line. Proposed: a line from the purge, and the daily
  check's.
- **An exception a pull request adds:** that pull request's own `image-gate` reads the accept list
  as the pull request has it, so the exception counts for its own check; a release reads only
  `main`'s list at C. Proposed: the pull request's gate reads `main`'s list.
- **Skipped items and billed bytes:** not counted. What is billed is a tier, by peak concurrent
  migrations and first-copy data, and nothing in the alpha. The per-period storage and egress
  figures are shown only, and their filter's `skipped` matches no row any code writes. Proposed:
  `skipped` out of the filter.
- **The purge job's role:** `managed-purge-closed` runs as `ownpace_system`: BYPASSRLS on purpose,
  no superuser, no owner and a member of no role, limited by its grants.
- **The audit log:** append-only by intent and in the code, but `app_user` still holds UPDATE and
  DELETE on `audit_log`. Proposed: both revoked; the purge keeps DELETE.
- **The E2E configuration on the runner:** a `.env` outside the checkout, mode 600, owned by the
  runner's account, which every job on that runner shares. No pull request reaches the runner, and
  no fork; a dispatch from a branch can. Which workflows may run there is the owner's decision.

**Advised.** The proposals are pull requests of their own for alpha.39. Two of them, the receipts'
and the audit log's, change database privileges, so the deploy that takes them is one-way.

**Built for alpha.39 (#2460).** The guard that the API runs as one process
(`scripts/an-api-that-runs-as-one-process.unit.test.ts`); the purge's line for an organisation
whose status and closure disagree, each hour, counted as `disagreeing` in its summary, with the
operator runbook's *An organisation the purge passes by* (the daily check's line is not built);
and `skipped` out of the usage tiles' filter.

**The daily check's line, built for alpha.41 (2026-12-23).** The box checks' *Daily summary*, the
one mail a day from live's machine, counts the organisations the purge passes by
(*Organisations the purge passes by*), never which, by the purge's own condition:
`scripts/a-disk-that-says-it-is-filling.unit.test.ts` holds `box-checks.sh`'s query to
`findClosuresThatDisagree`'s, word for word. A role bound by row security gives no count, and an
answer it cannot read is *not read*, never 0.

**Built for alpha.39 (#2462).** The audit log narrowed for the request path to SELECT and INSERT
(ledger 0077); `erasure_record`'s UPDATE narrowed to `withdrawn_at`, and a completed receipt
refused any change, by any role (managed 0074); and a pull request's `image-gate` reading the base
branch's accept list. The first two are migrations: the deploy that takes them is one-way. The
runner's stored configuration stays the owner's decision.

**The runner's own list, decided and built for alpha.40 (2026-12-22).** Proposed to the owner: a
list on the runner of the workflows that may run there, with the persisted folder at mode 700. The
owner answered *"A, B: yes."*. A list in the repository alone would be read too late, since a
branch that adds a workflow naming the runner runs on the machine at its push. So it is the
runner's own: `deploy/runner/job-started.sh`, which the runner runs before every job, refusing any
job it does not list. It lists five workflows: the two E2E lanes from any branch, the lane against
live from `main`, and `ci.yml`'s and `security-scan.yml`'s push jobs from `main`.
`deploy/runner/install-job-hook.sh` installs it, `--check` says whether the runner's copy is the
checkout's, and `scripts/a-runner-that-takes-only-its-jobs.unit.test.ts` holds the list to the
workflows. The operator runbook's *The runner's own list* has the owner's steps: install, restart
the runner, `chmod 700 ~/.persistent`. A dispatch of an E2E lane on a branch still runs that
branch's files; it needs write access to the repository, which the owner alone grants.

**The list after a release, for alpha.41 (2026-12-23).** Step 9 of *A deploy, step by step*
installs the list from the tag before the runner starts, and `deploy-check.sh afternoon` runs
`install-job-hook.sh --check`, which now also says whether the runner's service started after the
list was put in place (*NOT IN USE* when it did not: it runs every job without it). So a release
that changes the list brings it to the runner, and a runner that did not take it is said the
afternoon after. The operator runbook installs it from live's checkout at the release live runs,
where it said a checkout of `main`: a workflow `main` adds for the runner waits for the next
deploy.

---

## AG — Twenty-nine findings read one by one (an outside, read-only check, 2026-12-22)

**Evidence.** An outside, read-only check read `main` at `d4aee5be` (#2458's squash) on 2026-12-22
at 17:53 and listed, the owner pasting each page that evening: RSK-11 (risks read from the code,
process and delivery) 7, IMG-1 (a base image's vulnerability with a fix) 1, SBOM-1 (its list of
packages against ours) 2, RSK-02 (risks read from the code, security) 3, MIG-1 (migration steps
that remove or narrow data) 2, CQ-15 (imports against the usual direction) 3, RSK-07 (risks read
from the code, architecture) 1 and QUAL-4 (signals about the tests, measured, no pass or fail) 10.
Each was read on `main` at `5afeaf0b`, where every quoted line was as quoted.

**Fixed for alpha.39, one pull request:**
- RSK-11, `deploy/compose/check-env-agreement.sh:333`: after a closing quote the check let through
  any text that a space began, because `[[:space:]]*` in a `case` pattern is one whitespace
  character and then anything. Line 280 had the same pattern, so an indented line skipped every
  check, though both parsers read it as an assignment. Now only nothing, whitespace, or
  whitespace and a comment may follow a quote, and an indented line is checked, its indent kept
  by `--fix`.
- RSK-11, `deploy/compose/env-upsert.sh:195`: an argument without `=` was printed whole in the
  refusal, and it may be a value typed without its name. Both refusals that could print part of
  a value now name the pair by its place.
- RSK-11, `deploy/compose/managed.yml:683`: Zitadel's masterkey was an argument, on a command line
  every user on the host reads with `ps`. Zitadel now reads it from its environment
  (`--masterkeyFromEnv`, in live's v4.20.6 as in v4.23.2). The deploy recreates the identity
  provider's container. `scripts/a-secret-on-a-command-line.unit.test.ts` holds every stack file
  to no interpolated secret in a command, an entrypoint or a healthcheck.
- RSK-11, `deploy/compose/managed.yml:1951`: with `NEXTCLOUD_ADMIN_PASSWORD` unset the demo
  Nextcloud's admin took a password written in the repository, and the example shipped another.
  `ensure-env-secrets.sh` now generates it, over the old example value too; the demo setup
  refuses an empty one rather than fall back, and `setup-nextcloud-users.sh` aligns an installed
  admin with `.env`'s value on its 401, as it did for drift. Live runs no demo.
- RSK-11, `deploy/selfhost/setup-nextcloud-users.sh:156`: when nothing answered, curl wrote `000`
  and `|| echo 000` added another, so the hint for `000` never showed. The test's curl stub now
  fails as real curl does, which showed it.
- RSK-02, `apps/api/src/middleware/auth.ts:1549`: `optionalAuth` passed every failure on as an
  anonymous request without a line, a failed membership read among them. No route used it; it
  went.
- RSK-07, `packages/core/src/dns-verify-only.ts:208`: a TXT wait read only the domain's SPF
  records, and a type it had no branch for counted as found at once. It reads every TXT record at
  the name and refuses a type it cannot check. Its one caller waits for MX.

**Left for alpha.40:**
- RSK-02, `apps/web/src/stores/auth-store.ts:63`: the sign-in token in the browser's storage. The
  fix is 0158 T2, the sign-in in a cookie no script reads, planned for alpha.35 and not built; the
  policy meanwhile refuses injected scripts and a token sent with `fetch` (0158).
- RSK-02, `packages/connectors/src/token-provider.ts:236`: Microsoft returns a new refresh token
  with each refresh, and the provider goes on redeeming the one stored. Microsoft does not revoke
  the old one on use; a migration that outlives it would stop refreshing. The fix stores the new
  one, as the Cirrux provider's store does (ADR-0052). **Built for alpha.40 on 2026-12-22.** A
  pass storing it is a change to ADR-0052's first rule, which allowed it for Cirrux alone; asked
  whether a pass should store Microsoft's new refresh token after each refresh, the owner
  answered *"A, B: yes."* on 2026-12-22. The provider redeems the newest token it holds, and each
  successor is stored on the row its token was read from, the migration's own grant or the
  connection's, only over that very token: a grant withdrawn or replaced is never written
  (`microsoft-grant-keeper.ts`; ADR-0052's amendment of 2026-12-22).

**Both fixed in alpha.40 (2026-12-23).** The second merged on 2026-12-22 at 22:58 UTC as #2465
(`d5740cef`), the first on 2026-12-23 at 07:47 UTC as #2469 (`c9e16d47`, 0158 T2). Both are in
`v0.2.0-alpha.40`, tagged 2026-12-23 (0146), and live has them from alpha.40's deploy (0132).

**Not changed:**
- RSK-11, `copy-before-update.sh:884`: not right. Both lists are sorted with `LC_ALL=C sort`
  before `comm` reads them (lines 322 and 333).
- RSK-11, `managed.yml:1615`: on purpose. With `STATUS_BIND` unset the two port lines are one and
  Compose keeps one (the file's header).
- IMG-1, `deploy/compose/goaccess/Dockerfile:151`: as in §AE. The check reads the base; the build
  installs BusyBox 1.38.0-r12 or later. `alpine:3.25.1` is the newest 3.25 base, last pushed on
  2026-12-16 at the digest pinned (Docker Hub, read 2026-12-22).
- SBOM-1, both: as in §T. The check named no package.
- MIG-1, ledger 0076 line 68 and managed 0020 line 54: on purpose and applied on every stack.
  The first drops a switch nothing read since alpha.21; the second removes only later duplicates
  of open access requests, and no decision.
- CQ-15, all three: test and development tooling that imports test helpers. No product file
  imports test code.
- QUAL-4, all ten: measured, no pass or fail. Each test checks, through a helper that fails on a
  bad step or a statement that throws; one flag is a test's own sample text, and
  `apps/web/package.json` has a test command.

**Advised.** The owner was given the list with a resolution per line on 2026-12-22.

---

## AH — A sweep of what the alpha still needed (2026-12-23)

**Evidence.** The owner asked on 2026-12-23: *"Do a full sweep of what we still need to solve or
fix, or add in CI as part of the alpha."* That afternoon the code was read at `974caed5`
(`v0.2.0-alpha.41`) in nineteen parts, one for each area. Each finding that was listed was read a
second time in the code, and four were shown by a small test. Nothing was changed, started or run
against a stack: live and the test stack were read from this repository's records and from public
runs. The list held 35 things to fix or build at once, 26 for during the alpha, 21 gaps in CI, 22
records that were out of date, and 14 questions for the owner. The last forty runs of each
end-to-end gate, nights and dispatches together, were green, and no way was found for one
organisation to read another's data.

By weight, the 35: the release and the next deploy (4), a connection that ends (3), what happens to
data at the destination (4), dead ends and sentences that say more than the code does (9), limits
(2), work that was under way (4), small checks in CI (7) and words (2).

**Built the same day, for alpha.42.** What and how is in each plan's Status. #2484, #2485 and #2488
merged in #2487; #2486 and #2489 to #2492 in #2495; #2493, #2494, #2496 and #2497 in #2498; #2500
in #2501.

- **The release** (0146, 0139, 0142, 0132): an image is signed under the index its tags name, and the
  preflight waits for the commit's own checks (#2481). With its nights waived, a release still needs
  a green run of each gate on its commit; words changed under a legal text's number need the owner's
  recorded decision; and two dates nobody watched are watched (#2483). alpha.41's three images stay
  without a signature, and the upgrade gate passes that release over (#2498).
- **CI** (0163, 0178, 0141, 0119, 0145): a pull request's suites start together (#2482). The compose
  files, the shell scripts and the files that tests read are checked before a merge, a leak that the
  second identity reads fails a pull request, and two images pinned by a tag alone have a digest
  (#2486). An accessibility checker reads the first screens, and two of them also open as an iPhone
  and as an Android phone (#2487).
- **The nightly gate** (0158, 0179, 0134, 0139): it signs in by the cookie, presses *End*, *Keep
  copying* and *Read everything back*, and restores the app's database (#2496); and it refuses live
  (#2499).
- **A deploy and its way back** (0134, 0139, 0186, 0187): a rollback goes through again and ends by
  telling the testers, a kept copy's last day is said before the deploy, a key rotation takes a copy
  of its own, and the demo's scripts refuse live (#2485). The deploy check stops only on what is the
  deploy's, and Postgres has room for 200 connections (0138) (#2499).
- **A connection that ends** (0030, 0140, 0143, 0153, 0154): one mail says so, *Reconnect* stores
  what it was given, a person's new link starts the migration at once, and one data type that fails
  no longer slows the others (#2492).
- **Data at the destination** (0164, 0055, 0162, 0114, 0110, 0160, 0174): a mail that is alive in
  another folder is not offered as deleted, and what a pass could not read is said (#2489). A contact
  deleted at Microsoft is a deletion, a change link that is refused starts its folder again, and a
  full destination says that it is full (#2491).
- **What the operator hears** (0142, 0143, 0139, 0155): an overdue erasure, a hold that is on and
  settings that a published sentence rests on; Docker's unused images go, and a person's question
  about their own data has its queries (#2490).
- **The app and its mails** (0093, 0095, 0128, 0144, 0145, 0154, 0158, 0168, 0170, 0171, 0182):
  closing an organisation from the screen tells the operator (#2484); a tab left open across a deploy
  says so (#2488); the limits stand before *Start*, and the first-copy mail, the report and *End* say
  what is so (#2493); an account has one organisation, refusals are in the reader's language, and a
  sign-in that ends brings the person back (#2494); every tick box stands inside its card on a phone
  (#2499). A second reading of the first screens found where they still stopped, and they lead on
  now: to an invitation nobody answered, and to the access somebody was given while signed in
  (#2501).
- **The jobs** (0108, 0117, 0143): *Read everything back* finishes on a large account, a pass that
  was killed lets go of what it held, and a file too slow for one pass waits for a person (#2497).
  A *Check* that was killed lets go of its button (#2499).
- **Whose account signed in** (0108 T8 (e)): a member's own *Connect with Google*, *Microsoft* and
  *Dropbox*, and *Reconnect*, compare who signed in with the account that was named (#2500).
- **Two limits**: what a *Test* reads of an answer (0136 T8), and how many announcement mails an
  organisation sends in a day (0104 T3) (#2498).

**Waits for the owner's word.**
1. Does somebody whom a recommendation code let in count as let in by the owner? 0138 T3's step 3
   waits until the service admits others, and a code has let people in at once since alpha.21.
   **Answered 2026-12-24, *"yes to all"*: yes.** So a code's door does not make step 3 due. It is due
   before the service admits anybody whom neither the owner nor a code let in, and 0138, `SECURITY.md`
   and the documents that name the trigger say so.
2. Twelve migrations for one organisation: a family of five can need more (0143 T2).
   **Answered 2026-12-24:** twelve stays, as what Free runs at the same time; the number follows the
   plan. To build: the cap at creating follows the organisation's plan, or the room an operator gave
   it, where it is one number for every organisation today. **Built for alpha.46, as the owner
   chose on 2026-12-25 (*"A"*):** the room an operator gives one organisation raises its number, and
   a plan that was picked does not, for as long as a pick costs nothing (0143's Status).
3. A second lock at the network layer: a plan for it, or one lock accepted in writing (0136 T4 is
   moot). **Answered 2026-12-24:** it comes when live moves to a server of its own, with the network
   segmented there (0134 T5).
4. What a member may do, and the acts for owners alone (0137, open questions 2 and 3): the role
   gates wait for them. **Answered 2026-12-24:** owner and admin stay, and `member` and `viewer` go
   for good: somebody who only watches gets a progress link. **Built for alpha.47, as the owner
   chose on 2026-12-25 (*"Member to admin"*):** managed migration 0078 makes every member an admin,
   removes every viewer's row and ends the links that viewer made, says each in the organisation's
   own record, and holds the column to the two roles (0137's Status).
5. ADR-0032 says that Ownpace mails nobody outside the organisation; the announcement of shares
   carried by hand does (0104 T3). **Answered 2026-12-24:** the rule is amended to say what is so,
   with the limits the code holds: at a person's press, once for each data type, and at most fifty
   such mails a day for one organisation. The owner read the words on 2026-12-25 (*"Yes to all
   three"*), and ADR-0032 is amended.
6. The amendment for the deployment's own Microsoft registration, and for Google's *Testing* during
   the alpha, which the owner decided and two ADRs still forbid (0140 T4). **Answered 2026-12-24:**
   both are amended, for as long as the alpha lasts. The owner read the words on 2026-12-25
   (*"Yes to all three"*): ADR-0006 and ADR-0041 say it, and 0140 T4 is done.
7. Whether ten wrong sign-in codes in a row lock an account, as ten wrong passwords do, and the
   privacy policy then says so (0135 T4b). **Answered 2026-12-24, *"yes to all"*: yes.** Built the
   same day, for alpha.43: ten wrong codes lock a sign-in account, and the privacy policy says so
   in §4.4, §5 and §9 (0135's Status).
8. Two sentences for the legal texts: the mail that invites somebody opens the app with their
   address filled in, as the mail that lets somebody in does (privacy §4.5), and an owner can close
   their organisation in the app (Alpha §10, terms §11). **Answered 2026-12-24, *"yes to all"*:
   yes to both.** In the texts since that day, for alpha.43, and they stay 1.0: §4.5 names the
   mail that invites beside the one that grants access, and the Alpha conditions §10 and the terms
   §11 say that an owner can close their organisation on the Team page (0139's Status).
9. Whether code scanning leaves this repository's own tests out (0178 T6), and whether zizmor is a
   required check (0163 T13). **The first, answered 2026-12-24: yes.** CodeQL leaves the tests out
   since that day (0178's Status). Whether zizmor is a required check is still the owner's to say.
10. Four small steps: `Schemathesis` in the ruleset on `main` (0178 T8), `CLOCK_WATCH_ENTRA_EXPIRES`
    (0142), one run of the outside probe with the next deploy (0132 T3), and the test with two events
    on Infomaniak, whose guests are copied since the owner's decision of 2026-11-20 (0161 T2). **The
    probe ran after each of live's deploys of 2026-12-24 and 2026-12-25, and ended green** (0132's
    Status). The other three are open.
11. Somebody who is let in, and invited into another organisation before their first sign-in, has
    one of their own when they read the invitation, and an account has one: *Join* refuses them.
    Does the empty one give way (0177)? **Answered 2026-12-24:** *"let their empty organisation give
    way"*. Built for alpha.46 (0099's Status): *Join* takes somebody out of an organisation of their
    own that holds nothing and nobody else, and says so before the press; nothing is erased.
12. No screen changes the address of a saved account, so one saved under another address of the
    same person's, or with a typing mistake that nothing compared before, is refused at every
    *Reconnect*, and only a new account helps (0108 T8 (e)). Nor does anything else help one saved
    with a character nobody can see, which no door takes since 2026-12-24. **Answered 2026-12-24:**
    *"yes to all"*. Merged in #2514, for alpha.44: the address is put right in the panel of
    *Reconnect*, and never to somebody else's account once something was copied.
13. The list of what is confirmed, and its export, name every item of an account that somebody
    connected through their own link to the organisation that asked them: subjects, titles, and the
    names of contacts and files. ADR-0035 decision 5 is about what failed, and *Deletions* and
    *Moves* were decided apart from it; nobody decided about this list. Does it keep the names, and
    does the page where the person gives access say so, or does it leave them out (0137)?
    **Answered 2026-12-24, *"yes to all"*: it leaves them out.** Merged in #2507: both count per
    data type and result, and the export that is made by hand does too (ADR-0035 decision 5).

**Later, during the alpha**, as it stood that evening: calendars that somebody shares (0171 T6 and
T7, both built the day after: T6 is in alpha.43, and T7 in alpha.44); an organisation's own name
in the mails it sends, which its owner writes (the invitation names who sent it); and five built the
day after, for alpha.43: an answer from a provider's window that names the press it is for (0108 T8
(e)), a tab that notices that somebody else signed in in another one (0099), a hold for one
organisation (0143 T2d), the code page, which told somebody whose organisation was closed before they
came that their address has access already (0177), and the page of known limits (0144 T2).

**Built on 2026-12-25, for alpha.46:** the links a removed member made end with their membership
(0137), and the readiness address, which the request limit passes, runs its checks once a second,
however many ask (0178 T6). **And for alpha.47:** a sign-out ends its token at the API, on a list
the verification asks (0158's Status; ADR-0042, *Decision* 7). **And for alpha.48:** an
organisation's own name is held to a shape where it is typed, and read again before the invitation
mail carries it (0093's Status).

**After the alpha:** the export of the migration records as a command and a button (0155), accepting
new conditions at the end, backups off the machine and the move to another host (0134 T5), a
bring-up from nothing proved by a run, a browser against the real managed API (0179 T7), the
lawyer's pass (0139 T1), signing the Windows app (0015), pruning of run rows (0143 T6), dashboards
(0142 T9) and a help center (0151). Microsoft's publisher verification (0140 T5) need not wait for
the alpha's end: it has a lead time.

**The records.** The 22 were each read again against the code, and corrected where they stood, with
this section or in the pull requests above, but for what only the owner changes.

---

## AI — Eight places under ERR-1, read one by one (an outside, read-only check, 2026-12-24)

**Evidence.** The check of §J, §K and §R (ERR-1: an error caught and then dropped, or a call nobody
waits for) read `main` at `b36dd013` on 2026-12-24 at 01:00 and named eight places, six in product
code and two in tests. Each was read there and at `25b6c8c7`, alpha.42's commit, where all eight
still stood (the one in `AuthCallback.tsx` at line 159).

**Done, for alpha.43.** By site, with the line on `b36dd013`:

| Site | What it is | Kind | What changed | Shown by |
|---|---|---|---|---|
| `apps/selfhost/src/digest-collect.ts:161` | `deps.status(mapping).catch(() => undefined)` in `collectFinished`, which lists the finished migrations for the appliance's *Attention* page, each with its open shares | A real bug, on the appliance alone. The page reads each status first in `collectAttention`, which names every migration but the finished, one it could not read among them. This read it a second time: a finished migration whose second read failed was in neither list, so its open shares were nowhere, with nothing said | The second read goes. Finished is what `collectAttention` did not name | `digest-collect.unit.test.ts`, *is never left off by a status that cannot be read a second time* |
| `apps/web/src/pages/AuthCallback.tsx:122`, `Login.tsx:282`, `:312` | `endSession().catch(() => undefined)`: the cookie of a sign-in that the page has just called failed is ended behind it | Expected: a request that fails. The page has said what somebody can act on, and the cookie ends with its token or at the next sign-in. But three copies let go of anything at all | One rule, in `endSession` (`session.ts`): only a failed request (`axios.isAxiosError`) is let go, anything else is thrown | `sign-in-could-not-say-why.unit.test.ts`, *the cookie of a sign-in that failed*; letting everything go, or nothing, a test fails |
| `apps/api/src/job-runner.ts:216` | `.then(...)` without a `.catch` | Nothing dropped: it is an argument to `forAPage`, which catches it, logs it and answers without it | Nothing | — |
| `packages/core/src/confirmation-run.ts:420` | `next.catch(() => undefined)` | Nothing dropped: the same promise is waited for on the next lines, and its error thrown on. The catch is for a read still under way when a read-back's part ends, whose item the next part reads again | Nothing | — |
| `apps/api/src/routes/gifts.unit.test.ts:57` | `.then(...)` without a `.catch` | Nothing dropped: `Promise.race` around it is awaited | Nothing | — |
| `scripts/a-deploy-that-checks-itself.unit.test.ts:1599` | A call whose answer is not used | Nothing dropped: the helper writes a file and answers nothing, and no promise | Nothing | — |

The managed edition's page (`routes/attention.ts`) reads each status once, with the list, and never
had the first. Nothing was suppressed, and no comment was added for the check's sake.

---

## AJ — The API ended with a connection it lost, and did not end when it was asked to (2026-12-24)

**Evidence.** Both were found beside the work on the test that starts the API as the service starts
it (`apps/api/src/the-api-as-the-service-starts-it.integration.test.ts`, 0178 T6), and both were so
in alpha.42 (`25b6c8c7`).

- **A lost database connection.** `pg` tells of a connection that PostgreSQL ended by an `'error'`
  event, and Node ends a process over an `'error'` that nobody listens to. It comes on the pool for
  a connection nobody is using, and on the client itself for one in use. The pools the API answers
  its requests on had no listener, nor had the ledger's (the appliance's too) and most of the
  worker's jobs'. So a database that restarted beside a running API ended the API too, with every
  request it was answering: with PostgreSQL ending its one idle connection, alpha.42's API exited
  with code 1. The job queue's own pool has listened for both since 2026-12-03.
- **The stop.** In its image the API is process 1, and the kernel hands process 1 no signal it has
  no handler for. The API had none until its first job was queued, and that one closed the queue and
  then sent the process the same signal again, which does nothing to process 1 either. Run as
  process 1 of a PID namespace, alpha.42's API still answered ten seconds after SIGTERM, which is
  when `docker stop` kills it. So each update waited those ten seconds, in which requests were still
  taken, and then cut whatever ran.

**Done, for alpha.43.**

| What | Where | Shown by |
|---|---|---|
| One listener for both halves, on every pool where it is made: a line with the pool's name and the error's words, never the error itself (`pg-pool` hangs the client on it, with its settings). The next query opens another connection; what was asked on the lost one fails as it did | `resilientPool`, `packages/ledger/src/resilient-pool.ts`, in the ten files that make a pool | `resilient-pool.unit.test.ts`, on `pg-pool` itself; the API's integration test, whose connections PostgreSQL ends, idle ones and one in the middle of a request |
| A pool made without it is refused | `scripts/a-lost-connection-that-ended-the-process.unit.test.ts`, over the sources of `apps/` and `packages/` | its own cases |
| Asked to stop, by SIGTERM or SIGINT, the API closes its port and the connections on which nothing is being answered, answers the requests that run, closes the job queue's connection and the database's, and exits 0. A request gets five seconds, the whole eight, inside Docker's ten; past them it says what was cut, and exits 1 when something would not close. A second signal ends it at once, and so does one while it still starts | `apps/api/src/the-end-of-the-api.ts`, wired in `index.ts` | `the-end-of-the-api.unit.test.ts`; the integration test, where a request that runs is answered, and where a start cut short in its migrations goes on at the next. As process 1 of a PID namespace it ended with 0 in under a tenth of a second |
| The job queue's producer no longer listens for signals: whoever ends the process closes it | `apps/api/src/job-runner.ts` | `job-runner.unit.test.ts` |

The worker and the appliance had an ending of their own, with an exit of their own, and keep it. A
request whose connection was lost is refused with a 500, not asked again: the API cannot know what
the database had done. The nightly smoke does not stop the API: it runs on a stack that stays up,
and what it would add to the tests above is Docker's own part.

**A third fault, done for alpha.44 (merged in #2511).** On a port that another process has, the API said that it runs
and ended with code 0. Express 5 hands the callback of `listen` the error as well, and ours took
every call for a start that had worked. It says now which port it could not open, and ends with 1
(`apps/api/src/index.ts`, in the same test, where a second API is given the first one's port).

---

## AK — Thirty-five places and a count on one page, read one by one (an outside, read-only check, 2026-12-25)

**Evidence.** The check of §AI read `main` at `c5ff1a4d` on 2026-12-25 at 15:22, and the owner
pasted its page that evening, for alpha.48. It listed CODE-3 (code that is a copy of code elsewhere;
measured, no pass or fail) with nineteen places; ERR-1 (an error caught and dropped, or a call
nobody waits for) with fifteen, three in product code and twelve in tests; JS-10 (a redirect to an
address from input) with one; and SBOM-1 (its list of packages against ours) with a count of 96 and
no package named. Each place was read there and on `main` at `212e9101`, where every line quoted
stood: one of them further down, at line 1821 of `scripts/a-deploy-that-checks-itself.unit.test.ts`.

**CODE-3, read for what copied code costs.** The number asks for nothing. What a copy costs is a
change made in one place and not in its twin. So each place was paired with the code it is a copy
of, by the same lines with comments apart, over the sources of `apps/`, `packages/` and `scripts/`;
and each function that stands in more than one file was compared, body against body, across every
file that defines one.

**One had drifted, and is fixed for alpha.48.** `createDefaultHttpClient`, the small HTTP client a
source or a writer makes for itself when it is given none, stood in ten files with six different
bodies; the check named one of them (`packages/connectors/src/caldav-source.ts:1848`). The CalDAV
and the CardDAV source refused a body they cannot send. Seven others kept the line that refusal had
replaced, `body: typeof options.body === 'string' ? options.body : undefined`, and so did the
Microsoft files source, in a method of its own. With that line a body that is not text goes out as
no body at all: a PUT that blanks what it was meant to write, answered 204, with nothing anywhere
saying why. The CalDAV and the CardDAV writer were among the seven, and their own type allowed a
`Buffer`. Nothing hands any of these clients bytes today, so nothing was lost; the day something
did, nothing would have said so.

- The rule is one function, `textBodyOf` (`packages/shared/src/a-body-a-client-cannot-send.ts`):
  text goes as it is, and anything else is refused, in a sentence that names the client, the method
  and the host, and never the path, which can hold somebody's address. The ten clients ask it, each
  under a name of its own, and the two writers' type says text.
- Shown by the rule's own cases; by a request of its own to each of the ten clients, which sends the
  text it is handed and, handed bytes, a `Buffer` or a stream, refuses and sends nothing
  (`a-body-a-client-cannot-send.unit.test.ts` in `packages/shared`, `packages/connectors` and
  `packages/engines`, the last with a line the type check fails on once a writer's request takes
  bytes again); and by a reading of the sources, which refuses a client that takes its request from
  its options and is on neither of two lists, the ten that send text and the two WebDAV clients that
  carry files, and refuses the dropped form anywhere
  (`scripts/a-body-a-client-cannot-send.unit.test.ts`). Twenty-two breaks, each failing a case.
- The ten small clients stay ten. They differ in which fetch they use and in what they hand back,
  text, bytes or a stream, and one client for all of them is a change for after the alpha.

The nineteen places, each with what it is a copy of:

| Place (line on `c5ff1a4d`) | A copy of | Read |
|---|---|---|
| `packages/connectors/src/caldav-source.ts:1848` | The small HTTP client, in ten files; `carddav-source.ts:1277` is the nearest | **Drifted, and fixed** (above) |
| `packages/connectors/src/caldav-source.ts:476` | `carddav-source.ts:285`, the request that lists the collections | The same in both: one per protocol |
| `packages/connectors/src/caldav-source.ts:1157` | `carddav-source.ts:544`, `extractHrefProperty` | The same body in both |
| `packages/connectors/src/caldav-source.ts:1673` | `carddav-source.ts:1099`, the reading of a cursor | Differs where it should: each has its own prefix for a token, and CardDAV still reads one from before |
| `packages/connectors/src/graph-calendar-source.ts:199` | `graph-todo-source.ts:73`, the fields and the constructor | The same in both |
| `packages/connectors/src/graph-calendar-source.ts:380` | `graph-todo-source.ts:147`, `makeRequest` | The same body in both |
| `packages/connectors/src/jmap-contact-target.ts:269` | `jmap-file-target.ts:304`, how the writer connects on its first use | The same in both |
| `packages/connectors/src/jmap-contact-target.ts:384` | `jmap-file-target.ts:457` and `jmap-target.ts:368`, `apiRequest` | Differs where it should: each names the capabilities it uses |
| `packages/connectors/src/jmap-contact-target.ts:887` | The removal, as each writer that removes has it | Its own steps inside the port's frame; no twin of four lines |
| `packages/connectors/src/box-token-provider.ts:76` | `dropbox-token-provider.ts:68`, a token kept and renewed | `getToken` is the same body in four providers |
| `packages/connectors/src/box-file-source.ts:163` | `google-drive-source.ts:557`, a path made of its folder's | The same in both |
| `packages/engines/src/caldav-target-writer.ts:630` | `carddav-target-writer.ts:315`, the row written for an item that was adopted | The same in both: one per protocol |
| `packages/engines/src/caldav-target-writer.ts:1096` | `carddav-target-writer.ts:692`, the end of a listing | The same in both |
| `packages/engines/src/caldav-target-writer.ts:1385` | The PUT of `carddav-target-writer.ts` (`:894`) | The same precondition, explained once here and pointed to from there |
| `packages/engines/src/caldav-target-writer.ts:1601` | `escapeXml`, in four files | The same body in all four |
| `packages/engines/src/caldav-target-writer.ts:1634` | `carddav-target-writer.ts:1001`, `buildUrl` | The same body in both |
| `packages/core/src/apply-deletion.ts:364` | `apply-deletion.ts:490`, the gates before a removal | On purpose, and said there: the prediction repeats the job's gates, and `apply-deletion-evaluate.unit.test.ts` runs both and fails on a difference |
| `apps/web/src/pages/PersonGrant.tsx:387` | `PersonGrantOnePage.tsx:138`, how a place and an account are named | On purpose: the same sentences as steps and on one page (0176 D15), held together by `everything-a-link-says-on-one-page` |
| `scripts/drive-export-stability.ts:214` | `scripts/drive-share-inheritance.ts:109` | Two measuring tools somebody runs by hand; nothing the product runs |

**ERR-1, fifteen places.** One let go of more than it meant to, two tests did the same, and in
twelve nothing is dropped. Four of the twelve are §AI's own, at another line.

| Site (line on `c5ff1a4d`) | What it is | Read | What changed |
|---|---|---|---|
| `apps/web/src/AppRoutes.tsx:160` | `.catch(() => undefined)` behind the first question of the signed-in tree: where somebody in no organisation belongs | Expected for a request that fails: the page stays as it is. But the form lets go of a fault of our own too, as three places did in §AI | §AI's rule is one function now, `letGoOfARequestThatFailed` (`services/session.ts`), which `endSession` and this page ask: a request that failed is let go, and anything else is thrown. Shown by `services/a-request-that-failed-is-let-go.unit.test.ts` and a case in `an-invitation-whichever-page-opens-first.unit.test.tsx`; four breaks, each failing a case |
| `apps/web/src/a-page-left-open-while-somebody-else-signed-in.unit.test.tsx:99` | A test's helper lets go of the refusal it asked the API for | The refusal is what the helper is for; anything else that went wrong went with it | It says which refusal it is, by the status and the error it asked for |
| `apps/worker/src/jobs/a-connection-that-ended-is-told-once.unit.test.ts:447` | A test lets go of a send that fails | The same | It says that the send's own error comes back |
| `apps/web/src/services/whose-page.unit.test.ts:60`, `:62` | A test lets go of whatever a client makes of a made-up answer | On purpose: the case asks which page a request names, and one of its three clients refuses the made-up answer's shape. Tried without the catch, the case fails on that, which is not what it asks | Nothing |
| `apps/api/src/job-runner.ts:202` | `.then(...)` without a `.catch` | As in §AI, then at line 216: an argument to `forAPage`, which catches it, logs it and answers without it | Nothing |
| `packages/core/src/confirmation-run.ts:421` | `next.catch(() => undefined)` | As in §AI, then at line 420: the same promise is waited for on the next lines | Nothing |
| `apps/api/src/routes/gifts.unit.test.ts:57` | `.then(...)` without a `.catch` | As in §AI: `Promise.race` around it is awaited | Nothing |
| `scripts/a-deploy-that-checks-itself.unit.test.ts:1639` | A call whose answer is not used | As in §AI, then at line 1599: the helper writes a file and answers nothing, and no promise | Nothing |
| `apps/api/src/routes/an-address-put-right.integration.test.ts:328` | `.then((r) => r)` | Nothing dropped: it starts the request at once, which the case needs, and hands the promise to the case, which awaits it | Nothing |
| `apps/api/src/routes/migrations/a-calendar-shared-again-at-nextcloud.integration.test.ts:163`, `:172` | `.then(({ status }) => status)` | Nothing dropped: two helpers that answer a status, each awaited where it is called | Nothing |
| `apps/api/src/the-api-as-the-service-starts-it.integration.test.ts:119` | `once(child, 'close').then(...)`, kept as `ended` | Nothing dropped: whoever ends the process awaits it, within a time | Nothing |
| `packages/core/src/a-removal-that-was-not-written-down.unit.test.ts:150` | `running.catch(() => undefined)` | Nothing dropped: the same promise is handed back and awaited; the catch is for the moment in which the timers run | Nothing |
| `test/ui/managed-ui.ui.test.ts:6185` | `.catch(() => null)` on the wait for an answer | Nothing dropped: the next line fails on an answer that did not come, with the button that was pressed | Nothing |

**JS-10, `apps/web/src/pages/Grant.tsx:217`: as in §S.** It is §S's place, at line 498 then:
`globalThis.location.assign(consent)`. `consent` is not the address the API answered but what
`consentToFollow(provider, url)` made of it: the address as parsed, `https:`, on exactly the one
host `CONSENT_HOSTS` names for that provider, or nothing, and then the page opens nothing and says
so. That is the check's own advice, a fixed list of allowed destinations.
`a-grant-button-that-goes-only-to-google.unit.test.tsx` holds both of the page's buttons to it, and
`an-address-followed-on-the-apis-word.unit.test.tsx` each refusal. Nothing changed.

**SBOM-1: as in §T and §AG.** The check counts 96 packages in its reading of the code that are not
in our list, and names none, so none was read. alpha.47's release carries the lockfile's list
(`bom.json`) and one list for each image on each platform, eight of them. It is read package by
package once the check names them.

Nothing was suppressed, and no comment was added for the check's sake. The owner was given the list
with a mark for each line on 2026-12-25.

---

## Out of scope (tracked in feature workplans)
- Runtime RLS enforcement (`SET app.current_tenant` is set nowhere in app code) → **0011 T1**,
  because the fix belongs with the managed-edition API work.
- Replacing the `unified-sync` stub → **0007**; Trigger job payload-cast cleanup → **0011**.
