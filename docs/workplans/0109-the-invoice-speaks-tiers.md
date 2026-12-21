# Workplan 0109 — the invoice speaks tiers

> **In one line:** Moves managed billing from the retired metered `pricing.ts` to ADR-0014's tiers: a 409 on the invoice route, per-path `path_lifecycle`, `occupancy_peak`, the `bytes_moved` meter, `tier-calculator.ts`, a tier invoice line, top-ups and a possible free band.

## Status — 2026-12-18 (update this block at the end of every session)

**2026-12-18, index pass (0147 T3):** T1's row stayed 🟡 for one piece: *"only the machinery for
paths ENDING one at a time still waits"*, continued as 0128 T5. That task, a cutover per data type,
was built on 2026-09-27, all seven slices (0128's row T5). A path ends with its own data type's
cutover, and a press on the whole migration moves only the paths in the phase it leaves
(`packages/ledger/src/a-door-moves-only-its-own-paths.unit.test.ts`). T1 is ✅.

T5 and T6 are left 🟡. T5's line is on the invoice, and 0111 slice 5 numbers and sends it. But its
row carries a consequence that nothing has closed, read in the code on 2026-12-18 and not run:
nothing writes `costByDriver` any more, and `rowFromIssuedInvoice` still answers nothing without it
(`apps/api/src/services/usage-history.ts`:156-158), so a month the run rows no longer hold would be
missing from the usage history although an invoice names it. During the Alpha run rows are not
pruned (0131 T3's row), so no month depends on it yet. T6 is not for the Alpha, as its row says.

**2026-10-06: T5's line is built, on a month invoiced in advance** (0111 slice 4b). One line per
invoice: the tier, the month, and why the month bills it, in the organisation's language. *Ownpace
Medium, oktober 2026: 12 migraties tegelijk op 3 oktober* (the peak and the day it was set), *…:
1,6 TB gemigreerd in totaal* (the data), or *…: het pakket dat u koos* (the pick). The evidence
behind it is kept on the row (`invoice.evidence`, frozen past draft), and no per-driver breakdown
is written. `readBilledNow` now hands back what was used and the recorded peak beside what the
month bills, so the line and the Billing page read one rule. The hourly
`managed-month-invoices` makes the drafts, off until `OWNPACE_BILLING_FROM` is set; numbering and
sending them is 0111 slice 5. The dependency T5's row names stands: the usage history's invoice
fallback reads the retired breakdown, so a tier month whose runs retention prunes is absent from
`/usage/history`. Nothing renders that endpoint (the web client's `getUsageHistory` has no
caller), so it is taught the tier shape or retired with slice 5.

**2026-10-05, late: T0's refusal is retired with what it refused.** The metered generator
(`invoice-generation.ts`, unreachable and untested since T0) and `POST /invoices/generate` are
gone, with `no-bill-we-do-not-sell.ts` and its trip-wire, whose own words asked for exactly this
when the tier invoice landed (0111 slice 4a). Managed 0046 drops the (tenant_id, period_start)
key, so a month invoiced in advance can carry an invoice per step up. The integration tests now
prove the old door is no route and still writes nothing. T5's invoice itself is 0111's slices 4b
and 5.

**2026-10-05, evening: T5's invoice comes at the start of the month** (the owner, 0111 decision
6: *"no, please invoice in advance of the month"*). What a month bills is unchanged: its peak, or
a higher tier picked, never past a yes. A month is invoiced on its first day, at the tier it
starts on, and a move up during it within a day, for the difference. So T5's scheduled job opens
a month instead of closing one, and reads the peak so far (0111 §"The build, sliced", slice 4).

**2026-10-05: T5 no longer waits on the owner.** It waited on the Moneybird trial. The owner ran the
bookkeeping's test in a Moneybird sandbox administration, and it passed (0111's Status), so T5 waits
only on 0111 T4's wiring, which is no longer gated either.

**2026-10-04: what the end of the alpha turns on is written down.** The hold, the yes, the path
check and whether a first copy counts all switch on `OWNPACE_STAGE`, which reaches the tasks only
through `set-task-env.sh`. [docs/ending-the-alpha.md](../ending-the-alpha.md) is the switch and
its checks (among them: `bytes_moved` rows with `bytes > alpha_bytes` appear once passes copy new
items). Before it, this plan's T5 (the invoice) is one of the things that must exist.

**2026-10-04, later: a move up's `price_eur` stays its monthly** (the owner, 2026-10-04: *"2.
A"*). Asked what a yes to a move up records now that there is no setup fee, the owner kept it as
built: `data_allowance.price_eur` holds the new tier's monthly price, the one the card showed and
the person agreed to, and a top-up holds its price once. Not taken: €0, with the invoice reading
the list (B), or a separate column for the monthly (C). A keeps the promise that a later change of
the list never re-prices what someone agreed to. Nothing in the code changes.

