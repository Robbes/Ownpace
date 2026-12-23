# Workplan 0136 — A host we are asked to reach

> **In one line:** SSRF defence on managed: connections refuse internal and Docker-network addresses after DNS and on redirects, a demo-host allowlist, probe answers without the remote's body, no archive disk path, the socket proxy off tenant networks.

## Status — 2026-12-23 (update this block at the end of every session)

**2026-12-23, build: what the answer of a typed host may take (T8).** For alpha.42. T1 decides
which hosts are reached and T3 what is said of their answer; how much of an answer is read, and for
how long, was the host's to choose. A Test past its 20 seconds answered its person and went on
reading behind that answer.

- **An allowance for each Test** (`packages/shared/src/what-an-answer-may-take.ts`): 16 MB, all its
  answers together, counted as they are read and after a compressed one is unpacked, and an end at
  the Test's deadline that closes what is still open. `tenantFetch` counts for every client that
  uses it. imapflow opens its own socket, so it is given limits of its own and is closed at the end
  (`packages/connectors/src/imap-within-an-allowance.ts`). Every other request the managed API makes
  at a typed host has 32 MB and two minutes for each answer. Measuring an account's faces has those
  for all of them together, and an organisation has two measured at once; the next waits its turn.
- **Four Tests at once for each member** (`apps/api/src/probe-limit.ts`), beside the sixty an hour:
  429 `tests_under_way`, in both languages. A Test whose browser left still counts until it ends.
- **The end holds in both editions, the size on managed only.** The appliance's owner tests their
  own servers from their own machine, and the worker copies files of any size, as they stream by.
- **The api has a memory limit**, `API_MEMORY`, 2 GB when it is empty, as the worker has had.
- **The answer:** *"The server sent far more than a test reads, so the test stopped. Check the
  address. If it is right, send us this reference."*, in Dutch *"De server stuurde veel meer dan een
  test leest, dus de test is gestopt. Controleer het adres. Klopt het, stuur ons dan deze
  referentie."* The outcome code is `tooLarge`.
- **What 16 MB is:** one folder's listing on Nextcloud takes 500 to 700 bytes a file, so a folder
  with more than 20,000 files directly in it. Measured: a listing of 29,304 files (15.5 MB) is
  tested in 1.7 seconds. A larger one makes the Test say so, and a pass still copies it.

Guards, each seen to fail with its part taken out: `an-answer-that-never-ended.unit.test.ts` (17:
the count, unpacked bytes, two Tests at once, the end, the way back for a refused answer),
`a-mail-server-that-never-stopped.unit.test.ts` (9, against servers on this machine),
`probe-connection.unit.test.ts` (the deadline closes the connection), `a-limit-on-tests.unit.test.ts`
(four, the fifth refused before it connects, the browser that left), `in-turn.unit.test.ts`,
`a-measuring-with-an-end.unit.test.ts` (3: two minutes, 32 MB for all its kinds of data together,
two at once for one organisation) and `a-rule-nothing-switched-on.unit.test.ts` (the API switches
the size on before it listens, and nothing else does).

**2026-11-24, build: the Test answer and the sharing refusal say less, and the OTA stack keeps names
of its own.** On the branch `claude/ownpace-public-readiness-y7orc6-neutral-refusals`, for alpha.19;
merged as #2110 on 2026-11-24 at about 13:15 UTC (`aaccdfcb`). Asked whether the **Test** answer on Accounts and the sharing checklist's refusal should
say less too, as the failure line now does (the entry below), the owner answered *"yes, follow-up"*,
and then: *"merge when green, no need to show me. But do please note that in OTA/test we need to keep
being able to add the internal addressess."*

- The Test answer (`probe-answer.ts`, and the web's `probe.said.insideOurNetwork`): *"We did not
  connect to that address. Enter an internet address of the server."*, in Dutch *"Geen verbinding
  gemaakt met dat adres. Vul een internetadres van de server in."*, the Dutch the owner was shown.
  The outcome code stays `insideOurNetwork`, and the reference still ends the sentence.
- The sharing checklist's refusal (`share-refusals.ts`): *"We did not connect to the new system's
  address, so nothing was shared. On the Accounts page, enter an internet address of the server."*,
  in Dutch *"Geen verbinding gemaakt met het adres van het nieuwe systeem, dus er is niets gedeeld.
  Vul op de pagina Accounts een internetadres van de server in."* The owner was shown the two
  sentences without *dus er is niets gedeeld* and *op de pagina Accounts*; both are kept because
  every other refusal on the checklist says whether anything was shared and where the address is
  changed.
- OTA and test: `OWNPACE_REACHABLE_HOSTS` may list a test server on a private network beside the
  demo's two, by a name the stack resolves; an address is never admitted by the list. The demo phase
  keeps every name it finds, and the gate's persist step (#2105) writes the whole list back, so a
  name added by hand stays. Live's list stays empty, as `stand-up-live.sh` and `deploy-live.sh`
  require. Written down in `docs/managed-bring-up.md` (the `.env` reference, the demo phase, the
  rule, and the troubleshooting row) and in `managed.env.example`.

Guards: `share-refusals.unit.test.ts` (the sentence in both languages, and no word for a network,
inside or internal in either), `probe-answer.unit.test.ts` (the same for the Test answer),
`a-probe-that-does-not-read-aloud.unit.test.ts`, `an-answer-a-dutch-tester-read-in-english.unit.test.ts`
and `Connections.unit.test.tsx`; and `scripts/demo-hosts-persisted.unit.test.ts`, which runs the
gate's restore step, the demo phase's `admit_demo_hosts` and the persist step in that order, twice,
finds the hand-added name and the demo's two in the persisted `.env`, and checks that the Fill step
never names the key and that Compose reads it with a default. No E2E: the change is sentences, docs
and tests, and the smoke reads none of these sentences.

**2026-11-24, build: the rule's refusal has a failure category of its own, `internal_address`.** On
the branch `claude/ownpace-public-readiness-y7orc6-internal-address`, for alpha.19, merged as #2107
on 2026-11-24 at about 12:28 UTC (`560875f0`), after CI and E2E (managed) run 45390173330, E2E
(self-hosted) on Postgres run 45391192540 and on PGlite run 45392130524 were green on its head. On
the OTA test environment a Dropbox → Nextcloud migration's files were refused by T1's rule, and the
screen read *"We could not classify this one. The provider's own message is below — if it does not
help, send it to us and we will look. It happened at the destination. Send it to us."* above the
rule's own sentence. `HostInsideOurNetwork` had no category, so it fell to `unknown`, whose remedy
calls the text the provider's and offers *Send it to us* instead of the way out, a different address
on the account. The owner, the same day: *"yes, build the classification fix"*.

- `FAILURE_CATEGORIES` has an eleventh, `internal_address`, never matched from prose:
  `HostInsideOurNetwork` states it in its constructor (`withFailureCategory`), so
  `statedFailureCategoryOf` finds it on the error and along a `cause` chain. Every path a pass takes
  was traced: `tenantFetch` rethrows the refusal itself, the IMAP doors call `reachableHost` before
  imapflow sees anything, and the DAV and JMAP wrappers rethrow the same object or keep it as
  `cause`. No caller tags a caught error above it. One place read it as words: the O365 IMAP →
  Graph fallback took any message holding `401` as a login failure, and a typed host can hold
  `401`. It now leaves an error that states its own category alone.
- Not self-healing: `failing-backoff`'s guard names it on the needs-a-person side.
- Screens: `failure.internalAddress` and `view.failure.internalAddress`, in English and Dutch. The
  remedy names the Accounts page and *Replace credentials*, and the progress strip links *Open
  Accounts* beside it, as for `auth_expired`. The owner read the first remedy, which named this
  service's own network, and answered: *"this tell too much about our internals. Make it like
  'Geen verbinding gemaakt, pas het serveradres aan. Druk op de pagina Accounts op Inloggegevens
  vervangen en vul het adres een server internet adres in; daarna wordt verdergegaan waar
  gestopt was.'"* The remedy is that, with *vul een internetadres van de server in* for the
  phrase in the middle, and the English is conformed to it. The view's sentence the owner
  approved as written (*"2: ok"*).
- API: not in `failure-answer.ts`'s `OURS`. The stored text names a host, the one typed or one a
  redirect named, so the failure is always answered *"We did not connect to this address."*
  (`NOT_CONNECTED`), which names no host and nothing inside this service, whichever side and
  whatever the source. The **Test** answer on Accounts and the sharing checklist's refusal keep
  0136's sentence for now; whether they say less too is put to the owner (they do: the entry
  above).
- The column is `text` with no CHECK (migration 0033), so no schema change. 0048, 0049 and 0051's
  COMMENTs list the categories and no test requires them to name every one; they were not
  updated for `too_large` either, and no migration was added.
- OpenAPI's four `enum` lists and the runbook's two `CASE` lists name it.

Guards: `packages/shared/src/an-address-we-would-not-connect-to.unit.test.ts` (7: stated, under
undici's `fetch failed`, not overwritten, not matched from prose, through `tenantFetch` and
`reachableHost` with the rule on), `packages/core/src/a-destination-inside-our-network.unit.test.ts`
(the owner's case: a real WebDAV target writer, refused, is `internal_address` on the target side
and would have been `unknown`), and cases added to `failure-category`, `a-migration-that-cannot-succeed`,
`failure-answer`, `LiveProgress` and `mail-source-with-graph-fallback`. The E2E runs are named at the
top of this entry.

**2026-11-15, records: #1915 merged, and live's registry on a network of its own since alpha.9's
deploy (T3, T4).** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-a9-live-records`; times are UTC. #1915 merged at about 19:07
(`7690dd3b`), after CI run 43725379776 and E2E (managed) run 43739625368 (17:10 to 17:18) were green
on its head; the entry below said on the branch, and names the merge now. Live runs
`v0.2.0-alpha.9`, which carries #1902, since the owner's deploy of 2026-11-15, which took at
16:29:16 (0132's Status, 2026-11-15). Read on live after it, with the hold on: `trigger-registry` on
`ownpace-live_trigger-task-images` alone, a network that is not internal and has no other member;
from the API container the name `trigger-registry` does not resolve (ENOTFOUND), the smoke's check
by hand, since the bring-up skips the smoke on live; and `trigger-api`'s `DEPLOY_REGISTRY_HOST` and
the supervisor's `DOCKER_REGISTRY_URL` the same loopback port. Until that deploy live kept the
registry on `ownpace-network` (the entry of 2026-11-14, records).

**2026-11-15, build: a token endpoint's refusal keeps its words (T3, the second step).** On the
branch `claude/ownpace-public-readiness-y7orc6-google-reconnect`, merged as #1915 on 2026-11-15 at
about 19:07 UTC (`7690dd3b`), after CI run 43725379776 and E2E (managed) run 43739625368 were green
on its head (the entry above). On the OTA stack a Google account's refresh token had expired (seven
days in Testing, 0140 D1), and every pass of its migration failed at the token request. The run's
log said *"Google refused the token request (400): the server answered with something that is not
a DAV, JMAP or IMAP error."* The ledger held
Google's `{"error": "invalid_grant", "error_description": "Bad Request"}` and the provider's hint
behind it, read at the database by the owner the same day. The rule kept neither, for two reasons,
both closed on the branch. An OAuth 2.0 token endpoint's error response (RFC 6749 §5.2) was no
document §3 listed: `providerErrorWords` reads one now, for the six codes the RFC registers only,
and §1 and §3's lists name it. And Google's, Box's and Dropbox's token providers wrote their hint
after the provider's body, so the body was not the last thing in the message: they write the hint
first now (`packages/connectors/src/token-refusal.ts`). Stored rows are not rewritten, so a line
from before reads as it did. Guards: `apps/api/src/a-token-refusal-said-in-its-own-words.unit.test.ts`
and `packages/connectors/src/a-token-refusal-that-ends-with-the-providers-words.unit.test.ts`.

**2026-11-14, records: T4's registry merged as #1902.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-records-1902`. Read from GitHub on 2026-11-14; times are
UTC. Asked at about 19:35 whether the registry's network is built ahead of the first invitation,
with the advice to do so, and asked again at 20:09 with each question explained, the owner
answered at 20:31: *"1: yes"*. #1902 merged at 20:32:21
(`5bb9efcf`; head `b1b395c5`, on `main` at `5196618d`), after CI run 43635116214, Security Scan
run 43635116207, Images run 43635116157 and No Committed Artifacts run 43635116142 (34 checks,
none failed), and after E2E (managed) run 43636503225 on `b1b395c5`, 20:15 to 20:22, was green.
In that run Compose made `ownpace-managed_trigger-task-images` and recreated the registry on it,
healthy. Version 20261114.7 deployed with 17 detected tasks, pushed through the loopback port, and
its runs started from images the daemon pulled through it. The smoke read the registry serving
HTTP 200 on the loopback port, and no such name from the API container (ENOTFOUND); SMOKE PASS.
So the OTA stack's registry is on `trigger-task-images` since that run. Live keeps the registry on
`ownpace-network` until a tag carries #1902 (alpha.9). The entry below, T4's and T6's rows, §1
and T4's section said on branch, not merged; they name the merge now.

**2026-11-14: the task images' registry on a network nothing else shares (T4's registry, built
ahead of the rest of T4).** On branch `claude/ownpace-public-readiness-y7orc6-registry-network`,
merged as #1902 on 2026-11-14 at 20:32 UTC (`5bb9efcf`) after E2E (managed) run 43636503225 was
green on its head, on the owner's word (the entry above); for alpha.9. T4 stays after the first
invitation (§4); this moves one piece of it forward, as T4's first bullet was moved on 2026-11-02. The image scan of
2026-11-14 (Security Scan run 43583806230, after the alpha.8 tag) read 27 findings with a fix in
the images live runs, all high. Read for reach, one of them can be reached, in the registry and
from inside the stack only. That is CVE-2026-78667 (GO-2026-6609), in the Go 1.26.8 that
distribution v3.1.2's `bin/registry` is built with: `net/http`'s `ServeContent` spends excessive
CPU on a `Range` header with many small ranges, and the registry serves every blob through it
(`registry/storage/blobserver.go`, line 73, at v3.1.2), to whoever asks. The fix is in Go 1.26.9,
and distribution has not released since v3.1.2. The registry also takes pushes and serves pulls
with no authentication, and it was on `ownpace-network`. Every container there could push task
images to it or pull them: the web app, the API, the identity provider and the demo Nextcloud,
and every task run (`DOCKER_RUNNER_NETWORKS`). These are the images the host's Docker daemon
starts task runs from.

- **The network.** `managed.yml` declares `trigger-task-images`, a bridge with no `name:`, so
  each stack gets `<project>_trigger-task-images` (§1, *Two stacks on one machine*).
  `trigger-registry` leaves `ownpace-network` for it, and nothing else joins it. It is not
  `internal`: the published port is the registry's only way in, and T4's *Published ports*
  reads that Docker publishes none for a container whose only network is internal. That
  reading is not tried here. The registry keeps a route off the machine, as it had, and uses
  none: no proxy, notification endpoint or token service is configured.
- **Nobody addresses it by name, read in the file.** `trigger-api` hands the CLI
  `DEPLOY_REGISTRY_HOST: localhost:${REGISTRY_PORT}`, and `deploy-tasks.sh` builds and pushes
  on the host's network. The supervisor's `DOCKER_REGISTRY_URL` is the same address, which it
  puts in the image name it asks the host's daemon to start. Both are the host's loopback,
  where the port stays published on 127.0.0.1. No service names `trigger-registry` in its
  environment or waits for it in `depends_on`.
