# Ending the alpha

How the operator ends the alpha on `ownpace-live`, and how to check that it took. **The decision
is the owner's.** This page lists what the decision switches and what must be true before it (*Before*),
and how to tell afterwards that the switch reached every part (*Checks*).

The alpha is one setting in live's `.env`: `OWNPACE_STAGE=alpha`. Ending it means emptying that
setting and deploying a release, so that every process reads the new value.

**The OTA stack takes live's stage.** The owner checks a deploy there before it reaches live,
so OTA runs the alpha as live does. With the stage set, OTA's `.env`
also needs `BACKUP_RETENTION_DAYS`: 0 when nothing backs up its database. Left blank, the API
refuses to start during the alpha. Every other stack (a developer's, CI, every appliance) runs
without the stage. **Rehearse the switch on the OTA stack:** empty the stage there first, check
it, and only then on live.

## What the stage switches

The stage reaches four processes by four different routes: the api's environment, from compose;
the jobs' environment; the web bundle's build; and the site's build. The jobs run on pg-boss, in
the `worker` service, whose environment compose gives it (`worker.environment` in `managed.yml`);
until alpha.18 they could run as Trigger.dev tasks, whose environment was uploaded to the plane
instead. The table names every
place where it enters, held by `scripts/the-end-of-the-alpha-names-every-switch.unit.test.ts`: a file that starts
reading the stage fails that guard until it has a line here.

| Where | How it reads the stage | During the alpha | After it |
|---|---|---|---|
| The API's billing routes: `apps/api/src/routes/billing/index.ts` | `holdsAtCeiling(process.env.OWNPACE_STAGE)` | No yes is taken (409 `nothing_charged_during_the_alpha`), and no tier is picked (the same 409 from `POST /api/billing/pick`). `holds: false`. The Billing panel is titled *What this puts you on* and names what was used. *Pick a tier* lists the tiers above it with their prices and no button, and says every tier is free during the Alpha. | A yes is taken at the data ceiling and at *Start*, and recorded with its price (`data_allowance`). A tier may be picked, by the order button (workplan 0157 T6): a raise counts at once, a lower pick from the next month (`tier_pick`, managed 0044), and a pick above the agreed tier is a yes as well. The panel is titled *What this month bills* and names what the month bills: what it used, never above the agreed tier, and never below the tier picked. |
| The API's start doors: `apps/api/src/routes/migrations/path-lifecycle-wiring.ts` | the same `holdsAtCeiling` | Nothing is refused for running too many at the same time. | A start that takes slots past the agreed tier's paths is refused, 409 `paths_need_a_yes`, and *Start* asks first with both ways on (ADR-0014, 2026-10-04). |
| The API's pace: `apps/api/src/routes/migrations/free-pace.ts` | the same `holdsAtCeiling` | No door is held to a pace, on any tier, and *How often to look for changes* offers every cadence. | On Free: *Sync now* within a day of the migration's last pass is refused, 409 `free_pace`, with when the next pass starts, and the final pass *Finish* asks for never is (workplan 0157 T2). A schedule faster than a day is refused, 409 `free_pace_schedule`. *Start* on a paused migration that ran inside the day waits for the pace. The page offers *Automatic* and *Daily*, and says why (T4). |
| The first-copy email: `apps/worker/src/jobs/the-first-copy-email.ts` | `holdsAtCeiling(process.env.OWNPACE_STAGE)`, in the **jobs' environment**, as the sync tasks read it | Says that the first copy is done, in counts, and is kept in step, and nothing of a pace. | On Free it adds that keeping in step is one pass a day, and that a higher tier looks as often as every 15 minutes (workplan 0157 T5). |
| The mail about a migration that stopped: `apps/worker/src/jobs/the-needs-you-email.ts` | the same `holdsAtCeiling`, in the **jobs' environment** | Where a Google sign-in ended, it adds that Google ends a connection after about seven days, and that this is normal. | It leaves that sentence out. The connections still end for as long as the service's app is in Google's test phase. |
| The slower-cadence email: `apps/worker/src/jobs/the-slower-cadence-email.ts` | `holdsAtCeiling(process.env.OWNPACE_STAGE)`, in the **jobs' environment**, as the sync tasks read it | Each slower step of a migration on *Automatic* is said by the morning mail, on every tier: every 6 hours after 14 days in step, once a day after 30 (workplan 0157 T7). | On Free nothing is said, and a step said before is no longer in force: a migration there runs one pass a day whatever its cadence. A paid tier as during the alpha. |
| The question *keep it, or finish it?*: `packages/managed/src/keep-or-finish.ts`, and its mail, `apps/worker/src/jobs/the-keep-or-finish-email.ts` | the same `holdsAtCeiling`, in the **API's environment** for the screens and in the **jobs' environment** for the mail | Everybody is asked, 30 days after nothing was left to do in a migration. No plan is named: it costs nothing, and the question says so (terms §8; workplan 0189 T21). | The same question at the same time. Where the month costs something it names the plan, and *Keep* says that it confirms that the migration counts for it. |
| The year that nobody confirmed: `apps/worker/src/jobs/managed-cadence-email.ts`, which says it, and `managed-month-invoices.ts` below, which stops | `whyNobodyIsInvoiced`, in the **jobs' environment**, beside `OWNPACE_BILLING_FROM` | Nothing is said of it, and nothing stops. | From the month `OWNPACE_BILLING_FROM` names: a migration on a paid plan that nobody confirmed for twelve months gets a day, a mail about a month before it, one in the last week and one when it stopped (terms §8; workplan 0189 T21). The first morning of that month says it to everybody it is true for. |
| The sync tick: `apps/worker/src/jobs/managed-sync-tick.ts` | `holdsAtCeiling(process.env.OWNPACE_STAGE)`, in the **jobs' environment**, as the sync tasks read it | Every tier runs at a paid tier's pace: the first copy back to back, then the migration's schedule. | A migration on Free runs one pass a day, 24 hours after its last pass started, its first copy included, and a Free organisation's files-only migrations take its later turns (workplan 0157 T2, T3). |
| The month's invoices: `apps/worker/src/jobs/managed-month-invoices.ts` | `holdsAtCeiling(process.env.OWNPACE_STAGE)`, in the **jobs' environment**, as the sync tasks read it, beside `OWNPACE_BILLING_FROM` | Nobody is invoiced, whatever `OWNPACE_BILLING_FROM` says. The hourly run says so and reads nothing about any organisation. | From the month `OWNPACE_BILLING_FROM` names, and never while it is empty: each organisation's month is invoiced in advance, on its first day at the tier it starts on, and after a move up for the difference (workplan 0111, slice 4). Free is never invoiced. |
| The invoices' push: `apps/worker/src/jobs/managed-invoice-push.ts` | the same `whyNobodyIsInvoiced`, in the **jobs' environment** | Nothing is sent to Moneybird. The hourly run says so and reads nothing about any organisation. | Each draft is numbered by Moneybird, within the hour it was made, once `OWNPACE_BILLING_FROM` is set and the `MONEYBIRD_*` keys reach the jobs (workplan 0111, slice 5). |
| The API's alpha rule: `apps/api/src/access-notify.ts` | `alphaFrom(env)`, read by `conditions-not-accepted.ts`, `config-guards.ts`, the access-granted mail, and a close's answer and its mail (`close-account.ts`, `closure-mail.ts`) | Every member is asked to accept the Alpha conditions, the privacy policy and the terms before any access is stored, once no text is a draft (0139 T3). The access-granted mail says it is the alpha. A blank `BACKUP_RETENTION_DAYS` stops the API from starting. | Nobody is asked to accept anything. The mail does not mention the alpha. A blank `BACKUP_RETENTION_DAYS` is a warning in production (`stand-up-live.sh` still refuses one on live). |
| The list of who writes to a mailbox: `apps/api/src/routes/correspondents.ts` (workplan 0188; **off** unless `OWNPACE_WHO_WRITES=true`) | `nextScanByPace(…, process.env.OWNPACE_STAGE)`, the same `holdsAtCeiling`, in the **API's environment**, as the pace above is read | No door is held to a pace: a person may start a reading of their mailbox whenever none is under way, on every tier. | On Free: a reading within a day of the last one's start is refused, 409 `scan_pace`, with when the next may start, in both languages. Paid tiers are as during the alpha. Where the list is switched off, nothing of this is reached. |
| The list of who writes, made from an account: `apps/api/src/routes/correspondents/accounts.ts` (workplan 0188 §12; **off** unless `OWNPACE_WHO_WRITES_ACCOUNTS=true` beside the list's own switch) | `nextScanByPace(…, process.env.OWNPACE_STAGE)`, as the row above reads it, in the **API's environment** | No door is held to a pace, as above. | On Free: a reading of an account's mailbox within a day of the last one's start is refused, 409 `scan_pace`, as a migration's is. Where a list from an account is switched off, nothing of this is reached. |
| The sync tasks: `apps/worker/src/jobs/run-delta-sync.ts` | `process.env.OWNPACE_STAGE`, in the **jobs' environment**: the worker's, from compose | Nothing waits at the data ceiling. Every first copy is marked as the alpha's (`bytes_moved.alpha_bytes`, managed 0040) and never counts. | New first copies wait at the ceiling until a yes (0109 T6). First copies count from here. |
| The web bundle: `apps/web/src/components/AlphaNote.tsx` | `import.meta.env.VITE_OWNPACE_STAGE`, **baked in at build** through the build arg in `apps/web/Dockerfile` | The Alpha note on every page, the sign-in page and the request page. A visitor without a session reads a line about the Alpha in the guides instead (workplan 0152 T1 (a)). The acceptance screen on load. The tester-guide link. The Billing page's alpha line, and its invoice-details card saying none are needed. | None of these. The invoice-details card asks for the details unless the tier is Free. |
| The public site: `site/build.mjs` | `process.env.OWNPACE_STAGE` **at build** | The tester guide is built (`/alpha-guide.html`, `/nl/alpha-handleiding.html`), and so is the page about a recommendation (`/gift.html`, `/nl/cadeau.html`; workplans 0172, 0177). Every page says the Alpha to its visitor in one line under the header (workplan 0152 T1 (a)). | The guide, the page about a recommendation and the line are left out. The Alpha conditions page stays. *Recommend someone* in the app and the door of a code, `/code`, do not follow this setting: to stop new cards, set *Recommendations per person* to 0 on the operator's **Gifts** screen; unused codes keep working until they expire or are withdrawn. See *What changes for customers*. |
| Compose: `deploy/compose/managed.yml` | `${OWNPACE_STAGE:-}` from live's `.env` | Handed to the api's environment, to the worker's (`worker.environment`, with `OWNPACE_BILLING_FROM` and the `MONEYBIRD_*` keys), and, as `VITE_OWNPACE_STAGE`, to the web image's build. | The same, empty. The api and the worker take it when their containers are recreated, and the bring-up recreates the worker whenever it replaces the api's container; the web only when its image is rebuilt. |
| The env check: `deploy/compose/ensure-env-secrets.sh` | `env_value` from the stack's `.env`, as the bring-up's env phase and the gate's Fill step run it | A blank `BACKUP_RETENTION_DAYS` is written as `0` off live, where no copy is kept, so the API can start; on live it writes nothing and names 7 (workplan 0134). | Nothing: the API only warns about a blank line, and a value written during the alpha stays. |
| The live deploy: `deploy/compose/deploy-live.sh` | `env_value` from live's `.env` (`SITE_STAGE`); and, for its refusal, as Compose hands it to the api, trimmed and in any case | Hands `alpha` to the site build, and refuses a `.env` that sets `MOLLIE_API_KEY` (workplan 0131 §3 T3). | Hands it an empty stage, and takes Mollie's key. Its refusal of a host in `OWNPACE_REACHABLE_HOSTS` holds after the alpha too (workplan 0136 T2). |
| The settings check: `deploy/compose/settings-check.sh`, daily (the duty `settings`) and in `deploy-check.sh after` | what live's running api and worker were started with | Passes while both hold `alpha` and the privacy policy in the checkout says *During the Alpha we make no backups*. | Passes while both are empty and the policy no longer says it, in either language. So the policy's new text goes out in the release that ends the alpha: with one changed and not the other, the check fails every day until they agree. |
| The OTA site: `deploy/compose/www-ota.sh`, which the nightly gate runs, with `deploy/compose/www.yml` | `env_value` from the OTA stack's `.env`, **at build** | `alpha`, as live's: the tester guide and the line, as on live's site. | Emptied on the OTA stack first, as the rehearsal. The site follows at the next night's run, or at once with `www-ota.sh`. |

## Before: what must be true first

These are facts from the repository. Each one is a reason **not** to switch yet. Deciding them is
the owner's job.

1. **The new conditions, and each tester's yes to them.** Everything carries on after the alpha
   under new conditions, which each tester accepts first. Today the texts a member accepts are
   the Alpha conditions, the privacy policy and the terms
   (`packages/managed/src/legal-versions.ts`), and the API asks
   for them **only while the stage is `alpha`** (`acceptanceAsked` in
   `apps/api/src/conditions-not-accepted.ts`). Emptying the stage as the code stands asks nobody
   anything. So the new conditions, and a gate that asks for them outside the alpha, come first.
   `legal-versions.ts` says the new conditions replace the Alpha's there, and whether the paid
   service asks at all is workplan 0086's question. Workplan 0131 §3 T4 lists the rest of what
   carrying on needs: a restore procedure if the service moves host (0134 T5), the new host in
   the privacy texts (0139 T5), the run-row retention rule (0143 T6), and the Google test-user
   entries kept.

   **Two sentences are ready for the new terms, in §8** (the owner, 2026-12-30: *"Ja, zet die zin
   klaar voor de nieuwe voorwaarden"*; workplan 0189 T21). A migration that nobody confirmed for
   twelve months stops copying, and §8 say only that it is not billed. They go in the second
   commitment, right after the sentence that ends with *opnieuw te bevestigen* / *confirm it
   again*:

   - Nederlands: *"Bevestigt u dat niet, dan stopt het kopiëren en telt de migratie niet meer mee.
     Wat gekopieerd is, blijft staan."*
   - English: *"If you do not, the copying stops and the migration no longer counts. What was
     copied stays."*

   The terms of today stay as they are, under 1.0. Nothing stops while nobody is invoiced.
2. **The invoice.** After the switch a yes is taken and recorded with its price, and the Billing
   page names what the month bills. The month task makes each month's invoice in advance, as a
   draft, from the month `OWNPACE_BILLING_FROM` names (workplan 0111, slice 4,
   `managed-month-invoices`), and the hourly push has Moneybird number each one
   (`managed-invoice-push`, slice 5) once live's `MONEYBIRD_*` keys are set and reach the jobs:
   from compose. The Billing page names the legal number (slice 5b), the invoice details are asked
   before leaving Free (decision 14, slice 5e), and a consumer can withdraw (slices 7a to 7c).
   A payment Mollie confirms is booked on its invoice in Moneybird, on the account
   `MONEYBIRD_FINANCIAL_ACCOUNT_ID_MOLLIE` names, and paid and late are read back from Moneybird
   every hour (slice 5f). Every yes is given at an order button that
   says, for a consumer within the fourteen days, that ordering asks us to begin at once, and
   each order is confirmed by email (slice 7e, terms §7): a withdrawal then bills the days
   used. A credit note's amount is made real once the books number it (slice 7d, its second
   half): refunded through Mollie with live's `MOLLIE_API_KEY`, which reaches the jobs as the
   books' keys do, settled against its invoice in the books, or said to the operator for a transfer
   by hand. Each refund is followed until Mollie says it ended: one that failed is said for a
   transfer by hand and not booked, and one still going a week after it was made is said once.

   **A year paid ahead** can be bought on the Billing page (0111 T11; ADR-0014, *Amendment
   2026-10-12*): one invoice of credit at six months' price, each month drawing its tier at half
   price, and one email a month before the credit runs out. Two answers come before the first
   year is sold: the accountant's on VAT for credit a customer may spend on any tier, and the
   lawyer's question 27 (terms §8, and what a withdrawn year costs).

   Terms §7 has the lawyer's agreement, and the two Moneybird calls of slice 7d passed in the
   sandbox (`register_payment_creditinvoice` on a credit note crediting part of an open invoice,
   and a negative payment booked on a credit note, with
   `./deploy/compose/moneybird-money-back-proof.sh`), and so did Mollie's refund in test mode
   (the same script with `refund`). **Before invoices reach customers, live needs its books and
   payments**, each step as *8i. The books and payments* in
   [managed-bring-up.md](./managed-bring-up.md) says, run in live's checkout:
   - **live's own Moneybird administration**, a real one: its token and id, then its workflow
     and tax rate ids from `./deploy/compose/operator.sh moneybird check`, which only reads and is
     safe on live. None of the sandbox's ids carry over;
   - **`MONEYBIRD_DELIVERY=email`**, so that Moneybird e-mails each invoice;
   - **the outside-EU rate**, or none, as the accountant answers;
   - **Mollie's onboarding of the business finished**, and its `live_` key ready to go in as
     `MOLLIE_API_KEY` with the stage's change in step 4, not before: while the stage is `alpha`,
     `deploy-live.sh` refuses live's `.env` with that key set (workplan 0131 §3 T3). `API_URL` is
     live's public https address, where Mollie confirms each payment;
   - **the financial account Mollie pays out from**, made in live's administration, as
     `MONEYBIRD_FINANCIAL_ACCOUNT_ID_MOLLIE`, and the accountant's answer on how Moneybird's own
     link to Mollie matches the payments and refunds Ownpace books there;
   - **the API and the worker recreated**, then the check again, which ends `RESULT: ready`.
   - **a way to hear the money you owe**: the hourly push mails a credit note to pay back by hand,
     a refund that failed and one running late to `NOTIFY_TO`, so live's SMTP settings and
     `NOTIFY_TO` reach the jobs, and lists each on the support screen's *Money to give back*
     until you mark it given back. The [operator runbook](./operator-runbook.md)
     (`managed-invoice-push`) says what each asks of you.

   The proofs do not run on live; each refuses it. Leave `OWNPACE_BILLING_FROM` empty until all
   of this is done, and until the whole chain has been walked once on the OTA stack, as
   [billing-rehearsal-on-ota.md](./billing-rehearsal-on-ota.md) says: a tier ordered, the month
   invoiced, numbered, paid and booked, a year bought, and a withdrawal that credits and refunds
   it all.
3. **Tell the testers, with their numbers.** `./deploy/compose/operator.sh testers` prints
   every tester's address, to paste into Bcc ([operator runbook](./operator-runbook.md),
   *Writing to the testers*). No yes could be taken during the alpha, so every
   organisation is on Free at the switch: one person's twelve paths at the same time (each kind
   of data in a migration is one), 150 GB counted from the switch, and one pass a day (ADR-0014). Everything
   moved during the alpha never counts, so every organisation starts at 0 GB counted, and its
   Billing page shows what the alpha moved on a line of its own. An organisation already
   running more than Free runs keeps running: a resume never takes a new slot. But it starts
   nothing new without a yes, and its Billing page says why.
