# Workplan 0030 — email notifications: ad hoc + daily/weekly attention summaries

> **In one line:** Email-only notifications: the `Notifier` port and nodemailer SMTP transport, EN/NL templates, ad hoc events (decision raised, runs failing, verification, finish, rollback), daily/weekly attention digests via `summariseQueues`, cadence on the Tenants screen.

## Status — 2026-12-30 (update this block at the end of every session)

**2026-12-30: a server that is away is the network's failure, and is told once it has lasted a day
(T2).** The mail about a stopped migration goes out for a cause only a person can end, and the owner
decided on 2026-09-08 that a network that does not reach ends by itself and keeps its pace. The category
is read off the words, and a server that is away seldom gives a network's: undici says `fetch failed`, a
Nextcloud in maintenance answers 503, a proxy 502 or 504, imapflow says *Connection not available*. All
of them read `unknown`. So when the old account's server was worked on for a night, the third pass sent
a mail, the passes slowed down, and the page said that we did not know what went wrong. A mail server
that took no connection did give a network's words, and nobody was told of it, however long it was gone.
- **Told by what threw** (`serverWasAway` in `@openmig/shared`): the codes of a connection that was not
  made, was cut off or ran out of time, a request that got no answer, IMAP's `UNAVAILABLE`, and the
  statuses that say it of the server behind the one that answered. It is asked of a pass and of a folder
  (`categoryOfAnAccountsFailure` in `@openmig/core`), by both runners.
- **Never of one item's own write.** A film that a proxy cuts off after a minute is cut off on every pass
  while its server is there, so it keeps its own words and its five tries.
- **It costs no item a try.** A folder is made ready when something is to be written into it, and that is
  where a new account's server that is away is met. It was counted against each item that was to go in,
  and the pass read as finished. So after five passes everything that had come in waited for somebody to
  decide, also once the server was back. The folder is left out of the pass now, as a folder seen for the
  first time already was. Three in a row end the pass, and a pass in which the server answered for none
  fails as the network's.
- **Told once it has lasted a day,** at the third pass or later, with the mail that exists for a
  migration that keeps failing. No new words and no migration.
- **Tested** on a real PostgreSQL through the worker's own pass and an SMTP server: seven passes of a
  night without a mail or a try, one mail a day later, and nine messages there with the first pass after
  it.

**2026-12-24: the mail about a stopped migration is owed until it went (T2).** The pass wrote on its
run row why it failed, and only then sent the mail. A row that said nothing more counted as told, so
a worker stopped between the two, by a deploy or a restart, lost the mail: every pass after it read
that somebody had been told. The row says now, in the write that closes it, that nobody was
(`run.stats.notTold`), and that goes once the mail server took the mail, or when there was nothing
new to say. A row that keeps it is owed, and the next pass that fails sends it, the queue's own next
try first.

- **Once in the ordinary case,** as before: the note goes with the mail. What can still happen is a
  second copy, when the worker or the database stops between the mail server taking the mail and the
  note going, or when the mail server's answer is lost. That is the better mistake: a second copy
  costs a moment, and a mail nobody got costs the days until somebody opens the app.
- **Rows from before this** have no note and count as told, so nobody is written to again after the
  update.
- **Proved** on a real PostgreSQL and over SMTP
  (`a-pass-that-tells-its-organisation-it-stopped.integration.test.ts`): a pass left standing before
  the mail server had the mail, and one left standing after it; and in
  `a-connection-that-ended-is-told-once` and `a-failed-type-ends-no-pass`, each rule broken once.
- **The other mails a pass or a job sends,** looked at for the same gap. None was changed. To send one
  of those that can be lost at least once takes a mark that nothing has today, which is a column and
  so a migration, and what each says is on a screen or in the log as well. Whether one of them is
  worth it is the owner's.

  | Mail | When it is written off | A worker that stops in between |
  |---|---|---|
  | The first copy is in (`the-first-copy-email.ts`) | Before the send, by design: it is about something that happened | Loses it. So does one that stops after the last data type finished and before it asked: no later pass asks. The migration's page shows the stage of each data type, *Kept in step* |
  | We look less often (`managed-cadence-email.ts`) | Before the send, by the same design | Loses it. The migration's page says it |
  | Keep it, or finish it? (`managed-cadence-email.ts`; since 2026-12-30) | After the send | Loses none. One that stops between the two asks a second time the next morning |
  | A migration stops, or stopped, because nobody confirmed it (`managed-cadence-email.ts`; since 2026-12-30) | After the send; the day itself is on record before it | Loses none. One that stops between the two sends it a second time the next morning |
  | Your credit runs out (`managed-month-invoices.ts`) | Before the send, once per year bought | Loses it. Nothing is charged during the Alpha |
  | Money to give back (`managed-invoice-push.ts`), to the operator | Before the send, with a line in the log | Loses it. The log and the support page say it |
  | The daily and weekly summary (`managed-digest-run.ts`) | After the send | Loses none. A run that is tried again writes a second time to the organisations it had already written to |
  | A decision waits (`managed-drift-detect.ts`, `managed-group-discovery.ts`), to the operator | The decision is stored first | Loses it. *Needs you* and the summary count the decision |
  | A cutover was rolled back (`run-rollback.ts`), when asked for | The rollback comes first | Loses it. The next try is refused, since the rollback is done, and the log says so |

