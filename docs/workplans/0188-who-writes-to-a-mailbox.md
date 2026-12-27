# Workplan 0188 — Who writes to a mailbox, and how to stop or move each sender

> **In one line:** A list of who writes to a mailbox (*Abonnementen/diensten*), read from header lines of the source mailbox after a yes per mailbox, with what the person can do at each sender to unsubscribe or change the address, and nothing sent: a guide, the list, the watch, and ADR-0056.

## Status — 2026-12-27 (update this block at the end of every session)

**2026-12-26: a review of the list's screens and words, on the owner's word after using it on the
OTA stack** (§13): *"It works. But check if the UX can be better for this new feature, more
fitting the overall UX of Ownpace. Also revisit the explaining texts: can the be more to the
point?"* The pages were opened in Chromium beside the pages a person meets around them (a
migration's page, a person's page, Accounts, the Sharing checklist, Check, the queues), on a phone
and a desktop, in Dutch and English, and brought to their shapes. **Merged to `main` on
2026-12-27** (#2555, `a223f59`). **The owner approved its thirteen sentences that day** (§13.3):
*"ok to all 13 sentences, thought I'll update the Dutch somewhere later on. Not blocking."*
**Three small rules still wait for the owner (§11 A29 to A31).**
No database migration, no new switch, and no door's shape changed.

- **The yes fits the first screen of a phone.** Its notice is five labelled lines in the order of
  the privacy policy's §4.7, where it was six sentences in a list, and on managed the policy is
  linked beside a migration's yes. **The words of a yes changed, so both notices have a new
  value** (`2026-12-26b`, `2026-12-26b-account`; §6.1, §12.6). A list that exists keeps the
  notice its yes was given to.
- **The list is one to work down, as the Sharing checklist is.** A row is one press with a mark
  before its name, where each row carried a button *What can I do?*; a count says how many
  senders are settled; a mark closes its sender and is shown at once (§6.2, §6.3).
- **Said in the shapes the queues use:** a read that failed is red and a refusal amber, a
  reading that stopped short is amber, and no heading asks who writes to *…* while the mailbox
  is not known. The small line with the page's name above the heading is gone: the bar says it.
  An account's list has its way back to the menu's page above its heading.
- **Shorter sentences** where a list can be made is said, and where no new address is confirmed
  (§6.2, §6.5, §12.6). The servers' own refusals were read and left: each is one or two short
  sentences already.
- **Found and mended on the way:** a page left open across a change of the notice could say yes
  under the new notice to the words of the old one, once it had asked the server again. The yes
  now names the notice its own words are (§5.2, §11 A29), and a guard holds the words to the
  value (`apps/web/src/i18n/a-yes-given-to-other-words.unit.test.ts`).

*Run on the machine that wrote it* (Node 22, where the repository asks for 26; no container
runtime), each on 2026-12-26, UTC:

- `pnpm typecheck`: no error. `pnpm lint`: exit 0.
- The web app's unit tests (`--project unit-browser`): 5,514 passed in 263 files. Among them the
  three pages' own, 78 cases, and the guard on the words of a yes, which was shown to fail: with
  one word of *who sees the list* changed and the notice left as it was, it named the new words
  and asked for a new notice.
- The tests that read the notice outside the web app (the contract's, both editions' doors, the
  worker's job, the ledger's): 3,502 passed in 181 files.
- The guards under `scripts/`: 9,650 passed and 44 skipped, in 387 files, among them the
  gate's section on the list, run against stand-ins with the notice of the day.
- `pnpm test:ui` (the built app in Chromium, and the real appliance), run alone: 208 passed, 3
  skipped (WebKit is not installed here). Among them, on a phone in Dutch: the yes on the first
  screen with its five lines and the policy's link, the yes named by the new notice, a row as
  one press as wide as its card, a sender settled with one press, an account's yes with its way
  back and no policy linked; and the yes with its notice read by axe, at a desktop's width and
  a phone's, beside the two pages that already were.
- `lessons`, `adr-operative` and `workplan-index`: current.

*Not run here:* the integration tests (no door, table or job changed), and anything on Node 26.
*Not tested by anything:* the list against a real mailbox, as before (§12.7).

*Run by CI, and on the OTA stack*, on 2026-12-27, UTC:

- **On the pull request's head** (`d23a8f3`): every check finished and none failed. 45 passed,
  among them, on Node 26, the unit tests, the integration tests on both architectures and the
  browser suite; 7 were skipped by their own conditions, and one (`Trivy`) is neutral.
- **On `main` after the merge** (`a223f59`, the same tree): every check finished and none
  failed. 35 passed, and 13 were skipped by their own conditions.
- **The managed gate, started on the branch** on the owner's word (*"Also make it deploy on the
  ota"*): passed in 8 minutes (`E2E (managed)`, run 771). The stack came up from `d23a8f3` with
  nothing unhealthy, and no migration was to be applied. The smoke found the list on there, as
  that stack's switch sets it, and pressed nothing; both restore drills passed. The run does not
  say whether the second switch, for a list made from an account, is set there.

**2026-12-26: step 0 (the guide) and step 1 (the list) are built, in both editions, behind a switch
that is off.** Written through the night of 2026-12-25 on the owner's word of that day: *"Let it
work autonomously thought-out the night."* Every question that was open is answered with a
recommendation and recorded in §11 as an **assumption that waits for the owner's yes**. **Nothing
in this plan is on for anybody:** the list sits behind `OWNPACE_WHO_WRITES`, off by default in both
editions (§8.7), and on managed it may be turned on only where the published privacy policy
says it. **ADR-0056 is accepted** (the owner, 2026-12-26: *"accept ADR-0056"*), which turns
nothing on. **Merged to `main` on 2026-12-26** (#2544, `4b3ca37`), by the owner's word that day:
*"Merge it."*

**2026-12-26: the privacy texts say it, under 1.0 (T7).** The owner decided on 2026-12-25 that the
privacy texts are altered so that the feature can run, with no new acceptance step, since nobody
has accepted the present version yet (§10 D9), and on 2026-12-26 read §5.3's words and said:
*"Privacy words are fine."* So both texts have the new §4.7 and its lines in §2, §4.6, §5, §6, §9
and §10, and the *Last updated* line reads 2026-12-26 in both. The number stays 1.0: asked on
2026-12-26 whether to open the pull request with the policy at 1.0, the owner said *"yes, open
the privacy PR, keep 1.0"*. The words pinned on that word of 2026-12-26, by the start of their
digest: `privacy.md` c765c5274a1a, `privacy.nl.md` 80a2ccb19a36. Two Dutch words follow the published text's own where the draft
differed (*aanbieder* for *provider*, *sub a* for *onder a*). Said to the owner with it, and not
decided: §13 of the policy promises notice of material changes; §6's first line still says
*only* of the migration, beside the new line for the list; and the two questions for the lawyer
(§11 A8). **Merged to `main` on 2026-12-26** (#2551, `0f854b4`), by the owner's word that day:
*"merge 2551"*.

**2026-12-26: the owner's first reading on the OTA stack, and what it changed.** The owner opened
the list of a mailbox that is leaving its provider, said yes, sent a screenshot, and asked three
things. **Merged to `main` on 2026-12-26** (#2554, `70220c8`). Of the sentences of that day,
those the review above reworded are approved as it left them (the owner, 2026-12-27; §13.3).
The others still wait for the owner, and so does the one change to what ADR-0056 says (its
Amendment log):

- **The page said *Your address stays the same*.** No confirmed row of the address changes named
  that mailbox, and the page read that as the news that the address stays. It is not: a mailbox
  that leaves its provider has no such row either, until its new address is confirmed. The page
  now says what is known, that no new address is confirmed, and where one is confirmed (§1.2,
  §6.2). The refusal of *I gave them my new address* says the same.
- **A reading no longer waits for the first copy of the mailbox's mail.** The page asked a yes,
  and the reading it was given for was refused as *Not started*, because that copy was still
  being made. The owner: *"Why can it not read it before a migration?? Maybe one likes to
  cleanup first?"* The wait was this plan's own caution (§3, §8.4), not a decision of the
  owner's, and tidying up before or while the mail is copied is what the list is for. So the
  wait is gone, in both editions (§8.4; §11 A21).
- **Where the list is offered, a sentence says when it can be made** (the owner: *"That should be
  made more clear"*): as soon as a mailbox is in a migration, before or while its mail is copied,
  and afterwards too, up to 90 days after its mail migration finished (§6.5).
- **No list is made once its 90 days are over.** Found while answering *"It can then do that in
  retrospect?"*: a yes given on day 100 made a list that was kept past its term until the nightly
  clean-up deleted it, which is not what §5.1 and the privacy policy's §4.7 say. The yes and the
  scan now refuse `term_over`, and the list's answer says it beforehand (`cannotStart`, §8.5), so
  the page asks no yes and says why in the place of its buttons (§6.1; §11 A22).
- **Asked, and then built behind a switch of its own: a list for an account that is in no
  migration** (the owner: *"Why is an added account not enough?"*, and then: *"I want to use this
  new features after a mailbox was added as an account. So, even before it was added within a
  migration."*). §12 is that step, merged with the rest (#2554).

Seen on the same screenshot and left then: the page's small line with its name, above the
heading, repeated what the bar says since the fit review. The review of the screens took it out
(§13).

**The OTA stack has the switch set** (the owner, 2026-12-26: *"Ive upsert the var on ota"*). It
takes effect when that stack is next brought up: by the nightly gate, from `main`, or by hand. So
the list is on at OTA from the first build of `main` that has #2544, whether or not the privacy
texts are merged by then; they are in `main` once their pull request merges.

Branch: `claude/who-writes-to-a-mailbox`, from `main` at `284ba95`. The owner, that evening: *"open
a pull request when the list is built, use the CI wisely"*. The branch was pushed while no pull
request was open (which starts no CI); one pull request is opened now that step 1 is green here.

| Task | State | Note |
|---|---|---|
| T0 the guide with no scan | ✅ built | `docs/guides/en/new-address.md` and its Dutch, served at `/docs/new-address` |
| T1 the written rules, as pure functions | ✅ built | `packages/shared`: `list-headers.ts`, `correspondents.ts`, `correspondent-list.ts` |
| T2 the read of header lines | ✅ built | IMAP and Graph, the nine names only; the source still only reads |
| T3 the tables | ✅ built | ledger 0078 (three tables, forced row security), managed 0079 (grants, the counted view), `PURGED_TABLES`, the 90 days in both nightly clean-ups |
| T4 the scan | ✅ built | one engine; the worker's eighteenth job, and the appliance's scheduler. Since the fit review: read in parts by itself, held by an operator's hold, and tried again only where that can help (§8.4) |
| T5 the contract and the doors | ✅ built | seven doors in both editions, described in `openapi.yaml` |
| T6 the screens | ✅ built | `/mappings/{id}/who-writes` and, since the fit review, the menu's entry and its page `/who-writes` (§6.5), English and Dutch; the way in on a person's page, a migration's page and Finish step 4 |
| T7 the words outside the app | ✅ merged (#2551) | both privacy texts carry §5.3's words under 1.0 (the owner, 2026-12-26: *"Privacy words are fine"*, *"keep 1.0"*), with their pin; `docs/google-oauth-verification.md` §3, §4 and §4a say it |
| T8 tested where it runs | 🟡 partly | on PostgreSQL, in the browser, on the real appliance: run here. On Stalwart: run by CI on pull request #2544 (below). The managed gate's section: written, run against stand-ins only. An appliance E2E scenario: **not written** |
| T9 Support's counts | ✅ built | two counts on the operator's page of an organisation, never a name |
| T10 the watch (step 2) | 📋 not started | by the brief: only after step 1 is whole and green |
| T12 a list made from an account (§12) | ✅ merged (#2554), behind `OWNPACE_WHO_WRITES_ACCOUNTS`, off by default | managed only: ledger 0079 and managed 0080, six doors, the job, the Accounts page's link. Its privacy words and its change to ADR-0056 wait for the owner; never run against a real mailbox by a test |
| T13 the review of the screens and the words (§13) | ✅ merged (#2555) | the yes as five labelled lines under new notices, the list as a checklist, the queues' shapes for a failure and a refusal, shorter sentences. Its thirteen sentences are approved (the owner, 2026-12-27; §13.3); A29 to A31 wait for the owner |
| T11 step 3 and the one-click request | 🅿️ parked | the owner's next word (§10 D1, D5) |

**What an independent review of the branch found, and what was done (2026-12-26).** Before the pull
request a second reader, given the plan's guarantees and no part in writing the code, found nine
things. All are fixed or said:

- **A list could be opened by the mailbox's next person** after a person was unlinked or a
  migration given to another. Fixed: a list is read only for the member whose yes it carries (§4).
- **The old provider's confirmation could be forged** by a quoted address in its own line, and at a
  provider that writes no such line by a sender's own. Fixed: §2.5 as it now stands.
- **A list's row could be taken over** by mail borrowing its identifier. Fixed: §2.4's key.
- **A sender could not be opened after the fallback to Graph**; **a scan could write into a list of
  a later yes**; **a folder's name could reach the worker's log**; **a yes could not be taken back**
  with the switch off again; **a renamed folder was counted twice**; a mark taken off kept an empty
  row; a `+` in a mailto became a space. Each fixed, each with its test.
- **Said, not fixed** (§11 A14 to A17): whose mailbox it is rests on what the organisation's
  members say; a discussion list is one row per poster's organisation; a message moved between two
  readings is counted twice until the next count from zero.

**The fit review of 2026-12-26, on the owner's word, and what was done.** The owner, having read
the morning note: *"3: ok / 4: ok / 5: leave it alone"* (the page's English name; the Dutch; the
billing page's *abonnement* stays), and then: *"First do a review in how this fits the
architecture and stack of the other parts of Ownpace. I recall that is on node 26 and a higher
Postgress that also ussess the database segmentation features? Check deeply and make it along
like a part of Ownpace product, menu and workers."* Three readers, each given one side of the
product and no part in writing the code, compared the feature with its neighbours.

*The owner's question, answered from the repository:*

- **Node 26, yes.** `package.json` asks for Node 26 or newer, every image is built on Node
  26.15.0, and the code runs as TypeScript with no build step. The feature's files follow that:
  erasable syntax only, and imports that name their `.ts` file.
- **PostgreSQL 18.7 on the servers, and PGlite (PostgreSQL 19) inside the appliance.** The feature
  uses nothing that needs a version: plain tables, `jsonb`, `gen_random_uuid()`.
- **The "segmentation" is row security, not partitions.** Each organisation's rows are separated by
  forced row-level security on the organisation's id, under two database roles: `app_user` for
  everything an organisation asks, which sees one organisation at a time, and `ownpace_system`
  for the few jobs that cross organisations. Neither migration chain partitions a table (only the
  job runner's own queue tables are partitioned, by pg-boss). The feature's three tables are under
  that same row security, in the same two chains, with the same grants.

*The database: three things were not as their neighbours are, all fixed in the two migrations
(neither is on `main` yet, so they were edited in place):* a mark's foreign key named its sender's
id alone, where every child table names id and organisation; the application's role could change
and delete a mark, which is history; and the marks had no index on the organisation (§8.3).

*The workers: the scan was a job by itself, and is now one among the others* (§8.4 has the table).
It stopped after fifty minutes and waited for a press, read on through an operator's hold, was
tried three times for answers that do not change, recorded a refused sign-in as our own fault,
could read under a yes nobody had pressed for, was shown as dead while it only waited its turn,
and on the appliance said *Reading* for 75 minutes after a restart. Each is fixed with its test.
Four things are known and left: §8.4, *Known, and left as it is*.

*The product: it was a page with two links to it, and is now in the menu* (§6.5): a menu entry on
both editions, its own page, the bar's name and its way up, the entry on a migration's page, the
guide and the page linked to each other, a loading state a screen reader hears, and both pages in
the accessibility walk.

*The new words of that work are the owner's* (2026-12-26: *"sentences ok"*, to the seven as they
were listed, in both languages): the five sentences of the menu's page and the two new reasons a
reading stopped (*paused*, *interrupted*), in `who-writes.ts`. *Not read yet:* one sentence for
the guide, which is not in the guide (§6.5), and the privacy words (§5.3).

*What a second reader found in that work, before it was pushed, and what was done.* Given the
change and the rules above, and no part in writing it: **a refused sign-in was still not said as
one** on the real sources (Graph's first request, an IMAP login, both transports of a Microsoft
mailbox, a token the provider will not renew threw nothing the first rule knew), so the scan now
files a failure as a pass does (§8.4); **the menu's page said *List made* of a mailbox that only
had a yes**, and says what it knows; **a retry that met a hold gave the reading up**, **a part
whose next one could not be put back was never picked up**, and **a fault before the first read
left the row waiting for nobody**, each fixed by the order the job now asks in; **on the appliance
a press made while an earlier scan read was never read**; **a reading in parts went on after its
mailbox was given to another person**, and every part asks again now; **the page drew links where
it had been refused**, and **the guide named a page that is switched off**, both taken out; and
**two of this plan's own tests had been made looser than they were**, and are exact again. Each
has its test.

**The gates, as run on the machine that wrote this** (Node 22, where the repository asks for 26; no
container runtime). Each line is a run of 2026-12-26, UTC, after the fit review and the second
reader's findings were in:

- `pnpm lint`: exit 0. `pnpm typecheck`: no error.
- `pnpm test` (unit and unit-browser): 31,449 tests in 1,826 files; 31,409 passed, 40 skipped,
  none failed. After `main` was merged in, the guards under `scripts/` and the files `main` had
  touched again: 9,829 passed.
- `pnpm test:ui` (the built app in Chromium, and the real appliance), run alone, with `main` at
  `1599eed` merged in: 203 passed, 3 skipped (WebKit is not installed here).
  Among them the two pages on a phone in Dutch, the menu's entry, both pages on the appliance, and
  both pages read by axe at a desktop's width and a phone's. axe's first reading of a screen under
  a migration found one thing, in the bar every such screen shares: the migration's name was a
  link told apart from the text beside it by its colour alone. It is underlined now.
- On PostgreSQL 16 from `./scripts/local-pg.sh`, as `app_user` and as the system role, with a
  throwaway vitest config that points at it: `a-list-that-goes-with-its-yes` (24),
  `a-scan-started-twice-counts-once` (4), `a-system-role-that-is-not-the-owner` (48): 76 passed.
- `./scripts/check-fixture-uuid-collisions.sh`: no collision. The generated indexes
  (`workplan-index`, `adr-operative`, `lessons`) are current.
- **CI on pull request #2544:** every check green before the fit review (at `767d61d`), after it
  (at `17075b9`), and with `main` at `be7add7` merged in (at `d2975d5`): the unit tests, the
  integration tests on both architectures with the test against a real mail server, the browser
  tests, Schemathesis and the migration lint.

**What could not run here, and what ran in its place:**

- **`pnpm test:integration` as CI runs it** (Testcontainers). In its place: the tests that need
  only a database, on a local PostgreSQL 16. `a-list-made-from-a-real-mailbox.integration.test.ts`
  needs Stalwart, so only CI runs it. Its first run was on pull request #2544 at `566f849`, where
  its fifth case failed by the test's own doing (it had not followed §2.5's rule of the mailbox's
  stamp); corrected, it passed on both architectures at `767d61d`. Since then its scan is given
  the press a reading now needs (`markScanQueued`), which this machine cannot run: CI ran it so
  for the first time at `17075b9`, and again with `main` merged in at `d2975d5`, green on both
  architectures both times.
- **E2E (managed)**. The smoke's new section ran against stand-ins
  (`scripts/a-list-the-gate-found-switched-on.unit.test.ts`), never against a stack.
- **E2E (self-hosted)**. No scenario was written: it needs the switch set in that stack and mail
  with list headers seeded where other gates count messages, which is not safe to write blind. In
  its place: the real appliance started on PGlite (`who-writes-on-the-appliance.unit.test.ts`) and
  opened in Chromium.
- **Atlas's migration lint**, and anything on Node 26.

**What could not be verified, said plainly:**

- **The three RFCs were not re-read.** `rfc-editor.org` did not answer from this session. What the
  parser takes from RFC 2369, RFC 2919 and RFC 8058 is written out in §2.2 so that it can be held
  against the texts.
- **The subscription pages of Gmail, Outlook.com and Yahoo Mail were not read.** So the list of
  such pages ships **empty** (§6.3), and no page is named from memory.
- **No real mailbox was read.** Graph's `internetMessageHeaders` on a listing, what each provider
  writes in `Authentication-Results`, and that a provider writes its line above a sender's, are
  taken from seeded fixtures and fakes only. §2.5's rule of the server that stamps most of a
  mailbox's mail is there so that being wrong about a provider means no link, never a false one.
- **Whether Google's reviewers take a derived list of senders as within the stated purpose**
  (`docs/google-oauth-verification.md` §4a).

**What waits for the owner:** merging the privacy texts' pull request, which is all the switch on
live still waits for; the guide's one sentence for that day (§6.5); the three points said beside
the texts (§13's notice, §6's first line, the lawyer's two questions); and the assumptions of §11
that are not marked decided. **Answered on 2026-12-26:** the page's
English name and the Dutch of the page as it then stood (*ok*); the Dutch billing page's
*abonnement*, which stays (*"leave it alone"*); where the menu's entry stands (*"keep the menu
entry where it is"*); the seven new sentences (*"sentences ok"*); ADR-0056 (*"accept
ADR-0056"*); the privacy words (*"Privacy words are fine"*); and the merge (*"Merge it"*).
**Answered on 2026-12-27:** the thirteen sentences of the review of the screens (*"ok to all 13
sentences"*; §13.3).

## 1. The situations

### 1.1 What the product says today, and what it leaves to the person

Ownpace moves a person's mail. Since workplan 0168 (ADR-0055) it also corrects the person's own
address in the family's contacts and calendars. For everybody outside the family it has words
only:

- the site's *How it works* says to tell people the new address (`site/pages/en/how-it-works.md`);
- Finish step 4 says to turn on forwarding at the old provider, and an automatic reply
  (`finish.step4.body`, `finish.step4.autoreply`, `apps/web/src/i18n/strings/finish.ts`).

The shops, banks, newsletters and clubs that hold the old address are left to the person. Nobody
knows that list by heart. So the old account stays open, for years, because something might still
arrive there. That is the opposite of what the person came for.

### 1.2 Two kinds of mailbox

| The mailbox | What the person needs | What a sender can be |
|---|---|---|
| Its address **changes**: an address that cannot be taken along (0168 §1.1), with a confirmed row in `address_change` | Tell each sender the new address, or stop it | **moved or stopped** |
| Its address **stays**: an own domain whose delivery moves at the cutover | Nothing has to be told. A tidy-up is still welcome: fewer newsletters arrive at the new place | **stopped** only |

The screen says which of the two it is (§6.2). The rule is one fact: is there a confirmed row in
`address_change` whose old address is this mailbox's address (`addressKey`,
`packages/shared/src/address-forms.ts`).

**No confirmed row is not the news that the address stays** (2026-12-26, the owner's first reading
on the OTA stack). The fact has two values and the world has three: a new address is confirmed;
the address stays; or the address changes and nobody has confirmed the new one yet, which is
where every mailbox that leaves its provider starts. The last two look the same to the rule, so
the screen says only what is known: *no new address is confirmed for this mailbox*, what the list
shows meanwhile (how to stop a sender), and where a new address is confirmed (*Addresses*, on the
person's own page). What a sender can be is as the table says: stopped only, until a row is
confirmed.

### 1.3 The steps (decided, §10 D1)

| Step | What | In this plan |
|---|---|---|
| 0 | A guide with no scan: *Your address changes: who to tell, and how* | T0 |
| 1 | The list | T1 to T9 |
| 2 | The watch on who writes again | T10 |
| 3 | Links to the settings pages of common services, a drafted request the person sends themselves, a line *quiet for 60 days* | parked (T11) |

## 2. What the list claims, and the written rules

### 2.1 What it claims and what it does not

The list claims two things: **newsletters and marketing**, and **accounts and services that
wrote**. It claims nothing about what a person pays for: a paid membership that never mails is not
on it, and a free newsletter is. It is not a list of contacts either: **a person who simply wrote
is not kept** (§2.4).

It reads header lines only, never a message's text, and it sorts by the written rules below. No
language model reads anything (§10 D6).

### 2.2 The header lines, and what each is read for

Read for every message, and nothing else of it:

| Header line | Read for |
|---|---|
| `From` | the sender's address: its domain, and the name shown beside it |
| `Date` | the day, only where the server gives no arrival time |
| `List-Id` | a list's own name for itself: the first grouping key |
| `List-Unsubscribe` | whether the message offers a way to unsubscribe, and which kinds |
| `List-Unsubscribe-Post` | whether it says `List-Unsubscribe=One-Click` (shown as a fact; nothing is sent, D5) |
| `Precedence` | `bulk` or `list`: a sign of a list |
| `Auto-Submitted` | `auto-generated` or `auto-notified`: a sign of a machine |
| `Feedback-ID` | a sign of a bulk sender |
| `Authentication-Results` | whether the old provider confirmed the sender (§2.5) |

The owner's outline also named `Sender`, `Reply-To`, `To`, `Delivered-To` and `d=` and `h=` of
`DKIM-Signature`. **They are not read in this version**, because no rule below uses them, and a
line nobody uses is a line nobody should fetch. The list of names is one constant
(`HEADER_LINES_READ`); the one-click request (T11) would add `DKIM-Signature`, and a line *they
write to ‹address›* would add `To` and `Delivered-To`.

What the parser takes from the RFCs, to be held against their texts (see the Status block):

- **`List-Unsubscribe` (RFC 2369).** A comma-separated list of URIs, each in angle brackets; what
  stands outside the brackets is comment and is ignored. A client takes them in order. The parser
  keeps `https:` and `mailto:` and **refuses every other scheme**, `http:` among them.
- **`List-Id` (RFC 2919).** An optional phrase, then the identifier in angle brackets: labels
  joined by dots, at most 255 characters. The key is the identifier in lower case; the phrase is
  only a name to show.
- **`List-Unsubscribe-Post` (RFC 8058).** The value `List-Unsubscribe=One-Click`, beside an
  `https:` URI in `List-Unsubscribe`, says the sender accepts a POST. This plan reads it as a
  fact about the sender and **sends nothing**.

A link is kept to these limits before it is shown, and none is ever stored: `https:` only, a host
that is a name (no address literal), no user or password in it, at most 2,000 characters. A
`mailto:` keeps its address, and of its parameters only `subject` and `body`, cut to 200 and 500
characters with control characters removed.

### 2.3 Which messages are read

- **Every folder but four roles**: Junk, Trash, Sent and Drafts, and any folder inside Junk or
  Trash (`insideOf`). Junk is left out because a filter put the mail there, and nothing may be
  offered for it; Trash and Sent are not looked at; a draft is the person's own.
- **Gmail's All Mail alone**, where the source is Gmail: it holds every message once, Spam and
  Trash aside (`GmailFolderView`, `catchAll`), so no message is counted once per label.
- **Never a message the mailbox sent itself**: a `From` that is the mailbox's own address is
  skipped. All Mail holds sent mail too, and a folder with no role may.
- **Twelve months back** from the first scan (§11 A4). A later scan reads only what arrived since.
- **In a test organisation, only marked mail** (ADR-0053): the marker is looked for in the
  Subject, which is read for that test alone and never kept.

Whether a message was opened is not used.

### 2.4 Sorting a message, and grouping into senders

Each message is one of three things, by these rules in this order:

1. **A list's**: it has a `List-Unsubscribe` with a usable URI, or a well-formed `List-Id`, or
   `Precedence: bulk` or `list`.
2. **A machine's**: `Auto-Submitted` is `auto-generated` or `auto-notified`, or it has a
   `Feedback-ID`, or the local part of `From` is a no-reply name (`noreply`, `no-reply`,
   `donotreply`, `do-not-reply` and their forms with a dot or underscore, or `notification`,
   `notifications`).
3. **Nobody's for this list**: everything else. **It is not counted and no row is kept.** A
   friend, a colleague, a person at a club writing by hand: none of them becomes a row. An
   automatic reply (`Auto-Submitted: auto-replied`) and a bounce are answers to the person's own
   mail and fall here too.

Messages are grouped into senders by one key:

| Key | When | Group on screen |
|---|---|---|
| `list:‹list-id›`, or `list:‹list-id›\|‹organisation's domain of From›` | a well-formed `List-Id`. The identifier alone where it is the sender's own (the same organisation as `From`); with `From`'s organisation behind it where it is not: a mailing service's identifier for a shop, or mail under another name that borrows a list's identifier, which is then a row of its own and adds nothing to the list it imitates | *Newsletters and marketing* |
| `bulk:‹organisation's domain›` | a list's message with no `List-Id` | *Newsletters and marketing* |
| `auto:‹organisation's domain›` | a machine's message | *Accounts and services*, or *Not sure* |

So a shop that sends a newsletter and order confirmations is two rows: one that can be stopped,
and one that is the account. An `auto:` row is **not sure** while only the address's name says it
is a machine, and becomes *Accounts and services* once a header line says so.

**The organisation's domain** is worked out by a written rule, with no list fetched from anywhere
(§11 A6): the last two labels of the `From` domain, or the last three where the top level is a
country's two letters and the label before it is one of a short written set (`co`, `com`, `org`,
`net`, `ac`, `gov`, `edu` and a few more: `SECOND_LEVEL_NAMES`). An address literal or a single
label gives no domain and no row.

For each sender the list works out, from what it counted: the first and last day, how many
messages, and **how often**: about daily, weekly, monthly, or less often, from the average gap,
once there are at least three.

### 2.5 A sender the old provider confirmed

A name in `From` is whatever the sender typed. So the list always shows the **domain** beside the
name, and it offers a way to unsubscribe only for a message the old provider itself confirmed.
That is read from the **topmost** `Authentication-Results` line, which the receiving server writes
above any that came with the message, and read so that a doubt confirms nothing
(`providerVerdict`, `confirmsFrom`, `stampOf` in `packages/shared`):

- **The line confirms the `From` domain** when it says `dmarc=pass` for exactly that domain (the
  provider's own word that it is aligned: the provider knows where an organisation's domain ends,
  and this code keeps no list that does), or `dkim=pass` for that domain, for a domain it is
  under, or for one under it. Two domains side by side under a third are **not** taken for one
  organisation, so two customers of one registry or of one hosting platform never confirm each
  other.
- **A line with a quote or a backslash in it confirms nothing.** A provider repeats in this line
  what the sender claimed (an envelope address, a signing identity), and inside quotes a claim can
  hold a semicolon and a whole result of its own. Nothing that is read needs quotes.
- **Only the mailbox's own provider's line counts.** Where a provider writes no such line, the
  topmost one on a message is its sender's own, and would confirm whatever it says. So each
  reading counts which server stamped how many messages (the name a server gives itself in that
  line, or no name, as Microsoft writes it), a person's mail included, and keeps at most twelve
  names per mailbox. The name on **at least half of all messages read**, once twenty were read, is
  the mailbox's provider; a line counts only when it carries that name. Where no name reaches
  half, the provider stamps nothing, **nobody is confirmed and no link is offered**: the page says
  so, and says that the person can still open the message themselves.

Each row counts how many of its messages carried a line that says pass. Nothing is offered for
mail in Junk: it is not read at all.

**What this does not close:** a provider that stamps its mail but writes its own line *below* one
that came with the message. No such provider is known; the first tester's mailbox that shows one
reopens this.

## 3. What it does to Ownpace's guarantees

- **The source is still only read** (arch doc §20). The new read is a FETCH of header fields on a
  mailbox opened with EXAMINE, and a GET at Graph. `scripts/a-source-that-only-reads.unit.test.ts`
  keeps holding, unchanged.
- **Nothing is sent** (ADR-0043's posture, §10 D5). No request leaves Ownpace for any address or
  link found in a message. The person opens a link, or sends a mail from their own mail program.
  So the host rule of `packages/shared/src/reachable-host.ts` is not involved in this version; it
  becomes the centre of it if the one-click request is ever built (T11).
- **A scan converges** (hard rule 1). A folder's counts and its cursor are written in one
  transaction, so a message is counted once however often a scan is started. Where a server gives
  a folder a new numbering (IMAP's UIDVALIDITY), nothing says which messages were counted, so the
  whole list is counted again from zero in that scan, and the rows and what the person marked
  stay.
- **A scan that did not finish says how far it came** (hard rule 9): folders read of folders
  found, messages read, and why it stopped, as a category. An empty list is shown as *nothing
  found* only after a scan that finished.
- **The scan is never a side effect of a pass.** A person starts it. Until 2026-12-26 it also
  waited for the first copy of mail, so that it never competed with that copy for the provider's
  patience; it no longer does (§8.4, §11 A21). A reading asks nine header lines a message and no
  message, in parts, and a provider that refuses ends that part, to be gone on with later.
- **No sender's name goes into a log, a job's record, a mail or the audit log.** A job carries ids
  only (ADR-0004); the audit log names a row by its id.

## 4. Who sees the list (decided, §10 D4)

For now the list is only for **the person who is signed in, for their own mailboxes**.

- **On managed**, a mailbox is *yours* when its migration is with the person you said you are
  (`person_migration`, `person.user_id`; ADR-0050's *This is me*). Not a mailbox of somebody else
  in the family, also not one the owner connected for them, and not an owner's or admin's view of
  everybody. A migration that is with nobody is nobody's: the page says to say first which person
  you are.
- **A list is its yes's person's, and stays so.** Whose mailbox a migration is can change after a
  list was made: a person is unlinked from their member, a migration is given to another person.
  The rows hang on the migration, so every door reads a list only for **the member whose yes it
  carries**. The mailbox's new person sees no list, reads nothing under the earlier yes, and their
  own yes deletes the earlier list before it is written.
- **A yes can always be taken back.** By whoever gave it, also when the mailbox is no longer
  theirs, and by the mailbox's person of today, for whom an earlier list is only something to
  remove. Not refused by the switch being off again, nor by the mailbox's mail being out of scope.
  Deleting shows nothing.
- **What this rule rests on, said plainly:** which mailbox is whose is what the organisation's own
  members say (`person_migration`), and any member can change that today. A member who gives
  somebody else's migration to themselves and says yes gets a list of that mailbox. In a
  household that is somebody who already runs that migration. It is the reason this rule is
  decided again before organisations are admitted (below), and §11 A14 asks the owner whether a
  yes should also need the mailbox's own sign-in.
- **Not on a link's page.** A grant link's page and a progress link's page show nothing of it and
  have no door to it.
- **The rule is code with its own test** (`whose-mailbox.ts`), as
  `apps/api/src/routes/migrations/whose-data.ts` is, and every door asks it.
- **Support sees counts, never a name** (T9): how many lists an organisation has and how many
  senders they hold.
- **Households only.** During the Alpha only private individuals take part (privacy policy §3).
  Before organisations are admitted, this rule is decided again: an employer's admin must not get
  a list of what an employee subscribed to.
- **The appliance** has no sign-in (§7, §11 A1).

## 5. Privacy and legal

### 5.1 What is read, what is kept, for how long

| | |
|---|---|
| **Read** | the header lines of §2.2, for the messages of §2.3, from the source mailbox |
| **Never read for this** | a message's text, its attachments, its subject (but for the marker of a test organisation, ADR-0053) |
| **Kept** | one row per sender (§8.3): name, domain, the list's identifier, kind, first and last day, counts, which kinds of unsubscribe its last message offers, and where that last message is; one row per thing the person marked; per mailbox, the yes and how far the scan came |
| **Not kept** | any unsubscribe link (read again from the one message when the person opens a sender); any row for a person who simply wrote |
| **Until** | the person deletes the list, which takes back the yes; at most 90 days after the mailbox's mail migration finished; with the migration when it is deleted; with the organisation's data when it is erased (`PURGED_TABLES`) |

**At Microsoft, a stated fact:** Graph hands over all of a message's header lines when asked for
any (`internetMessageHeaders` cannot be narrowed). The connector keeps the lines of §2.2 and drops
the rest at once, in memory; nothing else of them reaches the list's code.

### 5.2 The yes (decided, §10 D8)

A separate, explicit yes per mailbox comes before the first scan. The screen that asks it carries
the notice itself (§6.1), so the yes is given to words the person has in front of them, and the
row records which version of those words it was (`notice`). Taking the yes back deletes the list:
it is one press, *Delete this list*, and one statement in the database, since every row hangs on
the row that holds the yes.

**The yes names the notice its own words are** (2026-12-26, §11 A29). The words are the web
app's and the value is the contract's (`CORRESPONDENT_NOTICE`, and for an account's list
`CORRESPONDENT_ACCOUNT_NOTICE`). Until the review of the screens, the page sent back whichever
value the server had last named. A page left open across a change of the notice, and asking the
server again before the yes, then said yes under the new value to the old words. Now the page
sends the value of the build it is, so such a yes is refused (`wrong_notice`: *The words on this
page have changed since it was opened…*) and is given after a reload, to the new words. And the
words are held to the value: `apps/web/src/i18n/a-yes-given-to-other-words.unit.test.ts` pins
each yes, in both languages and as both editions say it, by a digest under its notice, and fails
on words that changed under the same value. One more place writes the value out, because it is
a shell script: the managed gate's smoke, whose yes on a stack with the list off is to be
refused by the switch and by nothing else (§8.7). Its guard
(`scripts/a-list-the-gate-found-switched-on.unit.test.ts`) holds what it writes to the
contract's value, and was shown to fail on the value of before.

### 5.3 The texts, as the owner approved them on 2026-12-26 (T7, §10 D9)

**In both privacy texts since 2026-12-26**, by the owner's word (*"Privacy words are fine"*), under
1.0 with no new acceptance step (§10 D9). `site/legal/privacy.md` and `site/legal/privacy.nl.md`
are pinned word for word (`scripts/a-version-the-tester-accepted.unit.test.ts`), and only the
owner's recorded decision moves that pin; the Status block has the days and the words' digests.
What follows is the draft as it was read. The texts themselves are the record now; where they
differ from this draft (two Dutch words, and a full stop in §9's row), the texts are right.

**English, `site/legal/privacy.md`:**

- **§2, a new last paragraph.** *"If you ask for it, Ownpace also shows you who still writes to a
  mailbox you are leaving, so that you can unsubscribe or give them your new address (§4.7)."*
- **A new §4.7, *The list of who writes to a mailbox*.**
  *"Only if you say yes, for each mailbox. The app asks you on a screen that says what follows
  here. Without your yes, nothing is read for this.*

  *What we read: from each message in that mailbox, outside Junk, Trash, Sent and Drafts, the
  header lines that say who sent it, when, and how to unsubscribe (From, Date, List-Id,
  List-Unsubscribe, List-Unsubscribe-Post, Precedence, Auto-Submitted, Feedback-ID and
  Authentication-Results). We do not read a message's subject, text or attachments for this, and
  we do not use whether you opened it. Microsoft hands over all header lines of a message when
  asked for any; we keep the ones named here and drop the rest at once.*

  *What we keep: one line for each sender that looks like a newsletter, a shop, a service or an
  account: its name and domain, the list's own identifier if it has one, the days of its first and
  last message, how many there were, whether your old provider confirmed the sender, which ways to
  unsubscribe its last message offers, and where that last message is. We keep no line for a
  person who simply wrote to you. We keep no unsubscribe link: when you open a sender, we read it
  again from that one message. We also keep what you marked for a sender (stopped, moved, kept),
  your yes, how far the reading came, and, as counts, which mail server checked the messages
  that were read (the name of your old provider's server, never a sender).*

  *What we do with it: we show it to you, and only to you, signed in, for your own mailbox. Nobody
  else in your organisation sees it, and no link's page shows it. Our support sees how many lists
  and senders there are, never a name. Fixed rules sort the senders; no AI model reads them. We
  send nothing: you unsubscribe, or change your address, yourself.*

  *How long: until you delete the list, which also takes back your yes, and at most 90 days after
  that mailbox's mail migration has finished (§9)."*
- **§4.6, one item.** *"Senders in the list of who writes to a mailbox (§4.7): mostly
  organisations. Where a sender is one person's own business, the line holds that person's name
  and domain."*
- **§5, one row.** What: *"The list of who writes to a mailbox (§4.7)"*. Purpose: *"Showing you
  who still holds your old address, so that you can unsubscribe or change it"*. Basis: *"Your
  consent (Art. 6(1)(a)), given for each mailbox, and taken back by deleting the list"*.
- **§6, one item.** *"If you say yes to the list of who writes to a Google mailbox (§4.7), we use
  the header lines of its messages to show you that list. It is a feature you asked for and see.
  The list is made from Google user data, so every commitment above holds for it: no transfer, no
  advertising, no human reading, no AI training."*
- **§9, one row.** *"The list of who writes to a mailbox (§4.7)"*: *"Until you delete it; at most
  90 days after that mailbox's mail migration has finished"*.
- **§10, one sentence.** *"You take back your yes for a list (§4.7) by deleting the list, at any
  time."*

**Dutch, `site/legal/privacy.nl.md`:**

- **§2.** *"Als u erom vraagt, laat Ownpace u ook zien wie er nog schrijft naar een mailbox die u
  verlaat, zodat u zich kunt afmelden of uw nieuwe adres kunt doorgeven (§4.7)."*
- **§4.7, *De lijst van wie er naar een mailbox schrijft*.**
  *"Alleen als u ja zegt, per mailbox. De app vraagt het op een scherm waarop staat wat hier
  volgt. Zonder uw ja wordt hiervoor niets gelezen.*

  *Wat we lezen: van elk bericht in die mailbox, buiten Ongewenst, Prullenbak, Verzonden en
  Concepten, de kopregels die zeggen wie het stuurde, wanneer, en hoe u zich afmeldt (From, Date,
  List-Id, List-Unsubscribe, List-Unsubscribe-Post, Precedence, Auto-Submitted, Feedback-ID en
  Authentication-Results). Het onderwerp, de tekst en de bijlagen van een bericht lezen we
  hiervoor niet, en we gebruiken niet of u het hebt geopend. Microsoft geeft alle kopregels van
  een bericht zodra er één wordt gevraagd; we houden de hier genoemde en laten de rest meteen
  vallen.*

  *Wat we bewaren: één regel per afzender die eruitziet als een nieuwsbrief, een winkel, een
  dienst of een account: de naam en het domein, de eigen aanduiding van de lijst als die er is,
  de dag van het eerste en het laatste bericht, hoeveel het er waren, of uw oude aanbieder de
  afzender bevestigde, welke manieren van afmelden het laatste bericht biedt, en waar dat laatste
  bericht staat. We bewaren geen regel voor iemand die u gewoon schreef. We bewaren geen
  afmeldlink: als u een afzender opent, lezen we die opnieuw uit dat ene bericht. We bewaren ook
  wat u bij een afzender hebt aangegeven (gestopt, aangepast, houden), uw ja, hoe ver het lezen
  kwam, en, als aantallen, welke mailserver de gelezen berichten heeft gecontroleerd (de naam van
  de server van uw oude aanbieder, nooit een afzender).*

  *Wat we ermee doen: we laten het u zien, en alleen u, ingelogd, voor uw eigen mailbox. Niemand
  anders in uw organisatie ziet het, en geen pagina van een link toont het. Onze support ziet
  hoeveel lijsten en afzenders er zijn, nooit een naam. Vaste regels sorteren de afzenders; geen
  AI-model leest ze. We versturen niets: afmelden, of uw adres wijzigen, doet u zelf.*

  *Hoe lang: tot u de lijst verwijdert, waarmee u ook uw ja intrekt, en uiterlijk 90 dagen nadat
  de mailmigratie van die mailbox is afgerond (§9)."*
- **§4.6.** *"Afzenders in de lijst van wie er naar een mailbox schrijft (§4.7): meestal
  organisaties. Is een afzender de eigen zaak van één persoon, dan staat de naam en het domein van
  die persoon in de regel."*
- **§5.** Wat: *"De lijst van wie er naar een mailbox schrijft (§4.7)"*. Doel: *"U laten zien wie
  uw oude adres nog heeft, zodat u zich kunt afmelden of het kunt wijzigen"*. Grondslag: *"Uw
  toestemming (art. 6 lid 1 onder a), per mailbox gegeven, en ingetrokken door de lijst te
  verwijderen"*.
- **§6.** *"Als u ja zegt tegen de lijst van wie er naar een Google-mailbox schrijft (§4.7),
  gebruiken we de kopregels van de berichten om u die lijst te laten zien. Het is een functie waar
  u om vroeg en die u ziet. De lijst is gemaakt van Google-gebruikersgegevens, dus elke toezegging
  hierboven geldt ook daarvoor: geen overdracht, geen reclame, geen mens die meeleest, geen
  AI-training."*
- **§9.** *"De lijst van wie er naar een mailbox schrijft (§4.7)"*: *"Tot u de lijst verwijdert;
  uiterlijk 90 dagen nadat de mailmigratie van die mailbox is afgerond"*.
- **§10.** *"Uw ja voor een lijst (§4.7) trekt u in door de lijst te verwijderen, op elk
  moment."*

**`docs/google-oauth-verification.md`** gets, marked as proposed: in §3, beside
`https://mail.google.com/`, that the same scope also serves the list, for header lines only, after
a yes per mailbox; in §4, in the row on use, that the list is a user-facing feature and is data
derived from Google user data, held to the same four rows.

### 5.4 What the providers' terms ask, with source and date

- **Google API Services User Data Policy**
  (`https://developers.google.com/terms/api-services-user-data-policy`, read 2026-12-25; the page
  says *"Last updated February 15, 2024"*). A changed use needs notice and consent first: *"you
  must notify users and prompt them to consent to an updated privacy policy"* … *"before you make
  use of Google user data in a new way or for a different purpose than originally disclosed."*
  And under Limited Use: *"These requirements apply to the raw data obtained from the scopes and
  data aggregated, anonymized, or derived from them."* So the list is Google user data in full,
  the policy's words come first, and the yes of §5.2 is asked on top of them.
- **Microsoft APIs Terms of Use**
  (`https://learn.microsoft.com/en-us/legal/microsoft-apis/terms-of-use`, read 2026-12-25; the
  page says *"Last Updated: October 2025"*). Section 3(c): *"Unless you have use permissions
  expressly and specifically granted by Customers"*, *"you may not use Microsoft email protocols
  and APIs for any purpose other than"* syncing and backing up mail, calendar events and
  contacts. Section 5: *"obtain all necessary consents before processing data and obtain
  additional consent if the processing changes"*. The yes of §5.2 is written to be that express
  and specific permission: it names the mailbox, what is read and what for. **Whether it is
  enough is a reading the owner, or the lawyer, makes** (§11 A8).

So on managed the feature is on for Google and Microsoft accounts only once the texts say it
(§10 D9), and the switch stays off until then (§8.7).

## 6. The screens

One page per mailbox, *Abonnementen/diensten* in Dutch and *Subscriptions/services* in English
(§10 D11; the owner, 2026-12-26). It is reached from the menu (§6.5), from the person's own page,
from a migration's own page and from Finish step 4, and only where the mailbox is yours and the
switch is on. The word also names a customer's plan, so the billing pages keep to *plan* and this
page never says *plan*.

### 6.1 The yes, with its notice

Before anything is read, the page shows the notice and two buttons. Nothing is ticked beforehand,
and *Not now* leaves nothing behind.

**Nothing is asked that cannot be done** (2026-12-26). No list is made once its 90 days are over
(§5.1). Where they are, the page shows the notice and, in the place of the two buttons, why:
*This mailbox's mail migration finished more than 90 days ago, so a list can no longer be made
for it.* / *De mailmigratie van deze mailbox is meer dan 90 dagen geleden afgerond. Daarom kan er
geen lijst meer voor worden gemaakt.* These are the doors' own words of refusal (`term_over`),
said beforehand and not as a refusal. A list that is still there in its last hours keeps what it
shows, and the same sentence stands where its start button was. **A draft that waits for the
owner.** The page does not wait for the first copy of the mailbox's mail (§8.4).

**The notice since the review of 2026-12-26** (`2026-12-26b`; §13). Five lines, each a label and
what it says, in the order of the privacy policy's §4.7, so that the short on the screen and the
long in the policy are read side by side. On managed the policy is linked under the buttons
(*The full text: Privacy policy* / *De volledige tekst: Privacyverklaring*), in the reader's
language and in a new tab, as wherever a person hands Ownpace something (workplan 0139 T4); not
on the appliance, whose owner that policy is not for. Nothing of the notice is under a fold.
**Approved by the owner on 2026-12-27** (§13.3), in both languages:

| | English | Dutch |
|---|---|---|
| Title | Who still writes to ‹address›? | Wie schrijft er nog naar ‹adres›? |
| What is read | **What Ownpace reads:** who sent each message in ‹address›, when, and how to unsubscribe. Not the subject, and not the message itself. | **Wat Ownpace leest:** wie elk bericht in ‹adres› stuurde, wanneer, en hoe u zich afmeldt. Niet het onderwerp, en niet het bericht zelf. |
| What is kept | **What it keeps:** one line per sender (newsletters, shops, services and accounts). Not people who simply wrote to you. | **Wat het bewaart:** één regel per afzender (nieuwsbrieven, winkels, diensten en accounts). Geen mensen die u gewoon schreven. |
| Who sees it | **Who sees the list:** only you. | **Wie de lijst ziet:** alleen u. |
| Nothing is sent | **What it sends:** nothing. You unsubscribe or change your address yourself; the list shows how. | **Wat het verstuurt:** niets. Afmelden of uw adres wijzigen doet u zelf; de lijst laat zien hoe. |
| How long, and taking it back | **How long:** until you delete the list, which also takes back this yes; at the latest 90 days after this mailbox's mail migration has finished. | **Hoe lang:** tot u de lijst verwijdert, waarmee u ook dit ja intrekt; uiterlijk 90 dagen nadat de mailmigratie van deze mailbox is afgerond. |
| Buttons | **Yes, make the list** · Not now | **Ja, maak de lijst** · Nu niet |

On the appliance, where nobody signs in: *Who sees the list: whoever can open the pages of this
appliance.* / *Wie de lijst ziet: wie de pagina's van deze appliance kan openen.*

What it says is what the notice before it said, in fewer words: what is read and what is not,
what is kept and what is not, who sees it, that nothing is sent, that the list can be deleted and
that this takes the yes back, and the last day. Two things read otherwise. It no longer says that
the mailbox is read *once more*, which was loose for a list made before anything was copied
(§11 A21). And *its unsubscribe lines* is *how to unsubscribe*, the policy's own words.

**The notice a list made before the review was given** (`2026-12-25`), kept here because a list
that exists keeps the notice of its yes. Its Dutch was the owner's since 2026-12-26:

| | English | Dutch |
|---|---|---|
| What is read | To make this list, Ownpace reads ‹address› once more: who sent each message, when, and its unsubscribe lines. Not the subject, and not the message itself. | Om deze lijst te maken leest Ownpace ‹adres› nog een keer: wie elk bericht stuurde, wanneer, en de afmeldregels. Niet het onderwerp, en niet het bericht zelf. |
| What is kept | It keeps one line per sender: newsletters, shops, services and accounts. Not people who simply wrote to you. | Het bewaart één regel per afzender: nieuwsbrieven, winkels, diensten en accounts. Geen mensen die u gewoon schreven. |
| Who sees it | Only you see the list. | Alleen u ziet de lijst. |
| Deleting | You can delete the list at any time. That also takes back this yes. | U kunt de lijst altijd verwijderen. Daarmee trekt u ook dit ja in. |
| Nothing is sent | Ownpace sends nothing. You unsubscribe or change your address yourself; the list shows how. | Ownpace verstuurt niets. Afmelden of uw adres wijzigen doet u zelf; de lijst laat zien hoe. |
| How long | The list is deleted at the latest 90 days after this mailbox's mail migration has finished. | De lijst wordt uiterlijk 90 dagen na het afronden van de mailmigratie van deze mailbox verwijderd. |
| Buttons | **Yes, make the list** · Not now | **Ja, maak de lijst** · Nu niet |

### 6.2 The list

- **Which of the two it is**, at the top: *Your address changes to ‹new›: tell each sender, or
  stop it.* or, where no new address is confirmed (§1.2), a sentence **the owner approved on
  2026-12-27** (§13.3; shortened by the review of 2026-12-26; the sentence that the list *then
  also shows how to give it to each sender* went, since the first sentence says that it does
  not yet):
  *No new address is confirmed for this mailbox, so the list shows only how to stop a sender.
  Does your address change? Confirm the new one under Addresses on your own page.* / *Voor deze
  mailbox is geen nieuw adres bevestigd, dus de lijst laat alleen zien hoe u een afzender stopt.
  Verandert uw adres? Bevestig het nieuwe adres dan onder Adressen op uw eigen pagina.* Until
  2026-12-26 this place said that the address stays the same, which the rule does not know.
- **How far the reading came**: reading (folders read of folders found), finished on ‹day›, or
  stopped at ‹n› of ‹m› folders with the reason as a category and *Go on*. A reading that stopped
  short is said in amber, as a refusal is: the list under it is not whole. Nothing found is said
  only after a reading that finished.
- **How many senders are settled**, of all: *‹n› / ‹m› settled* / *‹n› / ‹m› afgewerkt*, the
  Sharing checklist's count and its word, and once, above the senders, what opening one is for:
  *Open a sender to see what you can do, and to mark what you did.* / *Open een afzender om te
  zien wat u kunt doen, en om aan te geven wat u hebt gedaan.* **Approved by the owner on
  2026-12-27** (§13.3).
- **Three groups**: *Newsletters and marketing*, *Accounts and services*, *Not sure*, each with
  how many it holds beside its name, as a queue's section has. Each row: a mark that says whether
  it is settled (the Sharing checklist's two marks), the name **with its domain**, what the person
  marked, the last day, how many and how often. A settled row is quieter.
- **A row is one press** that opens its sender (§6.3), as wide as its card. Until the review each
  row carried a button of its own, *What can I do?*, and was about 120 pixels high on a phone,
  where it is about 75 now: sixty senders were nine screens, and are under six.
- ***Look again*** starts a scan of what arrived since; ***Delete this list*** deletes it and
  takes back the yes, after one confirmation. It is in the red words that lead to a delete on
  the Accounts page.

### 6.3 One sender

Opening a sender reads its last message's header lines again from the mailbox, and explains what
the person can do, with **nothing sent**:

- **a link the person opens themselves**, shown with its full host, only `https:`;
- **a mail from the person's own mail program**: a `mailto:` draft to the address the sender gave;
- ***Open their mail of ‹day›*** in the old mailbox: every such mail has its own link at the
  bottom, and that is the way when the header lines offer none. Since the review of 2026-12-26
  it is said only then: where the lines offer no page to open (an address to write to alone, or
  nothing). Beside a page that can be opened it was one way too many;
- **for moving** (only where the address changes): *first give them your new address, at their
  site or by answering them; when their mail arrives at the new address, stop the old one*;
- **the old provider's own subscriptions page**, where it has one. This list
  (`PROVIDER_SUBSCRIPTION_PAGES`) is **empty** in this version: no such page could be read on
  2026-12-25, and an entry is never written from memory (the discipline of `NOT_TAKEN_ALONG`).

Nothing is offered for a sender the old provider did not confirm (§2.5); the page says why. Then
the person marks what they did: *I stopped this*, *I gave them my new address*, *I keep this as it
is*, or clears the mark. *I gave them my new address* is offered only where the address changes.

**A mark settles its sender** (2026-12-26, §11 A31): the row closes on it, says the mark at once
(the row the server answered the mark with, before the list is read again), and keeps focus on
the row's own press, so that the next sender is the next press and a keyboard is not left on
nothing. Taking a mark off settles nothing, and leaves the sender open for the mark that comes
instead. A mark can be given while the old mailbox cannot be read: it needs no reading.

### 6.4 Where the page is not

Not on a grant or progress link's page, not on an owner's view of somebody else's migration, not
in any mail Ownpace sends, not in the digest.

### 6.5 Its place in the product: the menu, its page, and the bar (2026-12-26)

The owner asked for the list to be *"like a part of Ownpace product, menu and workers"*. Read
beside the other screens, it was a page one could only reach from two links, and the bar above it
named no screen. Now:

- **A menu entry, *Subscriptions/services* / *Abonnementen/diensten*.** For a member after
  *Accounts* and before *Help*: the accounts are what it is read from. On the appliance after
  *Finish* and before *Log*: it is for after the switch. **It is drawn only once the server names a
  mailbox** (`GET /correspondents`: the switch is on, and a mailbox that copies mail is the
  member's own; on the appliance, any it is set up with), as *Report a problem* is offered only
  where a report can reach somebody. So with the switch off, which is how every deployment
  starts, both menus are exactly what they were. An operator in no organisation is never asked.
  The member's menu is the owner's (workplan 0153, D7), and the owner kept the entry where it
  stands (2026-12-26: *"keep the menu entry where it is"*).
- **Its page, `/who-writes`, the same on both editions.** Each mailbox the server offers, whether
  a yes was given for it (which is what the server says of a mailbox there, and not yet that a
  list was read), and the way to that mailbox's own page. It holds no sender and no count, so it
  reads nothing that needs a yes. Three answers that are not a list are each said as what they
  are: the list is not turned on here; it is, and no mailbox here is yours; the read failed. Where
  the list is not turned on, somebody who typed the address reads that one sentence and nothing
  else of it.
- **When a list can be made is said where it is offered** (2026-12-26; the owner: *"That should be
  made more clear"*): under the heading of that page, and on the entry on a person's page, a
  migration's page and Finish, after the sentence that says what it is for. On the page, and
  under no fold: it is what the owner asked to be clear. **Approved by the owner on
  2026-12-27**, as the review of 2026-12-26 shortened it (§13): *You can do this as soon as a
  mailbox is in a migration, also before its mail is copied, and until 90 days after its mail
  migration has finished. The old mailbox must still be there to read.* / *Dat kan zodra een
  mailbox in een migratie staat, ook voordat de mail is gekopieerd, en tot 90 dagen nadat de
  mailmigratie is afgerond. De oude mailbox moet dan nog te lezen zijn.* On the menu's page it
  is a paragraph of its own under the one that says what the list is for.
  Nothing is kept for the list while a migration runs: the old mailbox is read for it after
  the yes, which is why it can be made afterwards and why the mailbox must still be there. Beside a mailbox whose 90 days are over the page says so (*Finished more than 90 days
  ago* / *Meer dan 90 dagen geleden afgerond*) in the yes's place.
- **A mailbox's list is a screen under its migration**, as Sharing and the report are: the bar
  names it (*Subscriptions/services — {migration}*), the arrow goes up to the migration, and
  *Not now* goes there too, never back in history. So the page says its name nowhere a second
  time, as no page under a migration does: the small line above its heading went with the
  review of 2026-12-26. Nor does its heading ask who writes to a mailbox the page does not
  know: until the answer is in, and where it is refused, there is no heading under the bar. `MAPPING_SCREENS` did not know the route; a
  guard now holds that list to the routes
  (`apps/web/src/components/a-screen-the-bar-does-not-know.unit.test.ts`).
- **On a migration's own page**, after its steps, the same entry as on a person's page.
- **The page links its guide**, *Guide: Your address changes* (`new-address#tell-them`), since
  passwords, the bank and letters on paper are in no mailbox. **The guide does not name the page
  yet.** It is served by every deployment, with the switch off too, and step 0 is a guide with no
  scan (§10 D1). A sentence for it is ready for the day the switch is turned on, with the privacy
  texts: *"Does your Ownpace show the page Subscriptions/services? Then it can make the first part
  of this list for you: who wrote to the old mailbox in the last year. The other three places stay
  yours to look in."* / *"Toont uw Ownpace de pagina Abonnementen/diensten? Dan kan die het eerste
  deel van deze lijst voor u maken: wie het afgelopen jaar naar de oude mailbox schreef. Op de
  andere drie plekken kijkt u zelf."* (under *Make your list*; the owner's to approve).
- **A read that failed, and a read that was refused, are said in the shapes the queues say
  them in** (`WhoWritesNotRead`): a failure red, a refusal amber, since the list being somebody
  else's, or switched off here, is the product working.
- **A screen reader is told that the page is loading**, and both pages, and the yes with its
  notice, are read by axe in the browser suite, at a desktop's width and a phone's.

## 7. The self-host appliance

The engine and the tables are shared, so the appliance gets the list with the same rules (hard
rule 5, ADR-0003). It applies the shared chain on Postgres and on PGlite. What differs:

- **Nobody signs in.** A person typing on the appliance's page is its owner (0168 §7). The
  recommendation (§11 A1) is that the list is there for every mailbox set up on it, each behind
  its own yes, recorded as given by `operator`.
- **The switch is its owner's**: `OWNPACE_WHO_WRITES=true` in its `.env`, off by default like
  managed's (§8.7).
- **The scan runs through its own scheduler** (`Scheduler.runOnce`, under an id of its own so
  that it never joins a pass), started by the same press. A mailbox larger than one part reads on
  in the next turn of the same task, as a read-back does there (at most thirty parts a press). A
  scan that a restart cut short is said to be interrupted when the appliance next starts, beside
  the run rows an earlier start left open, and can be gone on with at once.
- **No operator's hold**: the appliance has none, so its scan asks after none.
- **No plan and no pace**: one scan at a time per mailbox is its only limit.
- **The 90 days** are kept by the appliance's nightly clean-up, beside its log retention.

## 8. The technical design

### 8.1 Names in code

*Subscription* already means a customer's plan, and `packages/shared/src/sender.ts` already means
the person who sends a link. So in code a sender on this list is a **correspondent**: the tables
`correspondent_list`, `correspondent` and `correspondent_action`, `/correspondents` on the wire,
`Correspondents.tsx` on screen. The privacy policy already uses the word for the people who write
to a mailbox.

### 8.2 The read on the sources (T2)

One more method on the two mail sources, off the port and asked for by name, as `measureMailbox`
is: `readHeaderLines(folder, { names, since, cursor, limit })`, answering header lines as
`{ name, value }` pairs, an arrival time and an opaque reference per message, a next cursor and
whether there is more.

- **IMAP** (`packages/connectors/src/imapflow-source.ts`): the mailbox is opened read-only
  (EXAMINE), a UID search bounds the window, and the fetch asks
  `BODY.PEEK[HEADER.FIELDS (…)]`, which `imapflow` sends for `headers: [names]`. The cursor is
  `UIDVALIDITY:last UID read`, in a form of its own, never a pass's cursor.
- **Graph** (`packages/connectors/src/graph-mail-source.ts`): a GET of the folder's messages with
  `$select=id,receivedDateTime,internetMessageHeaders`, oldest first, through the throttle
  limiter that already honours `Retry-After`. The connector keeps the asked names and drops the
  rest.
- **The wrappers forward it**, each by its own rule: the Graph fallback to whichever source is
  active, Gmail's folder view with All Mail's real folder, and the test marker's wrapper filtered
  by Subject. A wrapper that forgot would make the feature silently absent, so a test pins each.
- One message's lines can be read again by its reference (`readHeaderLinesOf`), for §6.3.

### 8.3 The tables (T3)

Three, in the shared chain under forced row security, in `PURGED_TABLES`. The owner's outline
named two; the code showed that the yes and the scan's state need a row before any sender has one,
so they have a table of their own, and everything else hangs on it.

| Table | One row per | Holds |
|---|---|---|
| `correspondent_list` | mailbox (migration) | the yes (who, when, which notice), the period's start, the scan's state and how far it came, a cursor per folder, and which mail server stamped how many of the messages read (§2.5; at most twelve names, never a sender) |
| `correspondent` | sender and mailbox | the key of §2.4, kind, name, domain, list id, counts, first and last day, what the last message offers (kinds, never a link), where the last message is |
| `correspondent_action` | thing the person did | which sender, what (`stopped`, `moved`, `kept`, `cleared`), who, when |

Deleting the `correspondent_list` row deletes the rest (`ON DELETE CASCADE`), and deleting the
migration deletes that row. A managed migration grants the system role what the purge and the
nightly clean-up need, and adds Support's view of counts (T9).

**As every other table of an organisation is made** (the fit review, 2026-12-26). Within a
feature's own tables a child's foreign key names its parent's id *and* its organisation, because
a foreign key is checked past row security; a mark's key named the sender's id alone, and now
names both. (The list's key to its migration names the migration's id alone, as each of the
twenty-two other keys to a migration in the chain does.) A mark is history, so
the application's role may add one and may neither change nor delete one (a list's deletion takes
them by the cascade). And each table has its index on the organisation, which the purge and the
row policies read by. Neither chain uses partitions, so these tables have none; the separation
between organisations is row security under two roles, as everywhere (`docs/rls-guide.md`).

### 8.4 The scan (T4)

One engine (`packages/orchestration`), run by the worker's job `run-correspondent-scan` on
managed and by the appliance's scheduler. Modelled on discovery
(`apps/worker/src/jobs/run-discovery.ts`): ids only in its payload (ADR-0004), the application
role under row security, one run at a time per mailbox.

It refuses, each with its own code: no yes; the switch off; the list's 90 days over (`term_over`,
which the yes refuses too); a scan already running; on managed, a closed or held organisation, and on Free a second scan within
the pace of a pass (once a day outside the Alpha; `packages/managed/src/pace.ts`). It reads folder
by folder in batches, writes each batch's counts and cursor in one transaction, stops taking work
ten minutes before the job's hour ends, and records how far it came.

**A job among the others** (the fit review, 2026-12-26). The managed job follows what the other
jobs that read an account for minutes do:

| Rule | As which job | What the scan does |
|---|---|---|
| Fifty minutes of work in the queue's hour | a pass (`PASS_SOFT_DEADLINE_MS`) | the same constant, in both editions |
| A large account is read in parts, with no press between them | a read-back (`run-confirmation`) | when its time is up it marks the row as waiting and puts its own next part on its lane (`correspondents:<mappingId>`), once a job however many attempts ask |
| Nothing reads under an operator's hold | a read-back | it asks before it reads anything and before every part (at most each half minute); under a hold it reads nothing, keeps the row waiting, and asks again in five minutes |
| No read begins after a close, or after a grant is taken back | discovery, verification, a read-back (`accessEndedNow`) | asked before every part; the row says *access ended*, and nothing is put back |
| What the door asked is asked again | a pass, which re-asks its migration's state | that the mailbox is still its yes's person's and its mail still copied, before it reads and before every part: a reading in parts goes on for hours, and a migration can be given to another person meanwhile |
| A failure is filed as a pass's is | `classifyFailure`, `isOurDatabaseFailing` | a fault of our own database is ours, by what threw it and never by its words; a refused sign-in (a credential the connection lacks, a login the server refused, a 401 or 403, a token the provider will not renew) is *access that is not there*; another refusal, a limit or a ceiling is the provider's refusal |
| An answer that will not change is not tried again | a pass's deliberate stop (`RunNotRetried`) | a source that cannot be read this way, and access that is not there, fail the run once |
| Everything else is tried again | every job | a provider's other refusals and our own faults: the queue's next attempt first opens again the row its earlier attempt stopped, and reads on from the folders' cursors. A fault before anything was read is said on the row too |
| A failed run leaves a reference and a category, no words | every job (`leavesAReference`) | unchanged |

A reading begins only on a row a press marked: a job left on the queue while its list was deleted
and a yes given again reads nothing under that new yes. A scan ended from outside the engine (the
switch off at the worker, a source that could not be built) ends only a scan that is open, so a
list that finished keeps saying so. The pace on Free counts readings that came to their end, so
one that stopped short can be gone on with at once. A scan that waits is believed for four hours
and one that reads for seventy-five minutes, because the queue hands out one scan at a time
across every organisation. The appliance has no queue to wait in, so there a task leaves no scan
open behind it: a press made while an earlier scan still reads is read by that same task, and
whatever is still open when the task ends is said to be interrupted.

**Known, and left as it is:**

- **One scan at a time across every organisation**, as each job that somebody asks for. A second
  organisation's scan waits for the first one's part, fifty minutes at most. Enough for the Alpha;
  a concurrency of its own is one line in the catalog when testers wait.
- **A scan uses one of the worker's run slots** (`MAX_PASSES_IN_FLIGHT` + 2) while it reads, as a
  read-back does.
- **The daily download meter does not count a scan.** The meter counts the messages a pass
  downloads and, by its own rule, not what it lists: listings and envelopes are small against a
  message, and the ceiling carries headroom for them (`imapflow-source.ts`, workplan 0090 T3). A
  scan reads nine header lines a message and no message, so it is a listing by that rule. Since
  2026-12-26 it may run while the first copy is still being made (§11 A21), which makes the
  measurement A18 asks for worth more. On Graph its requests go through the organisation's
  request budget, as a pass's do; IMAP has no request budget for a pass either. Not measured on a
  real mailbox (§11 A18).
- **A scan whose worker is killed for good** (the job's three attempts spent while it read) stays
  *reading* until it is seventy-five minutes untouched, then reads as stopped. The row holds no
  job id to ask the queue by; a read-back's row does. Worth adding with the watch (T10), which
  needs the same.

**What keeps a message counted once.** A folder under a new numbering, a cursor of another
transport, and a folder whose reading was kept and that is gone (renamed or deleted) each make the
whole list be counted again from zero, with what the person marked kept. Every write of a scan
names the yes it began under: a yes taken back and given again meanwhile is another list, and the
earlier scan writes nothing into it. **Not held:** a message the person moved to another folder
between two readings is counted in both until the list is next counted from zero. Holding that
would need a line per message, which this list does not keep (§5.1).

### 8.5 The contract and the doors (T5)

One contract for both editions (ADR-0026), in `packages/shared/src/correspondent-list.ts` and
`apps/api/docs/openapi.yaml`; managed under `/api/correspondents`, the appliance under
`/correspondents`. Every refusal carries a stable code and its sentence in English and Dutch
(workplan 0182).

| Door | Does |
|---|---|
| `GET /correspondents` | whether the feature is on here, and which mailboxes are yours |
| `GET /correspondents/{mappingId}` | the yes, the scan's state, why no reading can start now, if so (`cannotStart`), whether a new address is confirmed, the senders |
| `PUT /correspondents/{mappingId}/consent` | records the yes, naming the notice it was given to; refuses `term_over` once the list's 90 days are over |
| `POST /correspondents/{mappingId}/scan` | starts a scan |
| `GET /correspondents/{mappingId}/senders/{correspondentId}` | reads the last message's lines again and says what can be done |
| `POST /correspondents/{mappingId}/senders/{correspondentId}/actions` | records what the person did |
| `DELETE /correspondents/{mappingId}` | deletes the list and takes back the yes |

A sender is named in a path by its row's id, never by its name or domain, so no name reaches a
request log.

### 8.6 The screens (T6)

`apps/web/src/pages/WhoWrites.tsx` (a mailbox's list) and `WhoWritesOverview.tsx` (the menu's
page, §6.5), what both say of a read that failed or was refused
(`components/WhoWritesNotRead.tsx`), their service (`correspondent-service.ts`) and their strings
(`whoWrites.*`, English and Dutch with key parity; the yes's held to its notice by
`i18n/a-yes-given-to-other-words.unit.test.ts`), the entry on `Person.tsx` and
`MappingDetail.tsx`, a link in Finish step 4, and the menu's entry in `Layout.tsx`. A link is drawn from parsed parts only, never from a
header's raw text; it opens in a new tab with no referrer.

### 8.7 The switch

`OWNPACE_WHO_WRITES`, read by one function (`whoWritesAvailability`). Only exactly `true` is on.
Off, every door answers `not_enabled`, the first door says so to the web app, which then shows no
entry, and the job refuses. **To turn it on, on managed:** only on a stack whose published
privacy policy has §4.7 (§5.3; approved by the owner on 2026-12-26). Then set
`OWNPACE_WHO_WRITES=true` in the stack's `.env` for the `api` and the `worker`
(`deploy/compose/managed.yml` hands it to both) and bring the stack up again. On the OTA stack
the `.env` the nightly gate restores is `~/.persistent/ownpace-managed/.env`
(`./deploy/compose/env-upsert.sh ~/.persistent/ownpace-managed/.env OWNPACE_WHO_WRITES=true`);
the gate's own check passes with the switch on and presses nothing (`who_writes_as_set`).
**On the appliance:** the same line in its `.env`.

## 9. The plan

Each task lands alone, with its proof. Nothing is on for anybody until the switch is set.

- **T0 — the guide.** *Your address changes: who to tell, and how*, in English and Dutch, served
  at `/docs/new-address`. No scan, no claim about any one service. Proof: the guides' own tests
  (outline, ids in both languages, links, words).
- **T1 — the written rules.** `packages/shared`: reading the header lines, the unsubscribe URIs,
  the organisation's domain, the sorting, the grouping, how often. Proof: unit tests on every
  rule of §2, and property tests (no scheme but `https` and `mailto` ever comes out; grouping
  does not depend on the order of the messages; counting in two halves equals counting at once).
- **T2 — the read.** §8.2. Proof: the sources' unit tests on fakes (the query asks header fields
  only; the mailbox is opened read-only; Graph's other lines are dropped), a test per wrapper,
  and `a-source-that-only-reads` unchanged and passing.
- **T3 — the tables.** §8.3, the store, the purge, the 90 days. Proof: on a real database, a row
  invisible to another organisation, the cascade from the yes, the purge guards, the clean-up
  deleting only lists whose mail finished more than 90 days ago.
- **T4 — the scan.** §8.4. Proof: the engine on a fake source and a real database (a second scan
  changes nothing; a new numbering recounts; a stop says how far), the job's refusals, the job
  counted where jobs are counted.
- **T5 — the doors.** §8.5. Proof: the OpenAPI guards, every refusal in both languages, the rule
  of who sees names with its own test, the appliance answering the same shapes.
- **T6 — the screens.** §6. Proof: the page's unit tests, the copy guards, the UI smoke in both
  editions.
- **T7 — the words outside the app.** §5.3: the owner approves; the Dutch waits for the owner's
  check.
- **T8 — tested where it runs** (`docs/testing.md`). A real database for T3 to T5; mail seeded
  with these header lines against the Stalwart fixture; the appliance's end-to-end test; a
  section of the managed gate. What needs a container runtime is named in the Status block with
  what ran in its place.
- **T9 — Support's counts.** A view of counts, read by Support's page, every read logged.
- **T10 — the watch (step 2).** *Wrote again* read from the listing a pass already makes, with no
  new read. Only when T0 to T9 are whole and their gates green.
- **T11 — parked.** Step 3, and the one-click request.

**Order.** T0 stands alone. Then T1, T2, T3, T4, T5, T6. T8 runs with each. T7 is the owner's at
any time, and is the gate for the switch on managed. T9 after T3.

**If the one-click request is ever built** (not in this plan): only the POST of RFC 8058, at a
person's press (ADR-0043), for a signature the old provider confirmed that covers both header
lines, never for mail in Junk, under the host rule of `packages/shared/src/reachable-host.ts` in
both editions (it is off on the appliance today, and here the link comes from a stranger's mail),
with no cookie, no redirect followed and the answer's text thrown away. One press for many would
follow ADR-0024's pattern.

**Not in this plan:** sending anything to anyone; reading a message's text; a language model;
anything about what a person pays for; a list for somebody else's mailbox; organisations.

## 10. The owner's decisions of 2026-12-25

These are decided. Each is restated with the product's reason, and none is reopened here.

- **D1 — Built in steps, during the Alpha.** (0) the guide with no scan; (1) the list; (2) the
  watch on who writes again; (3) later, links to the settings pages of common services, a drafted
  request the person sends themselves, and a line *quiet for 60 days*. *Why:* the guide helps
  every tester from the first day and needs no consent; each later step is only worth building on
  what testers do with the one before.
- **D2 — For every mailbox that is added, read from the source mailbox.** A destination that is
  added as a source is read like any source. Where the address changes (a confirmed row in
  `address_change`) a sender can be moved or stopped; where it stays, only stopped; the screen
  says which. *Why:* the old mailbox is where the senders still write, and a mailbox that keeps
  its address still gains from a tidy-up before the move.
- **D3 — Both editions together, in every plan.** The code is shared and sits outside
  `packages/managed`; Free has it, with no price of its own. *Why:* closing the old account is
  the point of the product for everybody, and a self-hoster's mailbox has the same senders.
- **D4 — Only the person signed in, for their own mailboxes.** Not for somebody else's mailbox,
  also not one the owner connected for them, and not on a grant or progress link's page. Support
  sees counts, never a name. Households only. *Why:* who writes to somebody says what they read,
  buy and belong to; that is theirs alone, in a family too.
- **D5 — The first version sends nothing.** It explains, for each sender, what the person can do.
  The one-click request of RFC 8058 is not built until testers ask for it. *Why:* a request sent
  by Ownpace to a link from a stranger's mail is a new kind of risk, and explaining already ends
  most of the work.
- **D6 — What it claims, and how.** Newsletters and marketing, and accounts and services that
  wrote; nothing about what a person pays for. Header lines only, never a message's text. Written
  rules, no language model. *Why:* every row can be explained by a line the person can look up,
  and nothing private is read to make it.
- **D7 — One row per sender and no links**, until the person deletes the list, and at most 90
  days after the mail migration finished. *Why:* a link can be a key to somebody's account at a
  sender, so it is read when needed and never kept; and the list has no use once the move is
  long over.
- **D8 — A separate, explicit yes per mailbox before the first scan.** Taking it back deletes the
  list. *Why:* it is a use of the mailbox beyond copying it, and the providers' terms ask for
  that yes (§5.4).
- **D9 — The privacy texts are altered so that the feature can run**, in this repository, where
  they live: both privacy texts, the screen that asks the yes (which carries the notice itself),
  and `docs/google-oauth-verification.md`. The owner approves the words; the Dutch waits for the
  owner's check; no new acceptance step, since by the owner's word nobody has accepted the
  present version yet. On managed the feature is on for Google and Microsoft accounts once the
  texts say it. *Why:* Google's policy asks for the words before the use (§5.4).
- **D10 — Step 3's directory of settings pages is our own and small**: at most 50 services that
  Dutch households use, each entry with its source and the date it was read, held to the
  discipline of `NOT_TAKEN_ALONG` (`packages/shared/src/address-forms.ts`). *Why:* a wrong link
  under Ownpace's name sends somebody to the wrong place; a short list can be kept true.
- **D11 — The name.** Dutch: *Abonnementen/diensten*. The English is *Subscriptions/services*
  (the owner, 2026-12-26: *"3: ok"*). The word also names a customer's plan, so the billing
  pages keep to *plan*. The Dutch billing page's own *abonnement* (`billing.subtitle`) stays as
  it is (the owner, 2026-12-26: *"5: leave it alone"*).

## 11. Assumptions that wait for the owner's yes

Answered on 2026-12-25 without the owner, as asked, each with a recommendation. Each is built so
that changing it is one place in the code.

- **A1 — The appliance has no sign-in: is the list there for every mailbox set up on it?**
  **Assumed: yes**, each behind its own yes, behind the switch. *Why:* whoever types on its page
  is its owner (0168 §7). *Caution:* an appliance that an admin runs for many people has no flag
  that says so; there the switch is that admin's decision, and the yes screen says the list is
  for one's own mailbox. *To change:* `whoWritesAvailability`.
- **A2 — The English name.** ~~Assumed~~ **Decided: *Subscriptions/services*** (the owner,
  2026-12-26: *"3: ok"*). It is `whoWrites.name`.
- **A3 — The list hangs on the mail migration, not on the connected account.** *Why:* the 90
  days, the person and the purge are all facts of a migration, and the appliance has no account
  rows. *Cost:* two migrations that read one mailbox have two lists. *To change:* the key of
  `correspondent_list`. **Asked by the owner on 2026-12-26** (*"But why does it need adding to a
  migration? Why is an added account not enough?"*) **and not decided.** What an account alone
  does not say: **whose mailbox it is** (one account can hold many people's mailboxes, and §4's
  rule is *only the person whose mailbox it is*; today only a migration says that a mailbox is
  a person's), and **when the keeping ends** (the 90 days are counted from the mail migration's
  end). So a list for an account in no migration needs a rule for whose it is (for example: a
  personal account, for the member who added it), another end of its term, tables keyed by the
  account's mailbox in a new migration of the chain, new words in the privacy policy's §4.7,
  and an amendment of ADR-0056. Since A21 a list can be made from the moment a migration is
  started, and unsubscribing changes nothing in what is copied.
  **The owner came back to it the same day**, twice: *"When i add accounts, we know what it
  carries, like email, right? So, why not be able to scan the mail after having added it as
  account?"*, and then *"I want to use this new features after a mailbox was added as an account.
  So, even before it was added within a migration."* **So it is built, as §12 says**: a list
  hangs on a migration or on an account that is in no migration of mail. What this assumption
  still holds is the appliance, and a migration's own list.
- **A4 — The period looked at is twelve months** back from the first scan. *Why:* a yearly
  renewal mail falls inside it; older mail mostly names senders who stopped by themselves. *To
  change:* `MONTHS_LOOKED_BACK`.
- **A5 — The words of the yes screen** are §6.1's, in both languages. **The Dutch of the page is
  the owner's since 2026-12-26** (*"4: ok"*, to *The Dutch, throughout*). The words of the privacy
  texts (§5.3), in either language, still wait for the owner's approval: that question was asked
  beside it and is not answered yet.
- **A6 — The organisation's domain is worked out by a written rule**, not by the Public Suffix
  List. *Why:* that list would be a new dependency to keep current, for a grouping that only has
  to be good enough to recognise a shop. *Cost:* under a suffix the rule does not know, two
  organisations could fall into one row. **Recommended: keep the rule** until a tester's list
  shows a wrong group; then take the list as a dependency.
- **A7 — A third table** for the yes and the scan's state (§8.3), where the outline named two.
- **A8 — The yes is the express permission Microsoft's terms ask for**, and the legal basis is
  consent (§5.3, §5.4). **Recommended: put both to the lawyer with the policy's next pass**; the
  switch is off until the owner says the texts are right.
- **A9 — The switch is off by default on the appliance too.** *Why:* one code path, and a feature
  no tester has used should not appear by itself. **Recommended:** turn the appliance's default on
  in the release after the first testers have used the list. *To change:* `whoWritesAvailability`.
- **A10 — Header lines the outline named and this version does not read** (§2.2): `Sender`,
  `Reply-To`, `To`, `Delivered-To`, `DKIM-Signature`. **Recommended: leave them out** until a rule
  needs them.
- **A11 — One press, *Delete this list*, both deletes the list and takes back the yes.** *Why:*
  one thing to understand; a list wanted again is one yes away.
- **A12 — On Free a scan follows the pace of a pass** (0157): once a day outside the Alpha, and
  the Alpha's pace during it.
- **A13 — *Finished*, for the 90 days, is the day the mail data type ended** (`path_lifecycle`,
  `done`, `ended_at`). A migration kept copying (the continuous lane) has not finished, so its
  list stays until it is deleted.
- **A14 — Whose mailbox it is rests on what the organisation's members say** (§4). Any member can
  give a migration to another person today, themselves included, and then say yes for it. *Why
  it is left so:* in a household that member already runs the migration, and the list is its
  yes's person's from then on, never shown to the next. **Recommended before organisations are
  admitted:** a yes also needs proof at the mailbox itself, such as a sign-in at the old provider
  in that sitting. *To change:* `whoseMailbox` and the yes's door.
- **A15 — A list's row is the list and who it is from** (§2.4). A discussion list, where the
  mail is `From` whoever posted, becomes one row per poster's organisation, named by the newest
  poster. *Why:* the identifier alone can be borrowed by anybody, and a borrowed one must not add
  itself to the list it imitates. **Recommended:** leave it; read `List-Post` in a later version
  to tell a discussion list from a newsletter.
- **A16 — No link at a provider that stamps nothing** (§2.5). A mailbox whose provider writes no
  `Authentication-Results` gets the list and no links, only the advice to open the sender's own
  mail. *Why:* there, a sender's own line would confirm itself. **Recommended:** leave it.
- **A17 — A message moved between two readings is counted twice** until the list is next counted
  from zero (§8.4). **Recommended:** leave it; the count is a help to choose, not a record.
- **A18 — A scan is not counted against a provider's daily download ceiling** (§8.4), as a pass's
  listings are not. *Why:* it reads nine header lines a message and no message. **Recommended:**
  leave it for the Alpha, and measure one large Gmail mailbox before organisations are admitted.
  *To change:* spend the bytes of each part on the meter in `ImapFlowSource.readHeaderLines`.
- **A19 — The menu's entry stands after *Accounts* for a member, and after *Finish* on the
  appliance** (§6.5), and only where there is a mailbox to offer. ~~Assumed~~ **Decided** (the
  owner, 2026-12-26: *"keep the menu entry where it is"*). The member's menu is the owner's
  (workplan 0153, D7), and this is its seventh entry. *To change:* its two lines in `Layout.tsx`,
  and the order its tests pin.
- **A20 — A reading goes on by itself, in parts, with no press** (§8.4): up to as many parts as
  the mailbox needs on managed, and thirty a press on the appliance. On Free the pace counts
  readings that came to their end. *Why:* a read-back works so, and half a list with a door shut
  for a day helped nobody. *To change:* `requeueStoppedScan` and the door's pace.
- **A21 — A reading does not wait for the first copy of the mailbox's mail** (§8.4; 2026-12-26).
  Until that day it did, by this plan's own caution, and ADR-0056 said so under its consequences.
  The owner, on meeting the wait: *"Why can it not read it before a migration?? Maybe one likes
  to cleanup first?"* *Why:* tidying up before or while the mail is copied is what the list is
  for. *What it costs:* the reading and the first copy ask the same old provider at the same
  time. A reading is light (nine header lines a message, in parts), a provider that refuses ends
  that part as *your old provider refused*, and a pass tries again by its own rules; none of this
  is measured on a real mailbox (A18). The notice's first sentence still says that the mailbox is
  read *once more* (§6.1), which is loose for a list made before anything was copied; it is left
  as it is, because other words there are another notice. **Recommended:** as built. *To change back:*
  `whyNoReadingNow` in `packages/shared/src/correspondent-list.ts`, and a fact for it in both
  editions' reading of a mailbox. **It amends ADR-0056, so it is the owner's to accept.**
- **A22 — No list is made once its 90 days are over** (§5.1, §6.1; 2026-12-26). The yes and the
  scan refuse `term_over` when the mailbox's mail migration finished more than 90 days ago, by
  the very condition the nightly clean-up deletes by (`readMailMigrationEnd`,
  `pruneCorrespondentLists`). *Why:* §10 D7 and the privacy policy's §4.7 say *at the latest 90
  days after*; a yes on day 100 made a list that outlived that until the next night. *To change:*
  `listTermOver`.
- **A23 — An account's list is the member's whose yes it carries, on that member's own word**
  (§12.2). An account in no migration is with no person, and who added it is recorded nowhere.
  While it has no list any signed-in member can give the yes, which says in its first line that
  the mailbox is their own; after that the list is theirs alone, another member's yes is refused,
  and the first door does not name the account to anybody else. *What it rests on, said
  plainly:* one member's word, as A14 says of a migration's list. In a household the owner
  often adds everybody's accounts, and could say yes for a partner's mailbox; the audit log
  records who did, by the account's id. *Recommended:* as built, for households. *To change:*
  `accountListIsYours`; a stricter rule needs a record of who an account is with.
- **A24 — An account's list is kept at most 90 days from its yes** (§12.2), and deleted with the
  account. A list that is gone can be made again, with a new yes. *Why:* §10 D7 counts from the
  mail migration's end, which an account in no migration does not have. *To change:*
  `pruneCorrespondentLists`. **The privacy policy does not say this yet** (§12.6).
- **A25 — A list made from an account goes along into the migration that account is put into**
  (§12.2): the same row, senders, marks and yes, moved the first time one of that migration's
  doors is asked by the member whose list it is; from then on it is a migration's list (§4, §5.1).
  Not somebody else's list, which stays on the account until its member deletes it or its 90
  days end; and not while it is being read, when the migration's yes waits (`already_scanning`).
  *Why:* nobody should be asked again for what they already did. *To change:*
  `moveAccountListIntoMigration`.
- **A26 — Managed only** (§12.5). The appliance has no account apart from its migrations: its
  accounts are written in its migrations' own configuration, and several of them share one row
  of the old shape. Its list stays its migration's, unchanged. §10 D3 asked for both editions
  together; this is the one part of the list that has no appliance side, because there is
  nothing there for it to be about.
- **A27 — Not offered for an account of a Google or Microsoft organisation with many mailboxes,
  because no such account exists here** (§12.2): on managed an account is one mailbox
  (`routes/migrations`, *one mailbox per connection*). If that ever changes, an account's list
  must not follow it without a rule for whose each mailbox is.
- **A28 — On *Accounts*, a mailbox that is in a migration already has the link too, and it leads
  to that migration's list** (§12.4). The owner, told that the link stood only on an account in
  no migration: *"Why not include mailboxes that also are already in a migration?"* There was no
  reason but that its list is reached from elsewhere. **One list a mailbox, never two**: no
  second list is made from the account. Only the mailbox's own person sees the link (§4), so an
  owner or admin who is not that person sees none on that row. It needs the list's own switch
  only, because it is a way to a page that exists, and reads and keeps nothing more.
- **A29 — The yes names the notice its own words are** (§5.2; the review of 2026-12-26): the
  value of the build that drew the page, not the value the server last named. *Why:* a page
  left open across a change of the notice shows the old words, and must not say yes under the
  new value. *What it costs:* in the seconds of an update in which a new page meets an old
  server, a yes is refused as *the words have changed*, and given after a reload. *To change:*
  `yes` in `apps/web/src/pages/WhoWrites.tsx`.
- **A30 — The privacy policy is linked beside a migration's yes, on managed** (§6.1), and not
  beside an account's yes, nor on the appliance. *Why:* the notice is the short of the policy's
  §4.7, and wherever a person hands Ownpace something the policy is one press away (workplan
  0139 T4). An account's yes names a term (90 days from the yes) that §4.7 does not say yet
  (§12.6), and a link there would say that it does; the appliance's owner is not who that
  policy is for. *To change:* `TheYes` in that page. **When the policy gets its paragraph for
  an account's list, the link belongs beside that yes too.**
- **A31 — A mark closes its sender** (§6.3), and taking a mark off does not. *Why:* the list is
  one to work down, and the next sender is the next press. *To change:* `marked` in that page.

## 12. A list made from an account (2026-12-26)

The owner, on first using the list on the OTA stack: *"I want to use this new features after a
mailbox was added as an account. So, even before it was added within a migration."* Earlier that
day: *"Like having the option to start the read on a mailbox added through Accounts tab."*

**Merged to `main` on 2026-12-26** (#2554, `70220c8`), **behind a second switch that is off by
default**, on managed. Merging it turned nothing on: it is on only where somebody set that
switch (§12.5). What waits for the owner: the rules of §12.2 (A23
to A25), the words of §12.6 that are not marked approved there, and the change to what ADR-0056
says (its Amendment log).

### 12.1 What it is

An account added under *Accounts* is one mailbox the organisation gave Ownpace access to. Until
now a list could be made only once that mailbox was in a migration, because the list hung on the
migration. Now a list hangs on **a migration, or an account that is in no migration of mail**.
The page, the yes, the reading of header lines, one sender opened, the marks and the deleting
are the same; nothing is sent, and no link is stored.

### 12.2 The rules

- **Which accounts.** One that mail is copied **from**, that **carries mail** on this deployment
  (`accountCarriesMail`: the cases the mail builder builds for, and no other), that **holds its
  own sign-in** (an account saved for a person to connect through their link does not: its
  sign-in and its list are that person's, on their migration), that is **in no migration of
  mail**, and **not in a test organisation**, which reads only what is marked, and a marker is a
  migration's (ADR-0053). Each other account is refused with what is in the way
  (`accountListMayBe`), and the first door does not name it.
- **In a migration of mail, an account has no list of its own.** Its doors answer
  `in_a_migration` with the migration, and the page goes to that migration's list. So a mailbox
  has one list at a time, under one set of rules.
- **Whose it is** (A23). The member's whose yes it carries. The yes for an account is given to a
  notice of its own (`CORRESPONDENT_ACCOUNT_NOTICE`), whose first line is: *Say yes only for your
  own mailbox. With your yes you say that ‹address› is yours.*
- **How long** (A24). At most 90 days from the yes, and with the account.
- **It goes along** (A25) into the migration its account is put into.

### 12.3 The database

Ledger **0079** gives a list a key of its own: `anchor_id`, a new column in `correspondent_list`
and in `correspondent`, filled from `mapping_id` for every row there is. The list's row says
what the key is the id of: `mapping_id` (a migration) or `connection_id` (an account), exactly
one, by a CHECK; each with its own ON DELETE CASCADE. The senders' key to their list is ON
UPDATE CASCADE, so that a list that moves into a migration takes them along in one statement. No
row is lost: every existing list keeps its key (`a-list-made-before-0079`). Managed **0080**
names the columns the system role's nightly clean-up reads. **A deploy over a build without them
is one-way**, as every migration of the chain is.

**It only adds** (ADR-0017: expand, then contract). Its first form renamed `mapping_id` to
`anchor_id`, and the pull request's lint of both chains refused it, rightly: a rename is a drop
to a build that still reads the old name. So nothing is renamed or dropped. In `correspondent`
the old `mapping_id` is **not read and not written any more**, and stays, empty for every sender
found since. **Open, the owner's:** a later migration of its own that drops that column, once no
build that reads it can run, as ledger 0076 dropped one.

### 12.4 The doors, the job and the pages

- `GET /api/correspondents` gains `accounts`: the accounts on offer to the one asking. Six doors
  under `/api/correspondents/accounts/{accountId}`, in a migration's shapes with `of: account`
  (`apps/api/src/routes/correspondents/accounts.ts`). A migration's doors take along the list its
  member made from the account (`takeAlongTheAccountsList`).
- The mailbox is opened from the account's own row (`buildMailSourceForAccount`), with a pass's
  care: a closed organisation refused, Microsoft's new refresh token stored back on the account,
  the organisation's budgets. No marker, which is why a test organisation is refused before.
- The scan's job names a migration **or** an account, and asks again before every part that the
  account is still one a list may be read from.
- *Accounts* shows *Who still writes to this mailbox?* on the row of an account the server
  names. The list's page stands under the menu's page (`/who-writes/accounts/‹id›`), with its own
  first heading; the menu's page lists such accounts with the migrations' mailboxes. No
  migration's bar stands above that page, so since the review of 2026-12-26 the way back to the
  menu's page is above its heading (*← Subscriptions/services* / *← Abonnementen/diensten*), as
  a person's page has *← Migrations*; until the page knows the mailbox its heading is the
  page's name; and its groups are headings of the second level.
- **And on the row of an account that one of the reader's own migrations reads** (A28): the
  first door names, with each of the reader's mailboxes, the account its mail is read from
  (`accountId`), and the row leads to that migration's list. Where several of the reader's
  migrations read the one account, to the menu's page, which names each. This is on wherever the
  list is (`OWNPACE_WHO_WRITES`); it does not wait for the second switch.

### 12.5 The second switch

`OWNPACE_WHO_WRITES_ACCOUNTS`, in the stack's `.env`, read by the api and the worker
(`whoWritesFromAccountsAvailability`). On only when it is exactly `true` **and**
`OWNPACE_WHO_WRITES` is. Off: the first door names no account, the *Accounts* page shows no
link for an account in no migration, and every door of an account's list refuses
`accounts_not_enabled`; a yes can still be taken back. (The link on the row of a mailbox that is
in a migration is the list's own, and stays: A28.) **To turn it on:** set both in the stack's `.env` and bring the api and the worker
up again. On the OTA stack that is the owner's to do when they want to try it; **on live only
after the privacy policy says it** (§12.6), which is the reason it is a switch of its own. Not
on the appliance (A26).

### 12.6 The words that wait for the owner

**The yes for an account, since the review of 2026-12-26** (`2026-12-26b-account`): the member's
own word first, as a line of its own, then the five labelled lines of §6.1 with an account's own
term for the fifth. No policy is linked beside it (§11 A30). ***How long* is approved** (the
owner, 2026-12-27; §13.3), as are the lines it shares with §6.1. **The first line and the
button, which the review left as they were, still wait for the owner:**

| | English | Dutch |
|---|---|---|
| First | Say yes only for your own mailbox. With your yes you say that ‹address› is yours. | Zeg alleen ja voor uw eigen mailbox. Met uw ja zegt u dat ‹adres› van u is. |
| How long | **How long:** until you delete the list, which also takes back this yes; at the latest 90 days after your yes. If this mailbox is in a migration by then, at the latest 90 days after its mail migration has finished. | **Hoe lang:** tot u de lijst verwijdert, waarmee u ook dit ja intrekt; uiterlijk 90 dagen na uw ja. Staat deze mailbox dan in een migratie, dan uiterlijk 90 dagen nadat de mailmigratie is afgerond. |
| Button | **Yes, this is my mailbox: make the list** | **Ja, dit is mijn mailbox: maak de lijst** |

The first line and the button are as they were. The notice a list made from an account before
the review was given (`2026-12-26-account`) had §6.1's six sentences of that day between its
first line and this one: *The list is deleted at the latest 90 days after your yes. If this
mailbox is in a migration by then, at the latest 90 days after its mail migration has finished.*
/ *De lijst wordt uiterlijk 90 dagen na uw ja verwijderd. Staat deze mailbox dan in een migratie,
dan uiterlijk 90 dagen na het afronden van de mailmigratie.*

On *Accounts*: *Who still writes to this mailbox?* / *Wie schrijft er nog naar deze mailbox?*
Under the menu's heading, where accounts are offered (shortened by the review, and approved by
the owner on 2026-12-27; §13.3): *You can do this
as soon as a mailbox is added under Accounts, also before it is in a migration, and until 90
days after its mail migration has finished. The old mailbox must still be there to read.* / *Dat
kan zodra een mailbox bij Accounts is toegevoegd, ook voordat die in een migratie staat, en tot
90 dagen nadat de mailmigratie is afgerond. De oude mailbox moet dan nog te lezen zijn.*

Above an account's list, where a migration's list says where a new address is confirmed
(shortened by the review, and approved by the owner on 2026-12-27; §13.3): *This mailbox is in
no migration yet, so the list shows only how to
stop a sender. The list goes along into its migration; once a new address is confirmed there, it
also shows how to give that to each sender.* / *Deze mailbox staat nog in geen migratie, dus de
lijst laat alleen zien hoe u een afzender stopt. De lijst gaat mee naar de migratie; is daar een
nieuw adres bevestigd, dan laat de lijst ook zien hoe u dat aan elke afzender doorgeeft.* An
account in no migration has no page of a person's with *Addresses* on it, so the migration's
sentence would send the reader nowhere.

**The privacy policy, proposed and not in force.** §4.7 says the list is made for a mailbox *you
migrate*, and is kept at most 90 days after that mailbox's mail migration finished. For an
account in no migration it would need one more paragraph, in both languages:

> *You can also make this list for a mailbox you added under Accounts, before it is in any
> migration. We then ask you to confirm that the mailbox is your own. Such a list is deleted
> when you delete it or the account, and at the latest 90 days after your yes; once that mailbox
> is in a migration, the term above applies.*
>
> *U kunt deze lijst ook maken voor een mailbox die u bij Accounts hebt toegevoegd, voordat die
> in een migratie staat. We vragen u dan te bevestigen dat de mailbox van uzelf is. Zo'n lijst
> wordt verwijderd wanneer u de lijst of het account verwijdert, en uiterlijk 90 dagen na uw ja;
> staat die mailbox eenmaal in een migratie, dan geldt de termijn hierboven.*

The published texts are not altered by this branch. §2 and §6 of the policy speak of data used
for a migration; a list for a mailbox that is not being migrated is a use beside that, which is
a question for the owner and, with A8's two, for the lawyer. `docs/google-oauth-verification.md`
names the list as a feature that reads a Google mailbox; with this it can do so before any
migration, which the submission must say before the switch is set where Google accounts are
read.

### 12.7 Tested

- **On a real PostgreSQL**, run here against a local one: a list hung on an account and gone
  with it; the CHECK on what a list hangs on; another organisation's row security; the move into
  a migration with senders and marks, and when it does not move; an account's 90 days; the
  system role's grants for the clean-up (`a-list-that-goes-with-its-yes`,
  `a-system-role-that-is-not-the-owner`).
- **The doors**, on the in-process database under row security
  (`apps/api/src/routes/a-list-made-from-an-account.unit.test.ts`): off unless its own switch is
  set; each account a list may not hang on; the account's own notice; the list its member's and
  nobody else's, whatever their role; ids only in the payload; the move.
- **The job** (`a-scan-that-goes-on-by-itself`): read from the account's own row, its next part,
  its switch, and nothing read once the account is no longer one.
- **The sweeps of every door that starts work** press the account's scan door too, as the tenth
  (`__tests__/doors-that-start-work.ts`): held under an operator hold, refused for a closed
  organisation, and an enqueue that failed answered with a reference and none of the queue's
  words.
- **The pages**: unit tests, and in a browser on a phone in Dutch, from the *Accounts* page to
  the list; and that the row of a mailbox in a migration leads to that migration's list, with no
  link on a destination's row or on a colleague's mailbox (A28).

**Not tested, said plainly:** against a real mailbox of any provider. `buildMailSourceForAccount`
is put together from the parts a pass's builder uses, and no test here opens a mailbox with it:
the doors' and the job's tests stand a seeded mailbox in its place. The first real reading is
the owner's on the OTA stack. And no end-to-end run of the managed gate presses anything of it.

## 13. The review of the screens and the words (2026-12-26)

The owner, after using the list on the OTA stack: *"It works. But check if the UX can be better
for this new feature, more fitting the overall UX of Ownpace. Also revisit the explaining texts:
can the be more to the point?"*

### 13.1 How it was looked at

Every state of the list's pages was opened in Chromium over the browser suite's fixtures and
photographed, on a phone (390 pixels) and a desktop, in Dutch and English: the yes, the list, a
sender opened (with ways, withheld, with none), a reading under way and one that stopped, no
address confirmed, the 90 days over, a read that failed and one that was refused, the menu's
page, an account's yes and list, and the entry on a person's page, a migration's page and
*Accounts*. Beside them the pages a person meets around them: Migrations, a migration's page, a
person's page, Accounts, Needs you, the Sharing checklist, Check, and the queues' shared parts
(`components/queues/`). The pictures were taken from a scratch copy of the suite and are in no
commit.

### 13.2 What was found, and what was done

| Found | The neighbours | Done |
|---|---|---|
| The yes was six sentences in a list (seven for an account), all of one weight; on a phone its button stood three quarters down the screen, and an account's lower still | Check: a heading, a line, the button | Five labelled lines in the policy's own order; the button stands a hundred pixels higher (§6.1) |
| No way from the yes to the privacy policy | The request form, the Connect buttons and the report form each link it beside what they collect (0139 T4) | Linked beside a migration's yes on managed (§11 A30) |
| Every row carried its own button, *What can I do?*; a row was about 120 pixels high on a phone | The Sharing checklist: a mark before the name, a count of what is settled, a folder that opens on one press with an arrow | A row is one press with that mark and arrow; *‹n› / ‹m› settled*; one line says what opening a sender is for (§6.2) |
| A mark left the sender open, and showed only after the list was read again | A row of the Sharing checklist loses its buttons on its mark | A mark closes its sender and shows at once (§6.3, A31) |
| A read that failed, and a refusal, were one amber sentence each | The queues: a failure red in a box with its mark, a refusal amber | `WhoWritesNotRead`, on both pages (§6.5) |
| The heading asked *Who still writes to …?* while the page loaded, and under a refusal | No page names what it does not know | No heading until the mailbox is known; an account's page says the page's name (§6.5, §12.4) |
| A small line with the page's name stood above the heading | No page under a migration repeats the bar | Gone |
| A reading that stopped short read like one that finished | A refusal's amber | Amber, with its mark (§6.2) |
| An account's list had no way back but a link at its foot | A person's page: *← Migrations* above its name | *← Subscriptions/services* above its heading (§12.4) |
| *Delete this list* looked like *Look again* | *Delete* on Accounts: red words | Red words; its one confirmation is as it was |
| Where a list can be made, and what a list says with no new address confirmed, ran to four sentences | A step of a migration: one or two lines | Shorter, and still on the page (§6.2, §6.5, §12.6) |
| A page left open across a change of the notice could say yes under the new value to the old words | | The yes names the notice its words are, and a guard holds the words to the value (§5.2, A29) |

**Read and left as it is:** the servers' own refusals (`packages/shared/src/correspondent-list.ts`),
each one or two short sentences already; the three presses that mark a sender and the words on
them, which answer *What did you do?* as a person would; the sentences inside an opened sender
but for when the way through the mail itself is said (§6.3); *Look again*, *Go on*, and the
confirmation before a delete; the menu's entry, which stays where it is (§10, A19); and the
menu's page with one mailbox on it, which is one press more than going straight to that list
but is where the rest is said.

### 13.3 The sentences, as they were and as they are

**Approved by the owner on 2026-12-27**, in both languages: *"ok to all 13 sentences, thought
I'll update the Dutch somewhere later on. Not blocking."* The thirteen, as they were numbered
when the owner read them:

| Nr. | The sentence |
|---|---|
| 1 to 5 | The five lines of the yes (§6.1): what is read, what is kept, who sees the list (with the appliance's line for it), what is sent, and how long |
| 6 | *How long* in an account's yes (§12.6) |
| 7 | *The full text:* before the link to the privacy policy |
| 8 | When a list can be made |
| 9 | The same, where accounts are offered |
| 10 | No new address confirmed |
| 11 | The same, above an account's list |
| 12 | How many senders are settled, and what opening a sender is for |
| 13 | The way back from an account's list |

**The Dutch may still change, by the owner's hand.** A change to the Dutch of 1 to 7 is a change
of what a yes says, so it comes with a new value of that notice (§5.2), which the guard on the
words of a yes asks for. The Dutch of 8 to 13 changes without one.

The yes is in §6.1 and §12.6 line by line; the others:

| Where | Was | Is |
|---|---|---|
| When a list can be made (EN) | You can do this as soon as a mailbox is in a migration here: before or while its mail is copied, and afterwards too, up to 90 days after its mail migration has finished. The old mailbox must still be there to read. | You can do this as soon as a mailbox is in a migration, also before its mail is copied, and until 90 days after its mail migration has finished. The old mailbox must still be there to read. |
| (NL) | Dat kan zodra een mailbox hier in een migratie staat: voordat of terwijl de mail wordt gekopieerd, en ook daarna nog, tot 90 dagen nadat de mailmigratie van die mailbox is afgerond. De oude mailbox moet dan nog wel te lezen zijn. | Dat kan zodra een mailbox in een migratie staat, ook voordat de mail is gekopieerd, en tot 90 dagen nadat de mailmigratie is afgerond. De oude mailbox moet dan nog te lezen zijn. |
| The same, where accounts are offered (EN) | You can do this as soon as a mailbox is added under Accounts, before it is in any migration, and afterwards too, up to 90 days after its mail migration has finished. The old mailbox must still be there to read. | You can do this as soon as a mailbox is added under Accounts, also before it is in a migration, and until 90 days after its mail migration has finished. The old mailbox must still be there to read. |
| (NL) | Dat kan zodra een mailbox bij Accounts is toegevoegd, ook voordat die in een migratie staat, en ook daarna nog, tot 90 dagen nadat de mailmigratie van die mailbox is afgerond. De oude mailbox moet dan nog wel te lezen zijn. | Dat kan zodra een mailbox bij Accounts is toegevoegd, ook voordat die in een migratie staat, en tot 90 dagen nadat de mailmigratie is afgerond. De oude mailbox moet dan nog te lezen zijn. |
| No new address confirmed (EN) | No new address is confirmed for this mailbox, so the list shows only how to stop a sender. Does your address change? Confirm the new address first, under Addresses on your own page. The list then also shows how to give it to each sender. | No new address is confirmed for this mailbox, so the list shows only how to stop a sender. Does your address change? Confirm the new one under Addresses on your own page. |
| (NL) | Voor deze mailbox is geen nieuw adres bevestigd. De lijst laat daarom alleen zien hoe u een afzender stopt. Verandert uw adres? Bevestig dan eerst het nieuwe adres, onder Adressen op uw eigen pagina. Daarna laat de lijst ook zien hoe u het aan elke afzender doorgeeft. | Voor deze mailbox is geen nieuw adres bevestigd, dus de lijst laat alleen zien hoe u een afzender stopt. Verandert uw adres? Bevestig het nieuwe adres dan onder Adressen op uw eigen pagina. |
| The same, above an account's list (EN) | This mailbox is in no migration yet, so no new address is known for it and the list shows only how to stop a sender. Once the mailbox is in a migration and its new address is confirmed there, the list goes along and also shows how to give it to each sender. | This mailbox is in no migration yet, so the list shows only how to stop a sender. The list goes along into its migration; once a new address is confirmed there, it also shows how to give that to each sender. |
| (NL) | Deze mailbox staat nog in geen migratie. Er is daarom geen nieuw adres bekend, en de lijst laat alleen zien hoe u een afzender stopt. Staat de mailbox later in een migratie en is daar het nieuwe adres bevestigd, dan gaat de lijst mee en laat die ook zien hoe u het aan elke afzender doorgeeft. | Deze mailbox staat nog in geen migratie, dus de lijst laat alleen zien hoe u een afzender stopt. De lijst gaat mee naar de migratie; is daar een nieuw adres bevestigd, dan laat de lijst ook zien hoe u dat aan elke afzender doorgeeft. |
| How many are settled (new) | | ‹n› / ‹m› settled · ‹n› / ‹m› afgewerkt |
| What opening a sender is for (new, where each row said *What can I do?* / *Wat kan ik doen?*) | | Open a sender to see what you can do, and to mark what you did. · Open een afzender om te zien wat u kunt doen, en om aan te geven wat u hebt gedaan. |
| Before the link to the policy (new) | | The full text: · De volledige tekst: |
| The way back from an account's list (new) | | ← Subscriptions/services · ← Abonnementen/diensten |

No longer said, with the button a row had: *What can I do?*, *What can I do about ‹name›?*,
*Close* (*Wat kan ik doen?*, *Wat kan ik doen met ‹naam›?*, *Sluiten*).

### 13.4 Proposed, and not built

Each would be a step of its own, and none is needed for what is here:

- **A link in the place of the words *under Addresses on your own page*.** The list's answer does
  not say whose page that is. It would be one more field of that answer, which a server of
  before would not send.
- **Only what is left.** A press that hides the senders that are settled, for a list of a
  hundred. A count and the marks are what is here.
- **A shorter day on a row.** *1 nov 2026* where a row says *1 november 2026*, which is what
  makes a row three lines on a phone. The day's form is the formatter's, for every page.

### 13.5 What it is held by

The pages' own tests, which say each state as the page now says it, and among them: the yes
named by its own notice also when the server names a later one; a mark that closes its sender,
shows at once and keeps focus; a refusal apart from a failure; and no heading for a mailbox the
page does not know. The guard on the words of a yes. In the browser suite, on a phone in Dutch:
the yes on the first screen with its five lines and the policy's link, a row as one press as
wide as its card, and a sender settled with one press; and the yes with its notice read by axe
beside the two pages that already were.