4. **Do not switch back and forth.** Setting `alpha` again later makes everything moved from then
   on the alpha's again. It never counts, and nothing waits at the ceiling. The yeses already taken
   stay. A trial of the switch belongs on the OTA stack: the
   [billing rehearsal](./billing-rehearsal-on-ota.md) is one, and ends by switching back.
5. **How a bill stops, and two promises of terms §8.** The pricing page says *Cancel whenever*
   and *Finishing lowers your bill, automatically*, and terms §8 says a monthly subscription can
   be cancelled at any time. The Billing page has no cancel. What stops a bill is the rule
   ADR-0014 decided and workplan 0189 T21 built: a month in which no migration holds a path
   bills nothing, whatever was copied before, and what was copied counts again from the first
   migration that starts. A paused migration still holds its path. The Billing page says how
   paying stops, and *Start* says what a start brings back before the press. A plan a person
   picked themselves rests in such a month too, unless a year was paid ahead for it (the owner,
   2026-12-29), which terms §8 says since 2026-12-30. **The two commitments of terms §8 are
   built** (workplan 0189 T21; ADR-0014, *Amendment 2026-12-30*). *"We do not bill you for
   inattention"*: an organisation is asked whether to keep a migration in which nothing is left to
   do, or finish it, in the app and by mail, during the Alpha too. *"We do not bill beyond twelve
   months without your explicit confirmation"*: after twelve months without a deliberate choice a
   migration stops and counts no more. That one waits for this switch, since nothing of it is said
   or done while nobody is invoiced. **So on the first morning of the first month that is
   invoiced** (07:30 UTC) everybody on a paid plan whose last choice is a year or longer ago is
   mailed that their migration stops on the first of the next month, unless they choose *Keep*.
   **Terms §8 do not say that the copying stops.** The new terms do, in the words of point 1.

