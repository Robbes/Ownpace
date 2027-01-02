# Workplan 0171 — What alpha.20 adds

> **In one line:** alpha.20's six features: Apple's export read (Experimental), grant links for Microsoft, Dropbox and Apple, shared calendars left to their owner and re-shared, flag changes kept in step, free space checked before Start, aliases and MX checked on Finish.

## Status — 2027-01-02 (update this block at the end of every session)

**2026-12-24: who a calendar is shared with is carried over (T7, #2515).** Built for alpha.44, with no
database change (§8). The sharing list and the report read it when somebody asks, for each calendar
that the account owns and the migration copies. After the switch a press shares one again at a
Nextcloud, in both editions (ADR-0032, its amendment of this day). Built otherwise than §4.5 and
§4.6 say:
- **Somebody who only saw when there is an event is a person's step**: Google's `freeBusyReader`,
  Microsoft's free/busy and limited roles, and `read-free-busy` of a CalDAV server. §4.5 made read
  access of Google's. A share shows every event, and nobody gets more than they had.
- **A role says whose it is where it is not one person's**: `reader (group)`, `(domain)`,
  `(not answered)`, `(unknown)`. So `share_grant` needed no column.
- **CalDAV** is asked for the standard's own list (`DAV:invite`) and for the public address too, which
  is kept nowhere. A calendar without a list is shared with nobody only where another one of the same
  listing has one: Apple describes the list on shared calendars alone. Otherwise it is *not read*.
- **All of it, or *not read***: one calendar whose sharing the source does not say makes the whole
  answer so, as it does for Microsoft.
- **The grantee is an account there**, by its name, else the one that has the address. A calendar has
  no share by mail, so nobody, or more than one, is refused in words that say what to do.
- **The calendar is found by what was copied into it** (`item.target_ref`, `readCalendarsAtTarget`).
  Nothing else keeps its address. The writer makes it from the name at every pass, and two calendars
  whose names come to the same letters are one there; such a one is not shared. (Since 2026-12-31 they
  stay two, and a calendar goes where its copies are: 0092 T21. What an earlier version put in one is not
  shared.)
- **200 is not the answer**: the calendar's own list is read before and after. Who is in it already
  stays as they are.
- **A calendar in the bin is not shared.** Nextcloud keeps it at its address, and says that it is no
  calendar only where one of the calendar's own properties is asked for too. The first run against a
  real one found that the press did not ask, and shared it; it asks for `deleted-at` now.
- **An address is the account's in every version** (#2517). A Nextcloud before 35 finds an account by
  its address where its name is asked for, takes the first of several, and answers under the address.
  The first run against 34, on `main` after the merge, found that the press took the address for the
  name: the share was made, and the page said that it was not. The press reads the account's own name
  now, and looks an address up as at 35. That run is part of a pull request too since then, when one
  changes an integration test.
- Without `createCalendarShare` a calendar's row is refused as a person's (`manual_only`), not as
  `no_share_api`.
- A row that was a person's from before is judged again when the list is read from the source, while
  nobody has settled it.
- The table of address changes (0168) is used by the press of one row and by the one for all rows
  too, for files as well. Only the folder press used it.

Not built: the calendars of a Microsoft account connected with one person's own sign-in (§12, 4),
and a JMAP destination (§12, 5). Not seen: what a real Google and a real Apple account answer.

**2026-12-24: a calendar somebody else shares is left to its owner's migration (T6, D1 (a)).** The
owner answered it with *"yes to all"*. Merged in #2507, for alpha.43, and the privacy policy's lines
on it in #2508, in words the owner approved (*"Yes, add"*). A migration made from now on leaves such a calendar out, lists
it on *Review and start* and on its own page with its owner and how much is in it, and copies it when
it is ticked. The choice is written into a migration's own settings when it is made. One from before
has none: it copies every calendar as it did, and asks its source nothing new. No database change
(§8). Taking a tick away stops the copying, and what was copied stays: a pass concludes nothing
about a calendar it did not list. Built otherwise than §4.2 and §4.3 say:
- The field is `owner`: Nextcloud names a person, not an address.
- **CalDAV** is believed only where one answer of the same listing is the account's own. Otherwise
  the server's two spellings cannot be compared, nothing is said, and its calendars are copied.
- **Google** says it through the Calendar API's list, on the grant it has. That API has to be on in
  the Google Cloud project (`docs/google-workspace-setup.md`). Until it is, every calendar is copied
  and the worker's log says why.
- **Microsoft** says `isSharedWithMe`; the `isShared` of §4.1 and §4.2 is in its beta alone. A
  calendar shared from outside Outlook may not carry the mark, and is copied.
- It is left out in `packages/core/src/dav-sync.ts`'s calendar pass, not in `reconcile.ts`. Task
  lists are copied as before.
- The words leave out what only T7 makes true: that the calendars *stay shared*, and that the
  owner's migration shares them again. They say that the owner can.
- An account that a person connected through their own link is not named on the organisation's pages
  (ADR-0035): there it is how many, and one tick for all of them.
- The scope manifest's line of 2026-12-23, below, is rewritten with it, and the site's page of known
  limitations has the subject.
- For alpha.44: who changes the choice afterwards is in the audit log, with how many of these
  calendars are copied from then on, and never which (0137 T4).

Not seen at a real provider: what Google answers, and Microsoft's mark on a calendar that somebody
really shared. T7 is the entry above.

**2026-12-24: a Microsoft link asks which account, and is told none (T3).** Since alpha.20 it sent the
named account as a hint beside `prompt=select_account`, a pair that Microsoft's documentation rules
out and that its own sign-in library says the service refuses. It sends the question alone now, as a
member's own *Connect with Microsoft* always has (§3.3; why not the hint alone is in 0108 T8 (e)).
Whoever signed in with another account is told to open the link again and choose, where the page
told them to sign out of Microsoft first (§3.4). A real Microsoft link has still not been seen (§10).

**2026-12-23: the defect of §4.1 is closed without T7, and a shared calendar is named for what it
is.** A calendar's share row went to Nextcloud's share API for files with the calendar's name for a
path. The mapping table now calls it `manual` on every target, with who shares it and at what level,
and a row stored as `clean` before is judged again when it is read (`asJudgedNow`), so no press
sends one. T7 turns the verdict back for the targets it builds a calendar share for (§4.6). The
scope manifest says under *Partial* that a calendar somebody shares with you arrives as your own
copy, which T6 would change.

**2026-12-18, index pass (0147 T3): T2 is merged.** Docs only. T2's row said *Built 2026-12-06, in
review (draft, for alpha.31)*. It merged on 2026-12-07 at 07:59 UTC as #2354 (`6521e1a6`), and is in
`v0.2.0-alpha.31` (0146's entry of 2026-12-08). T13, the owner's decisions, is left as written. The
merged rows build seven of §11's nine as advised, on the owner's *"yes on all"* (§1), each in a
released tag. In alpha.20: D3 (a) and D4 (a) by T9, D6 (a) and D9 (a) by T1, D7 (a) by T3 and T10,
and D8 (a) by T10. In alpha.29: D2 (a) by T8. D5 asked which of T3, T4 and T5 comes first if time
ran short: T3 is merged, and T4 and T5 were built as 0174 T2 to T4 (#2167, alpha.21), so no row
waits on it. Only D1 has nothing built: T6 and T7, which it decides, are 📋. Which of D1 to D9 the
*"yes on all"* settles is the owner's to say.

**2026-12-06: T2 decided, and the merged rows brought up to date.** The owner answered a numbered list on 2026-12-06 with *"1 yes, 2 yes, 3 now, 4 yes, 5 yes, 6 later, 7 yes, 8 yes"*. Item 3, of
Apple's export on the screens, guides and site (T2): *"3 now"*. It is in alpha.31 if the owner's
read of its Dutch lands before alpha.31 is folded, otherwise in alpha.32. It is built as #2354.
Read from GitHub the same day, the rows that read open are merged: T1 as #2134 (`c44fa587`),
T3 as #2136 (`3f397278`), T9 as #2132 (`d0ef13ea`) and T10 as #2135 (`e490cd3e`), all on
2026-11-25 between 00:05 and 01:36 UTC, in alpha.20; T8 as #2331 (`f008c791`, 2026-12-06 00:15
UTC) with #2332 (`484fe124`, 02:20 UTC), in alpha.29.

**2026-12-06, T2 built (a draft pull request, for alpha.31).** Planned for alpha.20 and never
built; the owner, 2026-12-06: *"3 now"*. §2.5 and §2.6 as written, the six keys word for word in
both languages. Where the build had to choose:

- **The part count is asked of Apple's export only.** A field may now be asked only while another
  field has one answer (`askedWhen` on the credential descriptor, read through `fieldsAsked` by the
  Accounts form, which posts nothing typed into a field no longer asked). Not required: an
  extracted export has no parts to count. Per mapping, with the path, as `where` is: a reused
  connection's next export carries its own count, and never a count without its folder.
- **The count reaches the reader through every door.** The create schema takes `parts` (a whole
  number from 1, refused by name otherwise) and stores it through the shared parser; the
  connections door turns the typed text into the number, as it does a port. And two openers
  dropped it: Test on the connection and the count before anything moves opened the reader with
  the provider and path alone. Both now pass the location whole.
- **`fewerParts` is a code, not only English.** `ArchiveUnreadable` carries the two numbers, the
  probe answers `{ code: 'fewerParts', found, expected }`, and the screen says
  `account.archiveProvider.apple.fewerParts`. The qualification's line (the count before anything
  moves) still carries the reader's English sentence, as every archive refusal there does.
- **The Advanced Data Protection line** is the Apple option's own line on the archive form (with
  its *Why?*), and the line under Apple's export tick on *Start a migration*. Apple's support
  pages, read 2026-12-06, do not say "Advanced Data Protection" in the data-copy text: 102208
  leaves out data that *"is stored in an end-to-end encrypted format that Apple cannot decrypt"*,
  and 102651 lists iCloud Drive and Photos as end-to-end encrypted under it. The guide quotes both
  and says it is the two read together.
