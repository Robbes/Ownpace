# DAV sync guide — CalDAV (calendar), CardDAV (contacts), WebDAV (files)

The three DAV domains share one design, one idempotency model and one runner shape, so they share
one guide. Domain-specific behaviour is called out per section.

> Replaces `caldav-sync.md`, `carddav-sync.md` and `webdav-sync.md`, which were ~85 % identical
> boilerplate and all documented a `GenericSyncEngine` API that was **removed in PR #38**
> (workplan 0007). Their code samples no longer compiled against the tree.

## Architecture

Each domain pairs a **native TypeScript source connector** with a **target writer**, driven by a
per-domain runner over the shared `runDomainSync` loop, with the ledger enforcing idempotency:

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│  Source          │────▶│  runCalendarSync │────▶│  Target writer   │
│  (native TS)     │     │  runContactSync  │     │                  │
│                  │     │  runFileSync     │     │                  │
└──────────────────┘     └────────┬─────────┘     └──────────────────┘
                                  │
                                  ▼
                          ┌──────────────────┐
                          │  Ledger          │
                          │  (idempotency)   │
                          └──────────────────┘
```

No shell-outs: no vdirsyncer, no rclone. Pure TypeScript against the wire protocols.

| Domain | Source connector | Runner | RFCs |
|---|---|---|---|
| Calendar | `CalDAVSource` (`packages/connectors/src/caldav-source.ts`) | `runCalendarSync` | RFC 4791, RFC 6578, RFC 5545 |
| Contacts | `CarddavSource` (`packages/connectors/src/carddav-source.ts`) | `runContactSync` | RFC 6352, RFC 6578, RFC 6350 |
| Files | `WebdavFileSource` (`packages/connectors/src/webdav-source.ts`) | `runFileSync` | RFC 4918 |

Runners live in `packages/core/src/dav-sync.ts`; the shared loop is
`packages/core/src/domain-sync.ts` (see `docs/design/domain-sync.md` for the design rationale).

## Usage

All three runners take the same dependency shape and return the same result:

```typescript
import { runCalendarSync, runContactSync, runFileSync } from '@openmig/core';

const result = await runCalendarSync({
  tenantId,          // TenantId
  mappingId,         // MappingId
  source,            // CalendarSource  | ContactSource      | FileSource
  target,            // CalendarTargetWriter | ContactTargetWriter | FileTargetWriter
  ledger,            // Ledger
  cursors,           // CursorStore (optional — omit to force a full scan)
  concurrency,       // number (optional)
});

