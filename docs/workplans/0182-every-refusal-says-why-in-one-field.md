# Workplan 0182 — Every refusal says why in one field

> **In one line:** A refusal says why in `message` in 330 answers and in `reason` in 180, and `error` holds a code in some and a sentence in others: one sentence field and its Dutch, `error` always a code, one writer for every refusal, the appliance and the worker's own faults, and the owner's eight decisions.

## Status — 2026-12-30 (update this block at the end of every session)

**2026-12-30: a provider that refuses our own application is a fault of ours too (T10, for
alpha.55).** An account connected with a button brings no application of its own. It uses this
service's (ADR-0041), and at Microsoft the secret of that one ends on a date. A provider answers
`invalid_client` then, and those words read `auth_expired`. So on that day each organisation with
such an account would have been mailed that its sign-in had ended, with a button that is refused in
the same way. Its migrations would have been tried once a day from then on. Found by reading, before
it happened to anybody.

- **Built.** The token requests at Google, Dropbox, Microsoft and Cirrux ask whose application was
  refused (`token-refusal.ts` in `@openmig/connectors`). If it is this service's own, the refusal
  states `fault_on_our_side`. So nobody is mailed, the migration keeps its pace, the pages say that
  there is nothing to change, and the log has the provider's words under the reference.
- **One thing more than another fault of ours:** the pass is not tried again after five seconds. The
  answer is the same then.
- **Not touched.** An application a connection brought is its owner's to mend, and reads as before.
  So does everything on an appliance, whose settings are its owner's own.
- **Proved.** `our-own-application-refused.unit.test.ts` reads each provider's answer, on both
  editions. The whole pass runs on the in-process database, and on a real PostgreSQL with a mail
  server in `a-pass-that-tells-its-organisation-it-stopped.integration.test.ts`: three failed passes
  and the digest write to nobody, and a sign-in that ends after it is told as ever.
- **Not proven:** a real refusal by a provider. The codes are read from their documentation.