**2026-10-04: the alpha's data does not count, and the Billing page says what the month bills**
(the owner, 2026-10-04: *"In total for ever, and the alpha's data doesn't count"*). Data counts in
total, for ever, never per month or per year, as built. What moved while the stage was `alpha`
never counts: `bytes_moved.alpha_bytes` (managed 0040) rises with the total during the alpha and
never after, every byte on the meter before 0040 is the alpha's, and the ceiling, the hold, the tier
(`currentTier`, `tierNow`, the usage screen, the operator's view) read `bytes - alpha_bytes`. Once
the alpha is over the tier panel is *What this month bills*: what it used, never above the agreed
tier (`billedTierOf`), so a band bought keeps Small where the data alone measures Medium, and one
sentence says why when what was used is past it; under it, the most at once, data in total against
its ceiling, and what the alpha moved. During the alpha the panel names what was used, as before;
Start's note at the ceiling says nothing, since nothing moved then counts.

- **Guards:** `the-alphas-data-does-not-count.unit.test.ts` (the backfill over a database that had
  a meter row before 0040, proved by removing it; both numbers only rise; the ceiling and the tier
  read what counts); `billed-tier.unit.test.ts`; `what-this-month-bills.unit.test.ts` (the routes
  over PGlite); `Billing.unit.test.tsx`, `DataCeiling.unit.test.tsx`,
  `CeilingAtStart.unit.test.tsx`; `first-copy-meter-wired.unit.test.ts` (the flush says the stage).

**2026-10-04: the question at *Start* is built** (the path axis's other half; the owner,
2026-10-04: *"side by side"*). Before the press, *Start* asks the server what starting would hold
against the agreed tier (`GET /api/billing/paths`, the server's own rule through `pathsForecast`),
and past it offers, beside each other, moving up at the new tier's monthly, asked once more with
the money said, then everything starts; or starting what fits now, the rest left set up. The yes
is the same `data_allowance` row as a data move up, with `axis` `paths` (`POST
/api/billing/paths/yes`), so the data ceiling moves with it. The plain *Start* gives way while the
question stands; during the alpha it is a note; members and the appliance never see it.

- **Built:** `pathsForecast` and `decidePathsYes` (`path-ceiling.ts`); `paths-at-start.ts` (a
  migration's new slots: included kinds that never ran); the two routes; `PathsAtStart.tsx`
  behind `PathsAtStartNote.tsx` (out of the appliance's bundle), on the check screen and the
  confirm step.
- **Guards:** `path-ceiling.unit.test.ts`; `a-yes-before-more-run-at-once.unit.test.ts` (the
  routes over PGlite: the question, what fits, a paused migration's kept slots, the `paths` row,
  the price shown, the alpha, two presses, another organisation); `PathsAtStart.unit.test.tsx`;
  `a-start-past-the-tier-asks-first.unit.test.tsx` (the check screen); the managed UI walk.

**2026-10-04: the list of 2026-09-29 reaches the data ceiling** (with #1435, 0152 T6 (d)). A move
up is agreed at the new tier's monthly price, with nothing once, since there is no setup fee; a
top-up costs the tier's monthly once (the owner's answer (b)); Free replaces Tiny and has no top-up
(`no_top_up_on_free`). On Small the break-even reads €5 once against €7 a month saved, about 22
days. `data_allowance.price_eur` stays whole euros, a move up's monthly or a top-up's price once;
no row predates this, since no yes is taken during the alpha. A pause written before still reads,
and its `setupEur` is not read.

- **Guards:** `data-ceiling.unit.test.ts` (every monthly whole euros; a move up has nothing once; the
  top-up never pays back at once); `a-yes-before-the-ceiling-moves.unit.test.ts` (Medium agreed at
  €12; Free refused as a row by either name); `DataCeiling.unit.test.tsx` (the move up is sent at
  the monthly it showed); `a-pause-the-customer-can-read.unit.test.ts` (an older pause still reads).

**2026-10-04: the path axis's server check is built** (the owner, 2026-10-04: one agreed tier for
both axes, *"A"*; both ways side by side at *Start*; *"Enforced by the server"*; the data
allowance stays cumulative). A start that takes slots past the agreed tier's paths at the same
time is refused as 409 `paths_need_a_yes` at every door that takes one, rolled back whole; one
that takes no new slot is never refused; not during the alpha.

- **Built:** `path-ceiling.ts` (`pathsPastTheTier`: refused only when the start takes slots and
  leaves more than the agreed tier runs; names the smallest tier that runs them, or none past
  Extra large); `path-lifecycle-wiring.ts` counts before and after the move under a lock per
  organisation and throws `PathsNeedAYes`; the six doors answer 409, and a migration that would
  start when its person connects stays a draft while the rest start. Managed 0039 adds
  `data_allowance.axis` (`data` or `paths`). Tests that run more than one kind at once agree to
  Extra large in their setup.
- **Guards:** `path-ceiling.unit.test.ts`; `a-start-past-the-tier.unit.test.ts` (the routes over
  PGlite: refused and rolled back, the yes lets it through, the alpha, no new slot, another
  organisation's slots, a kind added); `start-when-granted.unit.test.ts`.
- **Next:** the question at *Start*, move up and start everything beside start what fits now, with
  prices, after #1435 brings the 2026-09-29 list (no setup fee: a yes is to the monthly price).

**2026-10-03: T6's data axis is built (the yes, the Billing page, the hold, the note at *Start*); not during the alpha** (the owner, asked what
the hold does while the alpha is free: *"A"*). While the stage is `alpha` the ceiling warns and
nothing holds, and no yes is taken; the hold and the yes go live when the alpha ends.

- **Built:** `data_allowance` (managed migration 0037), one append-only row per yes with the price
  shown; `data-ceiling.ts` (the ceiling is the highest tier moved up to plus every band bought; a
  move up costs the difference in setup and goes to a tier that lifts the hold; Tiny has no
  top-up); `GET /api/billing/ceiling` and `POST /api/billing/ceiling/yes`, which takes a yes only
  to the offer shown, one at a time per organisation, and none during the alpha. The Billing page's
  *Your data ceiling* card (`DataCeiling.tsx`): where the data stands, and from 80% both ways on
  with their prices and the break-even (`breakEvenOf`); a press asks once more with the money said,
  and only *Yes, I agree* sends the offer shown (since 0111 slice 7e the order button, *Order with
  obligation to pay*); a changed offer comes back and is shown. During
  the alpha the card says the same and offers no button. The hold: the engine asks
  `PassClock.firstCopyAllowed` before each new first copy (`firstCopyGate`, from the ceiling read
  fresh per data type); a held item is not fetched and gets no row, updates carry on, the
  collection keeps its cursor, the status is a `data-ceiling` pause with both prices, and a final
  sync reports the data type unfinished. Off during the alpha: `set-task-env.sh` uploads
  `OWNPACE_STAGE` and deletes it when emptied. At *Start* (both start screens, managed only, for
  owners and admins), `CeilingAtStart` adds what the preflight measured to what has moved and,
  past the ceiling, names both prices and the way to the Billing page; it never blocks.
- **Guards:** `data-ceiling.unit.test.ts` and `a-yes-before-the-ceiling-moves.unit.test.ts` (the
  routes over PGlite with every migration: append-only, Tiny is no row, the meter never rewinds);
  `DataCeiling.unit.test.tsx`; `a-first-copy-that-waits-at-the-ceiling.unit.test.ts` (the engine);
  `PausedBecause.unit.test.tsx`; `an-alpha-both-halves-know-about.unit.test.ts` (the stage reaches
  the tasks, and leaves them when emptied); `CeilingAtStart.unit.test.tsx`.
- **Next:** the ask on the **path** axis (*"activating a path that crosses a boundary states the
  new price at that moment and asks"*): decided, and built 2026-10-04, above. The calculator's
  top-up line is 0152 T7's (group R8).

**2026-09-29: the Billing screen's Storage and Data transfer count a first copy**, on branch
`claude/mailbox-sync-errors-c2xsw2-the-first-copy-is-counted`, not merged.

- **Found.** The two tiles read `deriveStorageAndEgressForPeriod`, which counted the `item` rows
  whose `last_synced_at` fell in the month. Only the re-copy path writes that column
  (`PgLedger.recordUpdate`). A first copy (`recordIfAbsent`) stamps `first_seen_at` and leaves it
  NULL. So the tiles counted re-copies and never a first copy, which is almost every byte a
  migration moves. An organisation that had copied hundreds of GB saw about 0 GB there, beside
  this plan's `bytes_moved`, which was right. It came to light when the same filter over the
  owner's Dropbox migration found 3 files of about 15,000. The metering integration test set
  `lastSyncedAt` by hand, so it never met a row as the ledger writes one.
- **Fixed in the meter, not by removing the tiles.** The owner decided on 2026-09-09 (0121 T4)
  that the measurement is instrumentation and the customer gets to see it, so the tiles stay
  ahead of T5. The meter now counts an item in the month it was last written to the target:
  `coalesce(last_synced_at, first_seen_at)`, its latest re-copy or else its first copy. A
  re-copied item counts once, at its latest size, since a row keeps only the latest of each.
  Migration 0023's partial index on `last_synced_at` no longer serves this read, so it goes
  through the organisation's rows, once per opening of the Billing screen. T5 still deletes the
  retired model this meter belongs to, and 0109 T0's three findings about it (a byte priced
  twice, `skipped` counted, the per-driver breakdown) are unchanged.
- **Proved** by `packages/managed/src/a-first-copy-on-the-billing-screen.unit.test.ts` (5 cases,
  through the real ledger on PGlite):
  - first copies count in the month they were made;
  - a re-copied file counts only in the month of its re-copy;
  - a failed item and an adopted one count nothing;
  - a month before any copy holds none;
  - another organisation's copies are not counted.

  6 of 6 mutations caught, among them the old filter, the `coalesce` the wrong way round, and
  an adopted or failed item counted.

**2026-09-24, night: a rollback's slots are in the month's peak.** The fifth writer found
earlier today (the cutover CLI and the `run-rollback` job, through the ledger's
`applyMappingStatusChange`) moved the paths but raised no peak, and a comment said the next read
of the tier would true it up. Nothing in production reads it that way: the true-up is
`currentTier`, for the invoice, and the screens read `observedTier`, which writes nothing. So a
rollback's slots were in no month's peak unless something else raised the mark. Now the door
takes `onSlotsTaken`, run in the change's own transaction when its paths took slots, and both
callers pass `raiseThePeakWhereThereIsOne` (apps/worker). It raises the mark where the database
keeps one, and on a self-hosted database, which keeps none, writes nothing and never loads the
managed package. **Evidence:** the ledger door on PGlite with the ledger chain only (7: once and
inside the change, taken back whole when the peak fails, passed on by the port, nothing without a
hook, and no call for a cutover, a restated status or a migration with no paths); the helper on
a managed and a self-hosted database (2); and a guard that every caller of the door outside the
ledger passes it (1).

**2026-09-24: T8 decided — Tiny is free, and free means no billing.** The owner: *"make the
Tiny tier Free, no billing needed."* Tiny itself, not a sixth row below it: one migration at a
time, up to 250 GB, no setup fee, no monthly, no invoice, no payment method and no billing
details asked. The tier table moved into ADR-0014's operative rules, where the two price guards
now read it, strictly: a cell is `free` or whole euros, and anything else fails by name (the
old parse read a garbled cell as zero). The site says "free", never "€0": the Tiny card, the
landing page's line, the estimator (which offers Tiny no top-up), and the pricing and
how-it-works pages, which no longer say there is "nothing to gain by rationing", because going
one at a time is now the free way. The app's Billing screen says *"Free: nothing is invoiced on
this tier"* and asks for no invoice details while the tier is free; Support says *free*. The
terms (draft v1.2) follow in §6 and §8; §10's liability cap reads as zero for a free customer,
which is in the lawyer's briefing and the owner's to decide. **For T5:** a month billed at Tiny
issues nothing, and leaving Tiny needs consent first, since a free organisation registered no way
to pay. **For T6:** no top-up on Tiny. Guards: both ADR-parity guards read the operative table
strictly; the site's own test holds the Tiny card, the landing line and no "€0" on any page; a
browser test drives the estimator onto Tiny and then Small; Billing and Support say free. 16
mutations, all killed, one of them a garbled price cell the old parse would have read as zero.

**2026-08-31: T4 surfaced — the tier is visible before the invoice.** The whole
measurement layer had no reader a person could open: the first wrong number would
have been found by a customer, on a bill. Now the operator's tenant screen (0110
T4's level 2) shows the month's derived tier with the invoice's evidence — the
recorded peak and its date, the live per-state path counts, the meter's GB — via a
new `support_tenant_usage` view (managed migration 0017, same operator predicate
as every 0110 view, columns are counts + one meter number + two timestamps) and
`observedTier`, `currentTier`'s read-only twin: an operator LOOKING must not move
a billing mark, so the live count is folded in by derivation instead of by the
true-up's write. Parity with `currentTier` is pinned over a real database, before
and after its true-up. Proofs by breaking: the view arriving unlisted → the
catalog guard red; dropping the live counts / copying the slot rule wrong /
dropping the meter → 2, 2 and 3 red respectively. **T5 still waits on the
Moneybird trial; T6 on T5; T1c on the owner's one-announcement decision.**

**2026-08-30: T1b split in two, and the safe half built.** The **wiring** is in: all
four lifecycle writers — create-as-active, start, the update route, finish — now move
every included path's `path_lifecycle` row **in the same transaction** as the
`mailbox_mapping.status` write. `active` creates rows (`first_activated_at` stamped
once, surviving pause/resume); every other state moves only rows that exist, so no
press can conjure a slot for a path that never ran. Proved at the routes against
PGlite (`path-lifecycle-wiring.unit.test.ts`, 10 tests), each wired call site proved
by breaking it (removing start/update/finish/create wiring or the `included` filter
went 5/2/1/1/5 red). The **grain change** — per-path cutover machines,
`uk_cutover_state_mapping`, the start refusal — is now **T1c, extracted rather than
attempted**: it collides with 0104's owner-corrected rule that a cutover announces
**once**, and four paths ending one at a time need an owner decision about when that
one moment is (the first path's end? mail's? the last?). **T2 and T3 are unblocked by
the wiring half alone**: activation transitions now exist per path for the peak to
record, at the `(mapping, domain)` grain the byte meter needs.

**Same evening: T2 built on top of the wiring** — `occupancy_peak` (managed migration
0015) raised inside the activation transaction, raise-only by trigger for every role,
tie keeps its first date; details in §T2. And **T7 resolved itself**: the leakage
guard's table list now derives from the managed chain's own SQL, so the new table was
appliance-forbidden the moment its migration existed — verified green, no list edited.

**And T3, once #668/#669 merged**: the engine reports `firstCopyBytes` per pass (one
shared loop serves all four domains, so one accumulation point), the managed worker is
its only writer into `bytes_moved` (migration 0016, raise-only), and the meter is
proved byte-exact by sensitivity. Details in §T3. **Both billing axes now have their
recorders; T4 (the calculator) is the next unbuilt piece and waits only on the owner's
band prices for its final numbers.**

**And T4 on top of all three, same evening**: the calculator — the third copy of the
numbers, held to the ADR and to the site's own derivation by structurally-identical
guards, and `currentTier` answering with the invoice's evidence. Details in §T4. **Only
T5 (the invoice line + the mirror reshape, gated on the Moneybird trial) and T6
(top-ups/step-ups/floor mechanics) remain.**

**T0 is decided and built; T5–T6 remain a plan for review.** Written after 0088's
calculator shipped, when the gap between what the site publishes and what the code would
charge stopped being theoretical.

The owner chose **(a) refuse** on 2026-08-27, and it shipped the same day: the invoice route
now answers 409 rather than minting a bill for a model we no longer sell. That closes the
only thing that was actually reachable by a customer. Everything below T0 remains unbuilt
and **T1 is still the blocking one** — the billing unit is per PATH and the only lifecycle is
per mapping, so nothing above it can be right until that moves.

| Task | Status | Evidence |
|---|---|---|
| T0 What the invoice route does until tiers exist (owner decision) | ✅ **Decided (a) refuse, and built, 2026-08-27**; the route and the generator **removed 2026-10-05** (0111 slice 4a) | `POST /api/billing/invoices/generate` answers **409 `billing_model_retired`** for every well-formed request, in one sentence that names what it *would* have billed — a retired model, every byte counted twice, items that moved nothing — and says plainly that nothing is wrong with the account and a figure comes from a person until the tiers ship. **409 rather than 501**: the request is well-formed and the caller entitled to make it; the deployment cannot honour it. The refusal is FIRST in the handler and touches no database, so a refused call leaves not even a draft — a test asserts that by making `getDbPool` throw. **The old body is deleted rather than left unreachable behind the refusal**: dead code under a `return` is code nobody maintains and everybody assumes still works, and git has it. Nothing else in billing changes — usage, listing, payment methods and the webhook all behave normally, because what is refused is *minting a bill*, the one operation that turns a wrong model into a number somebody could be asked to pay. **The guard cannot outlive its reason**: one test re-reads `packages/managed/src/pricing.ts` and fails the moment it mentions tiers, so removing this refusal becomes something CI insists on when T4/T5 land rather than something they must remember. Proofs by breaking: the route billing again → 3 red; the reason reduced to "disabled" → 1; tier code appearing in `pricing.ts` → 1 (the trip-wire firing as designed). |
| T1 A lifecycle per PATH, not per mapping | ✅ **Corrected 2026-12-18 (0147 T3): the last piece, paths ending one at a time, is 0128 T5, built 2026-09-27** — *was:* 🟡 T1a done 2026-08-27; **T1b (the wiring) BUILT 2026-08-30** — the four writers move the paths in-transaction, T2/T3 unblocked; **a fifth writer found and wired 2026-09-24**: the cutover CLI and the rollback job write the mapping through the ledger's `applyMappingStatusChange`, which moved no path, so a CLI cutover kept its slots. The moving now lives in the ledger (`paths-follow-the-mapping.ts`) and that write calls it; entering the continuous lane now raises the month's peak too; **T1c (the cutover grain) decided 2026-09-24: per data type** (the owner: *"we need to split up cutover"*), continued as workplan 0128 T5 | The unit ADR-0014 bills is `(mapping, domain)`. The billing ledger now moves with every press; only the machinery for paths ENDING one at a time still waits. |
| T2 The peak, recorded rather than recomputed | ✅ **Built 2026-08-30** (managed migration 0015, `PgOccupancyPeakStore`, recorded inside the activation transaction) | "Six at the same time on 12 August" now comes from `occupancy_peak`: per-tenant per-month high-water, raise-only by trigger for every role, tie keeps its first date. Under-records only (concurrency, quiet months) — T4 trues up the live month before reading, when the invoice calls it (nothing does yet). A rollback through the ledger's door raises it too since 2026-09-24 (`onSlotsTaken`). **The month it files under was fixed 2026-09-09**: `date_trunc('month', ts::timestamptz)::date` truncates in the DATABASE SESSION's timezone, which nothing here sets, so on a Dutch appliance an activation at 2026-09-30T23:30Z was filed under 1 October — September's invoice missing its own evidence, October's quoting a date in September. Now `AT TIME ZONE 'UTC'`, matching what migration 0015 documents the column to hold and what `forMonth` already asked for. |
| T3 The first-copy byte meter, append-only | ✅ **Built 2026-08-30** (engine statistic + managed migration 0016 + worker flush) | `firstCopyBytes` computed in the one shared loop at the moment of each target CREATE; `bytes_moved` raised by the managed worker after each pass, raise-only by trigger. Never the same query as 0090's byte budget, and never a live-row SUM — proved byte-exact by sensitivity at the engine. |
| T4 The tier calculator, and its drift guard | ✅ **Built 2026-08-30** (`tier-calculator.ts`, on T1–T3 the same evening); **surfaced 2026-08-31** on the support tenant screen | The third copy of the numbers, held to the first two: the same structurally-identical ADR-table parse the site guard runs, PLUS an agreement grid driving this derivation and `site/calculator.mjs`'s over every boundary (195 points — tier and axis must match). `currentTier` derives from the month's peak (with T2's true-up, closing the quiet-month gap) and the meter's total, and answers with the EVIDENCE T5 quotes. Proved by breaking: a one-euro price drift and a wrong-axis derivation each turn red. **Surfaced**: `support_tenant_usage` (managed 0017) + `observedTier` (the read-only twin — looking moves no billing mark) render tier, axis, peak+date, live per-state counts and GB on the operator's tenant screen, parity with `currentTier` pinned before and after its true-up — so a wrong derivation is seen by the operator months before a customer sees a bill. **The view read a different month from the customer until 2026-09-09**: its join was `date_trunc('month', now())::date` — session-timezone dependent, like the writer — while the tenant's own `/api/billing/usage` read the peak in UTC. For the last hour or two of every month the earlier pair of eyes was looking at a different number from the one it exists to check. Managed migration 0024 pins the join to UTC. |
| T5 The invoice says the tier and its evidence | 🟡 **The line and its evidence BUILT 2026-10-06** (0111 slice 4b, on a month invoiced in advance); numbered and sent by 0111 slice 5 | One line, a tier name, a peak and a date — and the per-driver breakdown gone. **Carries a dependency found in 0121 T4 (2026-09-09):** `rowFromIssuedInvoice` reads `metadata.costByDriver` off issued invoices to answer for months the run ledger no longer holds, and returns `null` without it — so dropping the breakdown makes newer months vanish from usage history SILENTLY while older ones keep rendering. T5 either keeps writing a breakdown or teaches that fallback the tier shape. Same reshape covers `/usage/history`, which still prices its ledger-derived rows with the retired `calculateCost` (nothing renders them today). |
| T6 Top-ups, step-ups and the floor | 🟡 **The data axis built 2026-10-03** (managed 0037, `data-ceiling.ts`, `/api/billing/ceiling`, `DataCeiling.tsx`, `firstCopyAllowed`, `CeilingAtStart.tsx`); **the path axis 2026-10-04** (`path-ceiling.ts`, managed 0039, `/api/billing/paths`, `PathsAtStart.tsx`): the server's check and the question at *Start*; **what the month bills, and the alpha's data never counting, 2026-10-04** (managed 0040, `billed-tier.ts`). Not during the alpha (owner: *"A"*) | The mechanics ADR-0014 published and nothing implements. |
| T7 Extend the leakage guard before, not after | ✅ **Obsolete as written — resolved by the guard itself, verified 2026-08-30** | The premise ("a fixed list of five") is stale: the guard's table list now DERIVES from the managed chain's own SQL, so `occupancy_peak` was appliance-forbidden the moment migration 0015 existed, with no list to edit. Verified green with the new table; T3's meter inherits the same coverage for free. |
| T8 The free band, if acquisition wants one | ✅ **Decided and built 2026-09-24**: Tiny is free | The owner: *"make the Tiny tier Free, no billing needed."* Tiny itself, not a new row; no invoice, no payment method, no top-up. See the section below and ADR-0014's amendment. |

## Why this exists

ADR-0014 was amended on 2026-08-20 into a **five-tier model on two axes** — migrations running
at the same time, and cumulative data moved, higher axis wins. `site/prices.mjs` publishes it,
guarded tier-for-tier against the ADR's own table by `site/site.unit.test.ts`, and 0088's
calculator now derives a tier from a visitor's answers.

**`packages/managed/src/pricing.ts` implements the model the amendment retired.** Its entire
configuration surface is four scalars — `baseFee`, `storagePricePerGB`, `egressPricePerGB`,
`computePricePerHour` (`packages/managed/src/pricing.ts:34-43`) — and `calculateCost`
(`apps/api/src/services/billing-service.ts:52-84`) multiplies three of them by metered
quantities and adds the fourth. There is **no tier code anywhere in `packages/` or `apps/`**:
the only `tier` in server code is `access_request.tier`
(`packages/managed/src/schema-managed.ts:212`), a free-text field the schema itself marks
indicative.

So the published model and the billing code share nothing but a Markdown file. That is
survivable only because nobody is invoiced yet — and it stops being survivable the day somebody
is.

### Three things found while checking, which change what "first" means

**1. The metered path double-counts every byte.** `deriveStorageAndEgressForPeriod`
(`packages/managed/src/usage-metering.ts:61-89`) sets `egressBytes = storageBytes` with the
comment *"every synced byte is both read AND retained"* (`:84-88`). The same byte is then
priced twice — once at €0.10/GB storage and once at €0.20/GB egress. Whatever replaces this,
that is not a rounding question.

**2. Both byte queries bill items that moved nothing.** `'skipped'` is included in the invoice's
own sum (`usage-metering.ts:70`) and in the display sum ADR-0014 already named
(`packages/ledger/src/migration-status-store.ts:182`), and both also count `'updated'` — which
are re-copies, which the amendment says must never count (`docs/adr/0014-cost-recovery-billing.md:452-456`).

**3. Nothing issues invoices on a schedule.** `generateInvoiceForPeriod`
(`apps/api/src/services/invoice-generation.ts:57-199`) has exactly one caller: an authenticated
owner/admin `POST` (`apps/api/src/routes/billing/index.ts:278`). Its own doc-comment says it is
"intended to be called by a managed-mode scheduled job at period close" — **that job does not
exist.** Invoicing today is a button, and the button is reachable.

Those three together are why T0 is a decision rather than a task.

## T0 — what the button does until tiers exist (owner decision)

An owner/admin can press `POST /api/billing/invoices/generate` today and get a draft invoice
computed from a model ADR-0014 retired, with bytes counted twice and skipped items billed. No
customer can be harmed by that this week. The question is what it should do in the meantime.

**Three options, and a recommendation.**

- **(a) Refuse, naming why.** The route answers 409 with the reason: the published model is
  tiers, this code still meters bytes, and issuing the invoice would bill something we do not
  sell. One guard, deleted when T5 lands. **Recommended** — it is the cheapest of the three,
  it cannot mislead, and it is exactly the shape this codebase uses everywhere else: refuse
  where the refusal can name its remedy rather than produce a confident wrong answer.
- **(b) Fix the arithmetic first** — drop the double count, exclude `'skipped'` and `'updated'`.
  Honest, and roughly a day's work on code T5 deletes. Worth it only if the metered model has
  to keep working for some months yet, which is a question only the owner can answer.
- **(c) Leave it.** Defensible while there are no customers, and the risk is precisely that the
  first customer arrives before T5 does. If this is the choice, it belongs in the ADR as a
  recorded decision rather than as a silence.

## T1 — a lifecycle per PATH, not per mapping (blocking)

ADR-0014's operative rule: *"A PATH is one kind of thing, from one account, to one account…
In the schema it is one `scope_selection` row."* Its four billing states are `ready` (free, and
the intended default) → `active` (holds a slot) → `paused` (still holds one) → `cutover`/`done`
(released).

**`scope_selection` has no state at all.** The table is `packages/ledger/src/schema-pg.ts:210-224`:
`id`, `tenantId`, `mappingId`, `domain`, `included` (a boolean the sync job reads as scope),
`filters`, `createdAt`. No status, no `activated_at`, no `ended_at`, nothing.

The lifecycle lives one level up, on the mapping, and is single: `mailbox_mapping.status`
(`schema-pg.ts:153-157`, `DEFAULT 'active'`, CHECK over `active|paused|cutover|done` — **no
`ready`**, `packages/ledger/migrations/0001_baseline.sql:346,353`). And `cutover_state` is
unique per mapping (`schema-pg.ts:790`), so one cutover machine serves all four domains.

**Three independent things therefore block per-path billing**, and all three must go:

1. `cutover_state`'s unique index is per mapping.
2. `POST /:mappingId/start` refuses at the mapping grain
   (`apps/api/src/routes/migrations/index.ts:2086`).
3. The workaround — a second mapping for the same pair — is closed by
   `uk_mapping_source_target_prefix` (`schema-pg.ts:200-204`, migration 0022, and rightly: two
   mappings writing the same items into the same place would double everything).

**Two findings sharpen the ADR's own text.** Its consequence 2 flagged `audit_log` coverage as
unverified: **verified, and it does not cover mapping status transitions** — the only writer is
`PgLedger.recordAuditEvent` (`packages/ledger/src/ledger.ts:449-464`) and none of its five call
sites fires on one. And the `→ done` transition
(`apps/api/src/routes/migrations/operating-routes.ts:878`) **does not even set `updatedAt`**, so
a path that just released a slot leaves no timestamp anywhere saying when. "Has this ever run"
and "when did it end" are both unanswerable from any table today.

**The `updatedAt` half is FIXED (2026-08-27), and it was worse than this paragraph said.**
Reading every writer rather than the one this finding named: of five writers of
`mailbox_mapping`, only start and the grant ending stamped the column. The **PATCH route** —
which is how a mapping reaches `paused`, `cutover` **and** `done`, three of the four lifecycle
transitions — never did, nor did the apply-flags update. Two writers stamping and three ignoring
is worse than none stamping, because the column looks maintained. There is no database trigger
to fall back on either; every ledger migration was checked. All three now stamp it, and a
source-level guard (`mapping-updated-at.unit.test.ts`) fails on a sixth writer that forgets —
source-level because the bug is an OMISSION, and an omission has no behaviour to assert against:
a route that forgets returns exactly what a route that remembers returns. The guard also asserts
the absence of a trigger, so that if one ever arrives the guard is deleted rather than kept as
folklore. **The other finding — `audit_log` not covering status transitions — is FIXED too
(2026-08-27)**, because a timestamp says *when* something changed and can never say what it
changed FROM or who did it, and those are the two questions actually asked when a migration is
found in a state nobody expected. All three lifecycle routes — start, the update route, and
finish — now write a `mapping.status` audit event carrying `from`, `to`, `via` and the actor,
**in the same transaction as the status write** (`withTenantDb` opens a real one,
`packages/ledger/src/db.ts:91`). Atomic on purpose: it removes the question this would otherwise
have to answer badly — whether a failed audit write should abort somebody's migration, or be
swallowed. A committed status with no record of it is not a reachable state. A `from === to`
change records nothing, because a PATCH restating a status is a request rather than a
transition, and a log full of non-events is one nobody reads. Proved at the ROUTE against PGlite
by reading `audit_log` directly after each press — not at the helper, which would stay green
whether or not a single route called it, which is precisely the way this has gone wrong before.

**T1 itself still stands**: both findings are repairs to the mapping-grain lifecycle, and T1 is
about there being a per-PATH one at all.

**DECIDED by the owner, 2026-08-27: a sibling table.** The fork was columns on `scope_selection`
versus a `path_lifecycle` table beside it, and ADR-0014 itself left both open ("belong on the
`scope_selection` row or on a sibling table at that grain"). The sibling wins on two grounds:
`scope_selection` is read by the sync job on **every pass** to decide scope, so billing columns
there put a billing concern in a hot read path and make every future billing migration touch the
table the engine depends on; and T2 wants the month's PEAK, which means history, which a separate
table can carry append-only without disturbing the sync path.

What that costs, so it is not discovered later: a join for "which paths are active", a second row
to keep aligned with `scope_selection`, and the possibility of a path with no lifecycle row —
which is handled by reading **absent as `ready`**, the correct default anyway, since `ready` is
free and is ADR-0014's own column default.

Keyed `(tenant_id, mapping_id, domain)` to match the path identity `scope_selection` already
carries, and carrying ADR-0014's four states plus `ready`, with `first_activated_at` and
`ended_at`.

**T1a — BUILT 2026-08-27 (migration 0035, `PgPathLifecycleStore`).** The table, the store and the
semantics, with nothing wired: the routes still read and set `mailbox_mapping.status`, so this
changes no behaviour and T1b is a wiring diff rather than a wiring-plus-semantics one.

**T7's answer, and it is a decision rather than an omission:** `path_lifecycle` is deliberately
NOT on the managed-leakage guard's table list, because **the lifecycle is the PRODUCT's and
billing is a reader of it.** An appliance owner has exactly the same need to cut over mail while
calendar keeps running, and putting the per-path lifecycle in the managed chain would make that a
paid feature by accident — an edition difference hard rule 5 forbids. The tables T7 is actually
about are T2's peak and T3's byte meter, which are managed-only when they arrive.

Three rules an invoice is reconstructed from, each pinned and each proved by breaking it:
**absent means `ready`** (free, slot-less, and the only direction that cannot over-bill);
**`paused` STILL HOLDS A SLOT** (ADR-0014's counter-intuitive rule — a calculator that
"helpfully" freed it would undercharge silently); and **`first_activated_at` is stamped once**,
surviving a pause and a resume, because a path that resumed has not started again. A deselected
domain is not a path at all and never appears.

One flaw the break tests found in this task's own code: `slotsHeld` had `('active','paused')`
written out in SQL, so breaking `holdsASlot` left the COUNT still counting the old set — the
function and the query could disagree about `paused`, and only one of them is read at invoice
time. The query now derives from the function, and a test pins that they agree.

**T1b — the wiring half, BUILT 2026-08-30.** `movePathsWithMapping`
(`apps/api/src/routes/migrations/path-lifecycle-wiring.ts`) rides the same
`withTenantDb` transaction as every `mailbox_mapping.status` write — the
`recordMappingStatusChange` pattern, for the same reason: a committed status whose
paths did not move is not a reachable state. Four call sites: creation (only when
created directly as `active` — a draft has moved nothing), start, the update route
(gated like the audit row: restating a status is a request, not a transition), and
finish. Two deliberate asymmetries, both in the direction that cannot over-bill:
`active` creates rows, every other state moves only rows that exist; and only
`included` domains move at all. Proved at the routes (PGlite as `app_user`, reading
`path_lifecycle` directly), with each call site and the `included` filter proved by
breaking (5/2/1/1/5 tests red).

**T1c — the grain change, extracted, and it needs the owner before it needs code:**
the three structural blockers still stand for paths that END one at a time —
`cutover_state`'s per-mapping unique index most of all, since one cutover machine
cannot serve four paths ending separately — but making cutover per-path collides with
0104's owner-corrected rule that a cutover announces **once**, in one moment, with no
per-item noise toward third parties. Four paths ending at four times need a decision
about when that moment is (the first path to cut over? the mail path, which carries
the address people write to? the last?) — and MX switching, the grace period and
rollback are the product's most safety-critical machinery, not a place to guess.
Until T1c, every path of a mapping releases its slot together at cutover/finish,
which can under-bill (a slot held shorter than the mapping ran) and never over-bills.

**T1c decided, 2026-09-24:** the owner split the cutover per data type (*"we need to split up
cutover, since someone might want to keep syncing some kinds, like keeps files running, while
email cutover/stops"*). The announcement question resolves per data type too: each data type's
shares are announced once, at that data type's cutover (0128 D8). The work continues as
workplan 0128 T5, where the machine, the grace period and rollback are designed per data type.

## T2 — the peak, recorded rather than recomputed

ADR-0014 bills the month's **peak** occupancy and wants the invoice to say so in words
(*"Medium — 6 paths at the same time on 12 August"*, `0014:79-80`). A peak cannot be recovered
after the fact from current state, so it has to be written as it happens: a per-tenant,
per-month high-water row, updated with max-semantics when a path activates.

Nothing like it exists. `usage_metric` is the closest shape
(`packages/managed/src/schema-managed.ts:45-69`) and is the wrong one twice: its writers
**replace** rather than accumulate (`usage-metering.ts:139-143`, `:186-189`), and its
`metric_type` enum has no member for occupancy.

**BUILT 2026-08-30.** Managed migration 0015 (`occupancy_peak`, keyed `(tenant, month)`
with a first-of-month CHECK) + `PgOccupancyPeakStore`. The recorder runs inside
`movePathsWithMapping`'s `active` branch — the SAME transaction as the activation, so a
committed activation cannot miss its peak — counts via `slotsHeld` (one authority:
`holdsASlot`, so `paused` counts), and raises strictly: a tie leaves the row alone, which
is what keeps `peak_at` the date the mark was SET ("on 12 August" is evidence). A BEFORE
UPDATE trigger refuses a lowering and any identity change **for every role** — 0014's
defence-in-depth — and `app_user` has no DELETE; the erasure purge (owner connection)
names the table in `PURGED_TABLES` so the receipt counts it. Two honest under-recordings,
both in the cannot-over-bill direction and written on the migration: concurrent
activations can each count before the other commits, and a month where nothing activates
writes no row even while paths run — so **T4 must call `recordCurrentOccupancy` as a
true-up for the month it is about to read**. Proved at the routes (peak rows read
directly after each press; recorder removal turned 4 tests red) and at the schema
(`occupancy-peak-under-rls.unit.test.ts`: trigger fires for the owner, RLS both
directions, tie/raise/zero-slot arms, the reader).

## T3 — the first-copy byte meter, append-only

The data axis counts each item's **first successful copy**, never falls, and ignores re-copies.
Today's number is a `SUM` over live rows including `'skipped'` and `'updated'`
(`migration-status-store.ts:182`), so it moves both ways: tombstone an item and the bytes leave
the total.

**0090's `byte_budget` is not this meter and must never be joined to it.** Its own migration
says so — *"the two must never share a query"* (`packages/ledger/migrations/0030_the_cap_we_now_count.sql:20-23`)
— and it is mechanically unusable besides: it **resets** every 24 hours
(`packages/ledger/src/pg-rate-budget.ts:165-176`), it is keyed `(tenant, provider)` rather than
by path or period, it deliberately has no RLS, and it is wiped at erasure. It is a good
*precedent* for writing a monotonic counter in one statement, and nothing more.

Two quantities are needed and only one exists as an idea: bytes **moved** (monotonic) and the
**allowance** the tier grants, which top-ups raise. Neither has a home.

**BUILT 2026-08-30 — the moved half; the allowance stays T6's.** The write point turned
out to exist already, in ONE place: every domain (mail included — `runShadowPass`
delegates) runs through `runDomainSync`, whose `created` branch is exactly ADR-0014's
"first successful copy" set — an item born `failed` that succeeds later still CREATES on
the target and lands there; an `adopted` item moved no bytes (the target already held
them — the lost-ledger recovery test pins that a reinstall re-charges nothing); a
rewrite re-copies bytes already counted. So the engine now reports **`firstCopyBytes`**
on every `DomainSyncResult` (and through `ReconcileResult` for mail) — a neutral pass
statistic, computed from the same `sizeBytes` the ledger row records, proved byte-exact
by sensitivity (100 extra body bytes surface as exactly 100). **The managed worker is
the only writer**: `run-delta-sync` and `run-full-sync` add each pass's number to
`bytes_moved` (managed migration 0016 — tenant-keyed, cumulative-ever, raise-only by
BEFORE UPDATE trigger for every role, no `app_user` DELETE, purged with the tenant and
counted on the receipt), which is hard rule 5 in one sentence: the appliance computes
the same number and ignores it. A source-level guard turns red if either job's flush is
deleted (the `mapping-updated-at` lesson — an omission has no behaviour to assert on,
and trigger.dev jobs have no cheap route-press). Honest under-counts, documented on the
migration: a worker crash between pass end and flush loses that pass's bytes and the
converged retry never re-earns them; NULL sizes contribute 0; no back-fill of history.
All three err in the customer's favour. **T4 reads `PgBytesMovedStore.total` — never a
live-row SUM**, which also retires findings 1–2's double-count as an invoice input.

## T4 — the tier calculator, and the third copy of the numbers

The numbers now exist twice: ADR-0014's table, and `site/prices.mjs` — guarded against each
other by `site/site.unit.test.ts:50-93`, which parses the ADR's own Markdown. A managed-side
calculator makes **three**, and it gets the same guard, structurally identical, or the drift
this project has already caught twice arrives in the one place that costs money.

`site/calculator.mjs:43-55` already implements the derivation correctly, including which axis
decided. It cannot be imported (`site/` depends on nothing in the workspace, deliberately —
0086 T7), so the managed one is a re-implementation whose agreement is proved by test rather
than by sharing.

**BUILT 2026-08-30.** `packages/managed/src/tier-calculator.ts`: `MANAGED_TIERS` (the third
copy), `deriveTier` (semantically identical to the site's — higher axis wins, `decidedBy`
names it, null past the table means "talk to us"), and `currentTier(db, tenantId)` — the
live derivation T5 will call: T2's true-up first (`recordCurrentOccupancy`, so a standing
fleet in a quiet month is counted the moment somebody asks), then the month's peak and the
meter's lifetime total, answered WITH the evidence (`peakPaths`, `peakAt`, `gbMoved`).
Three guards in `tier-calculator.unit.test.ts`, each proved by breaking: (1) ADR parity via
the same structurally-identical Markdown parse `site/site.unit.test.ts` runs — a one-euro
drift turns red; (2) an agreement grid driving both implementations over 13×15 boundary
points — a wrong-axis derivation turns three tests red; (3) `currentTier` against PGlite,
including the quiet-month arm and the past-the-table null. A PAST month's derivation is
deliberately not built here: the true-up can only write the month it runs in, so
period-close derivation belongs to T5's scheduled job, and the module says so.

## T5 — the invoice says the tier, and its evidence

One line: the tier, the peak that set it, and the date the peak happened. `invoice`
(`schema-managed.ts:73-110`) has nowhere to put any of the three; `metadata` could carry them,
and today it carries `costByDriver` (`invoice-generation.ts:126`) — **the per-driver breakdown
the amendment forbids from appearing on an invoice at all**. That field goes.

**Invoiced in advance** (2026-10-05, 0111 decision 6): the line's peak and date are those of the
month's first day, or of the move up a difference invoice is for.

## T6 — top-ups, step-ups and the floor

Published in ADR-0014, implemented nowhere: a top-up buys another data band for the tier's own
setup fee; a step-up charges only the **difference** in setup; the data axis never falls, so it
sets a floor; the path axis falls by itself. `tenant_pricing`
(`schema-managed.ts:279-285`) is the natural home for the agreement — untyped `jsonb`, already
pinned per tenant on first use (`packages/managed/src/tenant-pricing.ts:42-82`) — but it is one
row, overwritten, with no place for *setup already paid*, which a step-up-charges-the-difference
rule needs to be monotonic about.

**Since 2026-10-03 every step up is consented and paid for**, on the data axis too: at the ceiling
the customer chooses between moving up and a one-off top-up, nothing moves the tier without that
yes, and a month without it bills the tier it was on. Until the yes, **new first copies hold** at
the ceiling, announced with both prices, while updates and everything already copied carry on
(owner: *"Hold"*). ADR-0014, *Amendment 2026-10-03*. So T6 builds the yes and the hold as well,
and the Billing page's *What this puts you on*, which names the tier the data reached without a
yes, learns to say when the ceiling is reached, what waits, and the two ways on.

**And the preflight says it first** (owner, 2026-10-03: *"ok, you have a go"*). On the Start
step, managed only, the data already moved plus what the preflight measured for the migrations
being started is compared with the ceiling; past it, the step names both prices, and the
customer chooses then or starts anyway and chooses at the hold. It never blocks *Start*. A
crossing on the path axis asks before it starts. The public calculator shows the top-up beside
the bigger tier when data decides it, priced by whichever list is in force when it is built
(0152 T6 (d) brings the list without setup fees).

## T7 — extend the leakage guard before the table exists, not after

`apps/selfhost/src/no-managed-leakage.unit.test.ts` forbids the appliance's import graph from
reaching anything matching `pricing|tenant-pricing|usage-metering|invoice|invoice-generation`
(`:55`) — by **specifier name**, so even `packages/shared/src/pricing.ts` would fail, which is
the documented lesson at `:48-54`.

**But its table half is a fixed list of five** (`MANAGED_ONLY_TABLES`, `:198-207`). A tier,
peak or byte-meter table declared in `packages/ledger/src/schema-pg.ts` — which is exactly where
`scope_selection` lives, and where T1's lifecycle columns naturally want to go — would leave the
guard **green** while putting a billing table in the appliance's own type surface. The list must
grow with the tables, and the test's own comment (`:209-223`) says that is where the reason gets
written down.

## T8 — the free band, if acquisition wants one

**Decided 2026-09-24 by the owner: *"make the Tiny tier Free, no billing needed."*** Tiny
itself became the free band, rather than a sixth row below it: N is Tiny's own 250 GB, and
the site still publishes five tiers. The four questions below are answered in ADR-0014's
amendment of that date: the axis stays cumulative, free means no invoice, and the setup fee's
friction is gone, leaving the invite-only access grant as the brake. The text below is the
record from before the decision.

**Not decided (2026-09-08). Recorded here so it is not lost, with what is already known about its shape.**

The owner's words, 2026-09-08:

> *"i might for example look at a free tier up to x GB of traffic, just to get people onboard
> and having the smaller / lighter migrations for free."*

**It needs no new machinery.** `deriveTier` already answers with the smallest band that fits
both axes, so a free band is one more row at the bottom of `MANAGED_TIERS` —
`{ id: 'free', paths: 1, dataGb: N, setup: 0, monthly: 0 }` — and someone who exceeds N GB
*or* wants a second path becomes Tiny automatically. The three-copy drift guard then forces
ADR-0014, `site/prices.mjs` and `tier-calculator.ts` to agree about it, exactly as it does
for the other five.

**Four things to settle before it is a decision:**

1. **The axis is CUMULATIVE, not monthly.** ADR-0014's data axis counts each item's first
   successful copy, for ever. So "up to x GB of traffic" means *your first N GB, ever* — not
   an allowance that refills. That is the honest reading and also the one that cannot be
   farmed by starting again each month.
2. **What N is.** Small enough that it does not swallow Tiny (whose ceiling is 250 GB), large
   enough to cover the migration it is meant to make free. The indicative
   mail + contacts + calendar individual is ~8 GB (`INDICATIVE_PROFILES` v1, unmeasured).
3. **Free should mean NO INVOICE, not a €0 invoice.** A zero invoice still costs a payment
   instrument, a VAT treatment (0111 T3's per-buyer decision) and a bookkeeping row. An
   absent billing relationship costs none of them. This is the difference between a discount
   and a free tier, and it is an implementation decision as much as a pricing one.
4. **The setup fee is the only friction on the entry band.** Tiny's fee is not revenue at
   this scale; it is the thing that makes an unattended credentialed byte-mover cost
   something to start. Removing it removes that too.

**The alternative already on the table** is a scoped ENTRY BAND rather than a free one —
still a flat band, mail + contacts + calendar only — which buys a cheaper first yes without
anchoring the published price at zero. Either way this waits on T5: neither can be offered
while the invoice pipeline still prices per GB.

**What is already free, and worth saying louder before adding anything:** the preflight. It
reads the real accounts, counts what is there, and costs the customer nothing — it is the
existing low-friction first yes, and the pricing page already leads with it.

## Where the cost is

**Schema, mostly, and it is the expensive kind**: a lifecycle grain change touches the sync
job's reads, the cutover machine, and the start/stop routes. T1 is the whole plan's weather.

**Not money.** Nothing here needs a purchase, a provider, or a decision about VAT.

**In doing nothing:** the site quotes a model the code cannot bill, and the first customer is
the one who finds out. That is a reputational cost in the one place this product sells honesty.

## Not in this plan

- **Any change to what a byte is worth.** The prices are ADR-0014's; this makes the code able
  to speak them.
- **The scheduled invoicing job** that `invoice-generation.ts` believes exists. It should exist,
  and it should exist *after* the invoice says something true.
- **0090's byte budget.** Different meter, different question, never the same query.
- **The appliance.** It is never invoiced (ADR-0036), which is why none of this belongs in it.

## Corrections made while writing this

Every citation this plan leans on was re-read at HEAD, and the stale ones are **fixed in the
same commit** rather than left for the next reader to re-discover:

- ADR-0014 cited `apps/api/src/routes/migrations/index.ts:1122` for the `scope_selection`
  creation (twice — `0014:21` and `:364`), `:1329` for new mappings landing paused (`:657`),
  and `:2009` for the cutover refusal (`:320`). Now `:1421`, `:1395` and `:2086`.
  `docs/adr/OPERATIVE.md` is generated from the ADR's own operative section
  (`scripts/adr-operative.mjs`), so it was regenerated rather than edited.
- Workplan 0088 repeated all three of its own: `:1329` → `:1395`, `:1770` → `:1829` (the
  paused-mapping refusal), `:1942–1990` → `:2004–2054` (the discovery pair).
- `site/prices.mjs:11` named its guard as `site/prices.unit.test.ts`. That file does not
  exist; the guard is `site/site.unit.test.ts`.

A line number is a claim like any other, and a wrong one costs the next reader more than no
citation would — they follow it, land somewhere unrelated, and have to decide whether the
document or the code moved.