// DomainSyncResult
// { scanned, created, skipped, failed, drift }
```

`drift` counts source items absent on a later pass — potential deletions. They are **surfaced, never
auto-applied** to the target (arch doc §11.1, hard rule 2).

In practice you rarely construct these by hand: the worker builds them from the mapping row via
`buildDomainDepsFromMapping(pool, tenantId, mappingId, domain)`, and the self-host appliance builds
them from `mapping.json` via `runAllDomains`.

### When file bytes are read

`FileSource.listSince` is **metadata only**; `FileSource.fetch(item)` returns one file's bytes and
is called by the sync loop, once per item, inside its bounded concurrency.

The WebDAV source used to GET each changed file inline in its PROPFIND loop. That made every
download serial regardless of `concurrency` — only the uploads were parallel — and held a whole
folder's bytes in memory before anything was written. It also meant **discovery downloaded the
entire file corpus just to count it**, since `discoverSource` reuses `listSince` precisely because
it is supposed to be body-free.

A source that genuinely has the bytes already may still return them from `listSince`; the loop uses
them and does not re-fetch. What it will not do is substitute an empty file for missing content.

### Which domains run at the same time

`runAllDomains` groups the enabled domains into **lanes** (`planDomainLanes`) and runs the lanes in
parallel, sequentially within each lane. Two domains share a lane whenever they touch any of the
same hosts — source or target.

That rule exists because the domains are not independent. Calendar, contacts and files typically
land on one server, and a Nextcloud running its default SQLite is a single-writer database that
answers `database is locked` under concurrent writes (which is what `requestWithRetry` in the DAV
target writers is for). Mail usually lives elsewhere, so it overlaps the DAV work for free.

Domains whose endpoints cannot be resolved to a host share the first lane, so an unrecognised
config shape stays fully sequential rather than being guessed to be isolated.

## Idempotency

Same anchor in every domain: a stable **natural key** per item, hashed and stored with a
`UNIQUE (tenant_id, mapping_id, natural_key_hash)` constraint. A re-run finds the row and skips;
a changed `content_hash` drives an update. Re-running converges — no duplicates.

| Domain | Natural key | Notes |
|---|---|---|
| Calendar | iCalendar `UID` (+ `RECURRENCE-ID` for exceptions) | Case-insensitive per RFC 5545 §3.3.11 |
| Contacts | vCard `UID` | Case-insensitive |
| Files | Normalized path | See "Path normalization" below |

Helpers live in `packages/shared/src/hash.ts`.

## Incremental sync

- **CalDAV / CardDAV** use RFC 6578 `sync-collection` REPORT with a **sync-token**, falling back to
  **CTag** comparison when the server doesn't advertise sync-token support.
- **WebDAV** compares `getetag` / `getlastmodified` from PROPFIND.

Tokens are persisted per collection in `sync_checkpoint` via the `CursorStore`. Omit `cursors` to
force a full rescan.

**Rule**: a cursor is a CLAIM that everything up to it has been handled, so a FIRST read of a
collection — none held yet — that returns no items and no reported removals MUST NOT have its token
persisted. On a first read an empty answer is ambiguous (an empty collection, or a read that failed
to see what is in it) and the loop cannot tell them apart; storing the token turns the second case
into a permanent one, because every later pass asks "what changed since this token" and is
correctly told "nothing". A reported removal counts as having seen something (RFC 6578) and may
keep its place. Once a cursor EXISTS an empty answer is the ordinary incremental case and must go
on advancing, or every pass after the first re-lists the whole account. Found live 2026-09-11: five
Google calendars listed, five `sync-token` rows written, zero calendar items in the ledger, and
`calendar: 0 created, 0 skipped` reported on a fifteen-minute schedule for days.

**Rule**: a pass reports `collectionsListed` beside `scanned`, and a domain that listed collections
while scanning nothing MUST say so rather than reporting the same zeros an empty source produces.
"Copied nothing" and "had nothing to copy from" are different facts and the second is not a defect.
Three defects have now hidden in that ambiguity — the task domain that built file deps, E2E #168's
`tasks 0/4`, and the calendar wedge above.

## Domain-specific behaviour

### Calendar — recurring events

Handled per RFC 5545:

- **Master event** — the recurring definition carrying the `RRULE`.
- **Exceptions** — individual overridden instances, identified by `RECURRENCE-ID`.

Master and exceptions sync as **separate ledger items**, each with its own natural key
(master `UID`, plus `RECURRENCE-ID` for an exception). Generated display instances are not synced —
they're derived by the client from the master.

### Calendar — timezones

Source timezones are preserved: `VTIMEZONE` components travel with the event, floating times (no
timezone) stay floating, and recurring events keep their original timezone reference.

### Contacts — photos

vCard photos are either base64-embedded or a URI reference. Embedded photos are preserved as-is.
Be aware that some servers impose a per-vCard size limit, which large embedded photos can exceed —
such a failure surfaces as a failed item rather than being silently dropped.

### Files — path normalization

Paths are normalized before hashing so the same file is recognised across passes and platforms:
leading/trailing slashes removed, backslashes converted to forward slashes, repeated slashes
collapsed.

```
Documents\Reports\2024   →  Documents/Reports/2024
/Documents/Reports/2024/ →  Documents/Reports/2024
```

Collection paths are resolved per target account — see
`packages/engines/src/dav-collection-path.ts`.

### Every domain — a refusal names what WE sent, not only what the server said

**Rule**: When a DAV write is refused, the error MUST carry the server's own words
(`davRefusalBody`, #934) AND any structural defect visible in the payload we handed it
(`payloadDefects` in `packages/engines/src/dav-payload-defects.ts`). Appended, never substituted:
a well-formed payload adds nothing and the refusal reads exactly as it did.

Found live 2026-09-13. Two contacts out of 1,400 were refused five times each, and the whole of
what Nextcloud would say — legible, thanks to #934, and still useless — was *"TypeError — A type
error occurred. For more details, please refer to the logs."* The real message was in Apache's
log: `strtoupper(): Argument #1 ($string) must be of type string, array given`, from