**2026-12-24: two more have their Dutch (for alpha.44, merged in #2511).** Both are on the list that
the entry below ends with.

- *A refused removal on Moves.* A refused *Remove the old copy* says the dictionary's Dutch for its
  code, after the press and on the receipt, as a refused delete does on *Deletions*. One rule serves
  both pages (`refusedRemovalWords`, which the entry below names `refusedDeletionWords`). An English
  reader reads the gate's own words, as before.
- *A migration that is not there.* Twenty-two doors of the API wrote *Mapping not found* out by
  hand, and the appliance said *Unknown mapping.* at all of its doors but one. Each server says it
  in one place now, in both languages, and `scripts/a-migration-that-is-not-there.unit.test.ts`
  keeps it there. The operator's own door stays in English, as its page is (ADR-0013).
- *Found beside them.* The create door refuses a migration to an account whose last *Test* found
  that it does not take a data type. That refusal quotes the measure, and both have their Dutch
  since the same day (0174).

**Still without a Dutch half, among others:** a data type that cannot be stopped or resumed, a
change to a migration that is refused, and a decision about a row that is no longer open
(`move_not_found`, `deletion_not_found`, `failure_not_found`).

**2026-12-23: refusals a Dutch reader met in English have their Dutch.** The shape is as this plan
left it; these answers had no `messageNl`, or a screen did not read it.

- **At the API.** *Start*: past cutover, a withdrawn grant, and a grant or a password still missing,
  with the sentence that it starts by itself. *Sync now*: paused, and a withdrawn grant. *End* and
  *Keep copying*: all of theirs, the one over open failures among them
  (`pathEndingRefusalReason`), on the appliance too. A hold for which the operator typed no
  sentence. The rate limit of the request form, and a token that is refused.
- **In the web app.** Five places read a refusal with no language named, and showed the English
  beside which the Dutch had come: `refusalWords` now reads in the screen's own language. A refused
  *Delete it here too* says the dictionary's Dutch for its code, as a run's list of the same rows
  does (`refusedDeletionWords`), and the English as served. A fault on our side is said as
  `answer.fault` there and on the link pages too, with its reference.
- **And both halves say the same.** The English of *Start* after the switch and of *End* and *Keep
  copying* on what does not run named the state by its code, and *Sync now* named a route. *Start*
  has one sentence for both editions (`AN_ENDED_MIGRATION_IS_NOT_STARTED`), and a request nobody
  signed in no longer speaks of a header.
- **Still without a Dutch half, among others:** a data type that cannot be stopped or resumed, a
  change to a migration that is refused (`revision_refused`, `lifecycle_refused`,
  `cutover_refused`), a refused removal on *Moves*, and a migration that is not there. What an
  operator types for a hold is shown as typed, and an operator's own screens are English
  (ADR-0013).

**2026-12-12: two tests no longer read a random reference as a leak** (#2377, merged at 23:29:24 UTC
as `6432b3b8`). `a-run-that-failed-on-our-side` and `a-door-whose-enqueue-failed` hold a fault of
ours to our own sentence and check that it names nothing of our database, its port `6432` among it.
The reference the sentence carries is the first eight hex digits of a random UUID, and on 2026-12-12
`6b764322` held `6432`, which failed #2360's CI once on a sentence that leaked nothing. Both now
match the port as a whole number. No product code changed.

**2026-12-02: T7 and T8 built, for alpha.28, the last of 0182** (#2310). Every reader of a
refusal reads the one shape and nothing else: `serverMessage`, `refusalWords`, the link pages'
`refusalSentence`, the Delete-all panel and the permissions download read `message` and
`messageNl`, no longer `reason`, the rate limit's old `reasonNl`, a validation's `details` or
`error` as a sentence; a body with no `message` is said as one with no body, and
`DecisionRefused` has no `reason` or `reasonNl`. The managed smoke reads a refused decision's
`message`, and the E2E library already read it. The appliance's three 500s, which T4 left in
their old shape, answer the API's: its catch says its sentence as `message` under `unhandled`,
the API's catch's code, where it said it as `error`, and an apply press's
`removed_not_recorded` as `message`, where it said `reason`, through a 500 case of the
appliance's writer (`writeFault`) on rules now shared with the API's (`faultBody`). Both guards
are at their target: the API's lists no refusal written in place, and the appliance's names each
fault call and no exemption that says an old field. The web shows the appliance's fault in its own sentence, which sends its owner to its log, and
says `answer.fault` for the API's fault sentence alone (the owner, 2026-12-02, in their words
*"a"*). No new words, in either language. T8: the
CHANGELOG says which fields went and what to read instead; ADR-0049's operative rule, the i18n
boundary, the runbook's apply section and the description's one prose line say `message`. What
is no refusal keeps its fields (D7). Left: nothing of 0182; E2E on all three lanes runs on the
last pull request, as §8 asks.

**2026-12-02: T10 built, for alpha.28** (#2309, after #2303): a fault of ours is filed under a
twelfth category, `fault_on_our_side`, stated by what threw it and never read off its words: our
own database failing, as `isOurDatabaseFailing` tells it (a pass's status row and event in both
editions, an item's row, the check's own fault), and what a run keeps as a sentence of ours
(`isAFaultOfOurs`, T6), on the operator's log page. Our own database refusing our role (28P01) is
no longer `auth_expired`; a target's expired grant still is. The owner decided the same day, in
their words: *"1. 'een van beide accounts' suggests two accounts. Maybe one has more, so change
into 'een van uw accounts' (take care of the je and u). Further: approved 2. Approved 3. a 4.
a"*. What each number meant, as it was put to them:

1. `failure.faultOnOurSide`, the remedy on the progress page. As approved, the English following
   the same reasoning, since *either* says two as well: *"Something went wrong on our side, not
   at any of your accounts, so there is nothing for you to change. It carries on once we have put
   it right; if it stays, send it to us with the reference."* With *u*: *"Er ging bij ons iets
   mis, niet bij een van uw accounts, dus u hoeft niets te veranderen. Het gaat verder zodra wij
   het hebben hersteld; blijft het zo, stuur het dan naar ons met de referentie."* With *je*: *"Er
   ging bij ons iets mis, niet bij een van je accounts, dus je hoeft niets te veranderen. Het gaat
   verder zodra wij het hebben hersteld; blijft het zo, stuur het dan naar ons met de
   referentie."* No page says the *je* form yet: the progress page is the member's, which says
   *u*, and the informal layer holds only what a person's own pages say.
2. `view.failure.faultOnOurSide`, the line for someone who only follows a migration: *"Something
   went wrong on our side, not at any of your accounts. It carries on once it is put right."*
   With *u*: *"Er ging bij ons iets mis, niet bij uw accounts. Het gaat verder zodra het is
   hersteld."* With *je*: *"Er ging bij ons iets mis, niet bij je accounts. Het gaat verder zodra
   het is hersteld."*
3. Retrying: (a) at the normal pace, self-healing, as a rate limit; (b) slower and slower, as for
   something only the person can fix. **(a)**: `fault_on_our_side` is in
   `SELF_HEALING_CATEGORIES`, and a reconnect does not press *Sync now* for it.
4. The Check page (T9, #2303): (a) keep the existing `answer.fault` sentence; (b) a new sentence
   naming the data type. **(a)**: T9 stands as built, and #2303 needs no change.

**The same day, what a fault of ours keeps** (also in #2309). The owner: *"3 and 4: yes"*,
where 4 was: *"When our own database fails, the progress page now gives the right advice, but
under it still shows the database's raw error text (e.g. 'password authentication failed for
user …'). Your D5 (a) says a fault of ours is stored as a sentence of ours with a reference; this
place was missed. Advice: fix it in alpha.28 (no new Dutch needed: the existing 'fault on our
side' sentence with a reference replaces the raw text, the error goes to the log)."*

- **What is kept.** A failure filed `fault_on_our_side` keeps `faultOnOurSide`'s sentence with the
  reference its error is logged under (`textToKeep` in `@openmig/core`). A data type's status row
  and the run's log keep it under the event's reference, in both editions. An item's row keeps it
  under a reference of its own. A refusal keeps its words.
- **Where it is shown.**
  - The progress strip shows the reference on its own line, as before.
  - The Failures page's *Send it to us* carries the reference, read from the sentence.
  - For an account a person granted, the sentence is not withheld: it names nobody's files.
  - No new words.

**2026-12-02: T3 done and T5 built, for alpha.28** (#2302, then #2305). Groups 1 to 5a landed
together in #2302. Group 5b moves the last refusals the API wrote in place:

- the doors every request passes;
- `serverFault`'s 500, which becomes the writer's 500 case (`writeFault`, taken only by
  `server-fault.ts`), with the three configuration 500s beside it;
- the id reader's own default, and an `/api` catch-all.

The membership refusal has a code, `not_a_member`, which the web now signs a dead session out
by. A refused token says its code's sentence, *Invalid token* or *Token expired*, whichever
verifier refused it; the verifier's own words, which the issuer's refusals said, are in the
API's log (§3). The writer's guard lists no refusal written in place, its ceiling 0. T5 gives the
description one `Error`. Left: T4 (the appliance), T7 and T8 (the old fields dropped, and the
docs), and T10, which waits for the owner; T9 is built (#2303, below).

**2026-12-02: T9 built, for alpha.28** (#2303): a data type the check could not measure
because our own database failed is said in the sentence every fault on our side is said in,
with a reference, as `FAULT_ON_OUR_SIDE_<type>`, told by `isOurDatabaseFailing`, the rule T6's
catch-alls ask too; the Check page says it as it says every fault of ours, `answer.fault`, in
the reader's language. T10 waits for the owner: a category of its own needs words on every
screen that says a category, in English and Dutch, and a side of the backoff.

**2026-12-01: T6 built, for alpha.28** (#2292, merged after alpha.27's tag): the worker's two
catch-alls keep a fault of ours as the sentence every fault on our side is said in, with a
reference, and a refusal as before (§2.5, D5 (a)); our own database failing to connect is told
by a tag the tenant scope sets. Its review found two more places a fault of ours is said as
something else: T9 and T10, for alpha.28.

**2026-12-01, planned and decided; T1 and T2 built (#2291, below).** Written from `main` at `ed23a698`
(alpha.27's C) and merged in alpha.27, on the owner's words of that day: *"Can you add these to
27?"* and *"I waive the waiting and nights"*. The work it plans is alpha.28's, as the owner
decided earlier the same day, when offered one field for the API's error messages: *"2 not yet,
in next alpha"*. The worker's own failed scan, which 0006 §Y left for alpha.28 to go with the
API's one error field, is T6 here. The owner decided D1 to D8 (§7.2) the same day, all as
advised: *"0182: all advised"*. **What that sets, in one line:** `message` and `messageNl`
carry the sentence and its Dutch, `error` is always a code, and the 46 `reasonNl` become
`messageNl` (D1 to D3); no alpha answers both fields, the API and its readers changing together,
group by group (D4); a fault of the worker's own is stored as a sentence of ours with a reference
(D5); the appliance moves with the API in alpha.28 (D6); explanations in answers that are not
refusals stay (D7); and the order is §7.1's, the guard and the reader first (D8).

| Task | Owner | State | Note |
|---|---|---|---|
| T0 This plan | planner | ✅ Written | This file. What it measured is in §2. |
| T1 One writer for a refusal, and a guard that every refusal goes through it | builder | ✅ Done 2026-12-01 in #2291, for alpha.28 | S. `writeRefusal` (`apps/api/src/write-refusal.ts`); the guard lists today's 571 in 47 files by file and count, the list only shrinking. |
| T2 The web's one reader reads both Dutch fields | builder | ✅ Done 2026-12-01 in #2291, for alpha.28 | S. `serverMessage` says `reasonNl`: the rate limit's 429 reaches a Dutch reader in Dutch (§2.4). |
| T3 The API's refusals moved to the writer, route group by route group | builder | ✅ Done 2026-12-02 in #2302 and #2305, for alpha.28 | L, in about five pull requests (§7.1), and an `/api` catch-all that answers an unknown path through the writer, where an unmatched `/api/*` got Express's HTML 404 (`apps/api/src/index.ts`). Group 1 (migrations) in #2294. Group 2 (billing) in #2295. Group 3 (the link holders' pages) in #2297. Group 4 (tenants, members, support and the smaller routes) in #2298. Group 5a (connections, the problem reports and the reports of an unreadable answer) in #2299. The five, each reviewed in its own pull request, land together in #2302, so CI and E2E (managed) run once on their combined state. Group 5b in #2305: the doors every request passes, `serverFault`'s 500 as the writer's 500 case (`writeFault`, which only `server-fault.ts` takes) with the configuration 500s, the `/api` catch-all, the id reader's own default (`id_not_found`, which no route relies on) and the membership refusal by its code (`not_a_member`); a refused token in its code's sentence, the verifier's words in the log; the guard lists no refusal written in place, its ceiling 0. |
| T4 The appliance's refusals | builder | ✅ Done 2026-12-02 in #2306, for alpha.28 | M. Every refusal the appliance writes goes through a writer of its own (`apps/selfhost/src/write-refusal.ts`), on the API's rules, now one function both writers call (`refusalBody`, `@openmig/shared`); its guard finds none written another way, and names the answers from 400 up that are no refusals. Its 500s follow group 5b in a follow-up. |
| T5 The description: one `Error`, its siblings, and Schemathesis | builder | ✅ Done 2026-12-02 in #2305, for alpha.28 | S. `Error` requires `error`, a code, and `message`, with `messageNl`, `details` and a door's own fields beside them; its siblings carry the same pair, and no refusal is described with `reason`, `reasonNl` or `hint`. `openapi-spec.unit.test.ts` walks every answer from 400 up; Schemathesis's nightly run reads every refusal against it. |
| T6 The worker's two catch-alls: a fault of ours stored as a sentence with a reference | builder | ✅ Done 2026-12-02 in #2292, for alpha.28 | S to M. 0006 §Y's leftover. `whatTheRowKeeps`, held by `a-run-that-failed-on-our-side.unit.test.ts`. |
| T7 The web's other readers, and the old fields dropped | builder | ✅ Done 2026-12-02 in #2310, for alpha.28 | M. `serverMessage`, `refusalWords`, `linkRefusal`, the Delete-all panel and the permissions download read `message` and `messageNl` only (`api.unit.test.ts`, `refusal-words.unit.test.ts`, `link-refusal.unit.test.ts`); the appliance's three 500s through its `writeFault`, `unhandled` for its catch (`faultBody`, `@openmig/shared`); the smoke reads `message`. |
| T8 Docs and the changelog | builder | ✅ Done 2026-12-02 in #2310, for alpha.28 | S. The CHANGELOG's entry for whoever reads an answer; ADR-0049's rule, `docs/i18n-prose-boundary.md`, the runbook's apply section and the description's prose line. |
| T9 A scan's data type that could not be read quotes our own database's error | builder | ✅ Done 2026-12-02 in #2303, for alpha.28 | S. T6's follow-up under D5 (a), found in #2292's review. A data type our own database failed on is `FAULT_ON_OUR_SIDE_<type>`, said in our sentence with a reference the log and the operator's log page carry, told by `isOurDatabaseFailing`, the rule T6's catch-alls ask too; held by `a-data-type-that-failed-on-our-side.unit.test.ts` and, on a real ledger, `a-scan-whose-own-database-timed-out.integration.test.ts`. |
| T10 The operator's category for a fault of ours | builder | ✅ Done 2026-12-02 in #2309, for alpha.28 | S. T6's follow-up under D5 (a), found in #2292's review. A twelfth `FailureCategory`, `fault_on_our_side`, stated by what threw it (`categoryOfWhatThrew` in `@openmig/core`, `isAFaultOfOurs` in the worker): our own database refusing our role (28P01) is no longer filed `auth_expired`, whose remedy is *Reconnect*; a target's expired grant still is. Its two sentences are the owner's (Status, 2026-12-02), and it keeps the migration's cadence. On their *"3 and 4: yes"* the same day, a failure filed so keeps our sentence with its reference, not the error's text (`textToKeep`). Held by `a-fault-of-ours-filed-as-ours.unit.test.ts`, `a-pass-our-own-database-failed.unit.test.ts` and `a-fault-of-ours-on-the-operators-log.unit.test.ts`. |

**2026-12-01: T1 and T2 built, in #2291, for alpha.28.** `writeRefusal`
(`apps/api/src/write-refusal.ts`) writes the one shape and refuses a code that is no code or the
answered status's own name, an empty sentence, a 500 and the old fields.
`every-refusal-goes-through-the-writer.unit.test.ts` lists the 566 refusals written in place in 45
files (§2.1's 571, less five answers that are no refusals, named) and 23 answered another way, each
list's total held to a ceiling that T3 lowers. `serverMessage` and the link pages' `linkRefusal`
say `reasonNl` beside `reason`, so the rate limit's 429 reaches a Dutch reader in Dutch. It merges
after alpha.27's tag.

## 1. In short

- **Two fields say the same thing.** A refusal says why in `message` or in `reason`, and in its
  Dutch as `messageNl` or `reasonNl`. Which one depends on the door: the connections, the grant
  links, the problem and link reports, the providers' consent routes and every fault
  (`serverFault`) say `reason`; billing, support, sign-in, tenants and most of the migrations'
  routes say `message`; 47 answers say both.
- **`error` is three things.** A code a program can match in 201 answers (`account_closed`), the
  HTTP status's name in 152 (`Unauthorized`), and a sentence in 141 (`Not found`, `Validation
  error`, `Could not start the scan`). 33 answers say nothing but `error`: in 24 it is a
  sentence, in 8 a code with nothing a person can read beside it, in 1 a value computed at run
  time.
- **The web copes, mostly.** One reader (`serverMessage`) takes `message`, then `reason`, then a
  validation's details, then `error`. It reads `messageNl` and never `reasonNl`, so a refusal that
  carries its Dutch only as `reasonNl` beside an English `message` is shown in English to a Dutch
  reader: the API's own rate limit is one (§2.4).
- **The callers this repository knows are its own:** the web app, the managed smoke, the E2E
  tests and the nightly scans. That is why the owner was advised to do this before outside
  software starts calling the API.
- **The target:** `{ "error": "<code>", "message": "<sentence>" }`, with `messageNl` where the
  server has the Dutch, and a door's own fields beside them; written by one function, as every
  fault already is by `serverFault`, and held there by a guard.
- **Advice:** `message` and a code in `error`; the guard and the web's reader first, then the API
  route group by route group, the appliance and the worker; the old fields dropped last (§7).

## 2. What was measured

On `main` at `ed23a698`, with TypeScript's own parser over every `res.status(N).json(…)` and
`.send(…)` in `apps/api/src`, the tests and their helpers left out. A refusal here is an answer
with a status from 400 up, or a status the code computes; a spread of `reasonPair(…)` counts as
`reason` and `reasonNl`, which is what it writes.

### 2.1 The API's refusals

- **571 refusals in 47 files.** 533 are written in place as an object; 38 hand on a body built
  elsewhere, a constant or a helper (`accountClosedAnswer`, `freePaceRefusal`,
  `PERSON_NOT_FOUND`), which use the same fields in the same mix.
- **By status:** 400 in 180, 401 in 108, 404 in 87, 409 in 132, 429 in 14, 500 to 503 in 16,
  others in 13, and a computed status in 21.
- **What says why**, of the 533:

  | The sentence is in | Answers |
  |---|---|
  | `message` only | 283 |
  | `reason` only | 133 |
  | both | 47 |
  | neither: `error` alone | 33 |
  | neither: `error` and `details` (a validation's issues) | 23 |
  | neither: `error` and `hint` (what to do instead) | 11 |
  | neither: other | 3 |

- **Dutch:** `messageNl` in 18 answers, `reasonNl` in 46.
- **What `error` holds**, of the 533: a code in 201, the status's name in 152 (`Unauthorized`
  106 times, `Conflict` 20, `Bad Request` 14, `Not Found` 7, `Forbidden` 5), a sentence in 141
  (`Not found` 53 times, `Validation error` 27, `Bad request` 22, `mappingId is required` 18), a
  value computed at run time in 34, and nothing in 5.
- **Faults:** `serverFault` and its alias `serverError` are called 169 times in 32 files, and
  answer a 500 as `{ error: <code>, reason: <sentence with a reference> }`.
- **Where:** the migrations' routes hold 163 of the 533, billing 70, the link holders' pages
  (grant links, gifts, a person's own pages and reports) 72, tenants and members 53, support 53,
  access requests, decisions, people and permissions with four smaller routes 52, connections 32,
  the problem reports and the reports of an unreadable answer 13, and the doors every request
  passes (sign-in, body and path readers, rate limits, the hold) 25.

### 2.2 The appliance

`apps/selfhost/src/index.ts` answers 77 refusals through its own `sendJson`, all in that one
file. Of the 74 written in place, 10 say why in `message` only, 16 in `reason` only, 5 in both,
and 43 in neither: 29 with nothing but `error`, 13 with `error` and a `hint`, and 1 with a wait in
milliseconds. 3 more hand on a body built elsewhere. The web reads them with the same reader as
the managed API's.

### 2.3 What else reads them

- **The web:** `serverMessage` (`apps/web/src/services/api.ts`) is called 107 times in 50 files.
  24 files read an answer's body themselves, for a code (`in_use`, `free_pace`,
  `duplicate_mapping`) or a door's own fields; an answer's `error` is compared with a code in 13
  places in 4 files; and 11 files read `reasonNl` or `messageNl` themselves, of a refusal or of a
  door's own answer (`link-refusal.ts`, `gifts.ts`, `grant-service.ts`, `Sharing.tsx` among
  them).
- **The API's tests** read `.body.reason` 98 times in 37 files and `.body.message` 101 times in
  39, `.body.reasonNl` 21 times, `.body.messageNl` 17, `.body.details` 15 and `.body.hint` 7.
  `every-500-carries-a-reference.unit.test.ts` holds every 500 to `serverFault`, with two
  configuration refusals allowed by name.
- **The description:** `apps/api/docs/openapi.yaml`'s `Error` requires `error` and one of
  `message`, `reason`, `details` or `hint`; 13 more schemas carry an `error` of their own
  (`AccountClosed`, `PlatformHeld`, `TooManyRequests`, `GiftRefusal`, `ConditionsNotAccepted`
  among them). Its `hint` line is a flow mapping whose comma cuts the description short and adds
  a key named after the rest of the sentence; YAML reads it without complaint.
- **Schemathesis** checks every answer against the description each night with
  `response_schema_conformance` (0178), and reports without blocking.
- **Elsewhere:** the managed smoke reads `.reason` once and `.message` once
  (`deploy/compose/smoke-managed.sh`), and the E2E library reads `message` once
  (`test/e2e/owner-flows-lib.ts`).

### 2.4 What the two fields cost today

- **Dutch lost on the way.** The API's rate limit answers `message`, `reason` and `reasonNl`, and
  no `messageNl` (`api-rate-limit.ts`). `serverMessage` takes `message` first and never reads
  `reasonNl`, so every page that says a 429 through it says it in English to a Dutch reader.
- **A sentence where a code should be.** A program that wants to know *what* was refused has 201
  codes to match and 293 answers where `error` is a status's name or a sentence. The web itself
  knows one refusal by its English words: a person with no membership, by `message === 'No active
  membership for this tenant'` (`api.ts`), which a reworded sentence would break and a code would
  not.
- **A second place for an error's text.** #2288 found five doors that said a failed enqueue's own
  text to the person who pressed, four of them as `{ error: 'Could not start the scan', message:
  <the error's text> }` (0006 §Y). A writer that takes a code and a sentence of ours, and nothing
  else, leaves no field for an error's text to land in.

### 2.5 The worker's stored errors

Two of the worker's jobs store a thrown error's text on a row the API reads back:
`apps/worker/src/jobs/run-verification.ts` lands a failed scan with it (`verification_run.error`),
and `apps/worker/src/jobs/apply-one-item.ts` a failed removal (`apply_receipt`). The API says both
through the failure rule (`failure-answer.ts`, 0136 T3), which reads the stored text by the
words our refusals are written in: what a target sent stays only as an error document of a kind
the rule knows, a socket error loses the address it tried, and the rest reads as stored. A fault
of the worker's own, its database refusing say, is the rest, and reads as it was thrown (0006
§Y).

## 3. The target

```json
{ "error": "account_closed", "message": "<one sentence for the person>", "messageNl": "<its Dutch>" }
```

- **`error`** is always a code: lowercase letters, digits and underscores, stable from release to
  release, what a program matches. Never a sentence and never the status's name, which the status
  already says.
- **`message`** is always there: one sentence written for the person who pressed, never an
  error's own text, as #2288 made the rule for a failed enqueue. A validation's refusal keeps its
  `details` and gains a `message` that sums them up; where a `hint` said what to do instead, the
  `message` says it.
- **`messageNl`** is its Dutch, where the server has it. Where it does not, the web says the
  refusal in the reader's language from the code, or shows the English, as today.
- **A door's own fields** stay beside them: `fields`, `refused`, `nextPassAt`, `retryAfterMs`,
  `closedAt` and the rest.
- **One writer.** Every refusal goes through one function, as every fault already goes through
  `serverFault`, which becomes its 500 case. The guard (T1) holds that no `res.status(N).json(…)`
  from 400 up is written anywhere else.
- **The statuses do not change**, and neither do the sentences, except where `error` held the
  only sentence or a `hint` folds in.

## 4. The work in short

- **T1.** The writer, with the target's shape in its type; and a guard in the manner of
  `every-500-carries-a-reference.unit.test.ts`, reading the sources with TypeScript's parser as
  §2 did, that fails on any refusal written outside the writer. Today's refusals are its allowed
  list, by file and count; the list may only shrink.
- **T2.** `serverMessage` reads `messageNl`, and `reasonNl` beside `reason`, so the rate limit's
  Dutch reaches a Dutch reader now; a test that failed first.
- **T3.** The API's 571 refusals moved to the writer, in route groups, each group's tests and web
  readers with it; the guard's list shrinks with each.
- **T4.** The appliance's 77 refusals, through a writer of its own with the same shape.
- **T5.** The description: `Error` with `error` matched to the code's pattern and `message`
  required, its siblings brought to the same pair, the `hint` line mended, and Schemathesis's
  nightly run read for refusals that do not conform.
- **T6.** The two catch-alls (§2.5) tell a refusal the target gave from a fault of the worker's
  own: the first stored as today, for the failure rule to say; the second stored as a sentence of
  ours with a reference, the error in the log under it.
- **T7.** The readers that read `reason` or `reasonNl` themselves move to `message` and
  `messageNl`, `serverMessage` drops `reason`, `error`'s sentence fallback and `hint`, and the
  managed smoke and the E2E library read `message`.
- **T8.** The changelog under alpha.28, `docs/` where an answer's shape is quoted, and this plan.

## 5. The way back

Every task is code and its tests, with no migration and nothing stored in a new shape except
T6's sentence for a fault of ours. A release can go back to the one before it, as any reversible
deploy does. The managed web and API deploy together and the appliance serves its own web, so a
reader older than the answer it reads is only a page left open across a deploy, and today's
reader takes `message` first.

## 6. What else this touches

- **The sentences themselves** stay as written, in English and in Dutch: this plan moves them,
  it does not reword them, except where §3 says.
- **The explanations inside answers that are not refusals** (a Test's `{ ok: false, reason }`,
  Start's `firstRun.reason`, a grant page's `notReady.reason`, a receipt's `reason`, a report's
  `error`) are D7's.
- **Logs and the operator's log page** keep what they record; the reference a fault carries
  still finds its line.

## 7. Order, sizes and the owner's decisions

### 7.1 The tasks in order

Sizes: S is under a day, M one to three days, L more.

| # | What | Size | Why here |
|---|---|---|---|
| T1 | The writer and the guard, today's refusals listed | S | Every later step shrinks the list, and none can add a refusal outside it. |
| T2 | `serverMessage` reads both Dutch fields | S | The one place a reader loses Dutch today; it needs nothing else. |
| T3 | The API's refusals, in about five pull requests: the migrations' routes (163); billing (70); the link holders' pages (72); tenants, members, support and the smaller routes (158); connections, problem reports and the doors every request passes (70) | L | Each group with its own tests and readers, so every pull request is green on its own. |
| T4 | The appliance's 77 refusals | M | The same reader reads them. |
| T5 | The description and Schemathesis | S | With T3's last group, when every refusal is in the shape. |
| T6 | The worker's two catch-alls | S to M | 0006 §Y's leftover; independent of the rest. |
| T7 | The other readers, and the old fields dropped | M | Last: until then a reader reads both. |
| T8 | Docs and the changelog | S | With T7. |

**Advice: T1 and T2 first, in one pull request; T3's groups, T4 and T6 after it in any order;
T5 with T3's last group; T7 and T8 last.** Until T7, the API answers what it answers today on
every route not yet moved, and the web reads both fields, so no step breaks a page.

### 7.2 Decisions for the owner

- **D1. The sentence's field.** (a) `message`; (b) `reason`; (c) the Internet standard for this,
  RFC 9457's problem details: `type`, `title`, `status` and `detail`, served as
  `application/problem+json`. **Advice: (a).** 330 answers carry `message` already against 180
  with `reason`, so fewer change; the web reads it first; and a code in `error` beside it is the
  half of RFC 9457 a program uses. With one writer (T1), serving problem details later would be a
  change in one place.
  **Decided: (a)**, the owner, 2026-12-01.
- **D2. What `error` holds.** (a) Always a code; (b) as today, a code, a status's name or a
  sentence. **Advice: (a).** A code is what outside software matches, and a sentence in `error`
  is a second place an error's text can land unnoticed (§2.4).
  **Decided: (a)**, the owner, 2026-12-01.
- **D3. Dutch.** (a) `messageNl` beside `message`, where the server has the Dutch; (b) one
  `message` in the reader's language, chosen by the request's `Accept-Language`; (c) no Dutch from
  the server, the web wording every refusal from its code. **Advice: (a).** It is today's pairs
  under one name: the 46 `reasonNl` become `messageNl`, the Dutch the owner has read stays next to
  its English and its tests, and nothing negotiates.
  **Decided: (a)**, the owner, 2026-12-01.
- **D4. A time when both fields are answered.** (a) None: the API and its readers in this
  repository change together, group by group, with the web reading both until T7; (b) every
  refusal answers both `message` and `reason`, and both Dutch fields, for one alpha, then drops
  `reason`. **Advice: (a).** The callers this repository knows are its own and change in the same
  pull requests, the managed web and API deploy together, and the appliance serves its own web;
  (b) doubles every refusal for callers nobody has named.
  **Decided: (a)**, the owner, 2026-12-01.
- **D5. The worker's stored faults.** (a) A fault of the worker's own is stored as a sentence of
  ours with a reference, as #2288 did for the API's doors, and a target's refusal as today; (b) as
  today. **Advice: (a)**, for the reason 0006 §Y gave: the rule should not depend on which
  process caught the error.
  **Decided: (a)**, the owner, 2026-12-01.
- **D6. The appliance.** (a) The same shape, in alpha.28 with the API; (b) later. **Advice:
  (a).** One reader reads both editions, and until both move it keeps every fallback. The
  appliance's owner still reads an error's full text by design (0136 T3): this changes where the
  sentence is, not what it says.
  **Decided: (a)**, the owner, 2026-12-01.
- **D7. Explanations in answers that are not refusals** (§6). (a) Left as they are; (b) renamed
  to `message` too. **Advice: (a).** They are fields of a door's own answer, each read by its own
  page, and not what the owner was offered; renaming them is a change of its own, if it is ever
  wanted.
  **Decided: (a)**, the owner, 2026-12-01.
- **D8. The order.** (a) As §7.1: the guard and the reader first, the API in groups, the old
  fields last; (b) one pull request for everything. **Advice: (a).** About 570 answers and 200
  test reads in one pull request cannot be reviewed; groups of 50 to 160 can, and the guard keeps
  each honest.
  **Decided: (a)**, the owner, 2026-12-01.

**Decided.** The owner, 2026-12-01: all eight as advised, *"0182: all advised"*. The work stays
alpha.28's, as the owner decided before the plan was written (*"2 not yet, in next alpha"*).

## 8. How it is proved, and done means

- Each group's pull request: its routes' tests read `error` and `message`, and the guard's list
  is shorter by that group's count.
- T2 and T7: a Dutch reader of the rate limit's 429 sees the Dutch, in a test that failed first.
- T6: a scan whose database refuses stores a sentence with a reference, and the reference finds
  the error in the log; a target's refusal is stored as before.
- **Done means:** the guard's list is empty; the description has one `Error`, and Schemathesis's
  nightly run finds no refusal outside it; `serverMessage` reads `message` and `messageNl` and
  nothing else; E2E (managed) and E2E (self-hosted) on Postgres and on PGlite pass on the last
  pull request.

## 9. Out of scope

- The statuses the API answers with.
- The words of the sentences, except where §3 says.
- The explanations in answers that are not refusals, if D7 is (a).
- Stored texts other than the two catch-alls: an item's `last_error` and the rest are said
  through the failure rule, as 0136 T3 left them.