## The switch

On `ownpace-live`, from `~/ownpace-live`. It is an ordinary release deploy (*`ownpace-live`: a
release tag, with `deploy-live.sh`* in [managed-bring-up.md](./managed-bring-up.md)) with one
`.env` change before it. **A deploy, and not a restart, is what reaches every part:**

- the web image must be rebuilt to drop the note;
- the api container must be recreated to read the new value;
- the jobs get the stage, the books' keys with it, from compose, in the worker's
  environment: the deploy's bring-up recreates the worker whenever it replaces the api's
  container;
- the site is rebuilt by the deploy's site step.

`docker compose up -d` alone reaches the api and the worker and nothing else.

One step is not about the stage: the background tasks' history is emptied first, under the same
hold (step 3), because the privacy policy promises it for the end of the Alpha.

1. **Tell the testers** (*Before*, step 3), and name the day.
2. **Start the hold and wait for the drain**, as for every deploy: the tick's log says
   `0 pass(es) still in flight`.
3. **Empty the background tasks' history**, on live only. Privacy §9 keeps their records *"Until
   the end of the Alpha at the latest: then the background tasks start with an empty history."*
   Since alpha.18 that history is in one store, **pg-boss's schema `pgboss`**, in the ledger's
   database: each job's row, with its payload, output and error, in `pgboss.job` (every queue
   here shares its one partition, `pgboss.job_common`, where `operator.sh jobs failures` and
   `jobs show` read), the links from a run to the runs it waits for (`pgboss.job_dependency`),
   each queue's counts over time (`pgboss.queue_stats`) and pg-boss's own warnings
   (`pgboss.warning`). Until alpha.18 it was also in Trigger.dev's four stores (its database,
   ClickHouse, Redis and MinIO); those go with the plane's volumes, by name, in the owner's step
   after the alpha.18 deploy ([managed-bring-up.md](./managed-bring-up.md), *Trigger.dev's plane,
   removed*), and this step removes them too if they are still there. Nothing of the application
   is touched: its database, with every organisation, migration, run log and invoice, is the
   same database, but pg-boss's tables are in a schema of their own that only `ownpace_jobs`
   owns, and the step names them and nothing else. Start only once the drain is done and the
   hold is at least `DEPLOY_LIVE_QUIET_MINUTES` old (5 by default), as `deploy-live.sh` asks. A
   pass the tick queued just before the hold is in no count until it starts, and emptying the
   tables would end it halfway, its run left `running` until the tick takes it for dead two
   hours later. `./deploy/compose/deploy-live.sh --dry-run <tag>` says
   `the hold is on and nothing is in flight` once both are true. Then, **before the `.env` change
   in step 4**:

   ```bash
   docker compose -f deploy/compose/managed.yml stop worker
   docker exec -i ownpace-live-db sh -c 'psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d openmigrate' <<'SQL'
   SET ROLE ownpace_jobs;
   TRUNCATE pgboss.job, pgboss.job_dependency, pgboss.queue_stats, pgboss.warning;
   SQL
   ./deploy/compose/remove-trigger-plane.sh --yes    # Trigger.dev's stores, if still here; else "Nothing to remove."
   docker compose -f deploy/compose/managed.yml start worker
   ```

   The worker stops first, so no run writes while the tables are emptied; its stop gives a run a
   minute to settle, and after the drain there is none. A read-back whose next part waits for the
   hold to end loses that part with the rest: two hours later its page says that it was cut off, and
   *Read everything back* starts it again. The `TRUNCATE` runs as `ownpace_jobs`, the tables'
   owner, and empties pg-boss's job tables only: the role `ownpace_jobs`, the schema `pgboss`, and
   pg-boss's version, queues and schedules stay, so the worker starts on them as it left them, and
   `start` brings the same container back, all under the hold.
   Not `stand-up-live.sh --resume`: it refuses once live's deploy log has a line.

   - **Why before the `.env` change:** the copy the deploy takes before the update then holds the
     emptied tables, and the worker takes the empty stage from compose when the deploy recreates
     it with the api, where check 1 reads it.
   - **What still holds the old history, and how long:** pg-boss's tables are in the ledger's
     database, so a copy or backup of that database taken before step 3 holds their rows as it
     holds the rest, for as long as privacy §9 keeps that copy. A copy before an update taken
     before alpha.18, for an update that moved the Trigger.dev pin, holds Trigger.dev's database
     too, until that update is proven and after day 6 at the latest (privacy §9's row for that
     copy). The jobs' own lines are the worker's output, which goes when the deploy replaces its
     container.
   - **The OTA stack is not in the promise**, which is live's. A rehearsal there is optional, with
     its own project's names (`ownpace-managed-db`, `ownpace-managed_…`).

   *Checks*, step 6, proves it.