```php
public function getClassNameForPropertyValue($valueParam)
{ $valueParam = strtoupper($valueParam);
```

which Sabre reaches as `getClassNameForPropertyValue($parameters['VALUE'])`. **An array lands
there when one property line carries the same parameter twice**, because that is what the MimeDir
parser produces for a repeated parameter. A vCard property carries exactly one VALUE type by
spec, so the second is not data — and a spec-compliant parser is entitled to refuse it.

Two things follow, and the second is the reason this is a READER rather than a repair.

- **Names may be reported; values may never be.** Property and parameter names come from a fixed
  vocabulary (`FN`, `TEL`, `VALUE`, `TYPE`, plus `X-` extensions); the value is somebody's phone
  number or address. That is the line between a diagnosis that can be pasted into an issue and a
  contact's details in a server log, and it is pinned by its own test.
- **The repair waits for a real refusal to name the shape.** Stripping the duplicate before the
  PUT would change the CUSTOMER'S content on a hypothesis — and the hypothesis was untestable,
  because the bytes live at the source, the refusal does not carry them, and nothing on the
  deployment could produce them. `caldav-target-writer.ts` already states the principle for its
  own diagnosis: *"a guess dressed as a diagnosis is worse than the raw refusal."*

**Rule**: the reader MUST unfold (RFC 6350 §3.2 / RFC 5545 §3.1) and MUST be quote-aware. A
parameter pushed onto a continuation line is the case most worth catching and is invisible to a
physical-line scan; and `TEL;TYPE="work;TYPE=home"` is ONE value, which a naive split reports as
a duplicate that is not there.

### Files — collections exist before the PUT that needs them

**Rule**: MKCOL is not recursive (RFC 4918 §9.3.1 — a missing ancestor answers 409, it does not
create one), so every collection along a path MUST be created in order, ancestors first, and every
MKCOL status MUST be read. `201` is the create and `405` is "already there"; anything else is a
refusal and must be thrown with the server's own words. A PUT into a collection that was never
made returns Sabre's `404 File with name /<parent> could not be located` — naming the PARENT — so
an unread MKCOL surfaces as every file under it failing to exist. Found live 2026-09-11: 87 files
under one nested folder, until the consecutive-failure tripwire stopped the pass.

**Rule**: Paths inside `WebDAVTargetWriter` are DECODED strings (`hrefRelativeTo` decodes what the
server lists), so a request URL MUST be built by percent-encoding each segment exactly once —
never by appending the path raw and letting the URL parser mend it. Node escapes a space, which is
why folders with spaces mostly worked, but it reads `#` as a fragment and `?` as a query and
leaves `%` alone: `Q&A #2 (50%).pdf` was PUT to an address the server could not resolve.

### Files — large files

A file above 8 MB (`STREAM_FILES_LARGER_THAN_BYTES`) crosses as a stream, hashed as it passes,
and is never held whole. How it reaches the target depends on its size and on the target
(`packages/engines/src/webdav-target-writer.ts`, `nextcloud-chunked-upload.ts`; workplan 0156):

- **Up to 64 MiB, or on a target with no upload area: one `PUT`**, with `Content-Length` and
  `If-None-Match: *` (create) or `If-Match` (rewrite with a strong version).