- **The guard.** `a-network-the-tenant-cannot-see` grows by 31 tests: the network, the
  registry on it alone with one port on 127.0.0.1, no other member (by `networks:` or a
  member's namespace), no service that names it or waits for it, no tenant-facing service and
  no task run beside it, and no script or workflow that joins it by name. Twenty mutations of
  a parsed copy and six tenant-facing services put on the network each fail it, and so do
  eight mutations of the file on disk (the registry back on `ownpace-network` or on both, its
  port on every address, the supervisor's or `trigger-api`'s registry address naming
  `trigger-registry`, the network not declared or external, the task runs on it). On `main`'s
  file at `5196618d`, its first test fails with 25 problems, the first two "the network
  trigger-task-images is not declared" and "trigger-registry is on ownpace-network".
- **The smoke** asks the registry from both sides, as it asks the proxy and ClickHouse: it
  answers on the loopback port (as before), and from the API container the name
  `trigger-registry` must not resolve (ENOTFOUND or EAI_AGAIN), with only the error's code
  printed. Six new cases in `smoke-managed-verdict` hold the block. `stand-up-live.sh` checks
  live's `trigger-task-images` network with the other four (D9).
- **What it stops:** a push, a pull or CVE-2026-78667's request from any other container,
  whether made by code a task runs or forged through the web app, the API, Zitadel or
  Nextcloud. **What it does not stop:** code on the host, which reaches the loopback port, and
  each stack's socket proxy, which can still start a container on any network of the machine,
  this one included (§1; accepted by D6).
- **The proof** is E2E (managed) on the branch: the gate pushes the task images through the
  port, the smoke runs a task whose image the daemon pulls through it, and the smoke finds no
  such name from the API container.

**2026-11-08, records: open question 1 settled by the build.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-a7-records-cleanup`, merged as #1844 (`200185fd`). It asked
the owner to accept §4's advice, T1 and T3 before the first invitation, or to accept the risk in
writing instead. No answer is recorded, and none is needed now: T1 and T3 are merged (their rows),
the last part on 2026-10-21 (#1645), before any tester, so every tag since `v0.2.0-alpha.2` carries
both. The question says so; T4 and T7 stay after (§4).

**2026-11-02, records: T4's first bullet merged as #1784.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-records-2026-11-02`. Read from GitHub on 2026-11-02;
times are UTC. #1784 merged at 08:14 (`2cae9602`; head `957d147a`, its branch with `main`,
#1785 included, merged in), after E2E (managed) run 41408096908 on `957d147a`, 07:43 to 08:04,
was green: its smoke asks the proxy from `trigger-supervisor` and finds no such name from the API
container. So the OTA stack's proxy is on `trigger-docker-socket` since that run. The entry below,
T4's and T6's rows, §1, T4's section, its guard paragraph and §4 said on branch, not merged; they
name the merge now. What is left (§1): code that already runs inside `trigger-api` or
`trigger-supervisor`, the other stack's supervisor through its own proxy, and the host; the rest
of T4 (`control`, `app` and `egress`, and the host's rule) is not built. Live keeps its old
exposure until a tag carries #1774 and #1784 (alpha.4). 0119's Status entry of the same day
(records) has the rest of the morning: ClickHouse 26.8.36.3 on the OTA stack (#1785) and
Dependabot's npm group (#1786).

**2026-11-02: the socket proxy on a network only the supervisor shares (T4's first bullet, built
ahead of the rest of T4).** On branch `claude/ownpace-public-readiness-y7orc6-socket-proxy-network`, merged as
#1784 on 2026-11-02 at 08:14 UTC (`2cae9602`) after E2E (managed) run 41408096908 was green on
its head (the entry above); for alpha.4. It closes the route the entry of 2026-11-01 below left open, CVE-2026-116366's
last one to ClickHouse (0119 §3 item 9): `trigger-docker-proxy` was on `ownpace-network` with
`POST`, `CONTAINERS`, `NETWORKS` and `VOLUMES` and no authentication, so any container there,
every task run included (`DOCKER_RUNNER_NETWORKS`), could ask Docker to attach a container to
`trigger-event-store`, or to start one with the host's files.

- **The network.** `managed.yml` declares `trigger-docker-socket`, a bridge, `internal: true`,
  with no `name:` (so `<project>_trigger-docker-socket` in each stack, §1, *Two stacks on one
  machine*). Its members are `trigger-docker-proxy`, which leaves `ownpace-network`, and
  `trigger-supervisor`, which keeps `ownpace-network`: the runners reach its workload API there
  on 8020, and it reaches `trigger-api`. `DOCKER_HOST` stays `tcp://trigger-docker-proxy:2375`
  and `DOCKER_RUNNER_NETWORKS` is unchanged. Nothing else uses Docker, read at Trigger.dev
  v4.8.3: only `apps/supervisor` carries `dockerode`, and a run gets the supervisor's workload API
  and `trigger-api`'s `/otel` and no `DOCKER_HOST` (`apps/supervisor/src/workloadManager/docker.ts`).
  The proxy's only backend is the socket it mounts (`haproxy.cfg`), so `internal` takes nothing
  it uses. Upstream's own `hosting/docker/worker` compose gives its proxy a network with the
  supervisor alone, too.
- **The guard** is the one T4 names (§3), `scripts/a-network-the-tenant-cannot-see.unit.test.ts`,
  built for this bullet. The proxy is on that network alone, every network it is on is
  `internal`, and the members are the proxy and `CLIENTS` (`trigger-supervisor`) exactly. A
  service in a member's network namespace counts as a member, and `container:` or `host` is
  refused. Every service that names the proxy as a host or waits for it is in `CLIENTS`. The proxy
  publishes no port and shares no network with `api`, `web`, `zitadel`, `nextcloud`, `gatus`,
  `mailpit` or the runners' networks. No script or workflow joins it by hand. 37 tests: 25
  mutations of a parsed copy (a renamed tenant-facing service among them, which must fail rather
  than leave the rule checking nothing), each of the six tenant-facing services put on the
  network, and 15 scan cases. On disk, 12 mutations of `managed.yml` each failed it, among them
  the proxy back on `ownpace-network`, `api` or `zitadel` on the new network, `internal: false`,
  a published port, the supervisor off it and the runners on it. So did `main`'s own file at
  `733294a5` (16 of 37 tests failed), as T6 asks.
- **The smoke** asks from both sides, as ClickHouse's does. From `trigger-supervisor`, by `node
  -e` as its health check runs, Docker must answer `/_ping` with HTTP 200 and an `Api-Version`
  header, so HAProxy's own 403 or 503 does not count. From the API container the name must be
  unknown (`ENOTFOUND` or `EAI_AGAIN`). `smoke-managed-verdict` runs the block's own node scripts
  against a fake `fetch`: 2 passes and 11 failures, each named, none printing an address. 6
  mutations of the block each failed it, `main`'s block among them.
- **What else moved.** `stand-up-live.sh` checks live's four networks. `managed-bring-up.md` covers
  the network, the once-only recreation of both containers at the next `up` and what a rollback
  leaves. The runbook's proof table is updated, `solution-architecture.md` is at v1.16 (§17.1's
  worker-plane row), and `CHANGELOG.md` has a *Security* entry.
- **What it does not stop.** Code that already runs inside `trigger-supervisor` can still ask the
  proxy anything its environment allows, and each stack's proxy can still start a container on
  the other stack's networks (§1, D6), the other's `trigger-event-store` included. A stack on a
  checkout without this change keeps its proxy on its own `ownpace-network`: live on alpha.3
  does, so until live runs a tag that carries it, every container of live can still reach the
  OTA stack's ClickHouse that way (0119 §3 item 9). The rest of T4 is not built: Trigger.dev's
  plane on `control`, the runners on `app` and `egress`, and the host's rule.
- **Review, the same day.** The records that say what can still reach ClickHouse (`managed.yml`'s
  comment on `trigger-event-store`, `a-store-every-container-could-reach`'s header, 0119 §3 item
  9 and its Status, §17.1's worker-plane row) now name the other stack's supervisor and live's
  window on alpha.3; the cross-reference to the decision that accepts it is 0136 D6, not 0132's;
  a tenant-facing service the file does not have now fails the guard by assertion, where before
  it passed one test and crashed another; and two tests no longer share a name.
- **Owed then, and answered by the merge** (the entry above): E2E (managed) on the branch, whose
  smoke prints both new lines on the OTA stack (run 41408096908, green); the run of `main`
  without it, the way back, is no longer owed, since `main` carries it. The first `up` recreates `trigger-docker-proxy` and
  `trigger-supervisor`, and the old supervisor cannot reach Docker for the seconds between the
  two (`managed-bring-up.md`, *Updating a running deployment*).

**2026-11-01, later, records: #1752 and #1774 were merged.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-records-2026-11-01-later`. The two entries below, and
T2's row, called them a draft or not merged. #1752, `deploy-live.sh`'s refusal of a list that
names a host (T2), merged on 2026-10-31 at 22:47 UTC (`fca784f7`); it binds from the deploy
after the one to a tag carrying it, as its entry says, and no tag carries it yet (alpha.3 was
tagged on `e1b21aac` on 2026-10-30). #1774, ClickHouse on `trigger-event-store`, merged on
2026-11-01 at 06:18 UTC (`1be730ec`), after E2E (managed) run 41277378511 was green on its
branch; the scheduled E2E (managed) of 2026-11-01 (run 41298604750) read *no such name from the
API container (ENOTFOUND)* on the OTA stack. T4 is unchanged.

**2026-11-01: ClickHouse off `ownpace-network`, and T4 keeps it off the proxy's network (0119 §3
item 9, #1774, merged 2026-11-01 at 06:18 UTC, `1be730ec`).** CVE-2026-116366 lets anybody who can reach ClickHouse run code on it, and
the 26.2 the stacks run gets no fix, so #1774 puts `clickhouse` on `trigger-event-store`, an
`internal` network only `trigger-api` shares. It takes away the name and the route from every
other container, which stops a plain request or an SSRF from the API, the web app, Zitadel or
Nextcloud. It does not stop the socket proxy (§1, *What shares the network*): with `POST`,
`NETWORKS` and `CONTAINERS` and no authentication on `ownpace-network`, any container there, every
task run included, can attach itself or a new container to `trigger-event-store`. T4 closes that,
and now says ClickHouse stays off any network the proxy or the supervisor shares; §1's table
marks the move.

**2026-10-31: every deploy of live refuses a list that names a host (T2).** Built on branch
`claude/ownpace-public-readiness-y7orc6-deploy-live-alpha-refusals`, #1752, merged 2026-10-31 at
22:47 UTC (`fca784f7`). T2 says live's
`OWNPACE_REACHABLE_HOSTS` stays empty; `stand-up-live.sh` refused a list at the first bring-up, and
nothing refused one after it, so a name written into live's `.env` would have reached live's API
and tasks with the next deploy. `deploy-live.sh` now refuses it, in the deploy and the dry run,
whatever the stage (the rule is not the Alpha's), before the fetch and any docker call, naming the
key and never the names, with the line that empties it. The list is read as `reachableHostsFrom`
reads it, after Compose takes one pair of double quotes off: `OWNPACE_REACHABLE_HOSTS=`, `=""` and
`=" , ,"` name no host and pass. The same change refuses Mollie's key while live's stage is the
Alpha (0131, Status); the cases and the mutations are counted there. `docs/managed-bring-up.md`
lists the refusal with the deploy's others.

It binds from the deploy after the one that moves live onto a tag carrying it: `deploy-live.sh`
runs the copy of itself that was in the checkout before it moves, so live's deploy to that tag
runs alpha.3's script, which does not refuse a list. For that deploy the owner's reading of the
list is still the check; on 2026-10-29 it read empty (the entry below).

**2026-10-31, recorded: live's list read empty (T2; the owner, 2026-10-29).** On alpha.2, on
2026-10-29, the owner read `OWNPACE_REACHABLE_HOSTS` on live, in its `.env` and in its API
container: empty in both, as T2 says for live (PASS). It is the reading 0131 T5's row for this
plan asked for; none had been recorded since live's stand-up of 2026-10-07. Live runs
`v0.2.0-alpha.3` since 2026-10-30 (0132's Status, 2026-10-31), which carries T1 to T3, T5 and T7,
as alpha.2 did.

**2026-10-21: the folder press's refused rows on the Sharing page** (the row-level half the
2026-10-16 note left waiting), in #1645, merged 2026-10-21 (`f04ec785`). After *Share this folder
on the new system*, the page says which rows were not shared, and why. Before, it dropped the
200's `refused` list and refreshed, so a tester whose new system refused some invitations saw the
same open rows and nothing else.

- **What the page does.**
  - `applyShareFolder` types the 200 as `ShareFolderApplied` and `ShareRowRefused` (in
    `apps/web/src/services/operating-service.ts`) in place of `unknown[]`.
  - `onApplyFolder` keeps the `refused` rows per folder, cleared before each press, including a
    press refused as a whole. A 200 without the lists counts as empty.
  - Under the folder, in a `role="status"` region: a heading with the count
    (`sharing.group.refused.one`, `.many`), then one line per person and reason (the person, the
    item or how many, the sentence).
  - Each refused row's card says its reason when the folder is opened. Only rows still open are
    said.
  - A Dutch reader reads `reasonNl` where it came. Otherwise `reason` is shown, marked
    `lang="en"` under the folder and in the row's card (our gates' refusals, and the appliance's
    target words).
  - The text is chosen when the page draws, so it follows a language switch.
  - The 200 replaces what a row's own earlier press was told, for every row it shared or refused.
    A press refused as a whole, and rows it did not reach, keep their own answers. A row's own
    later press says its own answer.
- **Why per person and reason.** A folder is items with the same grants, so a person refused once
  is refused on every item in it, in one sentence. One line per row would be the wall 0123 T4
  removed.
- **Not changed:** `apply-all`, which has no caller on the page; the API, core and the appliance.
  A row's own press still shows our gates' English unmarked, as before.
- **Docs.** `docs/i18n-prose-boundary.md`, class 4, says where the page shows these and where the
  English is marked.
- **Proved.** `apps/web/src/pages/a-wall-of-four-hundred-and-eighty-two-rows.unit.test.tsx` gains
  13 cases. On main, 10 failed and the 3 controls passed: an all-applied answer, a whole refusal,
  and an answer without lists all say nothing. `one-name-for-a-share` covers the two new keys.
- **Mutations:** 20, all killed.
  - 11 on the first build: the answer ignored, `reasonNl` ignored, the list not cleared before a
    press, one line per row, no `lang="en"`, settled rows still said, no reason in the row's
    card, a settled row's card keeping it, no status region, and the heading counting lines (its
    form and its number).
  - 9 in review: the row card's `lang` and its Dutch, lines grouped by person only, the text fixed
    at press time, a row's older refusal kept (refused or applied), every folder row cleared on a
    whole refusal, no fallback for a missing list, and the folder line beating a row's newer
    press.

**2026-10-16: T3's last part built, a share's refusal on apply** (the *not yet* of 2026-10-05), on
branch `claude/ownpace-public-readiness-y7orc6-a-share-refused-in-our-words`, not merged. On
managed, a share the new system refuses is said in our words, in English and Dutch, as a Test is.
With it T3 is built.

- **The parts, as the Test has them.** `createNextcloudShare` (`packages/connectors/src/nextcloud-ocs.ts`)
  keeps its `reason`, the target's words whole, and carries `said` beside it (`ShareRefused`, new in
  `packages/shared/src/share-refusals.ts`): the HTTP status, OCS's `meta.statuscode` when it has
  three digits, whether the body was an OCS reply at all, or what kind of failure it was when nothing
  answered (`whatHappened`: unreachable, certificate, inside our network, unknown), or an address it
  cannot read. *No such account, and share-by-mail refused too* is one part, `notAnAccount`, with the
  mail attempt's reply. Never OCS's message and never the body: OCS is no error document §3 lists,
  and a server that is not Nextcloud fills the same field with anything.
- **Our sentence, chosen by what failed** (`shareRefusalKind`, `shareRefusalSaid`, in `@openmig/shared`
  with its Dutch beside it, class 4 of `docs/i18n-prose-boundary.md`): a sign-in refused (401 or OCS
  997), the server's own error (5xx or OCS 996), a reply that is not Nextcloud's sharing, nothing found
  (OCS 404, the item or the person), no account and no share by mail, refused (403), not accepted
  (400), any other status; and the four transport kinds and the unreadable address. Each says
  *nothing was shared*, the status (and OCS's code where it differs), and what to do. The Dutch says
  *u*-form imperatives and *migratie*. The appliance's *no grantee* sentence is paired there too
  (`NO_GRANTEE_TO_SHARE_WITH`).
- **Where.** `apps/api/src/share-refusal-answer.ts` answers from the parts: `reason` in English and
  `reasonNl` in Dutch, each ending with one reference per request; the target's words go to the log
  once under it (`[share] applying a share: answered in our words [ref …]`) and the operator's log
  page records `share.refused`. Through `applyShareGrant` (core now carries `reasonNl` beside
  `reason`) to the three doors: `POST …/sharing/:grantId/decision` answers 409 with both, and each
  refused row of `apply-all` and `apply-folder` carries both. The routes read the target's capability
  before the ledger's transaction opens, as the gate is: one connection, never one inside another
  (found when the guard's in-process ledger, which serialises connections, waited forever).
- **The web.** The Sharing page shows `reasonNl` to a Dutch reader where it came, and `reason` as
  served otherwise (`refusalText` in `apps/web/src/pages/Sharing.tsx`; `DecisionRefused.reasonNl`).
  The page does not render the presses' `refused` rows today, so the row-level halves wait for a
  screen that does.
- **Not changed:** the appliance, whose owner reads the target's words as before; the gates' own
  refusals (`not_cut_over`, `link_share`, `manual_only`, `no_share_api`), which are ours and English.
- **Docs.** `solution-architecture.md` §17.1's SSRF row no longer says a share's refusal reads the
  target's body. `openapi.yaml` documents `reasonNl` on the three doors and on `Refusal`.
- **Proved.**
  - `apps/api/src/routes/migrations/a-share-refused-in-our-words.unit.test.ts`, 11 cases, the real
    routes over a real in-process ledger against a server on this machine: four cases on the
    decision door (a page that is not Nextcloud, OCS 403, no account and nothing by mail, no account
    and mail refused), three on `apply-all`, three on `apply-folder`, each holding that no byte of
    the reply and not the password reaches the answer, that `reason` and `reasonNl` are our sentence
    with the reference, and that the log has the reply under it without the password; and the rows
    stay open. On the routes before the fix, 10 failed and 1 passed (the rows staying open).
  - `packages/connectors/src/nextcloud-ocs.unit.test.ts` gains 6 cases for the parts; before, 6
    failed. `packages/shared/src/share-refusals.unit.test.ts`, 33 cases (which sentence, both halves,
    the Dutch Dutch, no *je*, no *verhuizen*), could not load before the module existed.
    `apps/web/src/pages/Sharing.unit.test.tsx` gains 3; before, the Dutch reader's failed and the
    two controls passed. `openapi-spec.unit.test.ts` holds that the decision's 409 names `reasonNl`.
  - **Mutations:** 15, all killed. In the routes: the target's reason answered again, the decision's
    Dutch dropped; in core: the Dutch dropped from a row or from a press's refused rows; in the
    answer: no log line, a reference per row; in the connector: every reply taken as OCS, any OCS
    code carried, the mail attempt's part lost, a non-404 refusal's parts lost; in the sentences: a
    non-OCS reply not said as such, OCS 997 not a sign-in, a mail attempt's 404 not said as nothing
    found, OCS's code not said; and on the page, `reasonNl` ignored.

**2026-10-05: T3's second step and T7 built** (audit item 8), on branch
`claude/ownpace-public-readiness-y7orc6-a-failure-said-in-our-words`, not merged. On managed, the
failures a pass records are said in our words, as a Test is. The threat model says what is true.

- **The rule, read off the text.** `failureInOurWords`, in `apps/api/src/failure-answer.ts`. By
  the time a route answers, the error is gone and the ledger keeps its message. Every refusal of
  ours writes our prose, a status, then `: ` or ` - `, then what the server sent. A status is any
  three digits from 100: the server picks it, and fetch passes a 600 or a 999 through.
  - Our prose and the status stay: the method, the item's path and the code are ours.
  - What the server sent stays only when it is an error document of a kind §3 lists, in the form
    the stored text carries it. A WebDAV `error`, Google's JSON error, a JMAP problem document and
    an OAuth 2.0 token endpoint's error response (RFC 6749 §5.2, one of its six codes; added
    2026-11-15) as they came; Google's GData and Sabre's refusal as `davRefusalBody` left them. A
    token provider writes its own hint before the provider's body, so the body is the last thing in
    the message (`packages/connectors/src/token-refusal.ts`). A stored form
    is matched whole, not by how it starts, and its words carry no markup and no JSON. A GData
    code alone stays only when it is one Google documents. Capped at 300 characters.
  - Anything else reads *"the server answered with something that is not a DAV, JMAP or IMAP
    error."*
  - A socket error, a certificate and the rule's refusal (T1) get the Test button's own
    sentences, without a name or an address. A JSON parser's quote of a body goes.
  - An IMAP `NO` or `BAD` line keeps its words, capped at 300 characters, as the first step
    caps them. The rest is ours and reads as stored.
- **Which failures.** A host a tester typed, as on the Test button. Every target's host was
  typed. A source's was when its config names one (`url`, `baseUrl`, `host`, `mailHost`, or an
  export read from the destination's files). A source refusal from a provider's fixed host keeps
  its words (0080, 0115 T5). A failure whose side is not known may be the target's, so the rule
  answers it. `policy_refused` and `too_large` are ours and read as written.
- **Where.** These routes of the managed API, each for the migration it serves:
  - the failure queue, `GET …/failures`, every item;
  - the group decision, `POST …/failures`. A substring is matched against the text the queue
    shows, not the stored text. A match on the stored text would read what the answer left out
    one guess at a time, as the refusal for a person's grant already says. It is also the count
    the page previews (`matchingFailures`). Without a substring the ledger matches by data type
    and category, as before;
  - the migration page's failure line, `GET …/:mappingId`;
  - the completion report, its JSON;
  - the confirm screen's counts, `GET …/discovery`, a source's answer alone;
  - the runs panel, `GET …/runs`, where a failed data type is logged as the pass threw it. An
    event carries no side, so the rule answers every event, a fixed host's too. The queue and the
    page keep a fixed host's words;
  - the Check page's report, `GET …/verify/report`, and the report `POST …/verify/start` joins:
    an issue that quotes what the target answered (`verification.ts`), a recommendation, and a
    failed scan's `error`. A check reads the target, so the rule answers all three. Added in
    review;
  - an apply receipt, `GET …/deletions/:hash/receipt` and `GET …/moves/:hash/receipt`: a failed
    removal's or move's `error`, which is the target's message (`dav-remove.ts`). A refusal's
    `reason` is a gate's and reads as written. Added in review.

  A person's progress pages and `GET /progress` carry no failure text (`VIEW_ROW_FIELDS`), and
  the operator's support views read only the category. Neither changes.

  **Not yet: a share's refusal on apply** (`POST …/sharing/:grantId/decision`, `apply-all`,
  `apply-folder`). It is answered on its own request as `target_refused`, with what the target's
  OCS endpoint said, and the first 300 characters of the body when OCS sent no message
  (`nextcloud-ocs.ts`). The rule read off that text would also take OCS's own message, the
  sentence a person acts on ("User does not exist"). OCS is no document §3 lists, and in the
  text its message no longer differs from a body. It needs the parts, as the Test has them.
  Found in review; the §17.1 row says so.
- **The ledger is not touched.** Every row keeps every byte. No route serves an item's text to
  the operator: the operator reads it on the database, by the item's `naturalKeyHash`, and a
  data type's failure in the log, under the `lastErrorReference` the pass logged it with. So
  there is no operator route to guard; the guard checks the rows instead.
- **The appliance keeps the full text,** as T3's first step left it. Its only user is its owner,
  who is its operator, and the rule is never on there. Its `/failures` passes the ledger's rows
  through.
- **The web is unchanged.** `lastError` stays a string, and the page renders what it is served.
  The group panel's preview and the server now match the same text. The Check page and the
  receipts keep their shapes too.
- **What goes with the body:** prose of ours written after the status, such as a CalDAV
  writer's note that a collection does not hold tasks, or a check's *"Cutover is blocked"* after
  the target's words. The category beside it gives the remedy in the reader's language; on the
  Check page the status and the recommendation still say it. The operator keeps the text.
- **The first step's last *not yet* is closed.** The JMAP file and contact targets' upload
  refusals, which a pass writes and a Test never reaches, write `HTTP <status> - <body>`, and
  the same rule answers them.
- **T7.** `docs/architecture/solution-architecture.md` is v1.14.
  - "Egress controls" goes from §16 and §17.1. T1 exists and T4 does not, so §16 names T1's rule
    and says nothing filters outbound traffic at the network layer.
  - §17.1 gains three rows, each checked against `main`:
    - *A host a tenant types (SSRF):* built, T1 to T3 and T5 (#1216, #1223, #1224, #1227, #1228,
      #1230, #1234, #1175), with this step. E2E (managed) first passed on `main` with the rule on
      in run 206 (2026-09-28), and run 236 (2026-10-04) passed too. Its smoke reaches the demo
      Nextcloud by its compose name. The ranges are named as `REFUSED_RANGES` lists them, no
      more. Not built: T4, and a share's refusal on apply;
    - *Published ports, the ingress, and two stacks on one daemon:* built, 0132 T1, T1f and
      T3 (a) (#1233, #1236, #1253): every port on loopback unless a front or mesh address is
      added, project-derived names, and T1's Docker ranges. The separation is by names, not a
      boundary (D6). The exposure check and the outside probe (#1271) are built. The exposure
      check has not run on the machine. The outside probe runs on a GitHub-hosted runner and has
      no passing run: its one dispatch, 2026-09-29, failed;
    - *The worker plane:* partly built, 0138 T1, T2 and T3 step 2 (#1302, #1323, #1330, #1358):
      tasks as the application role, cross-organisation jobs as a system role, no run with the
      owner's connection string. Not built: the runners still join the one application network
      beside the socket proxy, which is T4. 0138 T3 step 3 is parked.
  - The isolation row's *"Egress controls: not built"* now points at the worker plane's row.
  - `SECURITY.md`'s *"open owner decision"* now says what row 11 decided: deferred on
    2026-08-05, until a customer's security review asks or the first release that is not a
    release candidate.
- **Proved.**
  - `apps/api/src/routes/migrations/a-failure-said-in-our-words.unit.test.ts`, 17 cases: the
    real routes over a real in-process ledger. On `main`'s routes, 11 failed and 6 passed; the 6
    are the controls (our refusal and an IMAP `NO` as stored, a fixed host's words on the queue
    and on the page, the appliance twice, and the rows still holding every byte). After: 17 of
    17.
  - `apps/api/src/failure-answer.unit.test.ts`, 31 cases, one for each throw site's shape. It
    could not load before the module existed. After: 31 of 31.
  - On a throwaway local Postgres: the 17 API integration files that drive these routes, 137
    tests, all passed. Among them the group decision's literal `%`, the other tenant's rows and
    the cursors.
  - **Mutations:** 24, all killed. One survived the first run, a group decision that ignored its
    category with a substring; the guard gained a case and kills it.
    - in the routes: the queue, the report, the page, the counts and the runs answering the stored
      text, the group decision matching the stored text;
    - in which failures: every source typed, none typed, our refusals answered, an item's or a
      status's side ignored, a count not read as the source's, an export never typed, an unread
      source taken as fixed;
    - in the text: any body kept, the stored forms or the raw documents not read, words not
      capped, only the first status tried, a socket error, a certificate, the rule's refusal or a
      parser's quote said as stored.
  - **Review round, the same day.** Guards first: 17 new cases. 13 in
    `failure-answer.unit.test.ts`: a status of 600 and of 999; nine bodies that only start like a
    stored form (a GData code, a Sabre class or a JMAP type, then a page or words; a word that is
    no GData code); an IMAP line alone and after our prose, capped. 4 in the route guard: the
    Check page's issue and recommendation, a failed scan, a failed removal's and move's receipt,
    and a refusal of ours on a receipt as the control. Before the fix, 14 failed and 3 passed: the
    control, and two cases that hold the whole match against a looser one. After: 44 of 44 and 21
    of 21. The API's unit suite passed (147 files, 1,972 tests), and `tsc --noEmit` is clean.
  - **Mutations in review:** 14, all killed. The status back to 1xx to 5xx; the markup check off;
    a GData code alone of any word; a Sabre class or a GData code with any tail; a JMAP type by
    how it starts; an IMAP line uncapped; the Check page's recommendations, issues or failed scan
    kept; a failed receipt kept, and a refusal on a receipt said by the rule; the Check page's
    route and the receipt route answering the stored text.

**2026-09-27: T1 (a), third slice, and T2 built (0131 §6, group M2, steps 1 and 2)** on branch
`claude/mailbox-sync-errors-c2xsw2-the-rule-switched-on`, not merged. The rule is on in the managed
API and the managed tasks, with the operator's allow list. T1 and T2 are built, but for the
refusal's Dutch on the screens, which T3's web half brings. The next E2E (managed) run is the proof
on a stack.

- **The API** switches the rule on at start-up, in the block where the other start-up checks run,
  before it listens (`refuseInternalAddressesFromEnv`, in `apps/api/src/index.ts`), and logs the
  names the list admits.
- **The tasks.** Each of the fourteen task modules first imports
  `apps/worker/src/jobs/refuse-internal-addresses.ts`, which switches the rule on as the module
  loads, once per process. A task module that does not import it fails the guard. The repository
  gives the tasks no start-up hook. Trigger.dev can load an `init.ts` from the tasks' directory,
  but its own build decides that, and nothing here could prove the file was loaded.
- **The list, `OWNPACE_REACHABLE_HOSTS` (T2),** is read by `reachableHostsFrom` in
  `reachable-host.ts`: exact names, separated by commas, compared in lower case. An entry that is a
  wildcard, a range, an address, a port, a URL, a user part or a path stops the process at
  start-up, naming the entry, rather than admit more than the list says. It reaches the API through
  `managed.yml` and the tasks through `set-task-env.sh`. When `.env` leaves it empty,
  `set-task-env.sh` deletes it from the plane, so the tasks do not go on admitting names the file
  no longer lists.
- **The demo's names.** The gate's stack runs the bring-up's `demo` phase. That phase now adds
  `nextcloud` and `stalwart` to `.env` before the API starts and before the task variables are
  uploaded, and keeps anything else listed (`admit_demo_hosts`). Live never runs that phase, so its
  list stays empty. The `app` phase prints what the list holds.
- **The smoke** asks the API for `http://nextcloud/remote.php/dav` by its compose name, at
  `test-connection` and in the mapping it creates. Its host-side `curl` calls keep `NEXTCLOUD_BIND`.
  `seed-managed.ts` and `setup-managed-demo.sh` say that their compose names need the list.
- **The doors' answer.** With #1227 merged, a door the rule refuses answers `insideOurNetwork`,
  without the host.
- **The appliance** never switches the rule on. Its server never loads the task modules, and nothing
  in `apps/selfhost` calls the switch or is handed the list.
- **The bring-up guide.** `docs/managed-bring-up.md`'s failure table gains the rows T1 (b)'s entry
  left for this change: the network check's refusal, a list the API cannot read, and a demo target
  refused because the list does not name it. The `env`, `demo`, `app` and `tasks` phases say what
  the list is and who writes it.
- **Proved.**
  - `scripts/a-rule-nothing-switched-on.unit.test.ts`, 39 cases:
    - the API's start-up switches the rule on before it listens;
    - every task module imports the switch, with a floor of fourteen;
    - loaded as a run loads it, the switch turns the rule on. It admits a listed compose name, and
      refuses an unlisted one and `127.0.0.1`. A list it cannot read fails the module, naming the
      entry;
    - nothing the appliance runs switches it on, and nothing hands it the list;
    - the list reaches `managed.yml`, the example, and `set-task-env.sh`, which uploads it and
      deletes it when it is empty;
    - `admit_demo_hosts`, lifted from the bring-up and run in bash against the real
      `env-upsert.sh`, adds only what is missing, keeps the rest, and writes nothing when both names
      are there. The `app` phase says what the list holds;
    - and the smoke asks for the compose name.
  - `a-host-we-are-asked-to-reach.unit.test.ts` gains twelve cases for the list:
    - how it is read;
    - nine entries it refuses, each by name;
    - a listed name passing, where an unlisted one, and a longer name that contains it, are refused;
    - at start-up, the rule is switched on with the list, is on with nothing admitted when the list
      is unset, and is not switched on when the list cannot be read.
  - **Mutations:** 23, all killed:
    - in the API: the switch removed, and the operator's list ignored;
    - in the tasks: two task modules without the switch, the switch never switching on, and the
      switch reading no list;
    - in the list: a wildcard admitted, an address admitted, any entry passing, a list split on
      commas only, a list not lower-cased, and the rule switched on without the list. The last
      survived the shared guard alone on the first run, since its start-up case read what the list
      reported and not what it admitted; the case now asks both, and kills it on its own;
    - in the deploy files: `managed.yml` not handing the API the list, `set-task-env.sh` not
      uploading it or leaving an emptied one on the plane, and the example losing it;
    - in the bring-up: the demo phase not admitting the names, admitting them by dropping what
      else is listed or by adding one that is already there, and the `app` phase not saying what
      the list holds;
    - the smoke asking for the host-side address again;
    - and the appliance switching the rule on, or being handed the list.
- **Not yet:**
  - the proof on a stack, which is the next E2E (managed) run: the gate's bring-up admits the two
    names, and the smoke's Test and migration reach the demo Nextcloud through the rule;
  - the screens' Dutch for `insideOurNetwork`, in T3's web half, since merged as #1234.

**2026-09-27, T3's screens built** (0131 §6, group M2, step 3) on branch
`claude/mailbox-sync-errors-c2xsw2-the-answer-in-the-readers-language`, merged as #1234. The answer
(#1227) put its English in the result's `reason` and each refused face's `detail`. The screens
render `reason` for a code they do not know, so a Dutch tester read it in English.

- **The parts, kept.** The managed API keeps the parts beside its sentence, as `said`, with the
  reference its full text is logged under (`WhatHappenedAnswer` in `remote-refusal.ts`). They ride
  on the Test result and on each refused face, in the record the connection doors store. They hold
  nothing the sentence does not: a status, a protocol, and an error document's words.
- **The screens say them** in both languages, ending with the reference (`saidText` in
  `apps/web/src/i18n/probe-text.ts`). That covers the Test panels of the Connections page and of
  the wizard, and the refused faces on the connection card and in the panels.
  - The server's words stay verbatim inside our sentence.
  - The parts win over the outcome code, which for a server that answered is still the probe's
    own.
  - Parts without a reference, such as a record stored before, render the text as served.
- **The limit on tests** (#1228's 429 `too_many_tests`) reads in the reader's language: at the
  Connections page's Test, add and rotate, and in the wizard.
- **`docs/i18n-prose-boundary.md`** says where the screen words the `reason` itself, and
  `openapi.yaml` documents `said`.
- **Not changed:**
  - the permission report, a Markdown document the server writes in English;
  - the appliance, whose server has no Test door that answers from the parts.
- **Proved.**
  - `apps/web/src/i18n/an-answer-a-dutch-tester-read-in-english.unit.test.ts`, 16 cases:
    - every kind in English and in Dutch, with the reference;
    - a server's words verbatim;
    - the parts over the outcome code;
    - without a reference, the text as served;
    - a refused face in both languages;
    - the 429 recognised, and nothing else as it.
  - `scripts/a-sentence-the-screen-and-the-api-word-apart.unit.test.ts`, 16 cases. For each kind,
    through the real `probeAnswers`, the screen's English is the API's `reason`, and the screen's
    face line is the API's `detail`.
  - The page tests, in the page's language:
    - `Connections.unit.test.tsx` gains two cases in Dutch: a Test answered from the parts, with a
      refused face, and the 429;
    - `CreateMapping.unit.test.tsx` gains two in the wizard: the parts, and the 429.
  - The answer's own tests now hold that the parts stay with the reference:
    `probe-answer.unit.test.ts`, and the doors' guard (`a-probe-that-does-not-read-aloud`), which
    reads them off the stored faces.
  - **Mutations:** 21, all killed:
    - in the API: the parts dropped again from the result or from the face, or kept without the
      reference;
    - in `saidText`: parts without a reference said, the reference dropped, a mail server called
      the server, a server's words not stopped, or dropped, and the status dropped;
    - the parts never read by `probeText`, or by a refused face; a face's sentence keeping its
      capital;
    - the Connections card or the wizard passing no parts;
    - the limit said in the server's sentence at the card's Test, not known to the page's
      refusals or to the wizard, and any 429, or any `too_many_tests`, read as the limit;
    - the Dutch for an address inside our network left in English, and the screen's English
      drifting from the API's.
- **T6 (a), M2's last step, rides with this.** Every pull request of T1, T2 and T3 carries the
  guard §3 names for it, and its entry here the mutations run and killed: T1 (a) #1216, #1223 and
  #1230, T1 (b) #1224, T2 #1230, T3 #1227, #1228 and this one.
- **Not yet:** the failures route, T3's second step.

**2026-09-27, T3's limit on tests built** (0131 §6, group M2, step 3) on branch
`claude/mailbox-sync-errors-c2xsw2-a-limit-on-tests`, merged as #1228. The answer merged as #1227.

- **One refusing limit, per member, shared by the five doors of §1:** sixty tests an hour
  (`apps/api/src/probe-limit.ts`, on `createKnockLimiter`). The sixty-first is refused with 429,
  `too_many_tests` and a `Retry-After`. A door counts a request only when it is about to connect,
  so one refused for its shape, or for an archive on this machine, costs nothing. The counters
  live in the API process, as the problem report's do.
- **Proved.** `apps/api/src/routes/a-limit-on-tests.unit.test.ts` drives the real doors with the
  probe stubbed: sixty pass and the next is refused before it connects; the five doors share the
  count; another member of the same organisation still tests; malformed requests cost nothing;
  and an hour later the member tests again. `openapi.yaml` documents the 429 on the five doors.

**2026-09-27, T3's answer built** (0131 §6, group M2, step 3), merged as #1227. The per-member
limit on tests is the next pull request, and the failures route is T3's second step.

- **The parts.** A refusal carries its parts beside its message (`RemoteRefusal`,
  `packages/shared/src/remote-refusal.ts`): the status, and the provider's words only when the
  body is an error document of a kind §3 lists, as the document itself (its root element or its
  JSON shape) and not inside some other page, capped at 300 characters. The eight DAV refusals
  the sources throw, the IMAP source's `NO` or `BAD` (with its response code), and the JMAP
  session loader carry them. The messages are unchanged, except that the session loader's now
  reads a JMAP problem document for its type and detail instead of pasting the first 300
  characters of it, the way `davRefusalBody` unwraps a DAV one.
- **Only for a host the tester typed.** The probe adds `said` (`whatHappened`) to a failure from a
  target, or from a mail source whose row names its host (every `imap` row, and an `o365` row on
  IMAP, since the door takes the field), and the qualification to a face refused at a typed
  address. A provider's fixed hosts carry none, and their words render as before (0080, 0115 T5):
  Graph, Google, Dropbox, Box. Apple's published roots are nobody's typed address and carry none
  either.
- **The answer** (`apps/api/src/probe-answer.ts`), at the five doors of §1: the Test door, the
  three `/api/connections` doors (the headline, and every face before the row stores it) and the
  permission report's faces. A server that answered: its status, and its words or *"with
  something that is not a DAV, JMAP or IMAP error"*. Nothing answered: the new outcome code
  `unreachable`, and no address. The rule's refusal (T1, read by its code): the new outcome code
  `insideOurNetwork`, and no host, since after a redirect the host it names is the remote's. A
  certificate and anything else: a sentence of ours. Each sentence ends with a reference; the full text goes to
  the log under it, and the operator's log page records `probe.refused`, once per request.
- **Proved.** `apps/api/src/routes/a-probe-that-does-not-read-aloud.unit.test.ts` drives the real
  doors, probe and qualifier against servers on this machine: an HTML 500, a JSON 200 of another
  shape and a text 403 reach no answer at any door, a GData 403, a Google JSON 400 and a Sabre
  500 keep their code and message, a closed port answers `unreachable` without its address, and
  an IMAP `NO` is its words. The log has every byte under the reference, which is also the proof
  that each case reached its server. `scripts/a-refusal-that-pastes-its-envelope.unit.test.ts`
  now also holds that every DAV refusal a source throws carries its parts, and that the session
  loader pastes no body. With the rule switched on, what `tenantFetch` and `reachableHost` throw
  reads as `insideOurNetwork` (`remote-refusal.unit.test.ts`). Through the doors, now that every
  client goes through the rule: an address inside our network is refused at every door before
  anything connects, as `insideOurNetwork`, and a host the rule admitted that redirects inward is
  answered the same way, without the address it redirected to.
- **Not yet:** the screens' Dutch for these sentences and for `unreachable` (the web half, after
  the other session's pull requests on the same files); and the JMAP file and contact targets'
  upload refusals, which a pass writes and a Test never reaches.

**2026-09-27: T1 (b) built (0131 §6, group M2, step 4), beside T1 (a).** Before the API comes up,
the bring-up checks that every Docker network on the machine lies inside the rule's ranges, and
refuses to go on when one does not.

- **Every network, not this project's.** `check_docker_networks` in `bootstrap-managed.sh`
  lists every network the daemon has (`docker network ls -q`, with no filter) and inspects them
  all: this stack's, the other stack's on the same daemon (D6), and Docker's own.
- **The rule's own list decides.** `scripts/networks-inside-the-rule.ts`, run by the repo's
  tsx, reads each subnet and gateway:
  - `networkInsideRefusedRanges`, new in `reachable-host.ts`, answers whether a whole network
    lies inside one refused range: its prefix no shorter than the range's, and its address in it;
  - `isRefusedAddress` answers for a gateway.
- **The refusal** names the network, its compose project, and the subnet or gateway outside. It
  says why that matters, and names the fix: the daemon's `default-address-pools` inside
  `10.0.0.0/8`, `172.16.0.0/12` or `192.168.0.0/16`, or the network removed. The bring-up exits 1.
  A failed `docker network inspect`, or an answer that is not its JSON, stops the bring-up too,
  saying so rather than calling it a network outside.
- **Where it runs:** at the start of `phase_app`, before the API and the tasks, which connect to
  hosts a tester types. `phase_data` has created this stack's network by then.
- **Which case the reference machine is in** is what the check's first run on it says, as §3
  has it. Nothing here read that machine's daemon.
- **Not yet:** the failure table in `docs/managed-bring-up.md` gets its row with the switch-on.
  The other session's pull requests that change that document (#1214, #1217, #1219) come first,
  by 0131 §6's out-of-turn rule.
- **Proved.**
  - `scripts/bootstrap-managed.unit.test.ts`, ten cases. The function is lifted from the script
    and run in bash against a `docker` that answers from a fixture, with the real check behind
    it. The fixture is shaped as `docker network inspect` prints it; it was written, not
    recorded, since this environment has no Docker daemon. The fake honours a project filter, so
    a check that asked only for its own project's networks would miss the other stack's.
  - Two stacks inside pass, and the count is said. The other stack's network outside is refused
    and named, and so are this stack's IPv6 network outside, a gateway outside, and a network
    wider than the range it starts in. A failed inspect, an unreadable answer and an empty list
    each stop the bring-up.
  - `a-host-we-are-asked-to-reach.unit.test.ts` gains eighteen cases for
    `networkInsideRefusedRanges`.
  - **Mutations:** 12, all killed: only this project's networks asked for; the check never
    called; a network outside let through; a failed inspect ignored; an empty list passed; an
    unreadable answer read as a network outside; gateways, or subnets, not checked; the check
    exiting 0 on a network outside; a wider network passing; no prefix read as a network; and a
    prefix past the address's length passing.

**2026-09-27: T1 (a), second slice built (0131 §6, group M2, step 1).** Every client that reaches
a host a tenant typed now goes through the rule. The rule is still off in every process, so
nothing behaves differently until the third slice switches it on.

- **HTTP, through `tenantFetch`:**
  - the CalDAV, CardDAV and WebDAV sources, and the three DAV writers;
  - the JMAP clients: the session and the mail target through `http-rate-limit.ts`, and the file
    and contact targets;
  - the Test button's JMAP session and scheduling question, and the qualification's JMAP session;
  - the API's two clients for an organisation's Nextcloud. The permissions report's also carries
    Graph, whose public address passes the rule.
- **IMAP, through `reachableHost`.** `ImapFlowSource` and `ImapFlowDavMailTarget` resolve and
  check the typed host before anything is opened, and on the source before a token is fetched.
  They then hand imapflow the checked address as `host`, with the typed name as `servername`.
- **What stays on Node's own `fetch`,** each use named with its host in the guard:
  - our own services: the identity provider, the status page and Zammad;
  - the providers' fixed hosts: Graph, Google, Dropbox, Box and their token endpoints, Moneybird,
    VIES and three DNS-over-HTTPS resolvers.

  The provider clients' base URLs are constants. The doors store no base URL for a provider
  connection: `sourceConfig` has no such field, and zod drops a key it does not know.
- **Not changed:** `apps/selfhost`, the appliance's own server, where the rule is never on.
- **The appliance bundle** now carries the rule, and undici's `Agent` and connector through the
  connectors, and not undici's `lib/global.js`: checked on the bundle built with the packaging
  script's own esbuild flags. A small entry bundled with the same flags ran the rule against a
  local server. An admitted name was reached and `127.0.0.1` refused, and the process's global
  dispatcher was the same object before and after. That global is Node's own: an ES module
  `import` of `node:http` installs it, in any process.
- **Proved.**
  - `scripts/a-client-that-reaches-a-tenant-host.unit.test.ts` reads the server code, parsed. It
    holds three lines: every use of Node's own `fetch` is listed with its host and its count;
    every client of a tenant's host calls `tenantFetch`; and every IMAP client is built on what
    `reachableHost` answered, with its `servername`.
  - `packages/orchestration/src/a-host-we-are-asked-to-reach.unit.test.ts` is §3's probe test.
    With the rule on, a CalDAV, CardDAV, WebDAV and JMAP target admitted by name is reached, and
    its redirect to `127.0.0.1` is not followed. An IMAP host typed as `127.0.0.1` is refused
    before a socket opens. The same probes with the rule off follow the redirect and connect,
    which is the control.
  - The IMAP source's and target's own tests pin the address, the `servername` and the refusal.
  - **Mutations:** 19, all killed: each of the fourteen clients put back on Node's own
    `fetch`; each IMAP client sent to the typed host, or without its `servername`; and the IMAP
    source fetching its token before the check.

**2026-09-27: T1 (a), first slice built (0131 §6, group M2, step 1).** The rule, in
`packages/shared/src/reachable-host.ts`, and nothing calls it yet, so nothing behaves differently.
T1 (a) comes in three pull requests: this one; the clients that reach a tenant's host going
through it; and the managed API and tasks switching it on, with the doors' answer.

- **The ranges.** Node's `BlockList` holds §3's list: loopback, `0.0.0.0/8` and `::`,
  private, link-local, CGNAT, unique-local, multicast and reserved. An IPv4-mapped IPv6 address is
  judged as the IPv4 inside it, which `BlockList` does itself. A single-label name and a host
  field that is not a host are refused before any lookup.
- **After resolution, on the address used.** `reachableAddress` checks every address a name
  resolves to, not only the first. `checkedConnector` opens each socket to the checked address
  and passes the typed `name:port` on as `host`, from which undici takes the TLS server name, so
  the certificate is verified for the name that was typed. A redirect, a CalDAV server's absolute
  href on another host, and a second socket in a keep-alive pool all go through it.
- **Redirects, where the build differs from §3.** §3 had redirects become `redirect: 'manual'`,
  with each `Location` checked before it is followed. The check sits in the connector instead.
  Every hop opens its connection through it, so a redirect meets the same check as the first
  request, on the address actually used, and no client changes how it follows one. `fetch`'s own
  limit stays the bound on hops: it follows 20 and then fails.
- **`undici`, the build's first decision.** 7.29.1, the 7 line that Node 24 bundles and that
  also runs on the task runtime's Node 21 (0146 §1); 7.30.0 was inside the workspace's
  three-day release-age window. Its `Agent` and `buildConnector` are imported by path, not
  through its index: importing the index installs undici's own Agent as the process's global
  dispatcher, which Node's built-in `fetch` reads, so every other request in the process would
  change client. The two modules carry no such side effect; the appliance bundle was checked and
  holds no part of undici's global dispatcher.
- **Not a global dispatcher.** The same processes call their own services by compose name
  (Trigger.dev at `trigger-api:3000`, the identity provider, the status page, the tasks' OTEL
  endpoint), and those must keep working. So the rule rides only the requests to a host a tenant
  gave us: `tenantFetch` is the global `fetch` until a process calls `refuseInternalAddresses`,
  and with it on, a refusal comes back as `HostInsideOurNetwork`, not as `fetch failed`.
  `reachableHost` is the same for a client that opens its own socket: the checked address, with
  the typed name as `servername`. imapflow takes both (`host` and `servername`, imapflow
  2.0.5's `dist/esm/imap-flow.js`:186 and :1893-1897), so IMAP needs no host rule of T4's to
  stand in.
- **Its own path, not the package's index.** The browser bundle loads `@openmig/shared` from its
  index, and this module builds a `BlockList` and loads undici as it is imported. Exported from
  the index, it was type-checked by the web app's own build, which failed, and
  `scripts/ui-build-output.unit.test.ts` caught it. So Node code imports it as
  `@openmig/shared/reachable-host`, and the guard pins that the index does not carry it.
- **The refusal** names the host as typed and never the address, in English, with the code
  `host_inside_our_network`. The Dutch sentence on the screens waits for R's pull requests that
  change `strings.ts` and `Connections.tsx` (0131 §6's out-of-turn rule).
- **Proved.** `a-host-we-are-asked-to-reach.unit.test.ts` (73 cases): one address inside each
  range, and the first address past each prefix, so a range removed or widened turns it red; the
  shapes; every answer checked; the connector's address and TLS name; and through a real server
  on 127.0.0.1, a redirect and a hop to another name meeting the same check as the first request,
  a streamed body carried, and the global `fetch` unchanged with the rule off; and the module
  kept out of the package's index.
  **Mutations:** 22, all killed: ranges dropped, widened and narrowed, and the prefix
  ignored; the shapes; an address literal unchecked; only the first answer checked; the allowed
  list admitting too much; the socket sent to the typed host, or the typed name lost for TLS; the
  rule not carried by `tenantFetch`, or its refusal left as `fetch failed`; IMAP unchecked or
  without its `servername`; the sentence not naming the host; and the module put back in the
  index.

**2026-09-24, T5 built** on branch `claude/ownpace-public-readiness-y7orc6-no-archive-disk-path-on-managed`,
not merged. On the managed API an export archive whose `where` is absent or `disk` is refused
before anything opens the path, with the code `archive_on_server` and one English sentence: *"A
managed migration cannot read a file on the server: a path here names a place on this service's
own machine, not on yours. On the managed service, the export goes in a folder of the Nextcloud or
WebDAV files the migration writes to."* The rule is one function, `archiveOnServerRefusal`
(`apps/api/src/routes/archive-on-the-server.ts`), and five doors call it: `POST /api/connections`,
`POST /api/migrations/test-connection` and `POST /api/migrations` (a new connection, and a reused
one's path override) answer 400; `POST /api/connections/:id/test` and
`PUT /api/connections/:id/credentials` answer 409 for a stored row, since the request is fine and
the row is what managed cannot serve. `parseArchiveSource` is unchanged and `where: 'target'`
passes. Until 0148 T9 the doors drop a posted `where`, so every archive posted to the managed API
is refused. The guard, `a-path-on-the-server-a-managed-pass-cannot-read.unit.test.ts`, failed 10 of
its 12 route cases on the unchanged code; the 2 that passed are its controls (a non-archive probe,
which proves the spies are live, and a stored `where: 'target'` row). Spies on the probe, the
qualifier and the reader behind both show none is called. Four mutations each turned it red. Where
the build differs from §3:

- **The rotation door is a door too.** `PUT …/credentials` probes the stored config before it
  replaces a secret, so it opened the path like Test did. §3 named "both doors and the probe".
- **400 for a posted path, 409 for a stored one.** A refused Test sets the stored row's `status` to
  `error` without opening anything, because the Connections page re-reads the row after every Test
  and a row stored `connected` before this task would stay green beside the refusal. A refused
  rotation writes nothing. The create door's refusal also carries `message`, since its 400 is
  documented as the `Error` shape.
- **`probeArchive` and `qualifyArchive` are not changed.** They serve both editions; the managed API
  never reaches them with a server path because every caller refuses first, and the guard's spies
  prove it.
- **A reused connection is judged on this mapping's override alone,** which keeps `path` only, so a
  reused archive is refused until T9 has the override keep `where`.
- **The gate:** the `path: "/tmp"` step expects HTTP 400 `archive_on_server`, the sentence's
  *"cannot read a file on the server"*, and no new row. The fixture Takeout, the measured step and
  the no-secret check are gone. The refusal and the row count are two checks, each with its own
  reason in the verdict's list. The lost proof is recorded by a new `not_proven` helper and printed
  beside the verdict, on a pass as on a fail (*not proven on this stack: … the archive reader and
  qualifier in the deployed image — returns with 0148 T9*), without failing the run. That goes
  against the script's own rule that a gate which cannot prove something is red; §3 asks for it.
  Guarded in `scripts/a-verdict-that-does-not-say-what-failed.unit.test.ts` (3 of its 11 cases
  failed on the first build of this branch).
- **An existing test changed on purpose:** `an-archive-has-no-username-to-give.unit.test.ts`. Its add
  door now expects 400 `archive_on_server` (was 201) and still no `username` demand; its rotation
  fixture row is `where: 'target'`, so it still reaches the shape check it pins. No other test posts
  an archive through `apps/api`: the three archive e2e gates are the appliance's.
- **`apps/api/docs/openapi.yaml`** documents the refusal on all five doors.
- **0116's T10 row and status paragraph** carry a dated note that the managed measure is gone until
  0148 T9.

Not built here: the wizard's choice and the doors' `where` (0148 T9); any web text for the code
(the sentence renders as served, `docs/i18n-prose-boundary.md`); T9 should add a Dutch
explanation keyed on `archive_on_server` beside it, or record that it leaves it out. **Still open:
archive rows and mappings stored on managed before this task keep their disk path.** The API
refuses to test or rotate them, but `POST /api/migrations/:id/start` and `…/discover` still
enqueue a pass or a preflight for such a mapping, and an active one runs on the tick without
either. The worker then opens the path on its own run container's disk, which is ours too, and a
failed open reports back through the preflight or the failure record. Refusing at `/start` alone
would not close it, because of the tick, and the builder is shared with the appliance. The
follow-up: a one-off query for archive connections whose `where` is not `target` on both managed
stacks (the gate's own `gate: not a takeout` and `gate: takeout fixture` rows on the OTA stack
among them), deleting or pausing what it finds, and a refusal of `disk` in the managed worker's
archive builder.

**2026-09-24, night: the refusal has somewhere to point (0148 D11).** The owner answered 0148's open
question 6: *"the wizard should be able to read a Takeout export from a folder in the tester's
Nextcloud or other target files-kind supporting target."* 0148 T9 adds that choice to the wizard and
teaches both doors `where`, stacked on T5. So T5's sentence names the folder in the destination's
files, and the gate's archive steps move to the demo Nextcloud with T9 instead of staying without a
proof.

**2026-09-24, night: T5 moves before the first invitation (0148 D10).** The owner kept the managed
archive card, labelled: *"Hide the archive card on manage: I don't want them hidden. I want labelled
as 'expirimental'."* So a tester can reach the archive form on managed, type a path on the server,
and press Test, which opens that path inside the API process. T5 refuses it on every managed door,
and it is in the alpha minimum now. It is built in the readiness session's group R2 (0131 §6),
beside the label. Open question 3 is answered a second time.

**2026-09-24: opened from the owner's answers.** The readiness review of 2026-09-23 found that the
managed edition connects to any host a signed-in person types, from inside the network that holds
the rest of the stack, and shows the person what the remote answered. The owner's answer to that
blocker was *"Explain risk and Advice"* (§2). §4 is the explanation. The advice is short: T1 and
T3 before the first invitation, because they close most of the risk and neither changes the
stack's networks or the host's firewall. The rest can follow after the alpha opens. Nothing is
built. #1137, merged 2026-09-24, fixed nothing this plan carries: `SECURITY.md`'s stale sentence
about an *"open owner decision"* and the architecture doc's "egress controls" in §16 and §17.1 are
still on `main` (T7), and none of the code §1 cites changed in a way that alters what §1 says.

**2026-09-24, later: the owner chose ownpace-live beside ownpace-managed (0132 D-new), and #1137 merged.**
Testers use a second stack, `ownpace-live`, on the same machine and the same Docker daemon as the
OTA stack (D6). A container in one stack can usually reach the other stack's host-published ports
through the host, so T1's deny-list now takes in the Docker networks and their gateways, checked
at bring-up against what the daemon hands out, and leans on 0132 T3's 127.0.0.1 binds (T1f) in
both stacks for whatever it misses. §1 gains *Two stacks on one machine*, §2 gains D6, and T2,
T4, T7 and §4 are re-worded for two stacks.

**2026-09-24, cross-plan sync: open question 3 is answered.** The owner chose to hide cards that
cannot work on managed: *"cards that cant work: hide on manged"* (0148 D3, where "manged" is read
as "managed"). 0148 T3 is the task that hides the export archive card there; nothing is built
yet. T5, the refusal on the managed API, keeps its place: hiding the card does not stop a request
that names a disk path.

Names used from here on: **live** is the `ownpace-live` stack; **the OTA stack** is
`ownpace-managed`, the nightly gate's target and the demo. D2 and D3 below were asked before D6:
"the tester stack" is live, and D3's answers describe the one stack the machine had then, now the
OTA stack.

The review's findings this plan carries are `sec-ssrf-no-egress-control` (blocker, confirmed),
`sec-archive-disk-path-on-managed` (medium, confirmed) and `sec-threat-model-missing` (medium,
confirmed only in part: the claim that the threat-model decision is open is stale, see §1).

| Task | Status | Notes |
|---|---|---|
| T1 Refuse internal addresses after DNS, on every connection and every redirect | ✅ **done**, merged 2026-09-27: (a)'s three slices (the rule, #1216; every client of a tenant's host going through it, #1223; the rule switched on in the managed API and tasks, #1230) and (b) (the bring-up's network check, #1224); the refusal's Dutch came with T3's screens, merged as #1234; advised before the first invitation (D1) — *was:* 🔨 **Built 2026-09-27**, the third slice not merged | §3. Managed only, on in both stacks. Loopback, private, link-local, CGNAT, unique-local, compose names, and the Docker networks and their gateways (D6): the bring-up refuses to go on if a network on the machine lies outside the ranges. 0132 T3's 127.0.0.1 binds are the other half. One new dependency (`undici`) for the `fetch` half. |
| T2 An operator allowlist for the demo targets | ✅ **done** in #1230, merged 2026-09-27 (`55ee81c8`), with T1 (a)'s third slice; read empty on live, in its `.env` and API container, 2026-10-29 (Status, 2026-10-31); `deploy-live.sh` refuses live's `.env` when the list names a host, at every deploy after the one to a tag carrying that refusal (#1752, merged 2026-10-31, `fca784f7`; Status, 2026-10-31; *was:* built on branch `claude/ownpace-public-readiness-y7orc6-deploy-live-alpha-refusals`, not merged) — *was:* 🔨 **Built 2026-09-27** with T1 (a)'s third slice, not merged; 📋 **Proposed**, with T1 | §3. Empty on live. The OTA stack, the gate's, names its demo hosts. |
| T3 A probe answer that says what happened, not what the remote said | ✅ **done**: the answer merged as #1227, the limit as #1228, the screens' half as #1234; the second step (the failures a pass records in our words on the failures queue and the routes beside it, the Check page's report and the apply receipts among them) in #1499, merged 2026-10-05 (`59f04be1`); a share's refusal on apply, in our words in English and Dutch, in #1606, merged 2026-10-16 (`1fc3c0bd`); the Sharing page says a folder press's refused rows, under the folder and in each row, in #1645, merged 2026-10-21 (`f04ec785`) — *was:* the share's refusal on apply not yet (Status, 2026-10-05); the second step 🔨 built 2026-10-05, not merged; the failures route to come; 📋 **Proposed**, advised before the first invitation (D1) | §3. On the managed API: a status and a category, not the remote's body; the full text in a log line with a reference. A per-member limit on tests. The failures route is a second step. |
| T4 The API and the task runners off the control plane's network | ⛔ **Moot 2026-11-23**: both parts merged (#1784, #1902), and the control plane itself was removed for alpha.18 by 0167 T9, merged as #2083 on 2026-11-23 at about 16:25 UTC (`a10b2c24`) — *was:* 📋 **Proposed**, after the first invitation; its first bullet, the socket proxy on a network only the supervisor shares, with its guard, ✅ **merged** as #1784 on 2026-11-02 (`2cae9602`), after E2E (managed) run 41408096908 was green on its head (Status, 2026-11-02, records); the registry on a network nothing else shares, with its guard rules, ✅ **merged** as #1902 on 2026-11-14 (`5bb9efcf`), on the owner's word, after E2E (managed) run 43636503225 was green on its head (Status, 2026-11-14, records) — *was:* the registry 🔨 built 2026-11-14 on branch `claude/ownpace-public-readiness-y7orc6-registry-network`, not merged (2026-11-14); its first bullet 🔨 built 2026-11-02 on branch `claude/ownpace-public-readiness-y7orc6-socket-proxy-network`, not merged (2026-11-02) | §3. The docker-socket proxy and the Trigger.dev control plane on a network the tenant-facing processes cannot reach, in both stacks. The host rule covers both stacks' `egress` bridges. |
| T5 No archive "disk" path on the managed edition | ✅ **done** in #1175, merged 2026-09-25; before the first invitation — *was:* 📋 Decided 2026-09-24 (0148 D10) | §3. Five doors refuse it before anything opens the path (add, test-connection, create including a reuse, the stored-row Test, rotation), with a sentence that names the folder in the destination's files (0148 D11). The gate's archive fixture step breaks with it and returns with 0148 T9, which is stacked on this task. The owner first chose to hide the managed archive card (0148 D3), then to label it (0148 D10). |
| T6 Guard tests for each | ✅ **(a) with each task** (0131 §6, M2 step 5): every pull request of T1, T2 and T3 carries its guard, and the Status block its mutation count; T1 (a)'s third slice with T2 merged as #1230, T3's screens merged as #1234; T3's second step with its guard and 38 mutations merged as #1499 (2026-10-05); T3's share refusal with `a-share-refused-in-our-words` and 15 mutations merged as #1606 (2026-10-16); the folder press's refused rows with 13 cases and 20 mutations merged as #1645 (2026-10-21); T4's first bullet with `a-network-the-tenant-cannot-see` (37 tests; 12 mutations of the file on disk, and `main`'s file, each failed it) merged as #1784 on 2026-11-02 (`2cae9602`); T4's registry adds 31 tests to it (20 mutations and 6 tenant-facing services, each failing it; 8 mutations of the file on disk, and `main`'s file, each failed it), merged as #1902 on 2026-11-14 (`5bb9efcf`) — *was:* T4's registry on branch `claude/ownpace-public-readiness-y7orc6-registry-network`, not merged (2026-11-14); T4's first bullet on branch `claude/ownpace-public-readiness-y7orc6-socket-proxy-network`, not merged (2026-11-02); T3's second step and share refusal not merged; #1230 not merged; 📋 **Proposed**, with each task | §3. Each code task names the test that fails without it. |
| T7 The threat model says what is true | ✅ **done** in #1499, merged 2026-10-05 (`59f04be1`), with T3's second step: `solution-architecture.md` v1.14 and `SECURITY.md` (Status block) — *was:* 🔨 **Built 2026-10-05** on T3's second step's branch, not merged; 📋 **Proposed** | §3. §17.1 gets rows for SSRF, exposure (two stacks on one daemon included) and the worker plane. "Egress controls" goes until it exists. |

## 1. What there is today

Each fact below was checked at the current checkout on 2026-09-24, and the files #1137 changed
that this section cites were read again on `main` after it merged. Nothing was exercised against
either stack on the reference machine.

### Where a tenant types a host

- **The create door.** `CreateMappingSchema` in `apps/api/src/routes/migrations/index.ts` takes
  `sourceConfig.host`, `targetConfig.host`, `targetConfig.url` and `targetConfig.mailHost` as
  `z.string().optional()`. There is no format check on any of them. The superRefine only asks
  whether they are present.
- **The strings become addresses unchanged.** `targetConnectionConfig` builds a JMAP base URL as
  `` `${scheme}://${cfg.host}:${cfg.port}` ``. So `host` is a free string placed inside a URL, and
  it can carry more than a name. `davUrl` in `packages/orchestration/src/dav-endpoint.ts` returns
  a stored `url` as it is, and otherwise builds one from host and port. `useSsl: false` makes it
  plain `http`.
- **The connection door** (`apps/api/src/routes/connections.ts`) takes the same fields through
  the same zod object (`configShapeFor`). The credential descriptors in
  `packages/shared/src/credential-fields.ts` offer `host` for the IMAP source and for every
  target but Nextcloud, `url` for the DAV targets and Nextcloud, and `mailHost` for the Soverin
  target.

### Where the API connects to it, and who can ask

The API process connects to that host itself, through five routes:

- `POST /api/connections`: the typed host, probed before it is stored.
- `POST /api/connections/:id/test`: the stored host, probed again on every press.
- `PUT /api/connections/:id/credentials`: the stored host, probed before the new secret
  replaces the old one.
- `POST /api/migrations/test-connection`: a typed host, probed and nothing stored.
- `GET /api/permissions/report` (`apps/api/src/routes/permissions.ts`): the organisation's
  stored DAV target, measured again through `qualifyAccount` or `measureTargetScheduling`.

After each of the three `/api/connections` routes, `qualifyAndRemember` runs `qualifyAccount`
(`packages/orchestration/src/account-qualification.ts`). It measures the account's other
protocol faces, so one typed host can be contacted on more than one protocol.

Every one of these routes is behind `authenticate` and nothing else. `authenticate`
(`apps/api/src/middleware/auth.ts`) requires an active `tenant_member` row outside dev mode. So
any member of any organisation can call these doors, whatever their role (0137). No limit counts
these calls. The one refusing limiter, `knock-limit.ts`, guards the access-request and
problem-report routes only.

The task runners connect to the same stored hosts when a pass runs. That is the worker plane,
and it is on the same network (below).

### What nothing refuses

A search of `packages/` and `apps/` for destination filtering (`ssrf`, `169.254`, `isPrivate`,
`rfc1918`, `link-local`, `100.64`, `fc00`, `fe80`, `BlockList`, `denylist`) finds none. Its only
hits are two test fixtures that use a mesh-range address as sample data. The only
loopback checks are `google-consent.ts`, which is about Google redirect URIs, and
`apps/api/src/config-guards.ts`, which is about the operator's own `API_URL` and `WEB_URL`.
Nothing refuses a loopback, private, link-local, CGNAT or unique-local address, or a compose
service name.

**Redirects are followed silently.** The DAV clients call Node's `fetch` with no `redirect`
option. `caldav-source.ts` says so in its own comment: *"fetch ALWAYS follows redirects
transparently"*. So even a check on the typed host would not see where a redirect sends the
request.

**A JMAP server names further URLs, and the clients do not follow them to another host.** The
session document (`jmap-session.ts`, `JmapSessionLike`) carries `apiUrl`, `uploadUrl` and
`downloadUrl`. The JMAP clients ignore the first two and build their own from the typed base
URL, and `blobDownloadUrl` keeps the download template's path but re-bases it on the typed
origin. That was done because Stalwart advertises hosts that do not route, and it also keeps the
JMAP clients on the host that was typed. What still takes them elsewhere is a redirect, since
they use `fetch` too. So a check has to sit where the connection is made, not only at the form.

### What the answer shows the person

- `providerRefused` in `packages/orchestration/src/probe-connection.ts` returns `reason: text`,
  which is `err.message`, for any error it does not recognise. The route returns that reason in
  its JSON (`res.status(201).json({ id, ...probe, … })` on add, `res.json({ ...result, … })` on
  test). The docblock of the add route says why: *"The provider's own words come back so the
  person can act on them."*
- The DAV connectors put the response body into that message: `` `PROPFIND failed with status
  ${response.status}: ${davRefusalBody(response.body)}` `` in `caldav-source.ts`,
  `carddav-source.ts` and `webdav-source.ts`, and the same pattern in the three DAV writers in
  `packages/engines`. `davRefusalBody` (`packages/shared/src/dav-refusal.ts`) strips a Google or
  Sabre error envelope. For any other body it ends `return body;`, unchanged and uncapped. The
  body is read in full (`await response.text()`).
- The JMAP session loader puts the first 300 characters of a non-OK body into its message, and
  for a request that never reached a server it adds the underlying error text.
- The IMAP source rethrows the socket's error unchanged. Node's connection errors name the
  address and port they tried.
- The qualification that follows a connection probe puts the same message into each face it
  could not measure (`askListable`: *"Unmeasured — the probe was refused: …"*), and the route
  returns the qualification beside the probe (`qualificationField`).
- A probe that runs past 20 seconds answers *"The test did not answer within 20 seconds"*
  (`PROBE_DEADLINE_MS`), and the work goes on in the background.
- A pass run by the task runners records the same kind of message as a failure's `lastError`,
  and `GET /api/migrations/:mappingId/failures` returns it to the organisation. That route is
  slower to use than a Test button, but it is a second way back.

So the answer tells the person whether something answered at that name and port. If it did, the
answer gives its status and, for a non-success, its body. If nothing answered, the answer says
whether the connection was refused or timed out. The probe is not blind.

### What shares the network

`deploy/compose/managed.yml` has one application network, `ownpace-network`. Every service
below is on it, except where its row says otherwise. Each stack started from the file gets its
own copy (next part). The other networks are all `internal: true`: `status-probe`, which carries
the identity provider's name for the status page; `trigger-event-store`, ClickHouse's, since
2026-11-01; and `trigger-docker-socket`, the socket proxy's, since 2026-11-02 (T4's first bullet,
#1784, merged 2026-11-02, `2cae9602`). The registry's, `trigger-task-images`, since 2026-11-14 (T4,
#1902, merged 2026-11-14, `5bb9efcf`), is a plain bridge, with the registry alone on it.

| On `ownpace-network` | What it is |
|---|---|
| `postgres`, `pgbouncer` | The application database and its pooler |
| `trigger-db`, `trigger-redis`, `clickhouse`, `minio` | Trigger.dev's database, queue, event store and object store (`clickhouse` since 2026-11-01 on `trigger-event-store`, an `internal` network only `trigger-api` shares, instead: 0119 §3 item 9, #1774, merged 2026-11-01, `1be730ec`; the socket proxy could join a container to it until T4's first bullet, #1784, merged 2026-11-02, `2cae9602`) |
| `trigger-api`, `trigger-supervisor`, `trigger-registry`, `trigger-tls` | Trigger.dev's control plane (`trigger-api` also on `trigger-event-store` since 2026-11-01; `trigger-supervisor` also on `trigger-docker-socket` since 2026-11-02, #1784; `trigger-registry` on `trigger-task-images` alone instead since 2026-11-14, #1902) |
| `trigger-docker-proxy` | `tecnativa/docker-socket-proxy` with `CONTAINERS: 1`, `IMAGES: 1`, `NETWORKS: 1`, `VOLUMES: 1`, `POST: 1`, in front of the host's Docker socket (since 2026-10-30 `localhost/docker-socket-proxy`, upstream's v0.5.0 built here on a current HAProxy, and v0.6.0 since 2026-11-20, with the same environment; workplan 0119). Since 2026-11-02 (#1784, `2cae9602`) not on `ownpace-network`: on `trigger-docker-socket`, `internal`, with `trigger-supervisor` alone (T4's first bullet) |
| `zitadel` | The identity provider |
| `api`, `web`, `gatus`, `mailpit`, `nextcloud` | The product, the status page, the mail catcher and the demo DAV server |

- **The socket proxy accepts writes.** The comment above it says the whitelist is *"exactly what
  running task containers needs (create/manage containers, pull images, attach networks)"*. With
  `POST: 1`, the proxy lets through requests that change state in the sections it enables. The
  socket is mounted `:ro`, and that does not stop requests over it. The proxy's variables are
  what limit them. Creating a container through the Docker API is, in effect, control of the
  host. Since T4's first bullet landed (#1784, merged 2026-11-02, `2cae9602`), only the
  supervisor can send it one.
- **Run containers join the same network.** `trigger-supervisor` sets
  `DOCKER_RUNNER_NETWORKS: ownpace-managed_ownpace-network`. Its comment says why: *"so tasks
  reach postgres, stalwart and nextcloud by the same names the worker container uses"*. The
  network is written out with the project name in it (next part).
- **The demo targets live there too.** `setup-managed-demo.sh` joins a Stalwart to the network,
  and `apps/api/src/scripts/seed-managed.ts` points the demo tenants at `stalwart` and
  `http://nextcloud/remote.php/dav/` by compose name. That is the OTA stack. Live is brought up
  without the demo (0132 T1b).
- **The gate asks the probe for an address off the network.** `smoke-managed.sh`'s Nextcloud
  step builds `http://${nc_host:-localhost}:${nc_port:-8083}/remote.php/dav`, with `nc_host`
  read from `NEXTCLOUD_BIND` in `.env`, posts it to `test-connection` and expects `ok: true`.
  `managed.env.example` gives a placeholder in the mesh range as its example for
  `NEXTCLOUD_BIND`. With the value unset, `localhost` inside the API container is the API
  container itself, where no Nextcloud listens. So when the step passes, the API container
  has reached whatever address `NEXTCLOUD_BIND` names, and with a mesh address that is through
  the host. This plan did not read the reference machine's `.env` or a run log, so it states
  the path, not the result. The gate runs on the OTA stack only.

### Two stacks on one machine

D6 puts live beside the OTA stack, on one Docker daemon. What that means for a host a tester
types:

- **Compose names do not cross.** No network or volume in `managed.yml` carries a `name:` of its
  own, so Compose prefixes each with the project. `postgres` asked for from live's API is live's
  database.
- **One literal does.** `DOCKER_RUNNER_NETWORKS: ownpace-managed_ownpace-network` names the OTA
  stack's network in full. A second stack started from this file would put its task runs on the
  OTA stack's network, where `postgres` is the OTA stack's database. 0132 T1 derives it from the
  project name, and nothing of live starts before that.
- **The gateway does.** A container reaches the ports its host publishes through its network's
  gateway address (0132 §1), which is the host. `managed.yml` publishes seven ports on all
  interfaces (the database, the API, the web app, the status page, the identity provider, and
  two for Trigger.dev); the registry, Mailpit and Nextcloud default to 127.0.0.1. So a request
  from live's API or task runs to a gateway address meets the OTA stack's published ports, its
  Postgres included, and live's own, and the OTA stack's containers reach live's the same way.
  A port published on all interfaces also answers on every other address the host holds. A port
  bound to 127.0.0.1 is reached from neither stack, because inside a container that address is
  the container itself. 0132 T3 binds every port that need not be reachable that way, in both
  stacks (0132 T1f).
- **Where the networks' addresses come from.** `managed.yml` sets no subnet, so the daemon hands
  each network one from its address pools. Docker's built-in pools lie inside `172.16.0.0/12` and
  `192.168.0.0/16`. A daemon's pools can be configured to lie elsewhere, and this plan could not
  see the reference machine's daemon configuration.
- **The socket proxy is not limited to its project.** Each stack's supervisor can start a
  container on any network on the machine, the other stack's included (0132 §1). The separation
  is by names, not a boundary, which D6 accepts for the alpha.

### The archive path on managed

`parseArchiveSource` (`packages/shared/src/config.ts`) leaves `where` out when the input has
none. The archive branch of `sourceConnectionConfig`, which both `POST /api/migrations` and
`POST /api/connections` use, passes only `provider` and `path`, and the schema has no `where`
field. So every managed archive is `disk`. `probeArchive` returns early only for
`where === 'target'`, and otherwise calls `reader.open({ provider, path })` in the API process.
`qualifyArchive` does the same. `localStore()` (`packages/connectors/src/archive-store.ts`) stats
and reads any path it is handed, with no root. The reader answers differently for "nothing is
at", "is a tar archive" and "is a file, not a folder or a .zip download", and walks a folder
(`folderTree`). `parseArchiveWhere`'s own sentence says `disk` *"is the appliance only"*. The
typed path reaches the API container's own filesystem.

### What the architecture doc claims

`docs/architecture/solution-architecture.md` lists "egress controls" in §16 (*"per-tenant
workspace/namespace, secret scope, concurrency/rate budget; egress controls"*) and as a
mitigation in §17.1's row *"Multi-tenant isolation breach"*. Nothing in the code or the compose
files implements them. §17.1 has six rows, and none covers tenant-supplied destinations, a
published port, the shared network with the socket proxy, or the worker plane's database role.

`SECURITY.md` still says that whether a full threat model is written *"is an open owner
decision (workplan 0026 T3 row 11)"*. That sentence is stale. Row 11 reads *"DECIDED 2026-08-05:
DEFER with a trigger (owner)"*, and the trigger is *"a customer's security review asks, or the
first non-rc release"*. The alpha is neither, so this plan does not reopen row 11. It only makes
§17.1 true (T7).

## 2. The owner's decisions (2026-09-24)

Each decision gives the question in plain words, then the answer as given, typos included. Where
an answer needed a reading, the reading is stated.

**D1 — an explanation, then advice.** *The managed edition connects to any host a tester types,
from inside the stack's own network, and shows the tester what came back (the review's blocker
B7, SSRF). What should happen?* — *"Explain risk and Advice"*

§4 explains the risk, and its last part is the advice. The advice becomes a decision when the
owner accepts it, or writes a different one beside it, in this block (open question 1).

Four other answers from the same day bear on this plan:

**D2 — the tester stack.** *A stack for testers, separate from CI and the nightly gate, would be
reachable by people from outside (B1). Is that the plan?* — *"Yes, but its a controlled rest. I
Let people in and support them. Max 10/20 people"* ("rest" is read as "test"). 0131 carries it.
Here it sets who can reach the doors of §1: people the owner let in, and whoever gets into one of
their accounts (§4). D6 makes that stack live.

**D3 — the ports and the passwords.** *Are ports 5432, 3001, 3090, 3443 and 3126 reachable from
outside, were the database passwords changed, and does the live identity provider hold other
organisations (Q1)?* — *"No, these ports are not reachable outside of private network/NetBird.
Usernamea changed. No other organisations are hosted."* And on the blocker that Postgres is
published with the `app_user` password this repository contains (B6): *"Ill change user and
pass. But not reached from internet."* Both concern reaching the machine from outside. This plan
is about the machine reaching inward on a tester's behalf, which a closed port does not prevent.
Those answers describe the OTA stack, the one the machine had then (D6). 0132 carries the ports,
in both stacks (T3), and the passwords (T2 on the OTA stack; live's are set before its first
bring-up, T1b).

**D4 — nobody joins the mesh.** *If the current stack is reused, should the demo secrets that
left the machine be rotated (B11)?* — *"Who would need/het credentials? I aupporrthe test. No
one will be added to NetBird network. Devs need to setup own private test/dev environments.
GitHub PRs and git is the bridge."* So no tester is on the mesh. The only way from a tester to
the mesh is through the service itself, which is what §4 is about.

**D5 — label, for unproven sources.** *Source cards that were never run against a real account:
prove them, hide them, or label them experimental (Q9)?* — *"Label"*. That answer is about
sources nobody has proven, and 0131 T2 carries it. T5 asks the same question of a card that
cannot work on managed at all (open question 3).

**D6 — a second stack for testers, beside the OTA stack (0132 D-new).** Later the same day the
owner asked: *"check, can't i just (as a start) host a 'ownpace-live' as production, next to the
current 'ownpace-managed' on OTA-domain? What would i need to do to keep alle seperate from each
other?"* The proposal back was to make that 0132's decision, with testers on `ownpace-live`. The
owner's answer: *"Yes! [The machine] has a lot free memory and disk, it will fit."* So testers use
live, on the production names, and the OTA stack stays the nightly gate's target and the demo.
0132 records that the separation is by names on one Docker daemon, not a boundary, and accepts
it for a hand-picked alpha. For this plan, "keep all separate" has one gap a typed host can use:
a container in one stack can usually reach the other stack's host-published ports through the
host (§1, *Two stacks on one machine*). T1's deny-list takes in the Docker networks and their
gateways for that reason, and 0132 T3 binds what need not be reachable to 127.0.0.1 in both
stacks.

## 3. What each task does

### T1 — refuse internal addresses after DNS, on every connection and every redirect

**One module, one rule.** A module in `@openmig/shared` (the working name is
`reachable-host.ts`) answers one question: may this deployment connect to this address? It
refuses:

- loopback: `127.0.0.0/8`, `::1/128`;
- "this network": `0.0.0.0/8`, which on Linux reaches the local host;
- private: `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`;
- the Docker bridge networks and their gateways (D6): the subnet of every network the machine's
  daemon has made, both stacks' and the default bridge's. A network's gateway is the host, and a
  container in one stack can usually reach the other stack's host-published ports through it
  (§1). The module holds no range of its own for them. On a daemon with Docker's built-in pools
  these subnets lie inside the private ranges above, which is one more reason those ranges may
  never be narrowed. A daemon's pools can be set elsewhere, and the API cannot see the daemon, so
  the bring-up, which runs on the host, reads the subnet of every network on the machine
  (`docker network inspect`), not only its own project's, and refuses to go on, naming the
  network, when one lies outside T1's ranges. Which case the reference machine is in is what that
  check's first run says. Neither covers an address the host holds outside these ranges;
  0132 T3's 127.0.0.1 binds (T1f), in both stacks, close that path whatever this list misses;
- link-local: `169.254.0.0/16`, `fe80::/10`. On a cloud virtual machine this range holds the
  metadata service. The rule does not depend on where a deployment runs;
- shared address space (CGNAT): `100.64.0.0/10`, the range mesh VPNs such as NetBird use;
- unique-local: `fc00::/7`;
- multicast and reserved: `224.0.0.0/4`, `240.0.0.0/4`, `ff00::/8`;
- an IPv4-mapped IPv6 address (`::ffff:0:0/96`), judged as the IPv4 address inside it;
- a host that is not a DNS name or an address literal (a path, a user part, a port inside the
  host field): refused at the door, before any lookup;
- a single-label name (`postgres`, `trigger-docker-proxy`): refused by name, because compose
  names resolve through Docker's own DNS to private addresses anyway, and the refusal is clearer
  that way. A compose name reaches only its own stack's services (§1); the way between the
  stacks is the gateway, which the Docker entry above covers.

Node's `net.BlockList` holds the ranges, so the rule itself needs no dependency. The fetch half
of the next paragraph does: Node's `fetch` accepts a `dispatcher`, but the `Agent` that builds
one comes from the `undici` package, which no workspace depends on today. Adding it, at the
version the Node runtime bundles, is the build's first decision.

**After resolution, and on the address actually used.** A check on the typed name alone is
defeated by a name that resolves to an internal address, or by one that answers differently the
second time (DNS rebinding). So the check runs on every address the lookup returned, and the
connection is made to the address that was checked, with no second lookup. TLS still verifies the
certificate against the typed name.

- For `fetch` (DAV, JMAP, the qualification and scheduling probes), a dispatcher whose connect
  step checks the address it is about to use. Redirects become `redirect: 'manual'`. Each
  `Location` is checked the same way before it is followed, with a small bound on hops. The JMAP
  clients already stay on the typed origin (§1), and their calls go through the same dispatcher
  anyway, so a later change there cannot open a path.
- For IMAP (`imapflow`, in `imapflow-source.ts` and `imapflow-dav-target.ts`), the host is
  resolved and checked first, and the client connects to the checked address with the typed name
  for TLS. The build's first step is to confirm which option the library offers for this. If it
  offers none, IMAP relies on T4's host rule until one is found, and this block says so.
- SMTP is out of scope. The only SMTP client (`smtp-transport.ts`, `nodemailer`) sends the
  operator's notifications to a host in the operator's settings, not one a tester types.

**Managed only.** The appliance is untouched. A Nextcloud on the owner's own LAN is the
appliance's ordinary case, and its only user is its owner. The rule is switched on by the managed
API and by the managed task environment, and it is off unless they switch it on. The two
together cover the probe doors and the passes. Both stacks run the managed edition from the same
`managed.yml`, so both switch it on: live because testers type hosts there, and the OTA stack
because its containers can reach live's published ports through the gateway in the same way,
whoever types a host there. The OTA stack admits its demo names through T2.

**The refusal** is a sentence of ours, in both languages: *this address is inside the service's
own network, so we do not connect to it*. It names the host as typed and never the address it
resolved to.

**Guard:** `a-host-we-are-asked-to-reach.unit.test.ts` in shared. It asserts a refusal for one
address in each range above, for an IPv4-mapped IPv6 address, for a single-label name, and for a
name whose stubbed lookup returns a private address. It asserts that a public address passes. It
fails if any range is removed. In orchestration, the same test drives `probeTargetConnection`
against a stub server that answers a redirect to a loopback address. It fails if the redirect is
followed. In the API, with the rule on, it drives each of the five routes of §1 with a
private-address host, typed or stored on the row the route reads. It fails if any route
connects. The bring-up's network check gets a case in `scripts/bootstrap-managed.unit.test.ts`,
fed recorded `docker network inspect` output for two projects: subnets inside T1's ranges pass,
and a subnet outside them fails and names its network, also when that network is the other
project's. It fails if the check reads only its own project's networks.

### T2 — an operator allowlist for the demo targets

`OWNPACE_REACHABLE_HOSTS` in `.env` is a list of exact host names, with no wildcards and no
ranges, that T1 admits although they resolve inward. It is empty by default, and the bring-up's
summary prints what it holds.

- **On live it stays empty.** An entry admits that name for every tenant on the deployment. It
  is not a per-tenant exception. Live never has the demo (0132 T1b), so there is nothing to name.
  Each stack reads its own `.env`, so the OTA stack's entries never reach live.
- **On the OTA stack, the gate's,** it names `nextcloud` and `stalwart`. The smoke's
  `test-connection` step changes to ask for `http://nextcloud/remote.php/dav` by its compose
  name, which the default `NEXTCLOUD_TRUSTED_DOMAINS` (`localhost nextcloud`) already lists,
  rather than for the address in `NEXTCLOUD_BIND`. The smoke's host-side `curl` calls keep
  `NEXTCLOUD_BIND`.
- `seed-managed.ts` and `setup-managed-demo.sh` say, where they write a compose name, that the
  name needs the allowlist.

**Guard:** in the same shared test. A name on the list passes, and the same name off the list is
refused. An entry with a wildcard or a range is refused at start-up. It fails if the list is read
as a pattern.

### T3 — a probe answer that says what happened, not what the remote said

On the managed API, when the host is one the tester typed, the probe's `reason` and the
qualification's per-face detail carry:

- the outcome category, as `ProbeOutcome` already has it (`credentialsRefused`, `timedOut` and
  the rest), plus `unreachable` for a connection that was refused or never answered;
- the HTTP status, when there was one;
- the provider's own words **only when they parse as a provider's error document**: a DAV
  `d:error`, Google's GData envelope or JSON error document, a JMAP problem document, an OAuth 2.0
  token endpoint's error response (RFC 6749 §5.2; added 2026-11-15) or an IMAP `NO`/`BAD` response
  line, capped at a few hundred characters. Anything else, such as an HTML
  page, a JSON document of some other shape or plain text, is replaced by *"the server answered
  with something that is not a DAV, JMAP or IMAP error"*.

A socket error is reported by its category, without the address it tried.

**Where the cut is made.** `davRefusalBody` is shared by both editions and by the DAV writers,
whose messages the operator reads in the ledger. Its fallback is pinned on purpose:
`dav-refusal.unit.test.ts` asserts *"passes through untouched — a plain-text refusal is not ours
to reshape"*, with a JSON body among its cases. So the helper keeps its behaviour. The DAV sites
throw a refusal that carries the status and the stripped body as fields beside the message, and
the managed API chooses what to answer from those fields. The appliance, whose only user is its
owner, keeps the full text.

**The operator keeps the full text.** Today a probe's refusal is answered and not logged at all.
T3 adds one log line with the full text and a 0129 T1 event (a new name on its closed list), and
the answer carries that event's reference. That keeps hard rule 9: the failure still surfaces,
with its category, its status and a reference the operator can find. Only the remote's bytes
stop reaching the tester.

The known providers keep what 0080 and 0115 T5 built. Google's `accessNotConfigured` still reads
as Google wrote it, because it is a GData document. Google's JSON error document (the
`{"error":{"code":…,"message":…,"status":…}}` shape of the contacts refusal that
`a-refusal-that-pastes-its-envelope` records) is on the list for the same reason. The rule
removes only bodies that are not an error document from a mail or DAV server or from Google.

**What T3 does not cover yet.** The failure records a pass writes (`lastError`, §1) carry the
same messages. They reach the organisation more slowly than a Test button, and the operator
needs them as they are. T3's second step applies the same rule to what the failures route
returns, and leaves the ledger row untouched.

**A limit on tests.** The five routes of §1 share one refusing limit per member, using
`createKnockLimiter` (`apps/api/src/knock-limit.ts`). A person pressing Test by hand never meets
it. A script trying names and ports does.

**Guards:** `a-probe-that-does-not-read-aloud.unit.test.ts` in the API, with the managed answer.
A stub server that answers 500 with an HTML body, and another that answers 200 with non-DAV
JSON, must produce a reason and a qualification detail without any of their bytes. A GData 403,
a Google JSON 400 and a Sabre 500 keep their code and message. It fails if the answer carries the
remote's body. `scripts/a-refusal-that-pastes-its-envelope.unit.test.ts` already refuses a DAV
site that interpolates `response.body` raw; it is widened to the JMAP session loader's
`body.slice(0, 300)`. In the API, a test posts to `test-connection` past the limit and expects a
refusal. It fails without the limiter.

### T4 — the API and the task runners off the control plane's network

After the first invitation. `managed.yml` gets three networks in place of one. Both stacks read
the file, so both get them, each under its own project's names (0132 T1):

| Network | Members | Why |
|---|---|---|
| `control` (`internal: true`, see "Published ports" below) | `trigger-api`, `trigger-supervisor`, `trigger-docker-proxy`, `trigger-db`, `trigger-redis`, `clickhouse`, `minio`, `trigger-registry`, `trigger-tls` | Trigger.dev's own plane. Nothing tenant-facing joins it. |
| `app` | `api`, `pgbouncer`, `postgres`, `zitadel`, `gatus`, `mailpit`, `web`, and the runners | What the product needs to serve a request and run a pass. |
| `egress` | `api`, the runners | The way out to the internet. |

- **The socket proxy is on `control` only.** Only the supervisor reaches it. *Built ahead of the
  rest on 2026-11-02 and merged as #1784 the same day (`2cae9602`; Status, 2026-11-02), and
  stricter than this table:* the proxy is on `trigger-docker-socket`, an
  `internal` network of its own that only `trigger-supervisor` shares, so the rest of the control
  plane does not reach it either. When `control` is built, the proxy keeps that network rather
  than join `control`.
- **The registry is on a network nothing else shares.** *Built ahead of the rest on 2026-11-14
  and merged as #1902 the same day (`5bb9efcf`; Status, 2026-11-14), and stricter than this
  table:* `trigger-registry` is on `trigger-task-images` alone, a plain
  bridge so that its port stays published on 127.0.0.1, which is how the CLI pushes and the
  host's daemon pulls. Nobody addresses it by name, so it needs `control` no more than the
  small network for published ports below. When `control` is built, the registry keeps its
  own network rather than join `control`.
- **ClickHouse stays off any network the socket proxy or the supervisor shares** (2026-11-01,
  0119 §3 item 9). Since #1774 it is on `trigger-event-store`, `internal`, with `trigger-api`
  alone, because the 26.2 it runs has an unauthenticated code execution with no fix
  (CVE-2026-116366). So it is not a member of `control` as the table above lists it: it keeps
  `trigger-event-store`, or the build reconciles the two networks with
  `scripts/a-store-every-container-could-reach.unit.test.ts`, which fails any member of
  ClickHouse's network but `trigger-api`.
- **`trigger-api` and `trigger-supervisor` also join `app`** under the names the API and the
  runners use today. Those two are the ports the product needs from the control plane (to
  trigger tasks and to run them). Whether the runners also need `minio` for large payloads is the
  build's first check: the object store's URL is whatever `trigger-api` hands out.
- **`DOCKER_RUNNER_NETWORKS`** names this stack's `app` and `egress`, derived from the project
  name as 0132 T1 derives today's one network, and never `control`.
- **Published ports.** `trigger-api` (3090), `trigger-tls` (3443) and `trigger-registry` publish
  ports on the host. The registry's matters most: the host's Docker daemon pulls run images from
  it (`DOCKER_REGISTRY_URL: localhost:${REGISTRY_PORT:-5000}`). As far as this plan knows,
  Docker does not publish a port for a container whose only network is `internal`. So these
  three also join a small non-internal network that nothing tenant-facing joins, or `control` is
  left non-internal and the guard checks membership alone. The build confirms the behaviour on
  the Docker release in use before it picks.
- **Host routing.** A container on a Docker bridge can reach the host's other interfaces, the
  mesh among them, unless the host refuses it. The runbook gets a `DOCKER-USER` rule that drops
  traffic from each stack's `egress` bridge to `100.64.0.0/10`, the private ranges and the Docker
  networks of T1. That is the network-layer twin of T1, so a client T1 missed still cannot reach
  the mesh or the other stack's containers. `DOCKER-USER` sees forwarded traffic only. A
  connection to an address the host holds, the gateway among them, that Docker does not rewrite
  to a container is delivered to the host and not forwarded, so the rule needs a counterpart on
  the host's input path for the same bridges. The build confirms on the machine which path each
  case takes, and that nothing on `egress` needs the host itself. 0132 T3's 127.0.0.1 binds stay
  the first answer for published ports.

This does not make T1 unnecessary. The API still shares `app` with `postgres` and `pgbouncer`,
and only T1 stops a request to those by name. T4 takes the worst targets out of reach: the socket
proxy and the unauthenticated or shipped-password services of the control plane. Nor does it
make the two stacks a boundary: each stack's socket proxy can still start a container on the
other's networks (§1), which is the limit D6 accepts.

**Guard:** `a-network-the-tenant-cannot-see.unit.test.ts` in `scripts/` reads `managed.yml`. It
asserts that `trigger-docker-proxy` is on no network that `api` or the runners
(`DOCKER_RUNNER_NETWORKS`) join, and that neither joins `control`. It fails on today's file. It
is a cross-cutting guard, so `docs/LESSONS.md` is regenerated with it
(`node scripts/lessons.mjs --write`). Its first half is merged, as #1784 on 2026-11-02
(`2cae9602`; Status, 2026-11-02): the proxy's network and its members, and no network shared with `api`, the
other tenant-facing services or the runners. It failed on `main` at `733294a5`. The `control`
half comes with the rest of T4 and extends the same file.

### T5 — no archive "disk" path on the managed edition

On the managed API, both doors refuse an archive source whose `where` is absent or `disk`, with a
sentence that says where a managed archive goes instead. `probeArchive` and `qualifyArchive`, when
called by the managed API, never open a local path. The shared parser stays edition-neutral,
because the appliance's mapping file needs `disk`. The refusal lives in `apps/api`, which serves
only the managed edition.

That leaves the managed archive card with no working shape today. The create door cannot express
`where: 'target'`, and the wizard has no relay (`guides-archive-managed-path-unusable`). So T5
comes with open question 3's answer. The advice is to hide the card on managed until an upload or
relay path exists, or the door learns `where: 'target'`. Label or hide is the owner's call, the
same one Q9 answered with *"Label"* for the unproven source cards (D5). The owner chose hide on
2026-09-24 (0148 D3), and 0148 T3 builds it.

**2026-09-24, later: labelled, not hidden (0148 D10).** The owner: *"Hide the archive card on
manage: I don't want them hidden. I want labelled as 'expirimental'."* The card stays offered on
managed with 0131 T2's tag, so T5 is what stands between a tester and the API opening a typed path.
It comes before the first invitation. The refusal's sentence says that a managed pass cannot read a
file on the server, and that the export can be read from the migration's own file target once the
wizard offers that (0148 open question 6).

**2026-09-24, night: the wizard offers it (0148 D11).** The owner: *"the wizard should be able to
read a Takeout export from a folder in the tester's Nextcloud or other target files-kind supporting
target."* 0148 T9 builds the choice, stacked on this task. So the sentence names it: on managed, the
export goes in a folder of the Nextcloud or WebDAV files the migration writes to.

**Guard:** in the API, a test posts an archive with a path and no `where` to
`POST /api/connections`, `POST /api/migrations` and `test-connection`. It expects a refusal and no
call to the reader. It fails on today's code.

**The gate loses a proof.** `smoke-managed.sh`'s archive section has two steps that both depend
on the disk path. The first posts `path: "/tmp"` and expects the file face to be `unknown`; it
changes to expect the refusal. The second writes a small Takeout fixture inside the API
container (`ARCHIVE_ROOT="/tmp/smoke-takeout"`) and expects a measured count of three items. T5
breaks it, and with it the step the gate uses to show that the archive reader reached the
deployed image. It moves to `where: 'target'` with 0148 T9, which is stacked on this task, so the
gap lasts until T9 merges. Until then the managed gate has no live proof of the archive reader,
and its output says so rather than skipping the step in silence.

### T6 — guard tests for each

Named in T1 to T5. Each is written first and fails on today's code. Each fix goes in its own PR
with its guard. Mutations are run the way 0129 and 0130 ran them, and the count goes in the
status block.

### T7 — the threat model says what is true

In `docs/architecture/solution-architecture.md`:

- §16 and §17.1 lose "egress controls" until T1 and T4 exist. After that they say what those two
  tasks built, and no more.
- §17.1 gets three rows, each with its real mitigation status:
  - **A host a tenant types (SSRF).** Mitigation: T1 and T3 once built. Until then: none; the
    alpha's members are people the owner let in (0131).
  - **Published ports, the ingress, and two stacks on one daemon.** Mitigation: 0132 T3, with
    127.0.0.1 binds in both stacks, and T1's Docker ranges. The row says that the separation
    between the stacks is by names, not a boundary (D6).
  - **The worker plane.** The runners share the application network, and tasks run as the
    database owner. Mitigation: T4 here and 0138.
- `SECURITY.md`'s sentence about an *"open owner decision"* becomes what row 11 decided: deferred,
  with its trigger. This is a mechanical correction of a stale line.

No guard pins prose here. T7 is checked by reading.

### T8 — what the answer of a typed host may take

*Added 2026-12-23.* The managed API reads a typed host's answer up to a size and for a time that
are ours, not the host's.

- A Test reads 16 MB at most, all its answers together, and ends at its deadline: what is still
  open then is closed.
- Every other request the managed API makes at a typed host has 32 MB and two minutes.
- A member has at most four Tests under way, and an organisation at most two measurements.
- The api's container has a memory limit, so that what it holds is never taken from the database.
- The appliance keeps the end and not the size. The worker keeps neither: it copies files of any
  size as they stream by, in a process with a memory limit of its own.

## 4. Explaining the risk

**What it is.** Server-side request forgery: the service is asked to connect somewhere, and it
connects from where it stands, not from where the person stands. Ownpace has to connect to hosts
people type, because that is how a mailbox or a Nextcloud is reached. The problem is that
nothing distinguishes a mail server on the internet from a service inside Ownpace's own network.

**Who could use it.** Any signed-in member of any organisation on the deployment, whatever their
role (§1). 0137 T1 would narrow the probes to owners and admins, which is a smaller set of people,
not a fix. In the alpha these are 10 to 20 people the owner let in and supports (D2), and that
lowers the likelihood a great deal. It does not remove it. An account can be phished, a password
can be reused and leaked elsewhere, and a laptop can be shared. Someone who gets into one
tester's account has the same doors the tester has.

**What they could reach.**

- **Every service on the stack's own network, by its compose name.** For a tester that is
  live's `ownpace-network`; compose names do not cross to the OTA stack (§1). That includes the
  application database and its pooler, Trigger.dev's database, queue, event store and object
  store, the identity provider, the mail catcher where it runs, and the docker-socket proxy (§1).
  Several of these authenticate with values this repository publishes, or not at all. 0132
  replaces those values, and T4 takes the worst of them out of reach. The docker-socket proxy
  stands out. It accepts requests that change state, and control of the Docker API is control of
  the host. Whether a working path to it exists through Ownpace's own requests was not tested,
  and this plan does not claim one. The point is that nothing but the supervisor should be able
  to try, which is what `managed.yml` says since #1784 (T4's first bullet, merged 2026-11-02;
  Status of 2026-11-02).
- **The other stack, through the gateway.** A request to the gateway address of live's network,
  or to any other address the host holds, meets every port the machine publishes on all
  interfaces (§1): the OTA stack's database, API, identity provider and Trigger.dev API among
  them, and live's own. The OTA stack's database keeps the passwords this repository contains
  until 0132 T2 is done there. The same path runs the other way, from the OTA stack's containers
  to live's ports. T1's Docker ranges refuse the gateway by address, and 0132 T3's 127.0.0.1
  binds close the path whatever T1 misses. Whether a given request from live reaches the OTA
  stack's ports today was not tested; the path is stated, not the result.
- **The machine's mesh, likely.** Containers on a Docker bridge reach the host's other
  interfaces unless the host refuses it. NetBird uses the shared address space `100.64.0.0/10`.
  So a request from the API or a runner to a mesh address likely leaves through the host's mesh
  interface. The gate's own smoke, on the OTA stack, suggests this path is used (§1). Whether it
  reaches a given peer depends on the host's routing and the mesh's access rules, which this plan
  could not see. No tester is added to the mesh (D4), so this path is the one way a tester's
  request could get there.
- **The API container's own disk**, through the archive path (T5). Names and kinds of files, and
  a walk of any folder.

**What the echoed errors add.** Without them, a probe would be blind: the tester would learn
"worked" or "failed" and little more. With them, the tester learns whether something answered at
a name and port, whether it refused or stayed silent, its HTTP status, and for a non-success its
body, which for a DAV client is not capped. That turns the Test button into a way to map the
internal network and read the error pages of what is on it. T3 takes that away from the probe
and qualification answers, and it is what makes T1's gaps, if any remain, much harder to use.

**What a closed port does not change.** The owner's answer on the ports is that they cannot be
reached from outside (D3). That protects the machine from the internet. This risk runs the other
way: a tester asks the machine to connect inward on their behalf, from inside. A firewall at the
edge does not see that traffic.

**The advice.**

1. **Before the first invitation: T1 and T3.** Neither changes a stack's networks or the host's
   firewall. T1 is one module with a list of ranges, applied where connections are made, one
   check in the bring-up, and one new dependency for the `fetch` half. T3 changes what the
   managed API answers, adds one log line and adds one limit. Together they close most of the
   risk: the internal names and ranges, the Docker networks' included, are refused, redirects
   included, and what comes back no longer reads aloud. 0132 T3's 127.0.0.1 binds in both stacks
   belong beside them; they are already in 0131 T5's minimum for 0132, and they close the path
   between the stacks whatever T1 misses. 0131 T5's go/no-go row for this plan names T1's part
   (internal hosts refused, the Docker networks among them, redirects checked) and not T3. This
   plan advises T3 as part of the same minimum, and 0131's row should say so if the owner
   accepts.
2. **After the alpha opens: T4 and T7.** (T5 moved before the first invitation on 2026-09-24,
   0148 D10. T4's first bullet, the socket proxy, came ahead of the rest on 2026-11-02 for
   CVE-2026-116366: Status.) T4 is the second lock, for whatever T1 misses. It
   touches the compose file and the host's firewall, and it deserves its own bring-up on the OTA
   stack first, where the gate runs every night. It reaches live by a tag (0132 T1g), not as a
   change under testers. T5 no longer waits: the card is labelled (0148 D10), and 0148 T9 is
   stacked on it (0148 D11). T7 follows the code.
3. **If T1 and T3 cannot be ready in time,** the alternative that 0131 T5 records is the owner's
   written acceptance of this section, and this plan advises that it be dated. It is given knowing
   that every tester is someone the owner let in, and that the alpha's conditions (0139) say a
   tester must not share their account. Until then, 0132 T1b, T2 and T3 matter more: they
   replace the values this repository publishes, which a forged request would otherwise meet, and
   the 127.0.0.1 binds keep it from the other stack's ports.

## Cross-references

- 0129 T1: the recorded event and reference that T3's log line uses.
- 0131 T5: the go/no-go row for this plan. It names T1's part today (§4, advice 1).
- 0132: D-new (D6 here), live beside the OTA stack. T1, which derives the container names and the
  runners' network from the project name. T1b, live's own `.env`, values and ports, without the
  demo. T3 with T1f, 127.0.0.1 binds in both stacks, the other half of T1's Docker ranges. T2 and
  T5, the OTA stack's passwords and demo. Together they decide what a forged request would meet.
- 0137: roles. The probe routes are open to every role today, and 0137 T1 narrows who can
  trigger them.
- 0138: tasks under row security, the other half of the worker plane's row in T7.
- 0139: the alpha conditions, which say a tester keeps their account to themselves.

## Open questions

1. **Accept the advice?** T1 and T3 before the first invitation, and the rest after (§4). Or the
   written acceptance in its place. *Settled by the build, marked 2026-11-08, with no answer
   recorded: T1 and T3 are merged, before any invitation, so no written acceptance stands in
   their place. T4 and T7 stay after (§4).*
2. **The allowlist's name and shape.** `OWNPACE_REACHABLE_HOSTS` with exact names only (T2). Is
   there any real target during the alpha that sits on a private address and must be admitted?
   The answer here assumes none.
3. **The managed archive card.** Hide it on managed until an upload or relay exists, or label it
   (T5). Q9's answer for unproven sources was *"Label"* (D5). An archive that cannot be read on
   managed is a different case from one that is only unproven. 0131 open question 4 asks the same
   question, with an "Appliance only" tag on a disabled card as its proposal; one answer serves both
   plans. *Answered 2026-09-24, by 0148 D3: hide.* The owner: *"cards that cant work: hide on
   manged"*. *Answered again the same day, by 0148 D10: label.* The owner: *"Hide the archive card
   on manage: I don't want them hidden. I want labelled as 'expirimental'."*
4. **The host firewall rule in T4.** Does the owner want the `DOCKER-USER` rule on the reference
   machine itself, given that CI and both stacks run there (0132)? It changes what containers on
   the two `egress` bridges can reach, and CI's own job containers are on neither. The build
   confirms that before it lands.