4. **Empty the stage in live's `.env`.** Keep the line and leave it empty, so the next reader sees
   it was decided:

   ```bash
   ./deploy/compose/env-upsert.sh ~/.persistent/ownpace-live/.env OWNPACE_STAGE=
   grep -n '^OWNPACE_STAGE' ~/.persistent/ownpace-live/.env    # OWNPACE_STAGE=
   ```

   **And Mollie's live key** (*Before*, step 2), in the same change: `deploy-live.sh` takes it once
   the stage is empty, and refused it while the stage was `alpha`. It is a secret, so it goes in on
   standard input, as in *8i. The books and payments* in
   [managed-bring-up.md](./managed-bring-up.md):

   ```bash
   read -rs -p 'Mollie API key: ' v; echo
   printf 'MOLLIE_API_KEY=%s\n' "$v" | ./deploy/compose/env-upsert.sh --stdin ~/.persistent/ownpace-live/.env; unset v
   ```

   **And name the first month invoiced**, the month the switch happens in, once the invoice can
   be sent (*Before*, step 2). Empty, nobody is invoiced (workplan 0111, decision 7):

   ```bash
   ./deploy/compose/env-upsert.sh ~/.persistent/ownpace-live/.env OWNPACE_BILLING_FROM=2026-11   # the month of the switch
   grep -n '^OWNPACE_BILLING_FROM' ~/.persistent/ownpace-live/.env
   ```

   **And end the room an Extra large pick kept.** The owner decided on 2026-11-24 that there are
   four plans: managed 0069 made each pick of Extra large a pick of Large, with room past Large
   for that organisation, 50 migrations at the same time and 15 TB, until the end of the Alpha
   (workplan 0180). No pick could be taken during the Alpha, so the list is expected to be empty.
   Each one it names is cleared, and the plan's ceilings stand again; where the owner has
   quoted that organisation room of its own, set what was agreed instead
   ([managed-bring-up.md](./managed-bring-up.md), *Room past Large, for one organisation*):

   ```bash
   docker exec -i ownpace-live-db sh -c 'psql -X -At -U "$POSTGRES_USER" -d openmigrate' <<'SQL'
   SELECT tenant_id FROM ceiling_override WHERE set_by = 'managed migration 0069';
   SQL
   ./deploy/compose/operator.sh ceilings <tenant-id> --tier    # for each id listed
   ```