- **Above 64 MiB on Nextcloud: its chunked upload** — `MKCOL` of
  `…/dav/uploads/<user>/ownpace-<uuid>` with `Destination`, the file `PUT` there in numbered
  64 MiB pieces (`00001`, `00002`, …, each with its own `Content-Length`, `Destination` and
  `OC-Total-Length`), then one `MOVE` of `<upload folder>/.file` to the destination
  ([developer manual](https://docs.nextcloud.com/server/latest/developer_manual/client_apis/WebDAV/chunking.html)).
  The upload area is derived from the files URL (`/dav/files/<user>/` → `/dav/uploads/<user>/`),
  the same way the trashbin's is.

There was a "chunked upload" here before, above a `chunkSize` this page said defaulted to 10 MB.
It PUT the same URL repeatedly with `Content-Range`, which Sabre refuses on any PUT, it needed the
whole file in memory, and nothing in either edition switched it on: every large file went up as
one request. On 2026-10-03 the owner's four largest Dropbox files (1.3–4.5 GB) were refused with
`413` by the demo Nextcloud, whose Apache takes one request of at most 1 GiB
(`APACHE_BODY_LIMIT`), and parked as *"We could not classify this one"*.

**Rule**: a file sent in pieces MUST give the same answers as the single PUT. Nothing is at the
destination until the `MOVE`, which carries `Overwrite: F` on a create, so a path taken in the
meantime is refused with 412 and adopted or refused exactly as `If-None-Match: *`'s 412 is. A
rewrite with a strong version carries it as RFC 4918's tagged `If: <destination> (["etag"])`:
`If-Match` on that `MOVE` is checked against `.file`, not the destination (measured on
`nextcloud:34-apache`: the destination's own current ETag was refused with 412). The `MOVE`'s
`ETag` is recorded as the PUT's is, and the recorded hash is the whole file's.

**Rule**: a file sent in pieces is read ONCE per attempt and never buffered. One read of the
source goes through one hasher and is cut into pieces as it passes (`ChunkSlicer`), so the pass
holds a few of the source's own chunks, never a piece. A transient answer to a piece retries the
whole send from a fresh read, as `requestRebuilding` does for one PUT, never only the failed
piece: a second read of a source that changed would assemble two versions under one hash.

**Rule**: a failed upload leaves no partial file, and its upload folder is `DELETE`d best-effort;
the error that stopped it is the one surfaced. Nextcloud removes a folder left behind (a pass
killed mid-file) after 24 hours. A re-run starts a new upload under a new name.

**Rule**: whether the target has an upload area is decided ONCE per writer and said once in the
log. A files URL that is not Nextcloud's shape, or an upload area that answers its `MKCOL` with
403, 404, 405, 409 or 501, means one `PUT` per file, as before. Any other refusal of the `MKCOL`
fails the file with the server's words.

**Rule**: a `413` is said as what it is. The writer states `target_refused` with a sentence
naming the file's size and the limit on one request (Apache's `LimitRequestBody` /
`APACHE_BODY_LIMIT`, nginx's `client_max_body_size`, a CDN's upload limit), and parks the item for
a person (`markNeedsDecision`) rather than trying four more times: a limit answers the same on
every pass. `classifyFailure` reads `status 413` and its three reason phrases as `target_refused`
for every other writer.

**Rule**: a `507 Insufficient Storage` is a destination with no room left (since 2026-12-23). The
calendar and contact writers state `target_full`, `classifyFailure` reads it as that for every
other writer at the destination, and it is answered once: RFC 4918 §11.5 says the request *"MUST
NOT be repeated until it is requested by a separate user action"*, and the writers sent it five
times. The screens say the destination is full and what to do about it. The item is asked again on
later passes, as any refused item is, so a destination with room again takes it. A provider's limit
for a day keeps `quota_exceeded`, which resumes by itself.

**Rule**: a pass that could write nothing for want of room ends as `target_full` (since 2026-12-30),
however few items it had, so the migration's page, *Accounts* and the mail say it. Where anything was
written, what did not fit is its own item's failure. The first pass that writes something again gives
the items that had waited for a decision their tries back (`letInWhatWaitedForRoom`).

**Rule**: a server that is away gives no answer, or a 502, 503 or 504. It is met where a folder is made
ready, the top folder included, and that folder is then left out of the pass, with nothing counted
against its items (since 2026-12-30). Three in a row end the pass. So does a pass in which the server
answered for no folder, as `network`, which resumes by itself. An item's own `PUT` that is cut off stays
that item's try.

Not done: resuming a partial upload across passes (each attempt starts from the first piece), and
stopping mid-file at the pass deadline (it is checked between items).

## Target support

| Target | Calendar | Contacts | Files | Evidence |
|---|---|---|---|---|
| Nextcloud | ✅ | ✅ | ✅ | Reference target — all three integration suites and the e2e gate run against it |
| Stalwart | ❓ | ❓ | — | **Not verified.** Stalwart is the reference target for *mail* (JMAP/IMAP). Its DAV services returned 403/HTML in the only assessment we have (`dav-integration-status.md`, 2026-07-12); the DAV suites were subsequently pointed at Nextcloud instead, so no current evidence either way |
| Generic RFC-compliant DAV | ❓ | ❓ | ❓ | Should work by protocol conformance; untested |

Only claim what has been run: Nextcloud is the one target with real, repeated evidence across all
three domains.

## Scheduling and invitation mail on the target

A CalDAV target that implements RFC 6638 auto-scheduling will **send mail on
writes**: PUT an event carrying `ATTENDEE`s and the server invites them;
DELETE an organiser copy and it cancels. A migration triggers both, at scale
(workplan 0103; ADR-0043). The product protects itself in the object — every
`ATTENDEE`/`ORGANIZER` it writes carries `SCHEDULE-AGENT=CLIENT`, every DELETE
carries `Schedule-Reply: F` — and **measures** the target rather than trusting
it: `detectCaldavScheduling` reads the `calendar-auto-schedule` compliance
class with one OPTIONS request, API-only.

What it wrote is not what stands there: a server can drop that parameter, and
somebody can invite another guest in the new account. So since 2027-01-02 the
writer reads a copy right before it removes it, at every target
(`canMailSomebody`, workplan 0190). One that names a guest, or an organiser
other than the account itself, with neither `CLIENT` nor `NONE` on them stays,
and the answer is `kept_for_guests`. So does one that cannot be read. That costs
one GET for each appointment or task.

Where you also **run** the target, a global switch exists:

| Target | Off-switch | Verified from |
|---|---|---|
| Nextcloud | `occ config:app:set dav sendInvitations --value no` (invitations); `dav sendEventReminders` / `sendEventRemindersToSharedUsers` (reminder mail) | the `dav` app's own source: the iMIP plugin registers only when `sendInvitations` = `yes` (the default) |
| Stalwart (≥ 0.12.1) | scheduling `enable = false`, or the per-account permission | vendor scheduling docs + changelog |

**Both switches are instance-wide.** On a customer's LIVE server they silence
the customer's real users too — every genuine invitation, not just the
migration's. So this is a **migration-window decision an operator makes and
reverses deliberately**, never something this tool flips (hard rule 2's
spirit: no mutating somebody's server config on the way past), and never a
default. The object-level neutralising above is what protects a migration
into a server whose switches you cannot touch.

Reminders are usually *wanted* after a migration — people moved their
calendar to keep being reminded — so the reminder switches are for the
window only. Note also that Nextcloud skips reminders whose trigger is in
the past and skips invitation mail for events that already ended, so
imported *history* is quiet there by its own design; future events are not.

## Reliability

`CalDAVTargetWriter`, `CarddavTargetWriter` and `WebDAVTargetWriter` retry a write through
`dav-retry.ts`: up to five attempts, each wait twice the last with some jitter, when the server
returns **5xx**, 423 or 429. Two 5xx are final at the first answer: 501, which says the server does
not do this, and 507, which says it is full (above).

This exists for a specific, observed reason rather than as general resilience: Nextcloud defaults
to **SQLite**, a single-writer database that genuinely returns
`SQLSTATE[HY000]: General error: 5 database is locked` when calendar and contact syncs write the
same account concurrently (confirmed live during 0011 T7). The lock is transient, so a short
backoff is the proportionate fix — cheaper than requiring every demo deployment to run Postgres.

Anything else, and anything still failing after the retries, is **surfaced verbatim**
and counted in `failed` — never swallowed into an empty result (hard rule 9).

## Testing

Integration suites (Testcontainers Nextcloud, `pnpm test:integration`):

- `packages/connectors/src/caldav-source.integration.test.ts`
- `packages/connectors/src/carddav-source.integration.test.ts`
- `packages/connectors/src/webdav-source.integration.test.ts`
- Cross-domain idempotency: re-run a pass, assert `created === 0` the second time.

End-to-end, all four domains including a restart-resume idempotency gate:
`test/e2e/selfhost-restart-resume.e2e.test.ts` (see `docs/testing.md`).

## Reading a collection: the optimisation and the guarantee

RFC 6578 `sync-collection` answers *"what changed since this token"*. It is an
OPTIMISATION and a server may decline it, answer it emptily, or not implement
it at all. RFC 4791 §7.8 `calendar-query` and RFC 6352 §8.6 `addressbook-query`
answer *"everything that matches"*, and every server must support them.

> **Rule.** A source must never depend on `sync-collection` for correctness. If
> it does not answer, ask the query that has to be answered. `CardDAVSource`
> has fallen back since a Nextcloud address book rejected the report outright;
> `CalDAVSource` promised the same in its file header — "CTag fallback when
> sync-token not supported" — and had no code behind it until 2026-09-12.

> **Rule.** Two ways in, and the second is easy to miss: a **non-207**, and a
> **207 that carries nothing on a read with no cursor**. With a cursor,
> "nothing" is correct and common — it means nothing changed. Without one it is
> a claim that an entire account is empty, and a claim is not evidence.

> **Rule.** The fallback for a `sync-collection` that did not answer reports no
> cursor and no removals, and says so by returning `undefined` and `[]`. A
> `…-query` answers what matches, so there is no token to resume from and a
> deleted item is simply absent — calling that a removal report would turn "I
> cannot see it" into "the server told me it is gone". (When `sync-collection`
> DID answer and a later step falls short, below, its removals and token are
> its own and are kept.)

> **Rule.** A 207 whose members carry no data is a list of members to read, not
> "nothing" (workplan 0164 T2). RFC 6578 lets a server name a changed member by
> its href and ETag alone, and Google's calendars did exactly that when 0164 T1
> measured them, the removed ones with a 404. `CalDAVSource` reads those members
> with `calendar-multiget` (RFC 4791 §7.9), 50 hrefs a request, and hands each
> on under the href `sync-collection` gave, which is the href a later 404 names
> and `findBySourceRef` matches as a plain string. A multiget that falls short
> (a batch not answered with 207, a member answered without its data, a 404
> included, or left out) lists the calendar whole with `calendar-query` for that
> pass, keeping the removals and the token: the listing is newer than the token,
> so nothing is left out and nothing is retired unread. A 404 is not taken as
> "gone since the listing": a multiget that cannot find what `sync-collection`
> just named is as likely a fault of the multiget, and a member taken as gone
> while it is there is never copied. If it did go, the listing does not name it,
> and the next reading reports its removal.
>
> `CardDAVSource` had no such reading until 2026-12-23. It passed over a card
> named without its data and kept the token of the same answer, so the card was
> never copied; a first reading that named every card that way, and one removed
> card beside them, copied nothing, then or later. It lists the address book
> whole with `addressbook-query` instead, keeping the removals and the token, for
> the reason above. A token stored before that is still sent, and the address book
> listed whole beside it, once. Google's address books were seen to send their
> cards, and no token, so this was not theirs; which servers do it is not known.

> **Rule.** An object the source cannot read is handed over, never left out
> (2026-12-23). One with no UID, one whose reading breaks, and one that even the
> whole listing names without its data go back as `unreadableItems`: the href, the
> name where there is one, and why. The sync loop records each as a failure of
> that item. An object of another component is not one of them: its own data type
> reads it.

> **Rule.** A truncated answer is followed to its end (RFC 6578 §3.6). A 507 for
> the collection means a page, and only the last page's token stands for the
> whole reading. A reading whose pages do not end (a later page not a 207, no
> token to go on with, the same token back, more than 100 pages) is listed whole
> the same way, keeping what its pages reported. A server whose pages never end
> costs 100 REPORTs a pass before that. A page that gives no token, the last or
> one that cuts the reading short, keeps the token it was sent (second review of
> #2019): RFC 6578 has every answer carry one, a page that leaves it out has
> said nothing past the token it was asked with, and a later reading from that
> token names what this one did, and more. Dropped, the next pass would read the
> calendar whole with no token.

> **Rule.** The REPORT is the one T1 measured at Google: the token, then
> `sync-level` 1, then the properties, as RFC 6578 §6.1 orders them. A server
> that answers `sync-level` with a 400 is asked once more without it, and that
> reading goes on without it. The retry's answer stands, whatever it is (second
> review of #2019): a 400 to `sync-level` says nothing of the token, and a
> refused token in the retry's answer is read as one, below, rather than lost
> behind the 400. A server that refuses `sync-level` pays that one extra request
> for each calendar on every pass.

> **Rule.** A refused token (a 403 or 409 with `DAV:valid-sync-token`, RFC 6578
> §3.2) is dropped, and the calendar read again with no token, once, in the same
> pass, which the log says. Any other refusal of the first page lists the
> calendar whole. After a 5xx or a rate limit (a 429, or Google's 403 rate
> limit) it KEEPS the token it was sent: the server's trouble is for the moment,
> the listing is newer than the token, and the next pass asks from it instead of
> reading the calendar whole with none. After anything else it DROPS the token,
> and the next pass reads the calendar with none, as this source always did
> (second review of #2019). A 410, or a 403 that names no precondition, may be a
> stale token refused without `DAV:valid-sync-token`: kept, it would be refused
> on every pass, every pass would list the calendar whole, and no removal would
> be reported from that calendar again. Dropped, it costs one whole first
> reading, which at Google names the removals it still remembers, and which is
> safe for a recorded move (below). The token is read with its XML entities
> decoded, so one holding an `&` goes back as the server gave it.

> **Rule.** A 404 in an answer to no token is a removal like any other. RFC 6578
> §3.4 has a first reading name no removed member; Google named the removals it
> still remembered when T1 measured it. They are matched to the ledger by href,
> so one for an item this migration never copied finds no row and is passed
> over, and one for a copy it holds is reported, through the same gates as every
> reported removal. An existing Google migration holds no token (the whole
> listing never had one), so its first pass on this reader sends none, and the
> deletions made while it listed whole are in that answer and in no later one.

> **Rule.** A removal is never resolved for an item whose move under the same
> key a pass recorded (`resolveReportedRemovals`, refusal 5; review of #2019).
> A reading of the collection it left with no token names its old href as a
> removal long after the move, while the collection it went to, read with a
> token, names it no more: seen nowhere, the move was reported as the source
> removing the item, and applying that removed the only copy of a live event.
> A file moved by path is not such a move (its old row and its new one both
> hold the source's own id), and a removal reported by that id is a removal.
> What this leaves out, stated plainly: an item that moved and was then deleted
> where it went is not reported, since its new href is on no row.

> **Rule.** A collection's cursor is held for its removals only while one of
> them can become a deletion (`aRemovalCanBeReported`: it names a copy on the
> target, and not a recorded move). A removal of an href never copied resolves
> to nothing, and holding the cursor for it read the collection again from the
> same place on every pass a calendar stayed unreadable: at Google, whole, when
> it held no token. The cost that remains: while a calendar stays unreadable, a
> collection whose reading named the removal of a copy is read again from its
> held cursor on every pass, until a pass reaches every collection.

> **Rule.** One component per `calendar-query`. RFC 4791 §9.7.1 makes sibling
> `comp-filter`s a conjunction, so naming VEVENT and VTODO together describes a
> VCALENDAR containing both — no object anybody has. And `<C:filter>` itself is
> not optional (§9.5): the CardDAV sibling shipped without one and Google
> answered `400 … Request contains an invalid argument`.

Live 2026-09-12, mapping `0cc9a844`: five Google calendars, all five created on
the target by that same pass, `listFolders` naming them correctly — and
`calendar: 0 created, 0 skipped` with nothing thrown and no failure row. On the
same pass, over the same Google account and the same token, contacts read 1,227
cards, because CardDAV had the fallback and CalDAV did not. **That asymmetry
was the bug.** Contacts had the other half of it: its first pass read 0 cards
and its second read 1,227, and it only recovered because the cursor invariant
refused to store a token over an empty first read.

## Retrying a write whose body is a stream

Nextcloud's default SQLite is a single-writer database: several uploads into
one collection genuinely get `500 … database is locked`, and `dav-retry.ts`
exists to ride that out. A retry re-sends the request — which works for a
string or a Buffer and **cannot** work for a `ReadableStream`, because the
first send consumed it.

> **Rule.** A retried request must build its body per attempt, never capture
> one. `FileBody.open()` is the seam: it returns a fresh stream each call
> precisely so "start again" means something. Use `requestRebuilding(build)`
> for any body that is a stream; `requestWithRetry(options)` is for bodies that
> can be sent twice.

> **Rule.** The content hasher belongs to the attempt, not to the upload. A
> digest computed across a failed attempt and a successful one describes
> neither, and it is the value the ledger stores and §20 compares.

Live 2026-09-12: five photo uploads failed with
`TypeError: Response body object should not be disturbed or locked`, each after
one attempt. The mechanism written to survive the lock was the one turning the
lock into a permanent failure, and the server's real answer — which would have
said whether the 403s beside them were the same cause — was destroyed on the
way out.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `PROPFIND` returns 403 / an HTML page | DAV services not enabled, or the base URL points at the web UI rather than `/remote.php/dav` |
| Home-set discovery finds nothing | `current-user-principal` → home-set chain broken; check the account's principal URL |
| Items sync but land in the wrong collection | Collection path not namespaced under the target account — see `dav-collection-path.ts` |
| Second pass re-creates everything | Natural key unstable (e.g. UID case, or an unnormalized path) |
| A domain reports 0 items from collections that exist | The `sync-collection` REPORT answered 207 with nothing. Since 2026-09-12 both DAV sources check that with a `calendar-query` / `addressbook-query` and log which path answered — look for `[caldav]` / `[carddav]` lines in the run's events |
| `PUT` returns 404 naming a FOLDER, not the file | The parent collection was never created — an MKCOL whose status went unread, or a non-recursive one on a nested path |
| A large file fails with `status 413` — on Nextcloud, often `BadRequest — Expected filesize of N bytes but read … 0 bytes` | A limit on the size of one request, in the web server or a proxy in front of it: the Nextcloud image's `APACHE_BODY_LIMIT` (1 GiB by default), nginx's `client_max_body_size`, a CDN's cap. Above 64 MiB the writer sends Nextcloud pieces; a 413 on a smaller file, on a piece, or on a target with no upload area means that limit is lower than the request — raise it and press *Try again*. See *Files — large files* |
| `Response body object should not be disturbed or locked` on an upload | A retry re-sent a body that had already been consumed. The failure is OURS, not the target's — and it has replaced whatever the server actually said. See *Retrying a write whose body is a stream* above |
| A folder of Google Docs stops a whole pass | A policy refusal counted as a broken world; a decision-class failure must be parked, not counted toward the tripwire (`isDecisionError`) |
| A failed `PUT` in the ledger reads `status 500: <?xml version="1.0"` and nothing more | Nothing truncated it. Sabre's error document opens with over a hundred characters of XML declaration and namespace declarations, so any view with a width spends its budget before the first word of the reason. Since 2026-09-13 `davRefusalBody` unwraps it to `exception — message`; rows written before that date still carry the envelope, so read those with `SELECT last_error FROM item WHERE …` rather than through a table cell |
| The Nextcloud target answers nothing at all — `Empty reply from server`, no status code | PHP segfaulted on the request. `docker compose -f deploy/compose/managed.yml logs nextcloud` shows `AH00051 … Segmentation fault`; nothing reaches `nextcloud.log`, because a crashed child never writes its access line. Since 2026-09-13 `deploy/compose/nextcloud-php.ini` disables the tracing JIT that caused it — see *When it goes wrong* in `docs/managed-bring-up.md` for the bisection |
| *Failures* says an item *has no UID*, or that the server *did not send its contents* | The object on the source is not one CalDAV or CardDAV allows, or the server names it and withholds it. Open it in the old account and save it again there, or leave it behind. The next pass that can read it copies it and closes the failure |
| A domain reports `completed` with 0 created and 0 skipped, for ever | A cursor was stored past a first read that saw nothing — check `SELECT folder_path, cursor_value FROM cursor WHERE mapping_id = …`; deleting those rows makes the next pass re-read from the beginning |

## References

- `docs/design/domain-sync.md` — the per-domain sync design
- `docs/architecture/solution-architecture.md` §10 (idempotency), §11.1 (deletions as decisions)
- ADR-0005 (idempotency via ledger, non-destructive), ADR-0018 (JMAP primary, IMAP/DAV second)
- `docs/workplans/0007-multi-domain-sync-completion.md` — the slice that shipped these domains