- **The site rows are `limit`, not `yes`.** The Leaving pages know `moves`, `limit` and `no`; a
  row that moves by an export with its limit named is `limit`, as Google's Takeout photos are. So
  iCloud Drive and photos are `verdict: 'limit', by: 'archive', experimental: true`, with the two
  limits rewritten to say they come through Apple's own export, a step for the export, and the
  page's cards `['apple', 'archive']`. The estimate counts Drive and photos from one export as one
  migration (`calcOffers`).
- **The *To be tested* machinery is gone**, not left dormant: the option tag, the
  `noReader.apple-privacy` and `untested` strings, and *Start a migration*'s line for an export
  no reader opens. A third export without a reader would show no tick box, and
  `an-export-we-cannot-read-yet.unit.test.tsx` fails until it has one.
- **Not proven here:** a real Apple export of more than one part, or of photos (§10); the form in a
  browser against a running API (the unit cases mount the Accounts page and *Start a migration*).

**2026-12-05, T8 built, in review (a draft pull request for alpha.29).** Planned for alpha.20 and
never built; the owner, the same day: *"Take on other parked/waiting work into alpha 29."* §5.3
and §5.4 as written, and §5.5's three lines and the ledger README. Where the build had to choose:

- **Every mail source reports read state**, checked source by source before `\Seen` stopped being
  the IMAP destination's default: the IMAP source fetches FLAGS with every message it lists (the
  full listing and a window's), Gmail's view and the Graph fallback list through it, and Graph
  selects `isRead`. A Graph message listed without `isRead` is said to be of unknown read state
  (`MailItem.readStateUnknown`): it lands read, as before, and its keywords are not compared.
- **CHANGEDSINCE where it saves a request.** The full listing already fetches every message with
  its MODSEQ (imapflow enables CONDSTORE and asks MODSEQ on every fetch), so it compares that with
  the keyword cursor instead of asking again; a window's listing, which fetches only its new
  messages, asks for its known ones with `CHANGEDSINCE`. The keyword cursor moves once a folder's
  changes were all looked at and none of their patches was refused.
- **A refused patch holds its collection's keyword cursor.** A destination that cannot change a
  keyword, or refuses, leaves the copy and its row as they were, said once per pass. A refusal
  holds the keyword cursor of the collection it happened in, no other's and never the content
  cursor, so the next pass is listed the change again and tries it. Graph keeps no keyword cursor:
  its delta lists the message again when it next changes. A destination that cannot change a
  keyword at all holds nothing, as no retry would help.
- **A 90-day window keeps its own keyword cursor**, under its own content cursor's key
  (`keywordCursorKey(windowCursorKey(path))`; an ordinary pass's is `keywordCursorKey(path)`, as
  §5.3 says), so a pass of everything never starts from one whose pass compared only the window.
- **Counts.** A patched copy is counted as skipped, as a recorded version always was, and the pass
  result adds `keywordsUpdated` and `keywordsLeft`. A change on an adopted copy is counted with
  `changedButAdopted`; a change after the cutover is not counted as one left after the switch:
  keywords are not content.
- **The first pass after the upgrade** gives every copy of a migration still before its cutover
  the source's whole set once, one patch a message; the pass deadline spreads it over passes.
