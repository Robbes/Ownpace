# Workplan 0183 — The site's visits over time

> **In one line:** The visit count kept one GoAccess report per release of the site, so no trend ran across a deploy: the same daily run now also keeps totals per day and per ISO week in one file beside the reports, and draws a page of the trends from it, totals only.

## Status — 2026-12-22 (update this block at the end of every session)

**2026-12-22: a count with nothing new to count, fixed (T6).** Live's first count by hand after
alpha.37's deploy stopped with exit 1: the site's new container had served nobody through the public
name yet, so the run added no line, and the merge then read a file that was never made, blaming
`totals.tsv`. No day reached the database, though the ten-minute count had written today and
yesterday. One visit to the site let the count through, and every day `totals.tsv` keeps was
written. `site-visits.sh` now makes the file, empty, before the merge;
`scripts/a-visit-count-that-kept-the-visitor.unit.test.ts` holds it, and failed first on the old
script with live's own words.

**2026-12-21: T6 built: the day totals into live's database, and today's every ten minutes, for
the support page's numbers (0184 T4).** The owner, before go-live: *"Also do a small stats in the
UI: i need it before golive to have some idea of number of visitors. Also record them for the www
site (if you did not do so already)."*, and the same day: *"I want live stats, not just with each
deploy."* `site-visits.sh` writes each day of `totals.tsv`, its visits, page views and pages not
found summed over the reports, into `site_visit_day` (managed migration 0073) once `totals.tsv`
and `trends.html` are written; `site-visits.sh --today` writes only today's and yesterday's day
rows and no file, and `box-checks.sh` runs it every ten minutes on the timer live already has, a
count that fails being one line in its journal. The support page's *Numbers* card shows the last
28 days. Totals only, as §4.5 says: the published privacy text is unchanged, and the take-down in
docs/managed-bring-up.md deletes the rows. `scripts/a-visit-count-that-kept-the-visitor.unit.test.ts`
holds it (13 new cases failed on the script before; all 79 pass after, the SQL it sends among them,
run on both migration chains), and `scripts/a-disk-that-says-it-is-filling.unit.test.ts` the box
checks' part (7 new cases, failed before). Live counts into its database from the deploy of the
release that carries this; the days before come in at the first daily run after it, from
`totals.tsv`.

**2026-12-05: T1 to T4 built, for alpha.29.** `deploy/compose/site-visits.sh` keeps
`totals.tsv` and draws `trends.html` beside the reports, at every run of the duty `visits` and
by hand; `scripts/a-visit-count-that-kept-the-visitor.unit.test.ts` holds it (13 of its cases
failed on the script before, every case passes after). Left: T5, after the owner has looked at
a report's format on the box. Live draws its first page at the first daily count after the
deploy of the alpha that carries this; the totals start that day (the reports hold the days
before, and T5 would bring their visits per day into the file).

## 1. Why

