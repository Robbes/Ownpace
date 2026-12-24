# Workplan 0184 — The numbers the operator reads

> **In one line:** What Ownpace counts for its owner's own insight, and where: the service's totals from live's database by `operator.sh numbers`, counts only and private; no counting in the app's or the website's pages; what `/metrics` is and is not; and the owner's decisions of 2026-12-05.

## Status — 2026-12-24 (update this block at the end of every session)

**2026-12-24: the card reads its numbers again when somebody comes back to it, for alpha.43.** Its
own description said so, but the app keeps an answer for five minutes, and within those the
operator saw the count of today as it was. And the table's unfinished day has a space before *so
far*: a screen reader, and a table copied elsewhere, had *Mon, Dec 21so far*.

**2026-12-21: T4 built, the numbers on the support page.** The owner, before go-live: *"Also do a
small stats in the UI: i need it before golive to have some idea of number of visitors."*, and the
same day: *"I want live stats, not just with each deploy."* Support's first screen has a *Numbers*
card: the website's visits a day for the last 28 days from live's database (workplan 0183 T6),
today so far among them, counted every ten minutes, and the blocks `operator.sh numbers` prints.
`GET /api/support/numbers` reads two support views of managed migration 0073 in a READ ONLY
transaction. Who may read is the views' operator predicate: anybody else reads no row and is
answered 404. It records no support read, as the Alpha's overview on the same screen records
none: the numbers are of nobody. Decision 3 stands, nothing counts in the app's or the website's
pages: the card shows what the server's log and live's database already hold, and decision 5 too,
the card says the numbers are private. `apps/api/src/routes/support-numbers.unit.test.ts` (8
cases, all failing before; the fixture of the command's own test gives the same numbers through
the route) and `apps/web/src/components/SupportNumbers.unit.test.tsx` (7, its file failing to load
before).

**2026-12-05: decided, and T1 to T3 built for alpha.29.** The owner asked what Ownpace can count
for its owner's insight that fits what it already runs. Six choices were put to them; on
2026-12-05 they said yes to the visits over time (*"Yes, build that"*, decision 2, workplan
0183) and then, of the rest as advised, in their words: *"Yes, I am happy with that, but deliver
it before tomorrow morning. And i waive the nights and all waiting. Work paralel and
autonomous"*. That settles decisions 1, 3, 4 and 5 below as advised. Decision 6, a lawyer's read
of the visit totals, is not decided: it stays question 21 of the lawyer's briefing (privacy, §4.5
and §9), asked when the briefing goes out.