- **What it cannot tell, it leaves** (an independent review of the pull request, 2026-12-05). A
  row that names no collection (written before collections were recorded) is not kept in step:
  where its copy is cannot be told, and the IMAP writer's patch by UID in the mailbox of the
  folder that lists the message now could reach another message. A key one listing shows twice
  (two messages with one Message-ID in one folder: a list's copy and a direct one) is compared for
  neither, or the copy's flag would be set and taken off on alternate passes.
- **Left for later** (the same review): a message read and then moved or archived between two
  passes keeps the flags its copy has, as the move is the owner's to decide (§11.1) and the
  listing that now has it passes it over, Gmail's All Mail included. A pass that was running when
  the cutover was pressed finishes as it started, as a content rewrite does. A patch Graph's
  destination refused is tried again when the message next changes. A server without CONDSTORE
  costs a ledger read of every known message on every pass, and a window's pass now fetches its
  known messages too.
- **A pass for a migration that is gone** (alpha.30; the owner, 2026-12-06: *"Shall I make the
  worker end such a pass quietly in alpha.30: yes."*). The product's twin of the smoke's race that
  failed #661: a pass the tick queued for a migration its owner deleted before it started failed at
  its run row's foreign key on every attempt. It now ends without an error before it opens the run
  row (`migrationIsGone`, `aRunRowForAMigrationGone`, `stopping-a-pass.ts`).
- **Never a failed pass** (found in the code while E2E (managed) #661 on `main` was read,
  2026-12-06, whose own failure was the managed smoke's race, not this; the owner, the same
  morning: *"1. A gap in T8: fix in alpha 29."*). Keeping flags in step read and wrote outside any
  per-message catch: the ledger's read of a known message, its record of the keywords last
  written, and the keyword cursor's read and write. One that failed ended the whole pass, and the
  job's retry ended the same way. Each now leaves that copy as it is, counted as left
  (`keywordsLeft`) and holding its collection's keyword cursor as a refusal does, so the next pass
  compares it again; a keyword cursor that cannot be read is a pass that compares every known
  message, and one that cannot be kept costs the next pass a compare. Said once a pass, apart from
  the destination's refusals. A copy patched whose record then failed is patched again: the same
  difference, and no change where it had landed.

**2026-11-25: T4 and T5 move to workplan 0174.** Dropbox's grant link and Apple's page did not
make alpha.20. The owner then asked for grant links for every account a person can grant,
sources and destinations, in alpha.21 (*"1: b"*, *"2: a"*). [Workplan 0174](./0174-grant-links-for-every-account.md) supersedes T4 (its T2) and T5 (its
own-password page, T3 and T4, for Apple and every password kind); §3.5 and §3.6 here stay as
the record of what was planned.

**2026-11-24, the owner's answer on T1.** Where a photo in no album lands: under the export's
own top wrapper folder (for example `iCloud Photos`), never the iCloud Drive root. The owner:
*"B ok yes"*. §2.2 says so, and a unit case pins it with a zip whose file name differs from the
wrapper.

**2026-11-24, T1 built, in review (draft, not merged before alpha.19 is tagged).** Apple's reader
reads Drive and photos zips built after 0116's layout; its unit cases pass. Three shared shapes
grew, additively, beyond §9's file list, and the pull request says so: `parts` on the archive
location and source (so the count reaches the reader; T2 adds the form field and the API's
schema), `modifiedUtcSeconds` on a zip entry, and an optional `modifiedAt` on the archive tree.
The form's *To be tested* tag left with the list, so two web guards and the archive card's hint
moved with it.

**2026-11-24, T9 built (in review, not merged):** free space at the destination is read and
said before Start, as §6 and D3 (a), D4 (a) describe. §6.2's interface is as fixed. Three things
the plan left open, decided in the build and said in its pull request: the route's answer carries
a `destination` (the host, or *Cirrux*) for the screen's `{destination}`; a pool of calendars,
contacts or tasks alone, and an `unlimited` answer, draw no line; a question that fails as a whole
is said in one more line (`start.check.space.notRead`). Free space is read per migration, so two
migrations into one account are not added together.

**2026-11-24, the owner's answer on T3.** ADR-0035 is amended: from alpha.20 a grant link also
covers Microsoft accounts, personal and work, through this seam; Dropbox and Apple follow in T4 and
T5. The owner: *"C yes agreed, amend and in PR"*. The person page's two-applications refusal now
names the account's own provider (`twoClientsAt`), in English and Dutch.

**2026-11-24, T3 built, in review (draft pull request, not merged before alpha.19 is tagged).**
The grant-link provider seam and Microsoft's link, personal and work, bound to the named account;
`User.Read` on every new Microsoft consent (D7 (a)). Two additions to §3.2's fixed interface:
`consentUrl` also takes the client, the scope and the data types, and `finish` takes the client
and answers a refusal as well as a success (the pending state holds the client; a code exchange
can be refused). The plan's `grant.wrongAccount` sentences live in `@openmig/shared`
(`anotherAccountAt`), because the ending that says them is drawn by the server. The Microsoft
account's token field is no longer required, so an account saved for somebody else can wait for
their grant; Start holds it until then. Proven by unit tests (each refusal per provider; the
binding over UPN, mail, a proxy address, a personal account and a wrong account, nothing stored and
the link live; a wrong issuer and a wrong audience; Google unchanged), the route cases on PGlite
with both migration chains. Not run: the `local-pg.sh` integration case (no Postgres binaries in
the build container), and nothing here proves a real Microsoft work tenant's grant link (§10).

**2026-11-24: planned, for alpha.20.** This plan fixes the shared interfaces so
that separate build sessions can take its tasks as parallel pull requests (§9). The owner waived
every waiting period. alpha.19 is still being finished (workplan 0170, a Microsoft calendar
rebuild, a Gmail fix), so **nothing in this plan merges before alpha.19 is tagged**; branches may
open earlier. No database change is expected (§8). Every claim about the code below was read on
`main` at `ca46857`, with file and line.

| Task | Owner | Status | Notes |
|---|---|---|---|
| T1 Apple's export: the reader | builder | ✅ **Merged 2026-11-25 at 01:36 UTC** as #2134 (`c44fa587`), in alpha.20 | §2.2–2.4. `apple-privacy-archive-reader.ts`, in `READERS` and `ARCHIVE_PROVIDERS_WITH_READERS`; Drive and photos found by their manifests; refuses neither-manifest, fewer parts than `parts`, two exports. Dates from the zip (UTC field, else DOS stamp read as UTC). 18 unit cases; the integration case not run here (no container runtime where it was built). Adds `ArchiveLocation.parts`/`ArchiveSource.parts` and an optional `ArchiveTree.modifiedAt`. |
| T2 Apple's export: the screens, guides and site | builder | ✅ **Merged 2026-12-07 at 07:59 UTC** as #2354 (`6521e1a6`), in alpha.31 — *was:* ✅ **Built 2026-12-06**, in review (draft, for alpha.31) | §2.5–2.6. The part count asked of Apple's export (`askedWhen`), carried by the create schema, the connections door, Test and the count to the reader; `fewerParts` as a probe code in both languages; the Advanced Data Protection line on the archive form and under Apple's export tick; *To be tested* and its line removed; the guides Experimental, with Advanced Data Protection before the request (Apple's words quoted), the part count, the limits and the dates sentence; the Leaving Apple page's two rows through the export (`limit`, not `yes`, see the Status). |
| T3 Grant links: the provider seam, and Microsoft | builder | ✅ **Merged 2026-11-25 at 00:05 UTC** as #2136 (`3f397278`), in alpha.20 | §3.2–3.4. Built: `grant-providers.ts` (Google and Microsoft entries; Dropbox and Apple in the id type, no entry); readiness, routes, endings and page per provider; Microsoft bound over UPN, mail and proxy addresses, personal accounts over the sign-in name; `User.Read` on every new Microsoft consent (D7). Proven by unit tests on PGlite (20 route cases) and the pure ones; not proven: a real work tenant's grant link. Two additions to §3.2's interface, said below. Merges before T4 and T5. |
| T4 Grant links: Dropbox | builder | ⛔ **Superseded 2026-11-25 by 0174 T2** | §3.5. Not in alpha.20. |
| T5 Grant links: Apple's app-specific password | builder | ⛔ **Superseded 2026-11-25 by 0174 T3–T4** | §3.6. Not in alpha.20; 0174's own-password page covers Apple and every password kind. |
| T6 Shared calendars: whose calendar it is | builder | ✅ **Merged 2026-12-24** in #2507 | §4.2–4.4, and the Status entry for what differs. Ownership read from CalDAV, Google and Graph; a calendar the account does not own is left out by default, listed on *Review and start*. Held at a real Nextcloud (`a-shared-calendar-left-to-its-owner.integration.test.ts`) and in a browser. |
| T7 Shared calendars: their sharing carried over | builder | ✅ **Merged 2026-12-24** in #2515 | §4.5–4.6, and the Status entry for what differs. Google's access list and CalDAV's own become share rows; a calendar is shared again at a Nextcloud over CalDAV, in both editions. Held at a real Nextcloud (`a-calendar-shared-again-at-nextcloud.integration.test.ts`), on PostgreSQL and in a browser. |
| T8 Flags and read state kept in step | builder | ✅ **Merged 2026-12-06 at 00:15 UTC** as #2331 (`f008c791`), with #2332 (`484fe124`, 02:20 UTC), in alpha.29 | §5. The source's keyword changes patched as a difference until the cutover (`updateKeywords` on both targets, `kw:` in `source_version`), the IMAP source's `keywordChanges` with CONDSTORE under `keywordCursorKey`, the window rule (§5.4), the IMAP target's `\Seen` default fixed, the architecture's lines corrected (§5.5). L. |
| T9 Free space before Start | builder | ✅ **Merged 2026-11-25 at 00:26 UTC** as #2132 (`d0ef13ea`), in alpha.20 | §6. `capacity()` on WebDAV, IMAP, JMAP (mail and files) and Cirrux Drive; `GET …/destination-space` on managed and the appliance; one line per pool on *Start a migration*, *Review and start* and the appliance's confirm page; *Start anyway* when short (D4 (a)), Start allowed when unknown (D3 (a)). Unit-proved over recorded answers; the Stalwart and Nextcloud integration cases not run (no container runtime in the building session), left to T11. M. |
| T10 Finish: aliases and the MX check | builder | ✅ **Merged 2026-11-25 at 01:12 UTC** as #2135 (`e490cd3e`), in alpha.20 | §7. Built on its own branch, a draft pull request; not merged before alpha.19 is tagged. Unit-proved; a real MX change is not (§10). |
| T11 Proofs | builder | 📋 Planned | §10. The integration cases on Stalwart, Nextcloud and `local-pg.sh`, and the managed E2E smoke's cases. M. Last. |
| T12 The managed E2E run | owner | ⏳ **Owner** | Started by the owner on the self-hosted runner, after T11 merges. |
| T13 The owner's decisions | owner | ⏳ **Owner** | §11: D1 to D9. |
| T14 The last screen says a size where it knows one | builder | ✅ **Built 2027-01-02** | §6.3. The owner sent the last screen before a start, of a Microsoft account, on a phone. Every size was a dash, and so was every cell of *Already in the new account*. Under the table it said that there was 0 B to copy. They asked: *"seems a bit empty, why not show size?"* Microsoft's listing of mail gives no size with a message. Calendars, contacts and tasks have none by design, and managed's count does not read the new account. **Now** the count asks each mail folder that is copied how large it is as a whole, in both editions, and adds that up (`SaysHowLargeAFolderIs`, `bytesIn` of the Graph source). Two migrations have no size, as before: one of the last 90 days, which copies less than a folder holds, and a test migration, whose marker picks a part of a folder. The table has the two columns only where a row fills them, as it had the one for a problem. And the line on free space says what its need is without. Where a part has no size it reads *At least 2.0 GB to copy*, and below it which data type has none. Where nothing has one it says what is free, or where to look, and no need at all. **Not seen on a real account.** The size of a folder is not among Graph's documented fields. Microsoft's pages describe the property in which Exchange keeps it (`PidTagMessageSizeExtended`), and how to ask for a property on a mail folder, and not the two together. Where it is refused, or does not come, the count is as it was: no size, no other folder is asked, and the log says why, once. What it gives is what the mail takes at Microsoft. An attachment takes about a third more as mail than as a file, so the new account can need more than it says. Held by unit tests of each part. On the appliance's side the real builder, source, count and store run against answers as Graph's pages describe them. |

**2026-11-24, T10 built (draft pull request, not merged).** Step 4 of Finish lists the addresses
that receive mail and checks MX on a button, on both editions, as §7.2 and §7.3 say, with D7 (a)
and D8 (a). Proved by unit tests only: own domain or not; aliases from recorded Graph and Gmail
answers, `onmicrosoft.com` and `gmail.com` left out; `verifyMX`'s per-resolver answers mapped to
the four lines. **Not proved: a real MX change**, nor a real tenant's or Workspace account's alias
read. Where the build differs from the plan:
- **The known MX hosts start with Cirrux only** (its help page, read 2026-11-24), plus the rule for
  a destination the person runs (an MX host on its own mail host's domain). Soverin's, Infomaniak's
  and mailbox.org's pages could not be read that day, so their hosts are shown for the person to
  judge (D8's *otherwise*) until somebody reads and cites them in `packages/shared/src/finish-mx.ts`.
  The old provider's list has Microsoft (`mail.protection.outlook.com`, from Microsoft Learn); Google's
  page could not be read, so MX still at Google reads *is that your new provider?*, never *ok*.
- **Two outcomes beside the four lines**, said as they are rather than folded into one: the
  resolvers agree there is no MX record (`finish.mx.none`), and none could be asked
  (`finish.mx.unreadable`). And words for a source that cannot be asked, the Gmail API off, a
  failed read, none found, and the ten-second pace.
- **Workspace aliases through the Directory API are not read**: `users.aliases.list` needs
  `admin.directory.user.alias.readonly` in the delegation, which no deployment grants today.
  `sendAs` lists the aliases a person can send as, which a Workspace alias normally is.
- `User.Read` for Finish's `/me` read is requested in `graph-profile-token.ts`, apart from the sync
  side's scope table, as T3's guard `a-consent-that-asks-for-a-different-scope` requires. The consent
  asks it once, in T3's `MICROSOFT_IDENTITY_SCOPES` (#2136, merged first); this branch's own
  `MICROSOFT_PROFILE_SCOPE` went in its merge of `main` (2026-11-25).

**Also in alpha.20, not in this plan** (maintenance, built separately by builders): pg-boss
12.39.0, which moves the job schema one way (workplan 0167's runner; the owner said yes); nginx
1.31.10 and the base-image digests (the pin watch); and the four screen findings of 0160 T2b.

**Not in alpha.20** (the owner: later): the outside monitor (0142 T5), drilled backups, and the
payment journey walked end to end.

## 1. The owner's words

Asked on 2026-11-24 which of the listed items go into alpha.20, the owner answered, verbatim:
*"alpha.20 (advice): yes on all exept the outside monitoring (will come later). Also the payment
roundtrip will come later"*. Waiting periods are waived.

## 2. Apple's data export: iCloud Drive and photos, Experimental

### 2.1 What is there today

- The guide says so: `docs/guides/en/archive.md:47`, *"**To be tested.** We cannot read an Apple
  export yet. Request one only for your own records."* (Dutch at `docs/guides/nl/archive.md:49`;
  the same sentence at `docs/guides/en/apple.md:68`).
- The site says no for both: `site/sources.mjs:135-136`, `{ type: 'file', verdict: 'no', limit:
  'icloudDrive' }` and `{ type: 'photos', verdict: 'no', limit: 'appleExport' }`, with the words
  in `site/copy.mjs:217,219` (Dutch :597, :599).
- The vocabulary knows the provider and has no reader for it:
  `packages/shared/src/archive-providers.ts:35` lists `['google-takeout', 'apple-privacy']`, and
  :56 `ARCHIVE_PROVIDERS_WITH_READERS = ['google-takeout']`. The factory leaves Apple out on
  purpose (`packages/orchestration/src/archive-source-factory.ts:58-62`: *"`apple-privacy` is
  deliberately ABSENT rather than stubbed"*); the form shows *To be tested* with no tick box
  (`packages/shared/src/credential-fields.ts:423-440`, `StartMigration.tsx:1622-1650`).
- The reader waits for a second export: 0116 T3b, `docs/workplans/0116-…md:304`, *"the reader
  waits on export #2"*. That export has not come. The one opened export answered the layout
  (0116 :467): *"Two wrapper levels, then the person's own tree unchanged"*:

  ```
  iCloud Drive.zip
  └── iCloud Drive/          wrapper 1, named for the service
      └── Drive/             wrapper 2
          ├── Drive Details.csv   one flat manifest, inside the data, no path column
          └── testmap/        the person's own tree starts here
  ```

  The CSV's header (0116 :509) is `Title, Base Hash, Type, Size, Created On, Modified On, Last
  Opened On, Favourite, Executable, Package Signature`, dates `MM-DD-YYYY HH:MM:SS` with no time
  zone (:518). The stamps of that export read as US Pacific, not the person's zone (:575-582).
- **No iCloud Photos export has ever been opened.** The repository holds no file name or CSV of
  one. What the reader does with photos is therefore designed to refuse loudly, not to guess (§2.3).
- **A contradiction to correct:** `docs/guides/en/apple.md:88` (and `nl/apple.md:88`,
  `docs/apple-setup.md:133`) says *"Timestamps throughout are **UTC**"*, against 0116's
  measurement.
- Nothing in the repository mentions Advanced Data Protection.

The owner's go-ahead overrides 0116's wait for export #2: the reader is built on the one export,
labelled Experimental, with the two unanswered questions stated as limits (§2.4).

### 2.2 The reader (T1)

`packages/connectors/src/apple-privacy-archive-reader.ts`, an `ArchiveReader`
(`packages/core/src/archive-reader.ts:273-310`), registered in the factory's `READERS`
(`archive-source-factory.ts:78-80`) and added to `ARCHIVE_PROVIDERS_WITH_READERS`, which
`the-form-and-the-readers-agree.unit.test.ts` requires. Multi-part zips are opened as one tree by
the existing `openZipTree` (`packages/connectors/src/archive-tree.ts:243`).

**iCloud Drive.**
1. **Find the data root by its manifest, not by path** (0116 :617-619): the folder that holds a
   file named `Drive Details.csv` whose first line is the header above. Both wrapper names are
   ignored; the walk looks at most four levels down, as Takeout's `findPhotosRoot` does.
2. **Exclude the manifest structurally**, at that one path, never by its name elsewhere (0116
   :496-502): a person's own file called `Drive Details.csv` deeper in the tree is copied.
3. **The tree is the truth** (0116 :526). Each file's path is its path below the data root,
   unchanged; `placeIn` is that folder.
4. **The CSV is joined, not trusted.** It has no path column, so a row is joined to a file only
   when its `Title` and `Size` match exactly one file in the tree. A joined row adds
   `Favourite` to `metadata`, verbatim, and nothing else; an unjoined row is ignored. Dates are
   §2.4.
5. **iWork packages** (`.pages`, `.numbers`, `.key` folders) are copied as the folder they are,
   files and all. Whether Apple zips them as folders was not exercised (0116 :592), so a package
   that arrives as one file is copied as one file: either way nothing is lost.

**iCloud Photos.** A photos part is recognised by its manifest too: a CSV at the data root whose
header names an image file column and a checksum column. The reader is written against Apple's
own description of the export and the parser takes the header's column names from one table in
the file, so the first real export corrects one table, not the reader. Media files are the files
beside it with an image or video extension; albums, if the export carries album CSVs, become
`folders` as Takeout's albums do. **A photo in no album lands under the export's own top
wrapper folder** (for example `iCloud Photos`), so photos never mix with the person's iCloud
Drive root. The owner agreed on 2026-11-24, answering pull request #2134's question: *"B ok
yes"*. **When a zip holds neither manifest, `open()` throws
`ArchiveUnreadable`** with *"This does not look like an Apple export we know"*, never an empty
import (the factory's rule, :58-62).

**Deduplication** is the reader's (`archive-reader.ts:17-38`): the same bytes in two parts or two
albums are one item.

### 2.3 Several parts

Apple splits a large export into parts at the size the person picked (1 to 25 GB,
`archive.md:56`). How it names them, and whether one service's files can straddle two parts, has
not been seen (0116 :470). So:
- Every `.zip` in the chosen folder is read as one export, through `openZipTree`; two zips whose
  manifests disagree (two different exports) are refused, as `downloadInFolder` refuses for
  Takeout (`takeout-archive-reader.ts:620`).
- **A missing part cannot be detected from the files.** The form asks *How many parts did Apple
  give you?*, and the reader refuses when it finds fewer zips, naming the number it found.
- A name that appears in two parts is answered by the first part it was met in, as today
  (`archive-tree.ts:154`).

### 2.4 The limits, stated

- **Time zone.** The CSV's dates carry none, and the one export read as US Pacific. The reader
  takes a file's dates from the zip entry itself: the extended-timestamp field (UTC) when present,
  the DOS time otherwise, which is local to whatever made the zip. A file may be dated hours off,
  never days. The CSV's dates are kept verbatim in `metadata` and not parsed (D6).
- **Parts.** As §2.3: counted against the person's answer, not proven complete.
- **Photos.** Written against Apple's description, not a real export: Experimental until one is
  read and recorded.
- **Advanced Data Protection.** With it on, Apple's export does not include data that is
  end-to-end encrypted, which covers iCloud Photos and iCloud Drive. The guide says so before the
  person requests an export (§2.6). T2 confirms the sentence against Apple's own support page and
  quotes it.

### 2.5 The screens (T2)

The *To be tested* tag goes once `hasArchiveReader('apple-privacy')` is true; the archive card is
already `EXPERIMENTAL` (`packages/shared/src/front-door.ts:224`), so the provider shows the
Experimental tag like the rest of the card. New lines (0118: a hint 12 words and one sentence, an
intro 15, a placeholder 8, a title 8; the rest behind *Why?*):

| Key | English | Dutch |
|---|---|---|
| `account.archiveProvider.apple.parts` | How many parts did Apple give you? | Hoeveel delen gaf Apple u? |
| `account.archiveProvider.apple.parts.hint` | Apple's download page shows the number of parts. | Apples downloadpagina toont het aantal delen. |
| `account.archiveProvider.apple.parts.why` | We cannot tell from the files whether one is missing, so we count them against your answer. Put every part in the same folder, unopened. | Aan de bestanden zelf zien we niet of er een ontbreekt, dus tellen we ze tegen uw antwoord. Zet alle delen ongeopend in dezelfde map. |
| `account.archiveProvider.apple.adp` | Advanced Data Protection on? Apple leaves photos and Drive out. | Geavanceerde gegevensbescherming aan? Dan laat Apple foto's en Drive weg. |
| `account.archiveProvider.apple.adp.why` | Apple cannot export what it cannot read. Turn Advanced Data Protection off before you request the export, and on again when it is downloaded. | Apple kan niet exporteren wat het zelf niet kan lezen. Zet geavanceerde gegevensbescherming uit vóór u de export aanvraagt, en weer aan zodra die is gedownload. |
| `account.archiveProvider.apple.fewerParts` | Found {found} of {expected} parts; add the rest to the folder. | {found} van {expected} delen gevonden; zet de rest in de map. |

The `account.archiveProvider.noReader.apple-privacy` hint is removed with its tag.

### 2.6 The guides and the site (T2)

- `docs/guides/{en,nl}/archive.md` `#apple-privacy`: *To be tested* becomes *Experimental*; the
  Advanced Data Protection paragraph goes before *request*; the part count; the dates sentence of
  §2.4. `apple.md` `#files` points to it instead of saying it cannot be read.
- `apple.md:88`, `nl/apple.md:88` and `docs/apple-setup.md:133`: *"Timestamps throughout are
  UTC"* replaced by what 0116 measured.
- `site/sources.mjs:135-136`: both rows `verdict: 'yes', experimental: true, by: 'archive'`, with
  `site/copy.mjs`'s two limits rewritten to say *through Apple's own export*.
  `scripts/leaving-pages-say-what-the-app-says.unit.test.ts` holds the row equal to
  `sourceFaceIsExperimental`; photos still go to `EXPORT_TARGETS` only (`sources.mjs:42`).

## 3. Grant links beyond Google

### 3.1 What is there today

A grant link works for Google only, and on three layers:
- the web decides which cards may have one: `apps/web/src/services/start-plan.ts:232-246`,
  `grantableByLink`, which returns `false` unless `served.googleClient === 'deployment'` and then
  only for the five Google cards;
- the API refuses any other source: `apps/api/src/routes/migrations/grant-link-readiness.ts:250-260`,
  `'source_not_google'`;
- the page follows Google only: `apps/web/src/pages/Grant.tsx:198` and :385,
  `consentToFollow('google', url)`, else `NOT_GOOGLE`.

`docs/grant-links.md:80` and :143-144 say the rest out loud: *"For other sources, the credential
still comes to you by hand."* The account binding is Google's alone
(`apps/api/src/routes/migrations/signed-in-account.ts:72-152`: `openid` and `userinfo.email`
asked, the ID token's `email` compared, refusals `no_named_account | unconfirmed |
another_account`). The Microsoft and Dropbox connect flows exist for the owner's own screens
(`microsoft-oauth-routes.ts`, `dropbox-oauth-routes.ts`) and check no account at all: Microsoft
relies on `prompt=select_account` (`microsoft-consent.ts:20-28,75`), Dropbox on nothing *(until
2026-12-23: the owner's own flows, Google's too, compare the account by the seam of §3.2 since;
0108 T8 (e))*. Apple's
app-specific password is typed in the owner's `AccountForm` (`credential-fields.ts:348-385`).

The tables are provider-neutral already: `mapping_link` (ledger 0031) and `person_link` (managed
0034, 0036) hold a hash, an expiry and the spend, and nothing about Google. **No database change.**

### 3.2 The seam (T3)

`apps/api/src/routes/grant-providers.ts`, one entry per provider:

```ts
export type GrantProviderId = 'google' | 'microsoft' | 'dropbox' | 'apple';

export interface GrantProvider {
  readonly id: GrantProviderId;
  /** The source kinds a link of this provider can connect. */
  readonly sourceKinds: ReadonlySet<string>;
  /** Whether this deployment can serve it (its own client registered, or always, for Apple). */
  readonly served: (env: DeploymentFacts) => boolean;
  /** OAuth providers: the consent URL, bound to the named account. */
  readonly consentUrl?: (a: { account: string; state: string; redirectUri: string; locale: string }) => string;
  /** OAuth providers: the code exchanged, and the account that actually signed in. */
  readonly finish?: (code: string, redirectUri: string) => Promise<{ secret: StoredSourceSecret; signedInAs: SignedInAccount }>;
  /** Apple: a password tried against the provider before it is stored. */
  readonly tryPassword?: (account: string, password: string) => Promise<{ secret: StoredSourceSecret } | { refused: string }>;
}

export interface SignedInAccount {
  readonly address: string;          // as the provider confirmed it
  readonly confirmed: boolean;       // verified by the provider, not typed by the person
  readonly alsoKnownAs?: readonly string[]; // Microsoft: UPN, mail, proxy addresses
}
```

- `grant-link-readiness.ts`: `isGrantableSourceKind` becomes a lookup over the served providers'
  `sourceKinds`; the refusal `source_not_google` becomes `source_not_grantable`, naming the
  providers this deployment serves.
- `signed-in-account.ts`: `signedInAccountRefusal` takes a `SignedInAccount`, so every provider
  meets the same three refusals; `sameGoogleAccount`'s folding stays Google's.
- `grant.ts`: `POST /:link/google/authorize` becomes `POST /:link/:provider/authorize`, with
  `google` kept as it is; `PUT /:link/apple/password` is new (§3.6). The callbacks of Microsoft
  and Dropbox gain the link branches Google's has (`google-oauth-routes.ts:280-420`), through the
  same `storePersonGrant` and `storeGrantedToken` (`grant-ending.ts:172`): spend, check the
  account, write, one transaction; a wrong account's token is dropped and the link stays live.
- `GET /:link` reports, per account on the link, its `provider`.
- `start-plan.ts`: `grantableByLink(card, served)` reads `served.grantProviders`, a list the API
  already returns with the deployment's facts.
- `Grant.tsx`: one `PersonGrant` per account, its button by provider: *Continue with Google /
  Microsoft / Dropbox as {account}*, and for Apple the password form (§3.6).
  `consentToFollow(provider, url)` checks the host per provider (`accounts.google.com`,
  `login.microsoftonline.com`, `www.dropbox.com`).
- `docs/grant-links.md`: the refusal row and the *"by hand"* sentences rewritten per provider.

### 3.3 Microsoft, personal and work (T3)

- **The consent.** `microsoft-consent.ts`'s URL, at which Microsoft asks which account
  (`prompt=select_account`), and the scopes `openid email profile User.Read` added to the read
  scopes of `packages/shared/src/microsoft-scopes.ts:52-58`. The tenant is `common` unless the
  link's connection names one (`microsoft-deployment-client.ts:48,170-212`). *(Until 2026-12-24 it
  also named the link's account as `login_hint`, with `domain_hint=consumers` for an address on a
  Microsoft consumer domain and `organizations` for any other. Microsoft's documentation says that
  a hint cannot be used beside that question; 0108 T8 (e).)*
- **The binding.** At the callback: the ID token's `iss` must be
  `https://login.microsoftonline.com/{tid}/v2.0` for the `tid` it carries, `aud` the client id;
  then `GET /me?$select=mail,userPrincipalName,proxyAddresses` with the new token. The named
  account must equal one of `mail`, `userPrincipalName` or an `smtp:` proxy address, compared
  without case; an `email` claim alone is not enough, since a work account may set it freely.
  For a personal account (`tid` 9188040d-6c67-4c5b-b112-36a304b66dad) the sign-in name is the
  `preferred_username`, compared the same way.
- **The secret** stored is today's Microsoft refresh token with its tenant.
- **Served** when the deployment has a Microsoft client (`MICROSOFT_OAUTH_CLIENT_ID`) whose
  registration admits personal accounts (`docs/microsoft-setup.md:22-27`); a work tenant whose
  administrator requires admin consent refuses at Microsoft, and the page says so in the
  refusal's words.

### 3.4 What the person sees (T3)

| Key | English | Dutch |
|---|---|---|
| `grant.continue.microsoft` | Continue with Microsoft as {account} | Doorgaan met Microsoft als {account} |
| `grant.continue.dropbox` | Continue with Dropbox as {account} | Doorgaan met Dropbox als {account} |
| `grant.wrongAccount` | You signed in as {signedIn}; this link is for {account}. | U meldde zich aan als {signedIn}; deze link is voor {account}. |
| `grant.wrongAccount.why` | Nothing was stored. Sign out of {provider} in this browser, then use the link again. | Er is niets opgeslagen. Meld u in deze browser af bij {provider} en gebruik de link opnieuw. *(At Microsoft since 2026-12-24: open your link again and choose {account} at Microsoft, as Google's says. Its page asks which account every time.)* |

### 3.5 Dropbox (T4)

`dropbox-consent.ts`'s URL as today (`token_access_type=offline`, scopes at :87), no login hint
(Dropbox takes none). The binding is read after the exchange: `POST
/2/users/get_current_account` (`account_info.read` is already asked), whose `email` must equal
the named account and whose `email_verified` must be true. Served when the deployment has a
Dropbox client.

### 3.6 Apple: a page where the person pastes their own password (T5)

Apple has no OAuth for mail, calendars or contacts (`credential-fields.ts:350-369`), so the grant
is the app-specific password, typed by the person and never seen by the owner.
- The page names the account and shows the steps of `docs/guides/en/apple.md:22-39` folded under
  *How?*; the username is the link's account and cannot be edited.
- `PUT /api/grant/:link/apple/password` with `{ account, password }`: the password is tried with
  the existing probe (IMAP login to the endpoint of `provider-endpoints.ts:65-83`, then CalDAV
  and CardDAV for the faces the migration copies); only when it works is it stored encrypted in
  the source secret and the link spent, in the same transaction order as §3.2.
- Five wrong tries on one link lock the link for that account; the owner issues a new one. The
  password is never logged, never in an audit row, and the response never echoes it.

| Key | English | Dutch |
|---|---|---|
| `grant.apple.title` | Connect your Apple Account | Koppel uw Apple-account |
| `grant.apple.password` | App-specific password | Appspecifiek wachtwoord |
| `grant.apple.password.hint` | Not your Apple Account password: one you make at account.apple.com. | Niet uw Apple-wachtwoord: een dat u maakt op account.apple.com. |
| `grant.apple.submit` | Check and connect | Controleren en koppelen |
| `grant.apple.refused` | Apple did not accept this password; check it and try again. | Apple accepteerde dit wachtwoord niet; controleer het en probeer opnieuw. |
| `grant.apple.locked` | Too many tries; ask {owner} for a new link. | Te vaak geprobeerd; vraag {owner} om een nieuwe link. |

## 4. Shared family calendars

### 4.1 What is there today

*As it was when this was planned. T6 and T7 changed it on 2026-12-24 (Status).*

Every calendar an account lists is copied, including one someone else shared with it. Two
people's migrations then each make an unshared copy of the same family calendar.
- **CalDAV reads no owner or sharing.** `packages/connectors/src/caldav-source.ts:409-446`,
  `listCollections`, asks `displayname`, `resourcetype`, `calendar-description`,
  `calendar-timezone`, `supported-calendar-component-set` and a colour (:410-420), and
  `parseCollectionsResponse` (:1128-1210) reads nothing else. No `DAV:owner`, `CS:invite`,
  `oc:invite` or `current-user-privilege-set` anywhere. Google Calendar and Apple run through the
  same source (`google-dav-source-factory.ts:8-15`; `dav-factories.ts`).
- **Google's sharing is not read**: `apps/api/src/routes/permissions.ts:917-926`, *"Google
  Calendar sharing is not read by Ownpace yet; only sharing on Google Drive is."* The granted scope
  is the full `https://www.googleapis.com/auth/calendar`
  (`google-dav-source-factory.ts:44`; `account-qualification.ts:1026`), which reads
  `calendarList` and a calendar's ACL. No Calendar API call exists today.
- **Graph** declares `isShared` and `canShare` and never reads them
  (`graph-calendar-source.types.ts:35-38`; `graph-calendar-source.ts:74-106` keeps only name and
  colour).
- **Nothing selects calendars.** The only collection exclusion is mail's `excludeSpecialUse`
  (`packages/shared/src/config.ts:755-760`, applied in `packages/core/src/reconcile.ts:87-102`).
- **A defect on the way.** `packages/core/src/permission-map.ts:59-69` marks every calendar grant
  `clean`, *"a Nextcloud calendar share"*, and `applyShareGrant`
  (`packages/core/src/share-queue.ts:459-555`) does not look at `row.subject` before calling
  `createShare`, which on Nextcloud is the **files** share API
  (`packages/connectors/src/nextcloud-ocs.ts:187`;
  `operating-routes.ts:561-655`). A Graph calendar row would be sent to it with its label as a
  file path. Read, not run. *Closed 2026-12-23: the row is a person's step (Status).*

### 4.2 Whose calendar it is (T6)

`CalendarFolder` (in `packages/shared/src/ports.ts`) gains:

```ts
/** Whose calendar this is, as the source says (workplan 0171). */
readonly ownership?: {
  /** true: this account owns it. false: shared with it by someone else. Absent: not said. */
  readonly owned?: boolean;
  /** The owner's address, when the source names it. */
  readonly ownerAddress?: string;
};
```

| Source | How `owned` is read |
|---|---|
| CalDAV, any server (Nextcloud, Apple, the generic source of 0169) | `DAV:owner` added to the PROPFIND of :410-420; owned when it equals `current-user-principal` (already read at :1076-1081). A server that sends no `DAV:owner` leaves it absent. Nextcloud also marks a shared calendar with `oc:owner-principal`; read as the same. |
| Google Calendar | `GET https://www.googleapis.com/calendar/v3/users/me/calendarList?fields=items(id,accessRole,primary)`, once per listing, with the granted scope. Owned when `accessRole` is `owner`. The CalDAV href carries the calendar id (`/caldav/v2/{id}/events`), which joins the two. |
| Microsoft Graph | `$select=id,name,hexColor,owner,canShare,isShared` on `/calendars`; owned when `owner.address` equals the account. |

### 4.3 The default: left to its owner (T6, D1)

A calendar with `owned === false` is **not copied by default**. It is left out in
`reconcile.ts`'s `listFolders` wrapper, as an excluded special-use folder is, and reported in
`excludedCollections`, so it is said and never counted absent or deleted. Its owner's own
migration copies it, and §4.5 shares it again.

A calendar whose owner is not migrating (a school's or a club's) would then be lost. So *Review
and start* lists the calendars left out, each with a tick, *Copy anyway, as my own copy*.
A ticked calendar is stored in `mailbox_mapping.source_config_override`:

```json
{ "calendars": { "copyNotOwned": ["<collection path>", "…"] } }
```

merged, never replaced, as 0125 §5 and 0170 §5.1 do. Discovery reads ownership too, so the
counts on *Review and start* are of what will be copied. `owned` absent means copied, as today.

| Key | English | Dutch |
|---|---|---|
| `start.check.notOwned.title` | Calendars shared with you | Agenda's die met u gedeeld zijn |
| `start.check.notOwned.hint` | Left to their owner's migration, so they stay shared. | Overgelaten aan de migratie van de eigenaar, zodat ze gedeeld blijven. |
| `start.check.notOwned.why` | Copying a calendar someone shared with you makes a separate copy that nobody else sees. When its owner moves too, their migration copies it and shares it with you again. Tick one whose owner is not moving. | Een agenda kopiëren die iemand met u deelde, maakt een losse kopie die niemand anders ziet. Verhuist de eigenaar ook, dan kopieert diens migratie de agenda en deelt die opnieuw met u. Vink er een aan waarvan de eigenaar niet verhuist. |
| `start.check.notOwned.copy` | Copy anyway, as my own copy | Toch kopiëren, als eigen kopie |
| `start.check.notOwned.owner` | Owner: {owner} | Eigenaar: {owner} |

### 4.4 Revising it later (T6)

`copyNotOwned` is a revisable field in `packages/shared/src/config-revision.ts`. Adding a
calendar is allowed at any time (the next pass copies it). Removing one stops copying it and
deletes nothing at the destination (hard rule 2).

### 4.5 Sharing carried over (T7)

The permission inventory gains calendar grants from the two sources the owner named, and from
Graph where it is read today:

- **Google:** `GET /calendar/v3/calendars/{id}/acl` for each owned calendar, with the granted
  scope. Each rule with `scope.type === 'user'` becomes a grant (`reader`/`freeBusyReader` →
  read, `writer`/`owner` → read-write); `group`, `domain` and `default` become manual rows, said,
  since a destination has no such grantee. `permissions.ts:917-926`'s *not read* sentence goes.
  *Built otherwise: `freeBusyReader` is a manual row, since a share would show every event; and where
  Google refuses the list, or its API is off, the report says that it was not read, and why.*
- **CalDAV (Nextcloud, the generic source of 0169, Apple):** the PROPFIND of §4.2 also asks
  `CS:invite` (`http://calendarserver.org/ns/`) and `oc:invite` (`http://owncloud.org/ns`). Each
  `user` or `sharee` with its access becomes a grant. A server that answers neither leaves the
  report's *not read* sentence, as today. *Built with `DAV:invite` and `CS:publish-url` beside them:
  a group, a public calendar, an invitation nobody answered and somebody the server does not name are
  manual rows.*
- Grantee addresses pass through 0168's address-change table before they are written, as share
  grantees already do. *They did in the folder press alone; every press does now.*

### 4.6 Sharing applied at Nextcloud (T7)

A calendar row is applied with a calendar share, never the files API:
- `packages/connectors/src/nextcloud-calendar-share.ts`: `POST {calendar url}` with
  `Content-Type: application/xml` and
  `<o:share xmlns:d="DAV:" xmlns:o="http://owncloud.org/ns"><o:set><d:href>principal:principals/users/{uid}</d:href><o:read-write/>?</o:set></o:share>`,
  the grantee resolved to a Nextcloud user the way a files row's `shareWith` is. *Built: the account
  of that name first, as for a file, then the one account that has the address. The answer is not
  believed until the calendar's own list, read back, has them.*
- `ApplyShareDeps` gains `createCalendarShare?`; `applyShareGrant` branches on `row.subject`, and
  a calendar row with no `createCalendarShare` is refused `no_share_api`, which closes the
  defect of §4.1 for every target. *Built as `manual_only`, with what to do instead.*
- `permission-map.ts:59-69`'s verdict stays `clean` for a Nextcloud or WebDAV-family target and
  becomes `manual` for any other, so the checklist promises only what it can do. *Built: `clean` at a
  Nextcloud alone, known by the connection's kind, or by its address in a mapping file.*
- The same gates as files: never before that calendar's cutover (`share-queue.ts:491`), never a
  link share, ADR-0032's *the invite is the notification*.

## 5. Flag and read changes after the first copy

### 5.1 What is there today

- Keywords are written once: `packages/core/src/reconcile.ts:195-196`, the mail `upsert` passes
  `(item as MailItem).keywords` to `upsertEmail`, which is create-if-absent
  (`packages/shared/src/ports.ts:703-727`).
- Mail reports no `sourceVersion`, so a known message is skipped whatever its flags
  (`packages/core/src/domain-sync.ts:763-773`; :573 `if (sourceVersion === undefined) return
  'skip';`).
- The IMAP source fetches `1:*` with flags on every pass and then drops every uid below the
  cursor (`packages/connectors/src/imapflow-source.ts:403,452-460`); Graph's delta returns
  changed messages with `isRead` and `flag` (`graph-mail-source.ts:61,374-380`), which the
  ledger then skips.
- No target can change a keyword: JMAP sets them only on `Email/import`
  (`jmap-target.ts:1018-1023`); IMAP only in the `APPEND` (`imapflow-dav-target.ts:358-377`).
- No CONDSTORE, QRESYNC or MODSEQ anywhere in the code.
- The architecture says otherwise: `docs/architecture/solution-architecture.md:223` sorts *flag
  changes* under **automatic**, and :186 lists *IMAP `CONDSTORE`/`QRESYNC`* among the cheap
  deltas.
- **A defect on the way:** `imapflow-dav-target.ts:376`, `flags.length > 0 ? flags :
  ['\\Seen']`. An unread message with no other flag lands **read** at an IMAP destination; an
  unread flagged one lands unread. JMAP has no such default.

### 5.2 The advice: keep them in step (D2)

The architecture is right about what a person expects during a shadow run: they read mail at the
old provider and the new mailbox should show it read. And it is cheap, because the listing that
would see it is already made. So T8 builds it, and the architecture's two lines are corrected to
say exactly what is built (§5.5). The other way, correcting the document only, leaves every
shadow run showing old mail unread at the destination.

### 5.3 The design (T8)

**Only the source's changes, applied as a difference.** The ledger keeps the keywords last
written (below). On a later pass, the change at the source since then (added, removed) is applied
to the destination with a patch, never by setting the whole set. A keyword the person changed at
the destination is therefore left alone unless the source changed the same keyword: the source
wins only on what changed at the source.

- **The record.** `item_ledger.source_version`, already a column (ledger `0001_baseline.sql:294`)
  and unused by mail, holds the keywords last written: `kw:` and the sorted keywords joined by a
  space. No database change. A mail row whose `source_version` is null (every row copied before
  alpha.20) is written once with the source's state as a whole set, then recorded: before a
  cutover the destination is not where the person reads.
- **The deps.** `DomainSyncDeps` gains, for mail only:

  ```ts
  /** The source's keywords for a known item changed: patch them at the destination (0171). */
  readonly updateKeywords?: (targetId: string, item: Item, change: { add: readonly string[]; remove: readonly string[] }) => Promise<void>;
  ```

  and mail's `sourceVersion` returns the `kw:` string, so `classifyKnownItem` answers `update`
  for a changed one, and the update path calls `updateKeywords` instead of fetching the body.
- **The targets.** `TargetWriter.updateKeywords?(mailboxId, targetId, change)`: JMAP
  `Email/set` with `update: { id: { 'keywords/$seen': true | null, … } }`; IMAP `STORE` `+FLAGS`
  and `-FLAGS` by UID (`messageFlagsAdd`/`messageFlagsRemove` in imapflow). A target without it
  leaves the item as it is and says so once per pass.
- **The listing.** The IMAP source returns, beside the new messages, the known ones whose flags
  it saw: today's `1:*` fetch already carries them; they go to the loop as
  `keywordChanges`, never copied, only compared. Where the server announces `CONDSTORE`, the fetch
  is `1:* (UID FLAGS) (CHANGEDSINCE {modseq})`, and the highest modseq is kept under a reserved
  cursor key, `keywordCursorKey(collectionPath)` (`\u0001keywords\u0001…`, as 0170 §3.3 builds
  its keys), so the content cursor `uidValidity:uidNext` is untouched. A changed `UIDVALIDITY`
  drops it. QRESYNC is not used: Ownpace reports deletions through the bin and the ledger, not
  `VANISHED`. Graph mail: the delta's changed messages go the same way. Gmail over IMAP: as IMAP.
- **The mapping.** `imap-conventions.ts:118-129` knows `\Seen`, `\Flagged`, `\Draft` and
  `\Answered`; `$Forwarded` and `$Junk`/`$NotJunk` are passed through as keywords, nothing else.
- **What it never does:** move, delete or re-copy a message; change a keyword the source did not
  change; run after the data type's cutover (the destination is where the person works then).
- **The defect:** `imapflow-dav-target.ts:376` appends with the source's flags, empty or not.

### 5.4 0170's window

A window pass (0170 §3.2) compares keywords for known items in the window only; phase B for the
rest. Nothing set aside by a window is compared.

### 5.5 The architecture (T8)

`solution-architecture.md:186` becomes *IMAP `CONDSTORE` for flag changes where the server has
it*; :223's *flag changes* stays under **automatic**, now true, with *(the source's own changes,
until the cutover)*; :197's *Flags/categories/importance* is corrected to the four flags and two
keywords above, categories and importance not carried. `packages/ledger/README.md:40`'s
`HIGHESTMODSEQ` points to the keyword cursor.

## 6. Free space at the destination, before Start

### 6.1 What is there today

- **Cirrux** reads its pool before the first upload of a pass and refuses a file that would not
  fit (`packages/connectors/src/cirrux-drive-target.ts:37-39,680-698`).
- **Nextcloud** is not read: the chunked upload sends `OC-Total-Length` so that Nextcloud can
  refuse with 507 (`packages/engines/src/webdav-target-writer.ts:1336-1338`), for files over
  64 MiB only (`nextcloud-chunked-upload.ts:83`).
- No IMAP `GETQUOTAROOT`, no JMAP `urn:ietf:params:jmap:quota`, no WebDAV
  `quota-available-bytes` on any destination (the WebDAV *source* reads it,
  `webdav-source.ts:444-445`). `mailbox_mapping`'s `quota_bytes` column is read and written by
  nothing (`schema-pg.ts:189`).
- *Review and start* already has the size: discovery sums `bytes` per data type
  (`packages/core/src/discovery.ts:136-214`; `migration_discovery.bytes`), and the web adds them up
  (`apps/web/src/components/CeilingAtStartNote.tsx:21-30`, `measuredBytes`). Start
  (`apps/api/src/routes/migrations/index.ts:4482`) checks no space.

### 6.2 The interface (T9)

`packages/shared/src/ports.ts`:

```ts
/** What a destination says about its room (workplan 0171). */
export type DestinationCapacity =
  | { readonly known: true; readonly freeBytes: number; readonly totalBytes?: number; readonly pool: string }
  | { readonly known: false; readonly why: 'not_offered' | 'unlimited' | 'not_answered' };

/** On a destination writer: its free space, read once, without writing. */
capacity?(): Promise<DestinationCapacity>;
```

`pool` names what the number covers, so two data types that land in the same account are added
together against one number, not counted twice: the JMAP account id, the IMAP quota root, the
WebDAV collection URL, Cirrux's workspace.

| Destination | Read | Unknown when |
|---|---|---|
| Nextcloud, any WebDAV | `PROPFIND` `Depth: 0` on the destination folder for `quota-available-bytes` and `quota-used-bytes` (RFC 4331) | absent, or Nextcloud's negative values (−3 unlimited, −1/−2 not computed) |
| IMAP (Soverin, Cirrux mail, any) | `GETQUOTAROOT INBOX` (RFC 9208) when `QUOTA` is announced; `STORAGE` is in KiB | no `QUOTA` capability, or no `STORAGE` resource |
| JMAP (Stalwart, any) | `Quota/get` (RFC 9425) when the session lists `urn:ietf:params:jmap:quota`; `resourceType: 'octets'`, scope `account` | capability absent |
| Cirrux Drive | the existing `GET /workspace/storage` (`cirrux-drive-api.ts:167-170`) | the read fails |
| CalDAV, CardDAV | not read: calendars and contacts are small beside mail and files | always `not_offered` |

### 6.3 The route and the screen (T9)

`GET /api/migrations/:mappingId/destination-space`, read-only, on managed and the appliance: it
opens each destination writer of the migration, calls `capacity()` with a ten-second limit each,
and answers per pool `{ pool, dataTypes, needBytes, capacity }`, where `needBytes` is the sum of
`migration_discovery.bytes` for the data types in that pool. Read live on *Review and start*, not
stored: **no database change**. Mail's need is the source's message sizes, which a destination
stores at roughly the same size; files' is exact.

On *Review and start*, one line per pool, under the counts:

| Key | English | Dutch |
|---|---|---|
| `start.check.space.fits` | {need} to copy; {free} free at {destination}. | {need} te kopiëren; {free} vrij bij {destination}. |
| `start.check.space.short` | {need} to copy, but only {free} free at {destination}. | {need} te kopiëren, maar slechts {free} vrij bij {destination}. |
| `start.check.space.short.why` | What does not fit is refused by the destination, item by item, and listed for you. Make room or raise the quota first, then start. | Wat niet past, weigert de bestemming item voor item, en u ziet welke. Maak eerst ruimte of verhoog het quotum, en start dan. |
| `start.check.space.unknown` | {destination} does not tell us its free space. | {destination} vertelt ons niet hoeveel ruimte vrij is. |
| `start.check.space.unknown.why` | Check it at {destination} before you start: there is {need} to copy. | Kijk het na bij {destination} voordat u start: er is {need} te kopiëren. |
| `start.check.space.startAnyway` | Start anyway | Toch starten |

What Start does in each case is D3 and D4. The advice: known and enough, nothing in the way;
unknown, said, Start allowed; known and short, Start held behind *Start anyway*.

## 7. Switching over on your own domain: aliases and the MX check

### 7.1 What is there today

- **Finish says the MX step cannot be checked.** `apps/web/src/pages/Finish.tsx:18-21`, *"it is
  the one precondition nothing can check"*; `apps/web/src/i18n/strings/finish.ts:83-84`, *"This
  happens outside Ownpace's reach, so it is the one step here nobody can check for you."* (Dutch
  :188-189). Step 4 is a tick (`Finish.tsx:629-647`), shown when mail is in its active phase
  (:296).
- **The worker CLI already checks it.** `apps/worker/src/cli/cutover-commands.ts:669-676` calls
  `checkPropagation(dnsDomain, [{ type: 'MX', value: targetMailServer }], 10, 30000)`, from
  `packages/core/src/dns-verify-only.ts:201`; `verifyMX(domain)` is at :118, reading three public
  DNS-over-HTTPS resolvers and requiring two to agree (:20-24, :123). No API route exposes it.
- **No aliases are read.** No `proxyAddresses`, `otherMails` or Gmail `sendAs` in the code;
  Graph reads select `userPrincipalName,mail` only (`graph-directory.ts:76`);
  `packages/shared/src/permissions.ts:167-184` says send-as is not read.
- **The own domain is known in one place only:** `cannotTakeAlong(address)`
  (`packages/shared/src/address-forms.ts:310`), used by the address step. Finish shows the
  own-domain and the `@gmail.com` wording to everybody (`finish.step4.body`, `finish.ts:81-82`).

### 7.2 The addresses that receive mail (T10)

`GET /api/migrations/:mappingId/finish/addresses`, read-only, answers the addresses at the old
provider that deliver into this mailbox, each with where it was read:

| Source | Read | With |
|---|---|---|
| Microsoft, delegated | `GET /me?$select=mail,userPrincipalName,proxyAddresses`; every `smtp:`/`SMTP:` entry | `User.Read`, added to the delegated scopes (§3.3, D7). A connection consented before alpha.20 lacks it: the list says *not read; reconnect to list them*. |
| Microsoft, application permissions | `GET /users/{id}?$select=mail,proxyAddresses` | `User.Read.All`, which `graph-access-check.ts:82` already probes |
| Google | Gmail API `GET users/me/settings/sendAs`; each `sendAsEmail`. With whole-domain delegation (ADR-0033) also the Directory API's `users.aliases.list` | the granted `https://mail.google.com/` scope, which the Gmail API accepts for `sendAs.list`; the directory read needs `admin.directory.user.alias.readonly` in the delegation |
| IMAP, Apple, any other | not readable | the list says so and asks the person to add them by hand |

Shown on Finish, step 4, only when the mailbox's own address is on a domain the person controls
(`cannotTakeAlong` is null). Addresses on the old provider's own domains (`onmicrosoft.com`,
`gmail.com`) are left out: they do not move with MX. Each address on the person's domain has a
tick, *Made at the new provider*. The list is advice, not a gate: Ownpace cannot see a
destination's receiving aliases in general. A group's or a distribution list's address is not
read (it needs `Group.Read.All`); the fold says so.

| Key | English | Dutch |
|---|---|---|
| `finish.aliases.title` | Addresses that receive mail | Adressen die mail ontvangen |
| `finish.aliases.hint` | Make each one at the new provider before you move MX. | Maak elk ervan aan bij de nieuwe aanbieder voordat u MX omzet. |
| `finish.aliases.why` | Once MX points at the new provider, mail to an address that does not exist there bounces. Group and list addresses are not shown here; check those at the old provider. | Zodra MX naar de nieuwe aanbieder wijst, komt mail aan een adres dat daar niet bestaat terug. Adressen van groepen en lijsten staan hier niet; kijk die na bij de oude aanbieder. |
| `finish.aliases.made` | Made at the new provider | Aangemaakt bij de nieuwe aanbieder |
| `finish.aliases.notRead` | Not read from {provider}; reconnect to list them. | Niet gelezen bij {provider}; koppel opnieuw om ze te zien. |

### 7.3 The MX check (T10)

`POST /api/migrations/:mappingId/finish/mx-check`, on managed and the appliance, calls `verifyMX`
for the domain of the mailbox's address and answers the hosts found, whether the resolvers agree,
and whether the hosts belong to the destination: a destination with known MX hosts (a new
`mx` suffix list beside `provider-endpoints.ts`'s hosts, for Stalwart's configured domain,
Soverin, Cirrux, Infomaniak, mailbox.org) is matched; any other is shown as found, for the
person to judge (D8). It is read-only and rate-limited to one call per ten seconds per mapping.

On Finish, step 4 gets a button, *Check MX now*, and one line of result. The tick stays, now
under the result; `finish.step4.more` loses *nobody can check*, and `Finish.tsx:18-21`'s comment
is corrected. Step 4's body is split by domain: the MX sentence for an own domain, the forwarding
sentence for an address that cannot be taken along.

| Key | English | Dutch |
|---|---|---|
| `finish.mx.check` | Check MX now | Controleer MX nu |
| `finish.mx.ok` | MX for {domain} points at {destination}. | MX van {domain} wijst naar {destination}. |
| `finish.mx.other` | MX for {domain} points at {hosts}; is that your new provider? | MX van {domain} wijst naar {hosts}; is dat uw nieuwe aanbieder? |
| `finish.mx.old` | MX for {domain} still points at {hosts}. | MX van {domain} wijst nog naar {hosts}. |
| `finish.mx.disagree` | DNS servers disagree yet; try again in a few minutes. | DNS-servers zijn het nog niet eens; probeer het over een paar minuten. |
| `finish.step4.more` | Changes can take up to a day to reach everyone. Check again before you tick. | Een wijziging kan tot een dag duren voor iedereen haar ziet. Controleer opnieuw voordat u aanvinkt. |

Egress: the API and the appliance reach `cloudflare-dns.com`, `dns.google` and `dns.quad9.net`
over HTTPS. T10 checks the managed compose and the appliance allow it, and says so in the pull
request.

## 8. No database change

Every new fact lives where a column or a key already is:
- the calendars copied anyway, in `mailbox_mapping.source_config_override` (§4.3);
- the keywords last written, in `item_ledger.source_version` (§5.3);
- the keyword modseq, in `cursor` under a reserved key (§5.3);
- free space and aliases are read live, never stored (§6.3, §7.2);
- grant links use `mapping_link` and `person_link` as they are (§3.1).

If a build finds it needs a column after all, it stops and says why in this plan before writing
a migration. alpha.20's deploy is one-way anyway (pg-boss 12.39.0 moves the job schema), so a
migration would not change how the release is rolled back, but it is still not expected.

## 9. The tasks, as pull requests

Sizes: S a day or less, M two to three, L more. Each pull request brings `main` in by merging
(never a rebase), and none merges before alpha.19 is tagged.

| Task | Pull request | Size | Depends on | Proves it with |
|---|---|---|---|---|
| T1 | `apple-privacy-archive-reader.ts`, `archive-source-factory.ts`, `archive-providers.ts` | L | none | Unit: zips built in the test after 0116's layout (two wrappers, the CSV inside, a same-named file deeper, a package folder, two parts, a duplicate across parts, a photos part with its CSV, a zip with neither); `ArchiveUnreadable` for the last; the part count refused. Integration: the archive into Nextcloud on the appliance's fixture. |
| T2 | `credential-fields.ts`, `StartMigration.tsx`, `i18n/strings/*`, the guides, `site/sources.mjs`, `site/copy.mjs` | M | T1's provider in `ARCHIVE_PROVIDERS_WITH_READERS` | `words-that-fit-on-one-line`, `leaving-pages-say-what-the-app-says`, `the-form-and-the-readers-agree`, `site/build.mjs --check`; UI smoke of the form. |
| T3 | `grant-providers.ts`, `grant.ts`, `grant-link-readiness.ts`, `signed-in-account.ts`, `microsoft-*`, `grant-ending.ts`, `person-grant-ending.ts`, `start-plan.ts`, `Grant.tsx`, `grant-service.ts`, `docs/grant-links.md` | L | none | Unit: each refusal per provider; Microsoft's binding over UPN, mail, a proxy address, a personal account, a wrong account (nothing stored, link live), a wrong `iss`; Google unchanged. Integration (`local-pg.sh`): spend, refuse, roll back, in one transaction. |
| T4 | `dropbox-*`, `grant-providers.ts`'s entry | S | T3 | Unit: the binding from `get_current_account`, unverified email refused. |
| T5 | `grant.ts`'s password route, `Grant.tsx`'s form, the probe | M | T3 | Unit: tried before stored; five tries lock; the password in no log, audit row or response (a guard test over the route's output). Integration: against Stalwart's IMAP with a real and a wrong password. |
| T6 | `ports.ts`, `caldav-source.ts`, `graph-calendar-source.ts`, a Google calendar-list reader, `reconcile.ts`, `discovery.ts`, `config.ts`, `config-revision.ts`, the check step | L | none | Unit: each source's ownership; left out and said, never absent; the override merged. Integration: Nextcloud with two users, one sharing a calendar with the other; the sharee's migration leaves it out, and copies it when ticked. |
| T7 | `permissions.ts`, a Google ACL reader, `caldav-source.ts`'s invite read, `nextcloud-calendar-share.ts`, `share-queue.ts`, `permission-map.ts`, `operating-routes.ts`, `apps/selfhost/src/index.ts` | L | T6's `ownership` | Unit: ACL rules to grants; a calendar row never reaches the files API (the defect, as a failing test first). Integration: the owner's migration into Nextcloud shares the calendar with the second user after cutover. |
| T8 | `domain-sync.ts`, `reconcile.ts`, `imapflow-source.ts`, `graph-mail-source.ts`, `jmap-target.ts`, `imapflow-dav-target.ts`, `ports.ts`, `recent-window.ts`'s key, `solution-architecture.md`, `ledger/README.md` | L | none (0170 merged) | Unit: the difference, not the set; a destination-side change kept; a null record written whole once; nothing after cutover; the `\Seen` default gone. Integration on Stalwart (which announces `CONDSTORE`): read and flag at the source, both reach the JMAP and the IMAP destination on the next pass; a third pass writes nothing; the idempotency property tests run with a keyword change (hard rule 1). |
| T9 | `ports.ts`, each destination writer's `capacity()`, the route, `openapi.yaml`, the check step | M | none | Unit: each reader over recorded answers, unknown for each `why`; two data types in one pool added once. Integration: Stalwart (IMAP `QUOTA`, JMAP quota) with a quota set; Nextcloud with a user quota. |
| T10 | the two Finish routes, `Finish.tsx`, `finish.ts`, `microsoft-scopes.ts`, a Gmail `sendAs` reader, the MX host list | M | T3's `User.Read` (or adds it itself if T3 has not merged) | Unit: own domain or not; aliases from recorded Graph and Gmail answers, `onmicrosoft.com` left out; `verifyMX` answers mapped to the four lines. |
| T11 | the integration cases above that span tasks, and `deploy/compose/smoke-managed.sh` | M | T1 to T10 | E2E (managed): `destination-space` answers for the demo destination; the keyword case (flag at the demo source, seen at the destination); a grant link for Apple's page refusing a wrong password. Run by the owner (T12), never dispatched by a build session. |

**What can run at once.** T1, T3, T6, T8 and T9 touch different files and start together. T2
starts on T1's branch; T4 and T5 on T3's; T7 on T6's. T10 takes `User.Read` from T3 or adds the
same line itself; whichever merges second resolves it by merging `main`. The shared interfaces
are fixed in §3.2, §4.2, §5.3 and §6.2; a build that needs to change one says so in this plan
first.

## 10. Proofs, together

- **Unit**, in each task (§9).
- **Integration**, through Testcontainers in CI and on `./scripts/local-pg.sh` where no container
  runtime is; on the Stalwart fixture (`docs/stalwart-integration-fix.md` followed as written, no
  accounts in `config.json`) and the Nextcloud fixture of `deploy/compose/dev.yml`.
- **E2E (managed)**, in `smoke-managed.sh`, run by the owner (T12).
- **What no test here proves**, said in each pull request: a real Apple export of more than one
  part, or of photos; a real Microsoft work tenant's grant link; a real Google calendar ACL; a
  real MX change.

## 11. The owner's decisions

- **D1. A calendar the account does not own.**
  (a) Left to its owner's migration by default, listed on *Review and start* with *Copy anyway*
  per calendar; (b) asked per calendar, nothing chosen until the person answers; (c) copied as
  today. **Advice: (a).** It is what a family wants in the common case, and (b) puts a question
  on every migration of someone in a family with a shared calendar; the list keeps the school's
  calendar from being lost.
- **D2. Flag and read changes.** (a) Kept in step: the source's changes, as a difference, until
  the cutover, with `CONDSTORE` where the server has it, and the architecture corrected to match;
  (b) the architecture corrected only. **Advice: (a)** (§5.2): the listing already carries the
  flags, and a shadow run that shows read mail unread is what people notice first.
- **D3. Free space unknown.** (a) Said, Start allowed; (b) Start held until the person ticks *I
  checked*; (c) Start refused. **Advice: (a).** Many IMAP servers do not announce `QUOTA`, and a
  tick nobody can verify adds a step without a check.
- **D4. Free space known and short.** (a) Start held behind *Start anyway*; (b) Start refused
  until there is room; (c) said only. **Advice: (a).** Mail size at the source and the
  destination differ a little, and a person may be about to raise the quota; the destination
  refuses what does not fit anyway, item by item, and lists it.
- **D5. Which grant providers come first.** All three are in alpha.20; the order decides which
  merges if time runs short. (a) Microsoft, then Apple, then Dropbox; (b) Apple first (no app
  registration needed); (c) Dropbox first (smallest). **Advice: (a).** Microsoft is the source
  most people leave and carries the seam; Apple's page needs nothing from the deployment;
  Dropbox is the smallest and least used.
- **D6. The dates in Apple's export.** (a) The zip's own times; the CSV's dates kept, not parsed;
  (b) the CSV read as US Pacific, as the one export suggests; (c) the CSV read as UTC, as the
  guide says today. **Advice: (a).** One export is not proof of Apple's zone, and a file dated a
  few hours off is better than one dated nine hours off for everyone outside the US.
- **D7. Microsoft's `User.Read`.** Reading aliases and binding a grant link both need it. (a)
  Added to the delegated scopes for every new Microsoft consent; old connections list aliases as
  *not read* until reconnected; (b) asked only on the grant link and at Finish, as a second
  consent. **Advice: (a).** It is the least scope Microsoft has (the person's own profile), and
  one consent is simpler than two.
- **D8. What the MX check calls right.** (a) Matched against the destination's known MX hosts
  where known, otherwise shown for the person to judge; the tick stays; (b) the check replaces
  the tick when it matches. **Advice: (a)** for alpha.20: the list of known hosts starts short,
  and DNS can differ between resolvers for a day.
- **D9. iCloud in alpha.20 without a second export.** (a) Built on the one export, Experimental,
  refusing what it does not know (§2); (b) wait for export #2 as 0116 T3b planned. **Advice:
  (a)**, as the owner's *yes on all* reads; the limits are on the screen and in the guide, and
  the first photos export corrects one table.

## 12. Open questions

1. How Apple names and splits a multi-part export, and whether one service straddles parts
   (§2.3). Answered by the first real export of more than one part.
2. Which time zone Apple's CSV dates use (§2.4, D6).
3. Whether the Gmail API is enabled on the deployment's Google project, which `sendAs.list` needs
   (§7.2). T10 checks; if not, the list says *not read* for Google until it is.
   **T10, 2026-11-24:** not checkable from a build session, which holds no deployment's project.
   The setup guide already asks for it (`docs/google-workspace-setup.md`, step 2, the *Mail* row:
   **Gmail API**). The read answers it on first use: Google's `SERVICE_DISABLED` becomes *Not read
   from Google: the Gmail API is off for this service.*, never an empty list.
4. Whether a delegated `Calendars.Read` reads Graph's `calendarPermissions` for a personal
   account; if so, Microsoft calendar sharing joins §4.5 without application permissions.
   **T7, 2026-12-24:** Microsoft's reference says that it does. Not built: for an account connected
   with one person's own sign-in the list still says that this is not read.
5. Whether Stalwart takes calendar shares over JMAP (`shareWith`); if so, a JMAP destination
   joins §4.6. Until then, calendar rows to it are manual.
6. Whether the API's and the appliance's egress allows the three DNS-over-HTTPS resolvers
   (§7.3).
   **T10, 2026-11-24, from the configuration:** nothing stops them. On managed the `api` service is
   on `ownpace-network`, a plain bridge, not `internal`, with no proxy variable
   (`deploy/compose/managed.yml`); the appliance is on its own plain bridge
   (`deploy/selfhost/compose.yml`). Not measured live: the build session's own network refused
   all three. A deployment behind a firewall answers *The DNS servers could not be asked:* with
   their words.