**2026-12-23: managed tells of a migration that stopped until somebody acts (T2), and the digest
names it (T3).** `runs_failing` has one sender, the appliance's pass. On managed a migration whose
passes kept failing told nobody, and the digest read queues only, so it was silent about it too.
While the service's Google app is in Google's test phase a Google connection ends after about seven
days, so this was the ordinary case.

- **The mail** is `migration_needs_you`, sent by the pass that failed, once its run row is closed
  (`apps/worker/src/jobs/the-needs-you-email.ts`), to the organisation's active owners and admins,
  in its language, as the first-copy mail reads them.
- **For a cause only a person can end** (`onlyAPersonEnds` in `packages/shared/src/needs-a-person.ts`,
  what the failing ladder's `SELF_HEALING_CATEGORIES` leaves): at once for a sign-in that has ended
  (`auth_expired`), and at the third pass in a row, the appliance's threshold, for any other. A rate
  limit, a daily allowance, the network and a fault of ours send nothing.
- **Once per streak, read from the run rows.** A failed pass writes what failed on its row
  (`run.stats.failed`: the category and the side of each data type, never the provider's words). A
  data type's streak runs from the last pass in which it got through, so a calendar that has been
  refused for weeks does not silence a sign-in that ends today. Passes are counted, not rows: the
  runner's quick retries of one pass count once. One account that ended is one mail, however many
  data types read it. A mail that could not go marks its row (`notTold`), and the next failing pass
  sends it. No table and no migration.
- **What it says:** the migration and whose, the provider that stopped (never the address), that
  nothing is lost and nothing was changed in either account, that it carries on after the button
  the account's row shows, or after a new grant link where the person connected the account
  themselves, and a link to that page. During the Alpha, for a Google sign-in, one sentence more:
  Google ends a connection after about seven days, and that is normal.
- **The digest names it:** a data type whose last pass failed for such a cause, while its passes
  still run, on both editions (`readFailingUntilSomebodyActs` in `@openmig/ledger`,
  `failingUntilSomebodyActs` in shared). It is one line per migration, and one thing in the count,
  as on *Needs you* (0153's Status).
- **The worker needs `WEB_URL`** for the link, and `managed.yml` hands it over. Without it the mail
  names the page and links none.
- **Known limits.** A worker stopped between closing the row and sending lost that mail, until
  2026-12-24 (above). A migration that was failing before this release is told at its first failing
  pass after it.
- **Proved by** `a-connection-that-ended-is-told-once` (worker, 27), `a-failed-type-ends-no-pass`
  (worker), `notifications` and `a-stopped-migration-the-digest-names` (shared),
  `a-data-type-waiting-for-somebody` (ledger) and `a-stopped-migration-on-the-appliance`.

| Task | Status | Evidence |
|---|---|---|
| T1 The channel: SMTP per edition, EN/NL templates, recipient locale | ✅ **Done 2026-08-03 — T2 and T3 supplied the callers and the schedule the same day** | `packages/shared/src/notifications.ts`: the `Notifier` port (one method, so no policy can accumulate in a transport), the ad hoc `NotificationEvent` union, and EN/NL templates beside each other with **compile-time key parity** (`DigestLines`/`EventLines` interfaces — a line missing from one language is a type error, the 0024 T1 property). The two load-bearing rules are here and exhaustively tested: **an empty digest returns `undefined`** (a weekly "all clear" trains its reader to filter the channel, taking the one that mattered with it — so silence IS the signal), and **a blind spot is never silence** (a mapping whose queue could not be READ sends anyway, with the server's reason verbatim, because "I found nothing" and "I could not look" must not be the same email — rule 9). Prose boundary honoured: a decision's `summary` and a run's `lastError` ride verbatim in both languages. 14 unit tests. **Wiring landed the same day**: `MailTransport` is a function type in shared (so the browser bundle, which imports shared, never meets a mail library) and `packages/connectors/src/smtp-transport.ts` is the ONE nodemailer import in the workspace — chosen over hand-rolling SMTP+STARTTLS+AUTH, MIT, pure JS with no native build step, so ADR-0019's binary-free property holds. `readNotifierConfig(env)` turns the environment into a channel and distinguishes **nothing set** (the normal default, stated plainly) from **half set** (somebody TRIED — it names the missing variables rather than staying quietly off, rule 9); ports default to 587/STARTTLS or 465 when `SMTP_SECURE`. `disabledNotifier` says why ONCE, never throws; `createNotifier` **propagates** send failures rather than swallowing them (a notification that silently failed to send is indistinguishable from one never worth making). The appliance builds one at startup from `.env` (rule 3; rule 5 — the owner's own SMTP, nothing managed), announces ON/OFF with the reason, and exposes it on `SelfhostHandle.notifier` so T2/T3's events have a seam to call. Documented in `selfhost.env.example`. 32 unit tests across rules, config and appliance wiring. **Status corrected 2026-08-04.** This row said *still no caller and no schedule*, which was true when it was written and stopped being true within the day: T2 wired the ad hoc events and T3 the digest, both editions, and every one of the four event kinds now has a live source. Left uncorrected it read as an unfinished channel nobody had connected. |
| T2 Ad hoc events (decision raised, run failing, verify done, finished) | ✅ **Three wired 2026-08-03; the fourth landed with its detector on 2026-08-04** | `runs_failing`: a pass where EVERY domain failed (the same definition the run row uses — a partly failed pass is per-item trouble the queues already report), plus a pass that threw outright. Deduped by `createFailureStreakGate`: silent below the threshold (one bad pass is usually a blip), speaks **exactly at** 3 consecutive failures and never again during that outage — a per-minute cron would otherwise send sixty emails about one unplugged server — and **resets on recovery**, so a later outage is reported again rather than the channel going permanently quiet after its first bad day. `verification_finished`: once per run per mapping, from the scan closure; only `PASS` counts as passed (WARN is not a green light, and the one email somebody reads about it is the worst place to blur that). `migration_finished`: on the real transition only — the repeat path answers `alreadyDone` and returns before reaching it, so finishing twice cannot send twice. All three go through `tell()`, which logs a failed SEND loudly but never rethrows: a migration that finished is still finished if the email about it bounced. **`decision_raised` was deliberately NOT wired** — nothing raised decisions until 0028's detectors existed, and wiring a notification to a seam with no caller is the dead-surface shape 0026 spent a day deleting. **Wired 2026-08-04, when the detectors landed**, at all four call sites and not three: the `new_mailbox` detector and the `shared_address_pattern` question, in each edition — appliance through `tell()`, managed through `renderEvent` in the recipient's locale. It inherits T1's rule that the announcement is the courtesy and the queue is the record: a raise that could not be announced stays raised, and a decision that was already open is **not** re-announced, so a daily pass does not mail about the same address every morning until somebody answers it. 5 gate tests; 1350/1350 unit. |
| T3 The daily/weekly "needs attention" digest | ✅ **Both editions 2026-08-03** — appliance in T3, managed in T4 | The digest is now collected from the SAME ledger calls and the SAME filters the queue screens use (`summariseQueues`, in `@openmig/shared` — it started in `apps/selfhost` and moved when T4 gave managed a digest that had to count identically): confirmed-and-unacknowledged deletions, unacknowledged moves, failures that have exhausted retries (`needsDecision`), pending drift decisions counted **once per tenant** (a new mailbox belongs to no mapping yet, so several mappings must not each claim the same decision), and `readyForCutover`. Never a parallel count — a digest that said four and a queue that showed three would send the owner hunting for an item that does not exist, and the next digest goes unread. Split into a pure function precisely so that property can be pinned without a database: 13 unit tests hold the filters to the endpoints' expressions. Every read is individually guarded and a failed read becomes a **blind spot carrying the server's words**, not a zero, so `wantsAttention` sends on it alone (hard rule 9); a `done` mapping is dropped **before** its four queries (`reportsToDigest`) — a finished migration keeps its history but stops nagging, or every appliance that ever completed one would email about it forever. Cadence comes from `NOTIFY_DIGEST` (daily | weekly | both | off, default **daily**); an unrecognised value falls back to daily deliberately — a typo that sends an email a day is a visible mistake somebody fixes, a typo that produces silence is the failure nobody notices. `off` leaves the ad hoc events alone. `digestSchedule()` decides which jobs exist (nothing at all when the channel is off, rather than a job that rediscovers that every morning) and the appliance registers them through the same `Scheduler` seam the syncs use, so a digest cannot outlive a shutdown: `0 8 * * *` and `0 8 * * 1`, morning local time — a summary landing at 03:00 is read twelve hours late, and a weekly recap arriving Friday afternoon is history rather than a to-do list. Documented in `selfhost.env.example`. 22 new unit tests (13 counting, 9 cadence/schedule) plus a real appliance boot with both digests registered, which is what proves the cron strings parse and the jobs stop with the process. **Follow-up 2026-08-03:** the collection LOOP had no test either — it moved behind a `CollectDeps` seam (`apps/selfhost/src/digest-collect.ts`, the twin of managed's `managed-digest-run.ts`) and **14 tests** pin it: a `done` mapping skipped before its reads (and never querying them again for the life of the appliance), a mapping whose STATUS could not be read still reported (unknown is not done — that is precisely the mapping worth mentioning), several blind spots collected rather than stopping at the first, the queues that COULD be read still counted, and the decision count taken once per tenant — including the case that would silently drop it, where the tenant's first mapping is `done` and a later one must carry the count. Where these tests assert the same rule as managed's in the same words, that is the point rather than duplication: the two editions collect differently and must MEAN the same thing. **Gap closed 2026-08-03:** `apps/selfhost/src/selfhost-queues.integration.test.ts` boots the appliance against the Testcontainers **Postgres** — PGlite's single connection is what made this impossible, since a test cannot seed rows around the running server — seeds seven items covering every state (a confirmed deletion and an answered one, an open move and an acknowledged one, a failure that has exhausted its retries and one still trying, and one perfectly ordinary migrated item that must appear in no queue at all), and holds the endpoints and the collector to **each other**: `deletionsWaiting` equals what `/deletions` shows, `movesWaiting` equals `/moves`, `failuresWaiting` equals `/failures`. The claim that the digest counts what the screens count is now a test rather than an inference from both callers using `summariseQueues`. It also proves the decision queue end to end over HTTP for the first time (T1 could only prove it empty). `uuidFromString` — the appliance's deterministic id derivation, which the test must compute to seed anything — moved from two copies with a comment asking them to match into one exported function. |
| T4 Preferences + the rollback flag + doc truth | ✅ **Done 2026-08-03 — and it closed T3's managed gap on the way** | **The rollback flag is real.** `notifyUsers` on `run-rollback` was an honest refusal since 0026 T1; it now sends `rollback_finished` through the same channel every other event uses. Three deliberate shapes: the channel is built **before** any rollback action, so an unconfigured SMTP is discovered while everything is still untouched and the caller can resubmit without the flag (discovering it afterwards would leave a system rolled back with nobody told); the send happens **after** the rollback, so the mail only ever describes something that actually happened; and a failed send is logged loudly but does **not** throw — a mail server that is down must not report a successful rollback as failed. The body says what is true NOW (old system authoritative, syncing resumed) before it says why, because that is the question somebody reading it at 22:00 actually has, and it refuses to claim the MX record was restored — DNS is verify-only. Still `default: false`: a rollback is an emergency and mail to every recipient is not something to do because nobody said not to. **Preferences are real because managed now has a digest.** A per-tenant cadence that nothing read would have been the dead surface 0026 spent a day deleting, so T4 built the `managed-digest` task first — ONE daily task that asks each tenant whether today is their day (`digestDueToday`, Monday for weekly), rather than a job per cadence that would need re-registering whenever a customer changed a dropdown. It reuses the appliance's counting exactly: `summariseQueues`/`reportsToDigest` moved into `@openmig/shared`, and managed reads through the **same `PgLedger` calls** rather than re-expressing the filters in SQL, which would have been a second copy free to drift. Recipients are the tenant's active owners and admins; a tenant with none is named in the log rather than silently skipped. One tenant's mail server refusing does not stop the others'. Preferences live in the existing `tenant.settings` JSON (no migration for one enum), read defensively — an unreadable value falls back to the **default, never to silence**, because a typo must not be why somebody stops hearing about their own migration — and written through a dedicated owner/admin route that **merges**, so saving a cadence cannot drop the slug. The Tenants screen card shows what is stored, disables itself when the tenant read FAILED (offering a default there would overwrite something nobody has seen), and shows the server's refusals verbatim. EN/NL both ways. **Doc truth:** SAD §11.2 #4 carries a dated note recording the scope (email only, no in-app centre) with the empty-digest and blind-spot rules, §23's bilingual-notifications transfer is marked **discharged**, the SAD is v1.4, and the CLI's stale "user notification is not implemented" line now says what is true of that command rather than of the product. 29 new unit tests (14 preference rules, 6 the env-builder, 6 the Tenants card, 3 the rollback event). **Follow-up the same day:** `managed-digest` shipped as ~200 lines of untested orchestration that emails other people's customers, which was the wrong shape to leave — its decisions moved behind a `DigestDeps` seam (`managed-digest-run.ts`, the task file is now only the Pool, the ledger, the transport and the cron) and **19 tests** pin them without a database: whose day it is (and that a not-due tenant's ledger is never even walked), that recipients are the tenant's own owners and admins in the tenant's own language, that nothing waiting sends nothing, that a `done` mapping's queues are never read, that a failed read becomes a blind spot carrying the database's words and forces a send while the OTHER queues still count, that a pending decision is counted once per tenant rather than once per mapping, and that one tenant's refused send costs that tenant only — never counted as sent. Writing them surfaced a real hole: a tenant whose every mapping is `done` carries its pending decisions nowhere, because the digest is a list of mappings. Rather than invent a row with a mapping id nobody can open, that case now **warns in the operator log** and the workplan records it — a known hole stated out loud beats a quiet one. 1422/1422 unit.

## Why this exists

Owner decision 2026-08-02 (0026 T3 row 5): **keep, scoped** — email only,
"with ad hoc, daily and weekly summary of what needs attention." SAD §11.2
#4/§5 promise the owner is told when the migration needs them; reality is
honest not-implemented stubs, a `notifyUsers: true` rollback flag that does
nothing (0026 T1 item 3 fixes its lie independently), and 0024's recorded
transfer: **notifications are bilingual from day one**.

The product reason: an SMB owner mid-shadow-sync checks the UI weekly at
best. The drift decision queue (0028) and the item queues only work if
"something is waiting on you" reaches an absent owner — that is an email,
not a bell icon. **No in-app notification center** — out of scope by this
decision.

Sequencing: after 0028's plumbing exists (its "decision raised" is the
flagship ad hoc event), though T1 and the digest's queue-count sources
predate 0028 and can start first.

## Tasks

- **T1 — the channel.** One `Notifier` seam in core; SMTP transport
  configured per edition (managed: operator SMTP via env secrets, rule 3;
  appliance: owner-supplied SMTP settings — self-host keeps working with
  no managed dependency, rule 5; unconfigured = notifications off, said
  honestly in the UI, never silently). Templates are typed EN/NL pairs in
  `@openmig/shared` beside each other (the 0024 T1 pattern — they cannot
  drift apart silently); the recipient's locale is a **per-member
  preference** (the small server-side column 0024's note anticipated;
  tenant default = the appliance operator's UI locale). Send failures
  surface as run/queue errors, verbatim (rule 9) — a notification that
  silently failed to send is the worst kind of missing.
- **T2 — ad hoc.** The immediate events, each deduped so one condition
  emails once, not per poll: a decision was raised (0028's seam), a
  mapping's runs are repeatedly failing, a verification run finished
  (either verdict), the migration finished. Event → template → recipients
  (owner/admin members; the appliance's configured address).
- **T3 — the digest.** "What needs attention", computed at send time from
  the same envelopes the screens read (never a parallel count): pending
  decisions (0028), waiting-on-you counts per queue (deletions / moves /
  failures), stalled or failing syncs, mappings sitting in
  READY_FOR_CUTOVER. Nothing needing attention = **no email** (an empty
  digest trains owners to ignore the channel). Daily and weekly cadences
  via the `Scheduler` seam — croner on the appliance, a scheduled
  Trigger.dev task on managed (the `managed-sync-tick` pattern).
- **T4 — preferences + truth.** Per-tenant cadence choice (ad hoc on/off,
  daily or weekly digest — owner/admin-editable on the Tenants screen,
  which 0026 T2 just made real, plus the appliance's config surface); wire
  `run-rollback`'s notify flag to the real channel once it exists (until
  then T1 item 3's honest refusal stands); dated notes in SAD §11.2 #4
  recording the scope (email-only, no in-app center) and 0024's bilingual
  requirement marked discharged.

## Hard rules that bite here

- **Rule 5:** the appliance edition notifies with nothing but the owner's
  own SMTP details; every piece lives behind the core seam.
- **Rule 3:** SMTP credentials are env/config secrets, never repo content.
- **Rule 9:** unconfigured SMTP and failed sends are stated, loudly; the
  digest never renders a blind spot as "nothing needs attention" — sources
  it cannot read are named in the email.
- **Rule 2/0024:** refusal and failure prose inside emails stays the
  server's verbatim words; the FRAME is the bilingual template.