5. **Ask whether the deploy can be undone, then deploy.** Use the tag that runs now or a newer
   release. Running the same tag again is allowed.

   ```bash
   ./deploy/compose/deploy-live.sh --dry-run <tag>
   ./deploy/compose/deploy-live.sh <tag>
   ```

   **From `v0.2.0-alpha.2` or earlier to `v0.2.0-alpha.3` or later, the deploy runs twice.**
   When live's checkout is of
   `v0.2.0-alpha.2` or an earlier tag (`git describe --tags` names it) and the tag named here is
   `v0.2.0-alpha.3` or later, the first run is the older script, which asks the api container
   with `printenv`, and the distroless API has none. The stack moves to the tag, and that run
   prints this, then that the copy before this update is kept and that the deploy is logged as
   `did-not-take`, and exits 3:

   ```text
   [deploy-live] the deploy did not take: <tag> is checked out, and
       NODE_ENV: the api container could not be asked (docker compose exec -T api printenv NODE_ENV).
   [deploy-live] The hold stays on. Nothing was lifted. Fix the cause and run this again with <tag>, or name another tag; the next deploy is compared with <tag> too.
   ```

   Start that first run as `COMPOSE_PROGRESS=plain ./deploy/compose/deploy-live.sh <tag>`:
   alpha.2's script does not ask compose for plain progress (docs/operator-runbook.md,
   *Upgrade*, item 6).

   When that `NODE_ENV` line is the only one under it, run the deploy again, the hold still on;
   the tag's own script reads from Docker and says the deploy took (docs/managed-bring-up.md,
   *The deploy from alpha.2 to alpha.3 runs twice*):

   ```bash
   git checkout -- apps/worker/package.json    # the task deploy strips its last newline; the second run refuses a tree that is not clean
   ./deploy/compose/deploy-live.sh <tag>       # the same tag
   ```

