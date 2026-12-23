# Workplan 0180 — Four plans, and the room past Large

> **In one line:** The owner decided on 2026-11-24 that there are four plans, Free, Small, Medium and Large, and that past Large is *contact us*: the tables, ids and words in English and Dutch, managed 0069 for a pick of Extra large, and the operator's room past Large for one organisation.

## Status — 2026-12-23 (update this block at the end of every session)

**2026-12-23, records: L2 is merged.** #2417 merged on 2026-12-21 at 19:09 UTC (`33fa9b9d`), once
the owner had read its Dutch that evening (0139's Status, 2026-12-21), and is in alpha.37, which
live runs since the morning of 2026-12-22 (0132). L3 stays the owner's.

**2026-12-19: L2 built, not merged.** The owner, asked on 2026-12-19 whether the parked wording
changes go in now or after the lawyer, answered *"D: yes and now"* (0139's Status, 2026-12-19).
The Dutch terms name the free plan *Gratis* in §6 and §8, where they said *Free*, as the Dutch site,
app and mails do; §6's bullet opens *Gratis is gratis*, as the pricing page does. Nobody has
accepted any version of the terms, so they stay 1.0, edited in place, and no tester is asked
again. The English terms are unchanged but for their *Last updated* line. Built, not merged; the
owner reads the Dutch in the pull request first. L3 stays the owner's.

**2026-12-12: L1 merged for alpha.32.** Managed 0071 merged at 22:07:19 UTC as #2364 (`e0e4cee3`),
with 0173 T2 and 0164 F13; its E2E runs are in 0173's entry of the same day. Before the merge, an
operator's read-only count on live and on the OTA stack found no row of `xl` in the four tables. The
deploy reads live once more before its copy is taken, and the readers still read a stored `xl` as
Large.

**2026-12-07: L1 built, not merged.** On `claude/ownpace-public-readiness-y7orc6-a32-one-way-batch`, from `main` at `856e04f6`, one draft pull request
for alpha.32's one-way batch with 0173 T2 and 0164 F13. Managed 0071 first counts the rows of `xl`
in `data_allowance`, `tier_pick`, `contract_withdrawal` and `credit_draw`; if any holds one it
refuses, before any constraint is touched, with the count per table, and the runner rolls the file
back. Otherwise it replaces each CHECK under its own name: `free` (picks only), `small`, `medium`,
`large`. No row is deleted or moved. The readers still read a stored `xl` as Large. Proved over
PGlite: `the-plans-refuse-extra-large.unit.test.ts` (a database with no `xl`: the four CHECKs
narrowed, a pick and a yes of `xl` refused, one of Large taken) and
`the-room-past-large.unit.test.ts`, which now runs the chain to 0070 and then shows 0071 refusing
the three yeses of `xl` that 0069 kept, *"data_allowance 3, tier_pick 0, contract_withdrawal 0,
credit_draw 0"*, with the CHECKs and the rows as they were. Both chains also applied on a
throwaway PostgreSQL (`scripts/local-pg.sh`).

**The read before the merge, for alpha.32's deploy sheet.** Read-only, a count per table and
column and no row's content. The last line is 0164 F13's, for ledger 0076. Two runs of the same read-only SQL, each block complete on its own. Every count must be 0.

1. **Live**, from its checkout:

```bash
cd ~/ownpace-live
docker compose -f deploy/compose/managed.yml --env-file deploy/compose/.env exec -T postgres \
  sh -c 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
BEGIN TRANSACTION READ ONLY;
SELECT 'data_allowance.tier_id = xl' AS what, count(*) AS n FROM public.data_allowance WHERE tier_id = 'xl'
UNION ALL
SELECT 'tier_pick.tier_id = xl', count(*) FROM public.tier_pick WHERE tier_id = 'xl'
UNION ALL
SELECT 'contract_withdrawal.tier_id = xl', count(*) FROM public.contract_withdrawal WHERE tier_id = 'xl'
UNION ALL
SELECT 'credit_draw.tier_id = xl', count(*) FROM public.credit_draw WHERE tier_id = 'xl'
UNION ALL
SELECT 'apply_receipt: (mapping, key, action) queued more than once', count(*)
  FROM (SELECT 1 FROM public.apply_receipt WHERE state = 'queued'
         GROUP BY mapping_id, natural_key_hash, action HAVING count(*) > 1) AS twice;
ROLLBACK;
SQL
```

2. **The OTA stack**, from its checkout. This branch's E2E (managed) applies ledger 0076 and managed 0071 to that stack's databases before the merge, so this run must read all zeros before that E2E run is dispatched:

```bash
cd ~/ownpace-managed
docker compose -f deploy/compose/managed.yml --env-file deploy/compose/.env exec -T postgres \
  sh -c 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
BEGIN TRANSACTION READ ONLY;
SELECT 'data_allowance.tier_id = xl' AS what, count(*) AS n FROM public.data_allowance WHERE tier_id = 'xl'
UNION ALL
SELECT 'tier_pick.tier_id = xl', count(*) FROM public.tier_pick WHERE tier_id = 'xl'
UNION ALL
SELECT 'contract_withdrawal.tier_id = xl', count(*) FROM public.contract_withdrawal WHERE tier_id = 'xl'
UNION ALL
SELECT 'credit_draw.tier_id = xl', count(*) FROM public.credit_draw WHERE tier_id = 'xl'
UNION ALL
SELECT 'apply_receipt: (mapping, key, action) queued more than once', count(*)
  FROM (SELECT 1 FROM public.apply_receipt WHERE state = 'queued'
         GROUP BY mapping_id, natural_key_hash, action HAVING count(*) > 1) AS twice;
ROLLBACK;
SQL
```

**Of a copy** (the owner's decision, 0180 L1): the copy alpha.32's deploy takes is of live's databases at that moment, so alpha.32's deploy sheet reads live once more, with the first block, in its read-only checks right before the take.

A count above 0 does not need the deploy to find it: 0071 or 0076 refuses at the API's start,
changes nothing, and the API of alpha.32 does not start. Not run on live or the OTA stack here:
that is the operator's.

**2026-12-06: L1 decided for alpha.32.** The owner answered a numbered list on 2026-12-06 with *"1 yes, 2 yes, 3 now, 4 yes, 5 yes, 6 later, 7 yes, 8 yes"*. Item 1, *"1 yes"*: the CHECKs of
`data_allowance`, `tier_pick`, `contract_withdrawal` and `credit_draw` are narrowed to refuse `xl` in
alpha.32, after an operator's read of live and of a copy shows no row holds it. It ships in one
one-way batch with 0173 T2 (the unread `allow_apply_deletions` dropped) and 0164 F13 (one queued
apply job per row). Not built yet. L2 and L3 stay the owner's.

**2026-11-30, released in `v0.2.0-alpha.25`.** The tag names C, `e3b52379`, made at 18:17:31
UTC (0146). Live gets the four plans with its deploy from alpha.23, one-way for 0069, planned for
2026-12-01. L1 to L3 stay later steps.

**2026-11-30, merged as #2260 (`a0382c0a`), for alpha.25.** CI was green on its head,
`68e785dc`, the integration tests and the migration lint among it, which the build could not run.
E2E (self-hosted, postgres) and (self-hosted, pglite) passed on `2fe0570d`, and carried over: the
one file `main` and the branch both changed after them is the generated workplan index. E2E
(managed) ran last, on `68e785dc`, and passed; it applied managed 0069 to the acceptance stack.
The owner read the new Dutch the same day and approved it as written, *Gratis is gratis.* and
*extra ruimte* included. A deploy that carries it is one-way: the managed chain gains 0069.

**2026-11-30, built, not merged.** On `claude/ownpace-public-readiness-y7orc6-a25-four-plans`,
from `main` at `c839c7a7`. T1 to T7 are built. Proved off the stack: the whole `unit` project
(the API, the worker, the managed and shared packages, the ledger, the site and the scripts), the
whole `unit-browser` project (the web app), the type checks, the lint of every changed file, and
the docs checks. Six single breaks of the new code each turned a new test red: Extra large read
as no plan, the room left out of the paths, the room left out of the grant-link limit, a moved
pick left at €80, a yes of Extra large given no room, and the Billing page's sentence for the
room. Managed 0069 is proved over PGlite, over a database that holds picks and yeses of Extra
large (`the-room-past-large.unit.test.ts`). squawk 2.74.0, the build `migration-locks.yml`
pins, checked by its sha256, read all 142 files of both chains (`migration-locks-report.mjs`):
on 0069 it reports the lock and statement timeouts (the runner sets the lock timeout) and
`prefer-bigint-over-int` on its two integer columns, as on 0028; report only. **Not proved
here:** the integration tests, which need Docker (the purge's grant on the new table is in
`a-system-role-that-is-not-the-owner.integration.test.ts`, and two seeds name Large where they
named Extra large), and Atlas's lint, which needs Docker too. The new Dutch is listed for the
owner's reading before merge.

**Two choices, said here for the owner's reading.**

- **The CHECKs keep accepting `xl`** (L1, below). Nothing writes it: each writer takes a plan the
  code offers, and every route that takes a plan answers a pick, a yes or a year of `xl` with 409
  and writes nothing. Narrowing a CHECK is not needed for correctness, so 0069 deletes, drops and
  narrows nothing, and the narrowing is a later step.
- **A yes to Extra large without a pick gets the room too.** 0069 gives the Alpha's room to an
  organisation whose `data_allowance` names `xl` as a plan (a move up), not only to one whose
  `tier_pick` does: its yes reads as Large, so without the room it would lose what it agreed to.
  The expected count on live is zero for both: no yes or pick is taken during the Alpha.

**What the owner may still want to look at.**

- **The legal texts are not changed** (`site/legal/`; a change there is a new version that every
  tester accepts again, `site/legal/README.md`). None names Extra large or five plans. The Dutch
  terms name the free plan *Free* in Dutch text: `site/legal/terms.nl.md` lines 143, 144 (twice),
  146, 147, 149, 188 and 191 (L2).
- **An invoice line keeps the English name** (L3). The words on an invoice's line are the owner's
  of 2026-10-05 (`month-invoice-words.ts`, `yearLine`; workplan 0111) and are not changed here: a
  Dutch line reads *Ownpace Medium, oktober 2027: …*. The mails name the plan in the mail's
  language (*Ownpace Middel* in a Dutch order confirmation or credit notice), as the Dutch pages
  do, so a Dutch mail that quotes an invoice's line now names its plan in Dutch where the invoice
  says it in English.
- **Workplan 0174's Status block** (2026-11-26) says the site's prices keep their English names.
  The owner's decision of 2026-11-24 says Dutch names in Dutch copy, and this plan follows it: the
  Dutch site, app and mails say Gratis, Klein, Middel and Groot. A request link still carries the
  English name (`?tier=Large`), which the request form matches whatever its language.

| Task | Owner | Status | Notes |
|---|---|---|---|
| T1 The record | builder | ✅ Merged 2026-11-30 (#2260) | ADR-0014, *Amendment 2026-11-30*: the operative table has four rows, *"Past Large: talk to us"* with the operator's room, the sentence that Large and Extra large include real engagement struck, and the top-up kept. `docs/adr/OPERATIVE.md` regenerated, the ADR index's row, solution architecture §16, and this plan. |
| T2 The tables | builder | ✅ Merged 2026-11-30 (#2260) | `MANAGED_TIERS` (`tier-calculator.ts`) and `site/prices.mjs` have four rows; `BEYOND`, where *contact us* starts, is the last row's: Large's 24 and 6 TB. The guards parse ADR-0014's table whatever its length, and the calculator's inline script's CSP hash moved with it (`deploy/compose/www-nginx.conf`). |
| T3 Ids and managed 0069 | builder | ✅ Merged 2026-11-30 (#2260) | `TierId` and `PaidTierId` are the four and the three; a stored `xl` reads as Large (`tierIdOfRecord`, `paidTierIdOfRecord`), in the data ceiling, the pick, the year, the withdrawal and the month's invoice. The web app's types, the request form (four plans), and `openapi.yaml`'s enums; its `info.version` is unchanged. Managed 0069: a pick of `xl` becomes a pick of Large at €40, by UPDATE, after the room below is written for it with the former plan and its price in its note. |
| T4 The room past Large | builder | ✅ Merged 2026-11-30 (#2260) | `ceiling_override` (managed 0069), built like `grant_link_allowance`: RLS enabled and forced, the NULL-safe policy, `app_user` SELECT only, the purge's DELETE (`PURGED_TABLES`). `ceiling-override.ts`; each ceiling is the higher of the plan's and the room's, bands on top. Read by the path ceiling, the question at *Start*, the data ceiling, the Billing page and the grant-link limit; the tick reads none. `operator.sh ceilings` shows, sets (until a day or until cleared) and clears it, each change with an audit row (`docs/managed-bring-up.md`). `LIVE_LINKS_PAST_THE_TABLE` is Large's 24. Ending the Alpha clears 0069's rows (`docs/ending-the-alpha.md`, step 4). |
| T5 The top-up stays | builder | ✅ Merged 2026-11-30 (#2260) | Another band of the plan's data for its monthly price, once; on Large 6 TB for €40; none on Free. Where the words named Extra large they say Large, or *contact us* past it. |
| T6 Words, English and Dutch | builder | ✅ Merged 2026-11-30 (#2260); the owner read the new Dutch that day and approved it as written | Four plans, and *contact us* past Large, on the site, in the app, in the mails and in the guides (`docs/grant-links.md`, `docs/managed-bring-up.md`: as many as your plan runs migrations at the same time). Dutch copy names the plans Gratis, Klein, Middel and Groot (`copy.mjs`'s `tierName`, the app's `tierName`, `tierNameIn` for a mail); the ids and the English names stay. Beside it, `docs/ending-the-alpha.md`'s check 5 says Free's 150 GB, where it said 250 GB. |
| T7 Tests | builder | ✅ Merged 2026-11-30 (#2260) | Five-tier and `xl` pins moved to four. New: no `xl` in `MANAGED_TIERS`, the site's prices or the API's enums; each route refuses a pick, a yes or a year of `xl`; history with `xl` is read as Large; the room's table, reader, ceilings, grant-link limit and end (`the-room-past-large.unit.test.ts`, `operator-ceilings.unit.test.ts`); 0069 over rows of Extra large; the Dutch names on the Dutch pages. |
| L1 Narrow the CHECKs to refuse `xl` | builder, operator | ✅ **Merged 2026-12-12** (#2364, managed 0071); decided 2026-12-06 for alpha.32 | The owner, 2026-12-06: *"1 yes"* (Status): in alpha.32's one-way batch with 0173 T2 and 0164 F13, once an operator's read of live and of a copy shows no row holds `xl`. `data_allowance`, `tier_pick`, `contract_withdrawal` and `credit_draw` (managed 0037, 0044, 0049, 0056) accept `xl`. A later migration may narrow each, once live is seen to hold no row naming it, after a copy is taken before that one-way deploy. Until then the readers keep reading `xl` as Large. |
| L2 The free plan's name in the Dutch terms | owner | ✅ **Built 2026-12-19**, merged 2026-12-21 as #2417 (`33fa9b9d`), in alpha.37: the owner, *"D: yes and now"* (Status) | `site/legal/terms.nl.md` says *Gratis* in §6 and §8 since 2026-12-19, in place under 1.0, as nobody has accepted any version (*was:* says *Free* in Dutch text; changing it is a new version of the terms, accepted again by every tester). |
| L3 The plan's name on a Dutch invoice line | owner | ⏳ The owner's call | Kept in English with the owner's invoice words of 2026-10-05; the mails say it in Dutch. |

## 1. What the owner decided on 2026-11-24

1. Four plans: Free, Small, Medium and Large. Extra large goes. Past Large: *contact us*, and the
   owner quotes it. No price, floor or amount past Large is published.
2. Large is unchanged: 24 migrations at the same time, 6 TB, €40 a month and €240 a year. Free,
   Small and Medium are unchanged.
3. Dutch names in Dutch copy: Gratis, Klein, Middel and Groot. The ids (`free`, `small`,
   `medium`, `large`) and the English names stay.
4. The top-up stays: one more band of the plan's data for the plan's monthly price, once, and
   none on Free.
5. A year paid ahead stays credit.
6. An organisation that picked Extra large during the Alpha becomes a pick of Large, with an
   operator override at 50 migrations at the same time and 15 TB until the end of the Alpha.
7. The room past Large is given by the operator for one organisation: an override of the path
   and data ceilings, until a date or until cleared.

## 2. Managed 0069

`packages/managed/migrations/0069_four_plans_and_the_room_past_large.sql`, one transaction:

1. Creates `ceiling_override`: one row per organisation, `paths` (1 to 1000), `data_gb` (1 to
   1,000,000, decimal GB), `until` (NULL until cleared), `set_by`, `set_at`, `note` (at most 200
   characters); the foreign key to `tenant` cascades on delete; RLS enabled and forced; the
   NULL-safe tenant policy; `app_user` may only read it; `ownpace_system` may read `tenant_id`
   and delete, for the purge.
2. Writes one row, at 50 and 15 TB with no day, set by `managed migration 0069`, for each
   organisation whose `tier_pick` names `xl`, and for each whose `data_allowance` names `xl` as a
   plan. Its note starts *was xl until the four plans* and keeps the former plan's price.
3. Moves each pick of `xl` to `large`, at €40, with UPDATE: the row keeps its id, who picked and
   when. Left at €80 it would be the latest price agreed for Large, and a month would bill Large
   at €80 (`priceOfTier`).

It deletes no row, drops no column and narrows no constraint. Rows naming `xl` in
`data_allowance`, `contract_withdrawal` and `credit_draw` stay as written. Expected on live: no
row of either kind, so 0069 creates the table and changes nothing else.

**Undoing it.** As every migration, it adds a file to the chain, so a deploy that carries it is
one-way in the deploy's terms: the way back is the copy taken before it. By hand, each
organisation whose pick moved has a room row (`set_by = 'managed migration 0069'`) whose note
names the former plan and its price. The moved pick keeps its id, who picked and when, but not
the former plan, so an organisation with more than one pick could not be told apart by its rows
alone; none is expected. The table can be dropped once nothing reads it.

## 3. During the Alpha

Neither ceiling holds during the Alpha (`holdsAtCeiling`): the path ceiling and the question at
*Start* hold nothing, the data ceiling is read only to show it, and no yes, pick or year is taken
(409 `nothing_charged_during_the_alpha`). So the room changes nothing a tester sees until the
Alpha ends, and a tester above 24 at the same time or 6 TB keeps running. Past Large, the usage
screen says *contact us* and names no plan.