Privacy §4.5 counts visits to `www.ownpace.eu` from the site's server log, as totals that
identify nobody (privacy 1.3, the owner, 2026-10-05). `site-visits.sh` does it with GoAccess,
handed no address and no text a visitor or a link chose, and keeps GoAccess's HTML report of
totals, one per container of the site: a deploy recreates the container and its log, so each
report covers one release's time on the site. Releases come every few days, so each report holds
a few days, and nothing showed a week against the one before. GoAccess's own way to keep totals
across runs, `--persist`, keeps a fingerprint per visitor and per day, and is never used
(the script's header).

## 2. Decision

The owner asked how a running total would work and what it would show (2026-12-05), and on
seeing it explained, in their words: *"I however do want to see trends. Not only insights per
deployment/restart"*. After a sketch of the page with made-up numbers: *"Yes, build that."*

## 3. Design

- **Counted from the same lines.** The run reads the container's log a second time, through the
  same filter that feeds GoAccess, into a counter (`COUNTER`, in POSIX awk for the machine's
  mawk). Nothing of the log, and nothing the filter wrote, is put on disk; the counter writes
  totals only.
- **What is counted.** A page view is a GET answered 200 or 304 of a path ending in `/` or
  `.html`. A visit is one of the filter's numbers with one browser string, on one day, that
  opened a page; the site it came from is that of its first page that day, by name, with none and
  the site's own name as `(no source)`; its browser and its system are one of a fixed list of
  names (Edge, Opera, Samsung Internet, Firefox, Chrome, Safari; Android, iOS, Windows, macOS,
  ChromeOS, Linux), or `(other)`. Robots count nowhere: a fixed list of words in the browser
  string, and a request with none. Not found is a 404.
- **Per day, and per week for names.** Per day of the log: visits, page views, pages not found.
  Per ISO week: page views per page, visits per site, browser and system, and a name under 3 in
  a week is counted under `(other)`. Names go by the week and not the day, because a page or a
  site seen once in a day says when that one visit was; the reports keep hours, the totals do not.
- **One file, by report.** `~/.persistent/<project>/site-visits/totals.tsv`: tab-separated
  period, report, kind, name and count, sorted, with a comment header. The report is the name of
  the report of the container the line was counted from. A run replaces, group by group (a
  period, a report, a kind), what its own containers counted, unless a group's total went down,
  which only a log that lost its start can do (`MERGE`), and leaves every other line as it was.
  So a deploy's day adds up from two reports, running twice writes the same bytes, and a day the
  log no longer holds keeps its count. A file with a line of another shape is not written over:
  the run fails, naming it.
- **One page.** `trends.html`, drawn from the whole file at every run (`TRENDS`): the newest day
  shown is the run's own date in UTC, less one. Visits a day over the last 7 days against the 7
  before, page views, pages per visit, the totals since the first day counted; each day of the
  last 8 weeks, with a 7-day average and the days a release went live; week by week; the pages
  and the sites of the last 4 whole weeks, each with its 8 weeks and its change on the 4 before;
  phone or computer, browser, Dutch or English pages; pages not found. Static, no script, nothing
  loaded from elsewhere, every name escaped, light and dark. With too few days or weeks it says
  so, from when.
- **Printed:** the two paths and the file's number of lines, never a count of visits.
- **Into live's database** (2026-12-21, T6). After both files, each day of the file, summed over
  its reports, into `site_visit_day`: visits, page views, not found, when counted. One upsert in
  one transaction, psql as the image's owner in the stack's `postgres` service; a day's numbers
  never go down. `--today`, every ten minutes from `box-checks.sh`: only today's and yesterday's
  rows, merged with what `totals.tsv` keeps, today's written even with nothing in it yet, and no
  file at all. Printed: the number of days, or the days, never a count.
- **Privacy.** Totals, as §4.5 says, kept as long as the site runs, as §9's row for the visit
  totals says; the take-down in `docs/managed-bring-up.md` deletes the directory. The text
  visitors read does not change; the internal note beside §4.5 names the two files (outside the
  words pinned to the policy's version). A file of totals keeps less than a report: no hours, and
  no name seen fewer than 3 times in a week. Question 21 of the lawyer's briefing (a total of one)
  covers both.

## 4. Tasks

| # | Task | Status |
|---|---|---|
| T1 | The counter: the log read again through the filter, totals per day and per ISO week, robots out, names under 3 in a week under `(other)` | ✅ 2026-12-05 |
| T2 | The merge into `totals.tsv`: by group, a total that went down kept, a file of another shape not written over, the same bytes on a second run | ✅ 2026-12-05 |
| T3 | `trends.html` from the whole file: the tiles, the days, the weeks, pages and sources, systems, browsers and languages, not found; a short history said as such | ✅ 2026-12-05 |
| T4 | Tests (13 failing before), the script's header, the runbook, the bring-up, the privacy note, the changelog | ✅ 2026-12-05 |
| T5 | Bring the visits per day of the reports already on the box into the file, once, after checking a report's format there (GoAccess's report holds its data inside the page) | 📋 the owner's look first |
| T6 | The day totals into live's database at each run, and today's and yesterday's every ten minutes (`--today`, from `box-checks.sh`), for the support page's numbers (0184 T4) | ✅ 2026-12-21 (#2450) |

## 5. Open questions

1. **T5.** The reports already on live hold the days before this ships. Their visitors per day
   can most likely be read from the data GoAccess puts inside each report; that is checked on a
   report on the box before anything is built.