6. **Run the checks below, then lift the hold yourself.** Then delete the copy before the update
   once the update is proven, as after every deploy.

## Checks

Before lifting the hold:

1. **The api reads an empty stage, and the worker too.** Read from Docker,
   which answers for either API image: the distroless one has no shell to ask
   (docs/managed-bring-up.md, *Reading what the api container was started with*).

   ```bash
   docker container inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$(docker compose -f deploy/compose/managed.yml ps -q api)" | grep '^OWNPACE_STAGE='   # OWNPACE_STAGE=
   docker container inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$(docker compose -f deploy/compose/managed.yml ps -q worker)" | grep '^OWNPACE_STAGE='   # OWNPACE_STAGE=
   ```

   `./deploy/compose/settings-check.sh` asks the same of both, and whether the privacy policy this
   release publishes agrees: `ok: OWNPACE_STAGE` twice.

2. **The api asks nobody to accept the texts.** Its start log has neither
   `[api] asking every member to accept` nor `[api] OWNPACE_STAGE=alpha`:

   ```bash
   docker compose -f deploy/compose/managed.yml logs api 2>&1 | grep -c -e '\[api\] asking every member to accept' -e '\[api\] OWNPACE_STAGE=alpha'   # 0
   ```

3. **The web bundle has no alpha.** `https://app.ownpace.eu/login` shows no Alpha note, and
   neither does any signed-in page. `https://app.ownpace.eu/docs`, opened in a private window,
   shows no line about the Alpha under its title.
