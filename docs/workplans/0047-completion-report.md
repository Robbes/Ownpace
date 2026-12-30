# Workplan 0047 — the migration completion report

> **In one line:** The migration completion report: one Markdown document of what moved, what awaits a decision and what was removed, assembled by `buildCompletionReport` with a queue-derived verdict, served by both editions and downloaded from the mapping hub.

## Status — 2026-12-30 (update this block at the end of every session)

**2026-12-30: the report names what was not copied, and says why.** The mail that says a migration is
finished (0189 T22) says of what was not copied: *"The report says which ones, and why."* The report
counted. *Migrate without it* takes an item off the page of failures, and the report then had it as a
number, with no name and no reason. *Finish* is refused while something waits for a decision, so at the finish
that is all there is to name: nothing told the person which items to fetch from the old account by hand.
- **Which, and why** (`Ledger.listNotCopied`): by data type and by the reason the last refusal was filed
  under, with the whole count of each and its first 200 items by name, each with its folder. *What is
  confirmed, item by item* names every one of a longer list.
- **The reasons in a few words**, in both languages and in one place (`WHY_NOT_COPIED`), so the page and
  the file cannot say two things. The app's own sentence for each says what to do next, and in a report on
  what was decided nothing is left to press.
- **While a migration runs** it names what a decision left behind. What still fails has a page of its
  own, with the presses. Once the migration is finished nothing tries those any more, so they are named too.
- **Of an account the person connected themselves** it says why and how many, and no name (ADR-0035
  decision 5). The mail then promises only why.
- **The press says where the item can be found from then on**: *"It stays in the report."*
- **The finished page links the report**, in the reader's language. It had the file alone, in English.
- **No migration.** The rows have kept the name, the folder and the reason all along.
- **Tested** from the press to the report on both editions, on PostgreSQL for the account of a person, on
  paper and at a phone's width in the browser suite, and the mail's sentence against the report itself.
- **The managed gate presses *Finish* each night**, on the migration whose new account it fills up (0110):
  refused while something waits, and then, once the check has passed without the one that was left behind,
  done, mailed, and reported with that one. It had never pressed that button; the appliance's own
  end-to-end test does.

| Task | Status | Evidence |
|---|---|---|
| T1 the shared builder | ✅ **Done 2026-08-16** | `packages/shared/src/completion-report.ts`: `buildCompletionReport` (pure — inputs in, document out) + `renderCompletionReportMarkdown`. The verdict is DERIVED, never hand-set: `complete` only when every enabled domain completed AND no queue holds an open item; a skipped domain is a scoping decision, not unfinished work. 8 unit tests pin the verdict logic, the queue counts (open vs acknowledged, relocations vs plain moves, unconfirmed deletions excluded) and the Markdown. |
| T2 both editions serve it | ✅ **Done 2026-08-16** | Managed: `GET /api/migrations/{id}/completion-report` (operating-routes; receipts counted as the `applied` section — every destructive outcome landed on one). Appliance: `GET /mappings/{id}/completion-report`, same builder, NO `applied` section — its applies are synchronous and recorded in the run log, and the document SAYS so instead of showing zeros that would read as "nothing was ever removed". OpenAPI path documented (drift lock). |
| T3 the download | ✅ **Done 2026-08-16** | The mapping hub gains one link: "Download the completion report (Markdown)" — client-side blob download, `completion-report-<id>.md`. EN/NL. |

## What this is

Every number on this document already lives on some screen — per-domain status, the three
queues, the receipts. What was missing was ONE document, assembled at a moment in time,
saying **what moved, what is waiting on a decision, and what was removed on whose
decision** — the deliverable a consultancy hands a customer at handover, and the closing
checklist an owner reads before calling a migration done.

## The one decision

**The verdict cannot say more than the queues allow.** `complete` requires every enabled
domain completed AND zero open moves, deletions and undecided failures. A closing document
that reads "done" over an open queue would be precisely the silence the queues exist to
prevent — so the middle state, `complete with decisions pending`, says what is true: the
copying is finished, the migration is not closed until the questions are answered.