| Task | State | Note |
|---|---|---|
| T0 This plan | ✅ Written | This file. |
| T1 `operator.sh numbers` | ✅ Built 2026-12-05 (alpha.29) | S. Decision 1. `apps/api/src/scripts/operator-numbers.ts`; `an-operator-reads-the-numbers.unit.test.ts`. |
| T2 The decisions written down | ✅ Written 2026-12-05 | S. Decisions 3, 4 and 5, here and in the runbook. |
| T3 The runbook and the changelog | ✅ Written 2026-12-05 | S. docs/operator-runbook.md, *The service's own numbers*. |
| T4 The numbers on the support page | ✅ Built 2026-12-21 (#2450) | S. `GET /api/support/numbers`, managed migration 0073, `SupportNumbers.tsx`; the website's days from 0183 T6. |

## 1. The decisions

The advice that went with each is beside it; the owner's yes was to the advice.

1. **`operator.sh numbers`: the service's own totals, read at the machine.** Yes. Access
   requests, organisations, members, migration runs and checks of a migration, each by state, in
   all and over the last 30 and 7 days, with the organisations and memberships an operator is in
   counted beside them, so the owner's own tests are not read as testers. It reads live's
   database over the owner connection, in one READ ONLY transaction, and prints counts only (§2).
2. **The website's visits over time.** Yes: workplan 0183, the running total and the trends page
   beside the site's per-release reports.
3. **No counting in the app's or the website's pages, for now.** (a), as advised: no script, no
   pixel, no event sent from a page, on the app or on www.ownpace.eu. What the owner learns comes
   from the server's own log (0183) and live's own database (decision 1). The privacy text says
   *"There is no analytics tracker on the application or on this website"* (§5), and that stays
   true. A page signal, should one ever be wanted, is a decision of its own and a change to the
   privacy text first.
4. **`/metrics` is not an analytics source.** Advised as "the appliance's only", and read in the
   code on 2026-12-05, that is not what is true, so this records what is. Both editions serve
   `GET /metrics`, unauthenticated, with the same counters (`renderMetrics()`, workplan 0026 T3
   row 19, the owner's decision of 2026-08-05): the appliance for its owner, and the managed API
   on its own port, 3001, which managed.yml publishes on the machine's loopback (`API_BIND`,
   which would add another address, stays empty on a real box), and which the web app's proxy
   never forwards (it forwards `/api/*`; docs/managed-bring-up.md, *Ports*).
   It carries counts and durations of the process, no address, folder or organisation. Nothing on
   live reads it today, and nothing here changes it: it is the processes' health, not the
   service's numbers, which decision 1 reads.
5. **Live's numbers are private.** Yes. What `operator.sh numbers` prints, and every count read
   from live's database or the site's visit totals, is the business's own: never in an issue, a
   pull request, a commit, the public repository or the business repository, and never quoted in
   a public record. A public record says that a count was read, and when, not what it was. The
   command says so on its second line.
6. **A lawyer's read of the visit totals.** Not decided: question 21 of the lawyer's briefing.

## 2. What `operator.sh numbers` reads, and what it never does

```bash
cd ~/ownpace-live && ./deploy/compose/operator.sh numbers
```

| Block | Counted by state | The 30 and 7 days count from |
|---|---|---|
| Access requests | `open`, `granted`, `declined` | when it was sent |
| Organisations | `active`, `closed`, and any other state there is | when it was made |
| Members | `active`, `invited`, `removed`, … | when they joined, or were let in or invited while they have not joined |
| Migration runs | `queued`, `running`, `succeeded`, `failed`, `cancelled` | when it was queued |
| Checks of a migration | `running`, `done`, `failed` | when it started |

The state is today's: a run queued three days ago that failed is under `failed` in all three
columns. Beside the organisations and the members it counts the ones an operator is in, by
subject or by address, as `operator.sh testers` recognises an operator.

- **Counts only.** Every statement selects a state and counts, or a single count: no name, no
  address, no organisation's name and no id is read, so none can be printed. The test holds every
  statement to that, and the printed lines to having none of the fixture's names or addresses.
- **Read only.** One connection, one transaction begun READ ONLY and REPEATABLE READ, rolled back:
  Postgres itself refuses a write, and every count comes from one snapshot, so the lines add up.
- **At the machine, over the owner connection.** The tables it counts carry FORCE ROW LEVEL
  SECURITY keyed on one organisation at a time. A connection those policies apply to would count
  nothing, so it is refused before anything is counted, as `testers` refuses it.
- **Private** (decision 5), and said so in its output.

## 3. Proved

`apps/api/src/scripts/an-operator-reads-the-numbers.unit.test.ts`, 9 cases, against PGlite with
both migration chains: the counts per state and window on a fixture placed in days before a fixed
moment; the operators' own organisations and memberships, by subject and by address; the printed
lines; no name, address, organisation or id in the output, nor in any column a statement selects;
a write refused inside the command's transaction; an empty database said plainly; `app_user`
refused before anything is counted; an argument refused before anything is read. Every guard
under `scripts/` passes, among them `a-verb-three-files-have-to-agree-on`, which reads the
operator's three files, and `sql-a-value-is-put-into` (0178 G2): each statement is written out
whole, and the moment of the read goes as a parameter.