4. **The site has no tester guide, no page about a recommendation, and no line about the Alpha** (only with `WWW_LIVE=true`):

   ```bash
   curl -s -o /dev/null -w '%{http_code}\n' https://www.ownpace.eu/alpha-guide.html        # 404
   curl -s -o /dev/null -w '%{http_code}\n' https://www.ownpace.eu/nl/alpha-handleiding.html  # 404
   curl -s -o /dev/null -w '%{http_code}\n' https://www.ownpace.eu/gift.html                # 404
   curl -s -o /dev/null -w '%{http_code}\n' https://www.ownpace.eu/nl/cadeau.html            # 404
   curl -s https://www.ownpace.eu/ | grep -c 'class="visitor-line"'                          # 0
   ```

5. **Billing, as the owner of your own organisation.** The Billing page's panel is titled *What
   this month bills*. Its data line counts from 0 (*Moved in total, counted: 0 GB of 150 GB*, Free's ceiling), and
   what the alpha moved is on a line of its own.
6. **The background tasks start with an empty history** (*The switch*, step 3). Nothing of
   Trigger.dev's plane is left (`remove-trigger-plane.sh --list` prints nothing), and pg-boss's
   oldest job is younger than step 3 (the schedules queue new ones once the worker is up), read
   in UTC:

   ```bash
   ./deploy/compose/remove-trigger-plane.sh --list    # nothing
   docker exec -i ownpace-live-db sh -c 'psql -X -At -U "$POSTGRES_USER" -d openmigrate' <<'SQL'
   SELECT count(*), min(created_on) FROM pgboss.job;
   SQL
   ```

After lifting the hold, once passes have copied new items:

7. **First copies count.** During the alpha every meter has `bytes = alpha_bytes`. After the
   switch, an organisation whose pass copied something new has `bytes > alpha_bytes`:

   ```bash
   docker exec -i ownpace-live-db sh -c 'psql -X -At -U "$POSTGRES_USER" -d openmigrate' <<'SQL'
   SELECT count(*) FILTER (WHERE bytes > alpha_bytes) AS counting, count(*) AS meters FROM bytes_moved;
   SQL
   ```

   `counting` stays 0 while passes copy new items only when the tasks still hold the alpha.

8. **The month task invoices**, when `OWNPACE_BILLING_FROM` is set: its next run, at :23 past the
   hour, logs `[month-invoices] { invoicing: true, month: '…', … }`, and not `nobody is invoiced`.
   An organisation on a paid tier has a draft for the month under
   `ownpace-{organisation}-m-{YYYY-MM}-{tier}`; one on Free has none.

Six months later:

9. **The testers' list in the support mailbox goes.** Privacy §9 keeps the notices of the requests
   you granted, your answers and the copies of invitations until 6 months after the end of the
   Alpha. Put that day in your calendar on the day of the switch; how is in the
   [operator runbook](./operator-runbook.md), *The support mailbox: what goes after 6 months*.

## If a check fails

- **The tasks still hold the alpha** (the worker's `OWNPACE_STAGE` still `alpha` in check 1, or
  `counting` stays 0 while passes copy new items): the worker was not recreated with the new `.env`:
  `docker compose -f deploy/compose/managed.yml up -d --wait --force-recreate worker`. What moved in between was marked as the
  alpha's and never counts. That errs in the customer's favour, and nothing reverses it.
- **The api still says `[x]` or asks for acceptance.** The api container was not recreated with
  the new `.env`. Run the deploy again with the same tag.
- **The note is still on the pages.** The web image was built with the old value. The deploy's
  `/version.json` check proves a new image, not the stage it was built with. Run the deploy again
  with the same tag, after checking `.env` (step 4).
- **The guide or the line is still on the site.** The site step built with live's old stage, or
  `WWW_LIVE` is not `true`. Check `.env` and run the deploy again.
- **The history is not empty** (check 6), with the hold still on. A pg-boss job older than step
  3: run step 3's lines again, from the worker's stop. A volume of Trigger.dev's plane still
  listed: `./deploy/compose/remove-trigger-plane.sh` says what holds it (a container of the plane
  left: `./deploy/compose/bootstrap-managed.sh --only plane` first), then run it with `--yes`.

## What changes for customers

Support should know before the day:

- **The alpha is no longer said anywhere:** no note on the pages, no paragraph in the
  access-granted mail, no tester guide on the site, no line about it on the site or in the
  guides, no acceptance screen.
- **Billing.**
  - The panel names what the month bills.
  - Data counts from the switch, and the alpha's is shown apart, never counted.
  - At the data ceiling, new items wait for a choice: move up, or buy another band once. Updates
    to what is already copied carry on.
  - A start that would run more at the same time than the tier runs asks first, with the price,
    side by side with starting what fits now.
- **Every organisation is on Free until it says yes.** See *Before*, step 3.
- **The task runner starts with an empty history** (*The switch*, step 3). A customer sees no
  difference: migrations, their run logs and their settings are in the application's database. A
  failed run's reference from before the switch is looked up on the operator log page as before:
  that page is the application's too.
- **A recommendation gave what was free** (the owner's D5, workplan 0177 §13): *"free when it was
  free. given during free-alpha doesn't make it free unlimited after alpha."* One made during the
  Alpha gave its person the free Alpha, and nothing free after it: a person who came in with one
  gets the new conditions like everybody else (*Before*, step 1). One that nobody has used still
  lets its person in until its date, and then gives nothing that is not free for everybody. Turning
  one into a paid code comes with payments (0177 step C).
- **Every member may recommend someone** (the owner's D18, workplan 0177 §20.7): *"no, not in the
  alpha. Yes after the alpha."* During the Alpha only the people the owner let in could; after the
  switch every member has the number each person may give on the **Gifts** screen, those let in by
  a recommendation too. The api reads the stage for it where it reads it for the access-granted
  mail (`alphaFrom`, the row above), so emptying the stage is all it takes. Nothing refuses the
  owner's own yes, before the switch or after it (D17).
- **The two ceilings are the Alpha's** (D16, workplan 0177 §20): at most 50 people the owner lets
  in, and at most 50 let in by a recommendation. They are two numbers on the operator's **Gifts**
  screen, and the stage does not reach them: they keep counting and holding after the switch, with
  the numbers they have, until 0177's step C says what limits a recommendation after the Alpha. Set
  the second to 0 to stop codes letting anybody in; cards already out then meet the door's calm
  *The Alpha is full for now*, and keep their code.
- **Free runs one pass a day.** Each migration on Free copies once a day, 24 hours after its
  last pass started, its first copy included, and *Sync now* waits for the day; the final pass
  before the switch never waits. A paid tier keeps its schedule (workplan 0157 T2).
  *How often to look for changes* offers Free *Automatic* and *Daily* only, and a faster
  schedule kept from a higher tier runs once a day without being rewritten (T4).

Decisions behind this page: ADR-0014 (*Amendment 2026-10-03*, "Not during the alpha", the path
axis and "The data, in total, and the alpha's"), workplan 0109 (T6), workplan 0131 (the alpha and
who is let in), workplan 0139 (the texts, and privacy-task-records (a): the background tasks'
records until the end of the Alpha), workplan 0086 (whether the paid service asks),
workplan 0157 (each tier's pace), workplan 0177 (a recommendation after the Alpha, and the two
ceilings).
