# Workplan 0092 — what one live sync said

> **In one line:** Fixes from a live Soverin to Stalwart sync: `JmapTargetWriter.ensureMailbox` matching by role and returning the server's mailbox id, `targetFolderPrefix` nesting via `parentId` on JMAP, and a first sync pass on activation in both editions.

## Status — 2027-01-01 (update this block at the end of every session)

**The first of the year: somebody is at home in the new account already (T29).** Found by random days of a person who
uses it while the copying goes on: reads, files, renames and throws away there. In some 8,000 such days, over every data
type, nothing of theirs was written over, removed or put back. But a copy that they took away was asked for again on every
pass, once its item changed in the old account, and a whole file went along each time. **Built:** T29 below.

**And what the earlier versions left (T30).** Found the same night by random days that begin with alpha.57 or alpha.58 and
go on with this version, on the real tables, beside days that never ran on an older one. Files ended the same on every one of
them. But an email that lay in three folders had two copies, and so had an appointment, a task or a contact in three
places. And what somebody threw away in the hour in which a folder started over was not asked about. **Built:** T30 below. It closes what T26 left open as well.

**And three that a second reading found (T31 to T33).** Everything since alpha.58 was read once more by somebody who had not
written it, with the question what can stay behind unsaid. A calendar can hold events and tasks, and no task of
such a one ever arrived. What could not be copied went from its list in cases where it is still there (T28, in no
release yet). And where a calendar had got another name under alpha.58, the changes of part of it found nothing to write to.
**Built:** T31, T32 and T33 below. **Open:** a pass that is cut off right between the two things that it writes down of a move
knows of the move alone, and goes on following the copy only once it moves again.

**And what was wrongly offered for removal (T34).** A second reading with the other question, what can be removed or written
over that should not be. Nothing was ever removed by itself, and nothing that somebody made there was written over. But what had
come back to its place in the old account could stand on *Deleted in the old account* all the same, and its copy can be the
only one. And the rule for two old accounts that share a copy (T24, in no release yet) kept silent in some of the set-ups that
the product makes itself. **Built:** T34 below, and T24 in every set-up. **Open:** where the old account leaves a whole folder
out of its list for one pass, what moved into it right then is offered until the next one.

**And after the switch (T35).** The last of these were read once more, by somebody else again. T30 has every migration read all
it has once, and makes the copies that an earlier version left out. For a person who is past their switch that would have
brought back what they had thrown away in the new account. T34 was right for the first of two places, and not for the second.
And T32 could have an account that one pass cannot read to its end begin anew on every pass. **Built:** T35 below. **Open:** a
file in OneDrive that is thrown away between the last pass of alpha.58 and the first after it is told as not seen any more,
without a button.

**After alpha.59 (T36, T37).** Two that were known to be left. What could not be copied had everything read on every second
pass while its item also lay in a third place. And somebody in two address books, where the new account has one, was followed
no more once they were out of the first. **Built:** both, below.

**And two old accounts with the same mail, copied at the same time (T38).** Somebody forwards their mail from one account to
the other for years, and then brings both to one new account. Two passes of an organisation run side by side, and each asked the new
account for a letter before it put it there. Between the two lies the upload of that letter, and the pass that is behind has
less to do, so it catches up. Measured at real servers: of 40 letters that both have, all 40 arrived twice. **Built:** T38 below.
**Open:** over JMAP a mail from one's first address to one's second gets one copy for its two folders when the accounts come one
after the other (T40). And at a Nextcloud two writes of one file at the same moment could both hear that nothing was there, and the
second went over the first. With the same content that is nothing, and with another one it is a file that is gone. **Built:** T43
below.

**And the check before the switch (T41).** A second reading of T38 ran the check for each of the two accounts. The second could not switch
over, with every letter there: the same mail is never the same to the last byte in two accounts. **Built:** T41 below.

**And an account that is too large to list (T42).** A real Stalwart never finds a letter by its Message-ID, as it comes out of the box. The
writer relied on that for accounts with more than 50,000 emails. **Built:** T42 below.

**And several emails with one Message-ID (T17).** A scanner can give every scan the same one, and then only the first of a folder was
copied, without a word. Built three times. The first two told such emails apart by their number in a folder, by when they came in and by
what they say, and each of those can change for one and the same email. Readings found that a scan which was still there could be
offered for removal. What does not change is the date in the email itself. **Built:** T17 below, and what it cannot tell apart
stands at the end of that row.

**And what was in the bin when a pass was cut off (T44).** Found by the same random weeks. Over IMAP nobody was ever asked about it.
**Built:** T44 below.

**And what was thrown away right before *Try again* (T45).** The button forgot how far each folder was read, so what had left
one since the last pass was never asked about. The same after a first copy that was cut off. **Built:** T45 below.

**And a letter that gets another id (T39).** Found while that was read again. A real Stalwart gives the letters of a conversation another id
when it turns out to be part of another one, and our books go by the id. **Built:** T39 below.

**And one that had to wait (T26).** The same random days with passes that are disturbed, beside days that are left
alone: a folder that will not be read, a write that fails, a pass that stops halfway. Files and mail over IMAP ended
right on every one. An event or a mail that somebody threw away and put back in another place got a second copy,
when its first place could not be read right then. **Built:** T26 below. **Open:** what is thrown away for good before a
folder was read to its end for the first time is not asked about, and its copy stays (closed by T30).

**And one that moved first (T27).** Found beside those, by a migration that takes the last 90 days first, next to one
that takes everything at once. A mail that somebody files in another folder and deletes from there was never asked about
over IMAP. It stood on *Moved in the old account* for good. **Built:** T27 below. The two ways of starting end the same.

**And one that could not be copied, and is gone (T28).** Found by running the check before the switch after every random
day, on the real tables. A copy that is there it always found, and one that was taken out it always missed. But an
email that the new account had refused, and that its owner threw away since, was missing for good, and stood on *Could
not be copied*. For a file that was mended the same day (0058 T21). **Built:** T28 below. And after the switch one of two files
that took each other's names was called missing, though both are there (0058 T22). That is mended with it.

**And after midnight: a way back is one (T25).** Asked of random days with a switch and then a rollback. Nothing went
missing and nothing was doubled. But what somebody changed in the old account in between never came over: the
passes of that time had seen it and written nothing, and an account that names only what changed since did not name
it again. And what somebody had thrown away there was never asked about. **Built:** T25 below. **Open:** nothing in the app offers a way back, it is the operator's (ADR-0047).

**The last of the year: two old accounts in one new one (T24).** Found by asking what happens to a mail that
lies in both. There is one copy for the two of them, and a press on *Deleted in the old account* took it for
the one while the other old account still had the mail. In 400 random days of somebody who tidies two old
mailboxes, 392 mails went missing so. **Built:** T24 below, and ADR-0024 as amended that day. **Open:** what the
second migration found there cannot be removed from its own list, also when both have thrown it away. From the
first one's list it can.

**The same evening: after the switch nobody is asked about a move (T23).** Found by letting random days go past the
switch. The owner said of it on 2026-10-05: *"perhaps source-leavers clean up ALL after the cross over."* Deletions
were quiet from then on. What somebody put in another folder of the old account was not: each stood on *Moved in the
old account*, with a removal that is refused by then. **Built:** T23 below. **Open:** a file that somebody moves there
after the switch is copied once more, at its new place, as 0117 §7b said it would be.

**2026-12-31, late in the evening: a contact in two address books (T22).** What T18 left open, and more of it than
it said. One who is in two address books arrived in one of them, and was told as moved. And of one who was put in
another book the new account kept the old number for good, with nothing said. **Built:** T22 below, the rule of
appointments and tasks. **Open:** what is deleted in the old account after a write there failed, and before the next
pass, is not told, because that pass reads the collection from its beginning. It goes for appointments and tasks too.

**2026-12-31, in the evening: calendars of one name (T21).** What T20 asks of a folder, asked of a calendar in
the new account. Its place there was made from its name at every pass, with plain letters and digits alone.
So two calendars of one name were one there, and so were all with a name in another script. One that was
renamed halfway went on in a second calendar. A list of tasks with the name of a calendar went into that
calendar, which takes no tasks at a Nextcloud, and every one of them failed. 0171 knew of the first, and
shared no such calendar. **Built:** T21 below. **Open:** a calendar that is renamed in the old account keeps
the name it had in the new one, and what an earlier version put in one calendar stays in one.

**The same evening: an Outlook folder with the name another one had (T20).** Found by letting random days
happen to a mailbox. Somebody renames *Projects* to *Projects 2025* and makes a new *Projects*, and no mail in
the new folder was ever copied, with nothing said. Every release so far has it. **Built:** T20 below. OneDrive
had a form of its own of it (0058 T16). The other sources know a folder by its own id, by the number its server
gives it, or read it whole on every pass.

**The same afternoon: a task that moved to another list (T18).** T15's rule for appointments, held to tasks.
One that was dragged to another list and ticked off there stood open in the new account, under its old name.
**Built:** T18 below. Found on the way: T13 asks once about the moves that earlier versions told, and kept
that it had for the whole migration. So the first data type to ask took the turn of the others: with
Microsoft mail and calendars in one migration, the calendars were not asked. It is kept for each data type
now, and what was missed comes by itself. A contact that moved between two address books was not followed
either (T22).

**2026-12-31, in the afternoon: a draft rests before it is copied (T19).** What T16 left open: a draft that is
saved again after it was copied keeps its first words in the new account until it is sent. Nothing in the new
account is written over, so the cure is not to copy it in the middle of a sentence. The owner, asked whether a
draft may wait until it is a day old, with *Sync now* and the last pass before the switch still taking all:
*"Yes, so this is for drafts."* **Built:** T19 below. It holds for the passes that come by themselves, also for
the first one after *Start*. **Open:** a draft that rested a day, was copied, and is written in again later.

**2026-12-31, at noon: a draft that was sent (T16).** Found while asking what else can share a Message-ID
(T13). A mail has its Message-ID from its first word on, and a mail program can keep it when it is sent, as
Microsoft's does (there it can be changed on a draft alone). A pass that came while somebody was writing copied
the draft. The mail they sent was then told as one that had moved from *Drafts* to
*Sent*, and for a move nothing is written. So the new account had half a letter in *Drafts*, and nothing in
*Sent*. On a migration that looks every hour that is a mail or two a day for somebody who writes ten, and
every release so far has it. **Built:** T16 below. **Open:** a draft that is saved again after it was copied
keeps its first words in the new account, until it is sent.

**The same hour: T13 at a real Stalwart over JMAP.** Its first run there made a second copy of the mail to
oneself, in a pass whose ledger had been emptied. The writer searched the folder for the Message-ID's header, and
that search missed what the server had taken in a moment before. It goes by the account's own list now, and
reads of each message with that Message-ID which mailboxes it is in.

**2026-12-31, in the morning: an Outlook folder with a slash in its name (T12).** Outlook takes a slash in the
name of a folder, and a path here is names with a slash between. So *Invoices 2023/2024* had the path of a
folder *2024* in *Invoices 2023*. With both in one account, the id of the one stood in for the other's: one was
read twice, and the mail of the other was never copied, with nothing said. Without the second one nothing was
lost, but it arrived as a folder in a folder. Found by asking of each source what was found of Google Drive that
night (0042 T11): can two things there have one path here? Every other source of mail, calendars, contacts and
tasks goes by an id, and the file sources take no slash in a name. **Built:** T12 below.

**2026-12-31: mail ends up where its owner looks for it, at whatever server (T7 to T10).** Four things that no
test had tried, because every one of them used tidy letters in folders with plain names, one deep, at one server.
- **A folder in a folder (T7).** Our paths have a `/` between the two. Some servers put a dot there, and every
  folder under `INBOX.`. The tree of such an old account arrived flat, as `INBOX.Werk.2024`, and such a new
  account refused `Werk/2024`, so its mail stayed behind. The source now says where a folder stands
  (`MailFolder.place`), beside the path, which stays the key. Each end makes it there, the IMAP one with the
  separator its server lists folders with (not imapflow's namespace alone, which answers a dot where a server
  names none).
- **Sent mail (T10).** `[Gmail]/Verzonden berichten` became a folder in a folder called *[Gmail]*. Over IMAP
  *Verzonden items* stood beside *Sent*, and *Postvak IN*, as Microsoft's own API names a Dutch inbox, beside
  the inbox. The IMAP end goes by the role now (RFC 6154), as the JMAP end does. It could not, while a removal
  had to work out the folder from the path. And what lies in such a folder goes with it (`MailFolder.underRole`):
  *2019* in *Archief* stood in a second *Archief* over JMAP all along, beside the archive that had the mail of the
  first.
- **New mail joins the mail that is there** (`Ledger.collectionHomes`). A review of this change showed that a folder
  went where its name leads today: with a *Verzonden items* that Outlook makes in the new account, the sent mail
  of tomorrow would leave that of yesterday. The ledger says where most copies of a folder are, and the next go
  there. Not into the bin or the junk by its role: a server empties those by itself. A server that refuses a
  folder in one of its own gets it by its own names, and else as one folder by the path it had.
- **So the folder of a copy is written down with it** (`LedgerRecord.targetCollection`, in `item.target_ref`),
  at a new account whose ids hold inside one folder. A removal and a change of marks open that one.
- **What an earlier pass made stays in use**, in all of this, so a migration that runs goes on as it is.
- **A letter in two folders (T13).** One somebody sent to themselves lies in *Inbox* and in *Sent*. The first folder
  got the copy. The second was put on record as where the letter had moved to, which nobody had done, and a mailbox
  with three of them stayed at 4 of 7. Each folder has its copy now, in a ledger row of its own.
- **An appointment in two calendars (T14), and one that moved (T15).** The same fault, one data type on: only the
  first calendar got the copy. And one that moved to another calendar was told as moved and then never looked at
  again, so in the new account it kept the hour it had, and stayed there after it was called off.
- **Letters (T8).** Of 25 odd ones each arrived byte for byte, from Dovecot to Stalwart and back. The check over
  JMAP read the first of two Message-IDs, where everybody goes by the last. And in an account past the
  snapshot's limit a letter was looked for by a part of its id.
- **Met at two real servers:** `a-folder-tree-at-a-server-with-dots`, `letters-as-people-have-them` and
  `mail-folders-by-every-name` (`.integration.test.ts`), with Dovecot from its own image beside Stalwart.

**2026-12-18, index pass (0147 T3):** T4's row said the front door had nothing behind it, and that
the build was 0086 T1/T4. It was built in two other plans. Asking for access is 0093 T1 to T7
(2026-08-22): the site's buttons lead to the app (`site/build.mjs`:1001, *"It was `mailto:`"*). The
sign-in is 0093 T5 to T5c and 0102 T1 (2026-08-25): a button and a redirect, and the paste box only
where the API accepts a seed token. T5's row says *Written 2026-08-22, not yet run*. That was true
where it was written, with no container runtime. CI's integration job runs every
`*.integration.test.ts` (`vitest.config.ts`:60),
`packages/connectors/src/jmap-mailbox-creation.integration.test.ts` among them. What a given run
answered is read from CI and not claimed here. T5 stays ✅.

| Task | Status | Evidence |
|---|---|---|
| T1 The mailbox whose role we never looked at | ✅ **Done 2026-08-22** | `JmapTargetWriter.ensureMailbox` matched by NAME and then created with a ROLE, so a source "Sent" against an account already holding "Sent Items" earned Stalwart's `invalidProperties … "A mailbox with role 'sent' already exists."` and took the whole email domain with it. Roles are matched first now (RFC 8621 §2: one per account), with a re-read-and-adopt recovery if the collision only appears at create time. 10 tests in `packages/connectors/src/jmap-ensure-mailbox.unit.test.ts`, one of them the owner's error verbatim. |
| T2 The mailbox id that was never a mailbox id | ✅ **Done 2026-08-22** | Found while fixing T1, one line below it. `Object.keys(created)[0]` is the CREATION id — every mailbox this writer created came back as the literal string `"0"`, which `upsertEmail` then puts in `mailboxIds`. Now `created["0"].id`, the same read `Email/import` already does 400 lines down. Covered by "returns the SERVER's id for a mailbox it created". |
| T3 A cadence is not a delay | ✅ **Done 2026-08-22** | Activation now runs the first pass in **both** editions. Appliance: `apps/selfhost/src/first-pass-on-activation.unit.test.ts` proves it on a schedule (`0 5 31 2 *`, the 31st of February) that can never fire, so the run row it asserts could only have come from the activation. Managed: `POST /:mappingId/start` enqueues `run-delta-sync` on the transition into `active`, `concurrencyKey: mappingId` (the tick's own key), reported as `firstRun` on the response. Wizard copy says so, EN and NL. |
| T4 A front door with nothing behind it | ✅ **Corrected 2026-12-18 (0147 T3): built as 0093 T1 to T7 (asking for access) and 0093 T5 to T5c with 0102 T1 (the sign-in)** — *was:* 📋 **Answered in 0086 (2026-08-18)** — request access, the owner provisions; self-serve later. The build is 0086 T1/T4, owner-gated | `site/build.mjs:412` — the site's only CTA is `mailto:`. `apps/web/src/pages/Login.tsx:44` — the app's sign-in is a textarea you paste a JWT into. `apps/api/src/routes/tenants/index.ts:110` — `POST /api/tenants` answers **501** by design. The only path from visitor to account is the owner running `deploy/compose/seed-managed.sh` and emailing a token that expires in 7 days. |
| T5 The create path nothing had ever run | ✅ **Written 2026-08-22, not yet run** | `packages/connectors/src/jmap-mailbox-creation.integration.test.ts` — 4 cases against a real Stalwart. Every existing integration test that touched `ensureMailbox` passed it `INBOX`, so all of them exercised ADOPTION and none exercised CREATION; that is the gap T2 lived in. Mailbox assertions go over **IMAP**, deliberately — asking JMAP whether JMAP did the right thing lets one wrong id agree with itself. Needs docker: not run in this sandbox. |
| T6 The choice the JMAP target ignored | ✅ **Done 2026-08-22, proven on a real Stalwart** | `targetFolderPrefix` (owner decision 2026-08-16) is offered by the wizard, validated, stored and honoured by the IMAP and WebDAV targets — and silently dropped by JMAP, which read `folder.name` before `folder.path` where they read `path` first, and never sent a `parentId`. Probed against the real code path before touching it: prefixed `Sent` returned the account's ROOT Sent with no `Mailbox/set` at all; prefixed `Projects` was created at the root with no `Gmail` above it. JMAP now walks the tree, and a source hierarchy nests instead of flattening (`Archive/2024` was becoming a root mailbox called `2024`). 6 more unit cases, 2 more integration cases. |
| T7 A folder tree at a server that separates with a dot | ✅ **Done 2026-12-31, met at a real Dovecot and a real Stalwart** | From such an old account the tree arrived flat, as folders called `INBOX.Werk.2024`; such a new account refused `Werk/2024`, and its mail stayed behind. The source says where a folder stands (`MailFolder.place`), both new ends make it there, and the folder of a copy is written down with it (`LedgerRecord.targetCollection`) for a removal to open. `a-folder-tree-at-a-server-with-dots.integration.test.ts` and `mail-folders-by-every-name.integration.test.ts` at the servers; `a-server-that-separates-with-a-dot`, `jmap-ensure-mailbox` and the two `the-folder-a-copy-was-put-in` off them |
| T8 Letters as people have them | ✅ **Done 2026-12-31, met at a real Dovecot and a real Stalwart** | *"Messages as verbatim RFC822 bytes"*, and the tests copied tidy ones. 25 odd letters go from the one server to the other and back, compared byte for byte, with their marks and the moment they arrived (`letters-as-people-have-them.integration.test.ts`): all of them the same, but for what Dovecot makes of any letter by itself. One mistake of ours came out, in the check over JMAP: of a letter with two Message-IDs it read the first, and a mail server goes by the last. Found beside it by reading: past `SNAPSHOT_MAX_ENTRIES` a letter was looked for by a text in its id, so `12@host` was taken to be there where `112@host` was (`findByNaturalKey`) |
| T9 The folders that Thunderbird did not show | ✅ **Fixed 2026-12-31** | A mail program shows the folders somebody is subscribed to. RFC 8621 §2 says that a server SHOULD take a new mailbox as one; Stalwart v1.2.2 gives a new one no subscribers unless the request asks (`Mailbox::new`, its own source), and `createMailbox` did not. So every folder made over JMAP was missing in Thunderbird and Outlook. It is asked for now, and `jmap-mailbox-creation.integration.test.ts` asks the server over IMAP. One made before this stays as it is: whether its owner took it off their list cannot be told |
| T10 Sent mail beside Sent | ✅ **Done 2026-12-31, met at a real Dovecot and a real Stalwart, not yet at a real Gmail** | Gmail's sent mail and drafts became folders in a folder *[Gmail]*; over IMAP *Verzonden items* and *Postvak IN* became folders beside the new account's own. The source leaves behind a container that holds no mail, for a folder with a role, and `mailboxFor` goes to the one the server marks with that role. A folder in one goes with it at both ends (`underRole`), and by its own names where the server takes none there. New mail goes where the earlier copies of its folder are (`collectionHomes`), and an empty folder that a mail program made for itself is not taken for one in use. A review with random histories, upgrades among them, found no letter lost, doubled within a migration, or removed for another. `sent-mail-goes-to-sent.unit.test.ts`, and *Sent* against *Sent Items* at the two servers |
| T11 A letter that the new server rewrites | ✅ **Fixed 2026-12-31, met at a real Dovecot** | Dovecot makes every line end of a letter CRLF and a zero byte 0x80, whoever puts it there. The check compares the bytes with those that were read, so it called such a letter different, and one in a sample of ten held up a finish. The hash of such a letter is taken over the letter as a server may keep it, and carries a tag of its own (`mail1:`), so by the rule that two kinds of hash are never compared a rewritten one is not measured. Every other letter has the hash it had. A row from before is not measured either, where the server kept the bytes; where it rewrote them it is still called different |
| T12 An Outlook folder with a slash in its name | ✅ **Done 2026-12-31**, not yet at a real mailbox | Each folder has a path that is no other's (`pathsOf` in `graph-mail-source.ts`): the one that is that path keeps it, and one that only reads like it keeps it too where nothing else has it, since the ledger knows its mail by it. Else a dash stands for the slash, and a number where that is a folder as well. In the new account it is one folder, called by its name with a dash (`MailFolder.place`). One that an earlier version made as a folder in a folder stays that, at both kinds of server. And a **search folder** is no folder: Graph lists it among the rest, marked by its type alone, and it shows mail that lies in other folders. It is left out, and its mail is counted where it lies. |
| T13 A letter in two folders | ✅ **Done 2026-12-31**, not yet at a real Outlook mailbox | A mail server keeps a letter once for every folder it lies in, and the ledger had one row for a Message-ID. So of a letter to oneself the *Sent* one was never copied, *Moved in the old account* told a move nobody had made, and what was found was never reached by what was copied. A further folder has a copy and a row of its own now (`place_of`, ledger 0082), when the letter still lies in each folder that the ledger has it from. IMAP says so on every pass, and Microsoft names what left. What cannot be told yet waits for the end of the pass, its folder's cursor too. A deletion counts for the folder it happened in. A move told before that was none is taken back and its copy made, in a migration that already runs too: over IMAP every pass sees both folders, and at Microsoft the folders of such moves are read from their beginning once (every folder, and over IMAP too, since T30). Gmail stays at one, since labels are no folders, and so does an account with a folder that shows the mail of the others. Left at Microsoft, and harmless: where a letter went that moved before is on no row, so one that is then copied from there can be told as moved again. 12,000 random histories: over IMAP no letter was in a folder of the old account, missing from it in the new, and unsaid. `a-mail-in-two-folders.unit.test.ts`, the same over Microsoft's own reader, over JMAP and in the real ledger, and `a-mail-in-two-folders-of-a-real-mailbox.integration.test.ts` at a real Stalwart, over IMAP and JMAP |
| T14 An appointment in two calendars | ✅ **Done 2026-12-31**, not yet at a real Google or Microsoft account | Somebody sets one in the team's calendar and invites themselves, and it is in their own as well, with one UID. The first calendar got the copy, and the second was told as where it had moved to. In the new account it was missing there, and what changed there was never followed. Each has its copy and its row now, by T13's rule, and follows its own calendar. A listing from a cursor names what left, or says that it is a whole one: held to that for both calendar sources. A calendar that is left to its owner is no reason to hold a copy back. `an-appointment-in-two-calendars.unit.test.ts` over three kinds of old account, the same with the real writer, ledger and check, and `events-and-people-as-they-are.integration.test.ts` at a real Nextcloud |
| T15 An appointment that moved is still followed | ✅ **Done 2026-12-31**, not yet at a real Google or Microsoft account | Its copy stays in the calendar it was copied to, since where a copy stands is its owner's to say (ADR-0030). Until this day nothing else was done with it either. One set an hour later after its move kept its old hour in the new account, one that was called off stayed there, and all that was told was the move. What it says now is written where the copy stands, under the same check as any rewrite, so a copy its owner edited stays theirs. Called off where it went, it is offered under *Deleted in the old account*. The row has the source's handle for where the item went (`moved_ref`, ledger 0083), written only of a move that is sure. That handle closes what T13 left open at Microsoft too: of 12,000 random histories of mailboxes none has a letter any more that is in the old folder, missing in the new one, and unsaid. 8,000 random histories of calendars, at Google, at a plain calendar server and at Microsoft. Left: at a server without `sync-collection` nothing names what was deleted, as before. `an-appointment-that-moved.unit.test.ts` |
| T16 A draft that was sent | ✅ **Done 2026-12-31**, not yet at a real Outlook or Gmail mailbox | What was copied from a folder of drafts (its role, by the server's own word) and is in another folder now was sent since. It is no move: it says something else than its copy, so it gets a copy of its own where it is found, in a row of its own (T13's `place_of`), and is followed from there like any other mail. At Gmail too, where it gets one copy whatever labels it has. The copy of the draft stays, and where the old account says that the draft is gone it is offered under *Deleted in the old account*. The mails that were missed come by themselves in a migration that already runs, also those whose move its owner had looked at and left. `a-draft-that-was-sent.unit.test.ts` over IMAP, Microsoft and Gmail, one case in the real ledger, and one at a real Stalwart, written over IMAP and over JMAP |
| T17 Several emails with one Message-ID | ✅ **Done 2027-01-01**, walked in both nightly runs | A Message-ID is meant to be one email's own. But a scanner or a printer can give every scan the same one, and the ledger had one row for a Message-ID. So of three scans in *Inbox* the first arrived. The others were counted as there already, and nobody was told. **Which email it is, its Message-ID and its `Date:` line say together** (`sent-at.ts`), as [Exchange goes by both when it looks for doubles](https://techcommunity.microsoft.com/blog/exchange/how-does-duplicate-detection-work/610180). The first that was copied keeps the key of the id alone, as every email has it. Another one has a key with its moment in it (`letterKeyHash`). From there on it is an email like any other: copied, marked, filed, thrown away, asked about and removed by itself. So there is one thing to remember, of which ids there are several (`letters-under-one-id.ts`, kept with the cursors, where *Try again* leaves it). And each row says when its email was sent (in `target_ref`, so there is no migration). The writers look for a copy by both. A server that keeps one email for each Message-ID takes no second one, and that one is on *Could not be copied* with the reason. The check before the switch and the confirmed list know of which of them a copy is, and a removal knows it where two old accounts got the same scan. **After the update** each folder is read from its beginning once more, each by itself. Until then a pass goes as those before it, for half of a folder says too little. Each row of an earlier release has its copy asked when it was sent, a hundred or more at a time: with 20,000 letters our own part of it took under four seconds, one time. A row from before alpha.57 does not say in which mailbox its copy is, and over IMAP that one is found by the numbering of the mailbox and its Message-ID together. An email that the copy seems to contradict is read first, at most 300 in a pass. Where nobody can ask the copy, for its owner filed it elsewhere in the new account or threw it away, the row is of the email that lies where it was copied from, and of several there of the one with the bytes that were copied. Where that says nothing either, each of them gets a key and a copy of its own, and the old row ends. A folder in which an email waits for the folder of the one that was copied is read so one more time. And for these ids the bin is heard from its beginning again. What that release passed by comes over, and what it mixed up is put right. Not where somebody has switched over already (T35). **Two emails are two only where that is sure.** Where nobody can tell, it stays as it was: an ordinary letter that is taken for two comes back after its owner threw it away. **Built three times.** The first build went by the number that an email has in its folder. The second went by that, by when it came in and by what it says. Each of these changes for one and the same email: a server numbers a folder again, a mail program gives what it files a new date of arrival, and Exchange writes other bytes at each reading. Two readings found fifteen cases, and in some of them the only copy of a scan that was still there was offered for removal. Five readings of the third found more of them, most where a copy could not be asked, where a folder was judged by a half of it, or where what was known of an id was forgotten. Each is a test now. **Held by** 81,000 random weeks with scans, over IMAP and as Microsoft lists them, with refusals, passes that are cut off, a switch, and an update from alpha.59. Of the same weeks the release before this one left a scan behind in every second one. Ordinary mail ends the same as before, over an update too. And by more than 200 faults that were put into the new lines one by one, each of which a test finds. At a real Dovecot and a real Stalwart: `several-emails-under-one-id-at-real-servers`. And each night the appliance of the release before gets three scans, brings one of them, and is upgraded to this build, which brings the other two (`selfhost-upgrade.e2e.test.ts`). **Not told apart:** the scans of a scanner that says no date, or always the same one. Drafts and templates, whose date is that of their last save, are as they were. So is what Microsoft lists past the switch by a link that an earlier release stored, for that does not say the date. After an update, the last one that is left of several which were there before the first copy passes for the one that was copied, where that one is gone in the old account and its copy can not be asked any more. And where the new account refuses to speak of the first copy in the one pass that reads its folder, the row of that copy ends, and nobody is asked about it. And a date that names no time zone is read in that of the machine: whoever gives their own server another zone can get such an email once more, if a folder is numbered again after that |
| T18 A task that moved is still followed | ✅ **Done 2026-12-31**, not yet at a real Google account | T14 and T15 for tasks: one in two lists has a copy in each, and one that moved to another list is followed there, its copy staying in the list it was copied to. Before, a task that was ticked off after it had moved stood open in the new account. Google gives every task of a list on every pass, so its listing says that it is a whole one and what is not in it has left. Microsoft To Do gives a task that moves another id, so there it is a new task and an old one that was deleted, as before. `a-task-that-moved.unit.test.ts` over a Nextcloud, a plain calendar server and Google Tasks, and `events-and-people-as-they-are.integration.test.ts` at a real Nextcloud |
| T19 A draft rests before it is copied | ✅ **Done 2026-12-31** (the owner, that day: *"Yes, so this is for drafts."*), not yet at a real Outlook or Gmail mailbox | A pass that came by itself leaves a draft that somebody wrote to within the last day, and copies it once nothing in it has changed for a day. A draft is what lies in the account's own folder of drafts, by the server's word. When it was last written to is its own date where each save makes a new message (IMAP, Gmail), and `lastModifiedDateTime` at Microsoft, where it stays one message. The folder keeps its cursor while one waits, so the draft is seen again though nothing else happens there. It is counted and said on the migration's page, it fails nothing, and the first copy is done without it. Gmail shows it once more in All Mail, where it is left alone too, and Gmail's own count on the Check leaves it out. A pass that somebody asks for takes every draft: *Sync now*, and the last one before the switch, which no other follows. On the appliance the press can join a pass under way that came by itself, and then the next one takes them. |
| T20 An Outlook folder with the name another one had | ✅ **Done 2026-12-31**, not yet at a real Outlook mailbox | Microsoft says what changed in a folder since a link, and the link is of that folder, whatever it is called by now. The pass kept it under the folder's path. So once a name had gone to another folder, the first one was asked what had changed in it, and the mail in the second was never copied. Of two folders that swapped their names, each got the other's new mail. The id of its folder is kept with the link now, and a folder with another id under that name is read from its beginning, as the whole of it. A link from before says the id in itself. What was missed comes by itself. `a-folder-that-takes-anothers-name.unit.test.ts` |
| T21 Calendars, lists of tasks and address books of one name | ✅ **Done 2026-12-31** | A collection goes where its copies are, and the ledger says where that is (`collectionHomes`): a copy of an appointment, a task or a contact has the address of its calendar or book in its own, and of a JMAP contact the book is written down with it. Without any copy it goes by its name, as it did, so a *Personal* joins the *Personal* that the account has. It gets an address of its own, under the name it has (`dav-collection-place.ts`), where another collection of the old account has that place, where what is there cannot take it (a calendar for appointments alone takes no task, and one in Nextcloud's bin is no calendar any more), or where nothing of its name is left in an address and what is there shows another name. That address comes from the collection's own in the old account, so it is the same on every pass, also with our tables lost. Where the new account makes no other one, as Cirrux makes no second address book, they share the one there is, as before. 2,600 random histories of an account, on the version before and then on this one: something without a copy in 328 and then in none, two collections in one in 213 and then in none, one in two places in 152 and then in 1, with our tables lost. `calendars-of-one-name.unit.test.ts`, and at a real Nextcloud in `events-and-people-as-they-are.integration.test.ts` |
| T22 A contact in two address books, and one that was put in another | ✅ **Done 2026-12-31** | T14 and T15 for contacts, from any account that speaks CardDAV. One in two address books has a copy in each, and each follows its own. One that was put in another book is followed there, and its copy stays where it was copied to. The listing of an address book says when it is a whole one (`startedOver`), as that of a calendar does. **Where the new account has one address book**, as Cirrux has, both books have one place. There one in two books stays one card with one row, told as before, and one that only changed books did not move: its row goes along (`renameItem`, under the key it has), so it is followed, and nobody is asked where it should be. Over JMAP a contact is one card whatever its books, and is told as before (`oneCardInAllBooks`). Microsoft gives a contact that changes folders another id, so there it is a new one and an old one that was deleted, as before. Random days of somebody with three address books, through the real reader and the real writer. Of 400, on the version before: 96 times the new account went on with something old, and 1,453 times a contact was missing from one of its books. Now, of 2,000: never, and once. Where the new account has one book, something old was left 84 times in 400 days, and now 149 times in 2,000. Where there is one address book, one that was in two books of the old account kept to the first, until T37. `a-contact-in-two-address-books.unit.test.ts`, `what-an-address-books-listing-says-of-itself.unit.test.ts`, and at a real Nextcloud in `events-and-people-as-they-are.integration.test.ts` |
| T23 After the switch nobody is asked about a move | ✅ **Done 2026-12-31** | Of mail, appointments, tasks and contacts. Where an item went in the old account is still on record, and is a question to nobody: `Ledger.recordMove` with `ask: false`, a move without a date, which `listMoves` leaves out. It has to be on record. A pass that did not know would take the mail for one in two folders, and make a second copy (T13). That happened too, where something was thrown away after the switch and put in another folder a day later: a source that names what left says so once, and after the switch nobody wrote it down. Now the row says that it left its place (`LEFT_ITS_PLACE`). What was asked before the switch stays asked. Random days that go past the switch, of 1,500 mailboxes, 1,000 accounts with calendars or lists of tasks, and 1,000 with address books, with an owner who changes and throws away things in the new account: on the version before 1,725 of them brought a new question, and in 24 something got a second copy. Now none does. Nothing was written over after the switch, before or now, and nothing that was thrown away came back. `after-the-switch-nobody-is-asked.unit.test.ts` over the readers of Google, Microsoft, a Nextcloud and plain servers, and `a-move-nobody-is-asked-about.unit.test.ts` on the real tables |
| T24 A copy that two old accounts share | ✅ **Done 2026-12-31** | Somebody can bring two old accounts to one new one, and some mails lie in both: sent to both addresses, or forwarded by the one to the other. So does an appointment that both were invited to. The first migration copies it, and the second finds it there (`adopted`). The press that removes a copy asked whether this migration had written it, and not whether another counts on it. Now it stays while the other old account has the item, by hand and unattended, and the page says why in both languages (`another_migrations_too`). It goes when both say that it is gone, unless its owner kept it for the other. The same old account in two migrations is one account, also when it was connected twice. The ledger reads which go together from their accounts (`Ledger.copiesOfOtherMigrations`). `a-copy-for-two-accounts.unit.test.ts` in core and on the real tables, a case at a real Stalwart over IMAP and over JMAP, and 1,500 random days in which none went missing **In every set-up (2027-01-01):** an account that was written down without an address counted as one and the same with any other of its kind, so two servers with calendars or files were no two old accounts. The self-hosted edition had a placeholder for the new account of each migration, unless it was one over JMAP, so no two shared one. It reads that from its own files now (`one-new-account.ts`). A contact over JMAP is one card in all address books, whatever the book of each is called. And a file goes by its path inside the folder that its migration brings everything into (`targetFolderPrefix`), so one file has two names, and two files that stand apart can have one (`a-copy-of-two-migrations.ts`). |
| T25 After a way back, what changed meanwhile | ✅ **Done 2026-12-31** | After the switch a change in the old account is seen, counted and not written (ADR-0048), and every cursor moves past it. A rollback puts the old account in its place again (ADR-0047), and then a mail that had been read meanwhile stayed unread, an event kept its old hour, and nothing said so: Outlook, Google Calendar and a Nextcloud name only what changed since the last time. A pass after the switch puts down that it was one (`sinceTheSwitchKey`), and the first pass that finds it when the old account decides again has the next one read every collection from its beginning, once. Not that first one itself: it still hears what left each folder, which a listing from the beginning does not say, and without it a mail that had moved got a second copy. And a file that moved meanwhile keeps its copy under the name it had (T22 of 0058), so what changes in it is written there (`UpsertOptions.copyAt`), over WebDAV and over JMAP. **What was thrown away meanwhile is asked about then**, as it would have been. A pass after the switch wrote down that it had left (T23), and now also where a source lists all there is every time (Microsoft's calendars), and where one card is in all its books. Once everything was read from the beginning, what was seen nowhere is gone; what lies in the bin is seen there at once. **Measured beside the same days without a switch**, in one new account and another: some 1,700 random days of mail, events, tasks and contacts, and 180 of files. All ended the same, but for one thing: what somebody throws away right between those two passes, where a source names it once, is not asked about, and its copy stays. `a-way-back-reads-everything-again.unit.test.ts` |
| T26 Thrown away, and put back elsewhere while its first folder could not be read | ✅ **Done 2026-12-31** | An item that is seen in a second place moved, or is in both, and its first collection says which. When that one cannot be read, the pass does not decide (T13), and the next one asks again. But the claim that the item was deleted went at once, since it was seen alive. It was the only word that the item had left its first place: Outlook, Google Calendar and a Nextcloud say that once. So the next pass took it for one in both, and copied it once more. What it said now stays on the row, as after the switch (`LEFT_ITS_PLACE`, T23), until the item is judged. Nobody is asked about it in between. `a-sighting-that-had-to-wait.unit.test.ts` over six kinds of calendars and lists of tasks and a mailbox at Microsoft. Found by comparing some 1,400 random days with disturbed passes to the same days without: 4 of 140 at Google and a Nextcloud, 1 of 140 at Outlook, and none now |
| T27 A mail that moved, and was thrown away where it went | ✅ **Done 2026-12-31** | A bin says of a mail that it was thrown away, and not from where. So a mail that is on record in a second folder was never claimed from it (2026-12-23): it may be alive there. Over IMAP that was for good, since no handle says that it left the second one, as Outlook does (T15). But an IMAP folder says on every pass all that it holds. Now a mail in the bin that is not in its first folder, and not where it went either, is on *Deleted in the old account*, and the question where it went is over. As long as the second folder holds it, or was not read, nothing is said. `trash-as-delete-signal.unit.test.ts` |
| T28 What could not be copied, and was thrown away since | ✅ **Done 2026-12-31** | An email that the new account refused, and that its owner then threw away, stayed on *Could not be copied*, and the check before the switch called it missing. In a small mailbox that is enough to say *not yet*. The same for an event, a task and a contact. No listing of these says on every pass what is there, as one of files does (0058 T21). But the old account says it otherwise: the mail is in its bin, or a calendar names what left it. That was heard for what has a copy, and now also for what failed (`endFailuresOfWhatLeft`). What a listing only leaves out is asked again, and is over once two in a row do not have it. Since T32 the second of them is a look through everything there is. A change that could not be written, to something that is gone since, is over in the same way. An email without a number of its own is on record without one too, so only a listing from the beginning speaks for it. Not after the switch, when somebody may empty their old account and still has to know what was never copied. Nor in a test migration, of a calendar that is left to its owner, or while a folder could not be read. `a-failure-of-what-was-thrown-away.unit.test.ts` over a mailbox at an IMAP server and at Microsoft and every kind of calendar, list of tasks and address book, and a case at a real Stalwart and at a real Nextcloud |
| T29 A copy its owner took away in the new account | ✅ **Done 2027-01-01** | People use the new account before the switch. What they throw away there is not made again (arch §11.1), and a change of it in the old account is not written. But that was written down nowhere. An old account that lists everything on every pass, as most do for files, showed the same change each time. So the whole file was fetched there and sent here on each pass, to be refused again. Of an email it was *read* or *flagged*, when its owner had filed the copy in another folder: over IMAP it has another number there, and the new account was asked for the old one on every pass. The folder's place in the changes was held for it as well, so each pass was told every change since. Now a change is asked for once. The version it was for goes on the row (`settledAsGone`), and a writer answers that a copy is out of reach instead of refusing (`KeywordsPatched`). The check before the switch goes on calling such a copy missing, and a later change is asked for again, once. Over JMAP an email has one number, wherever it is filed, and is read there too. `a-copy-its-owner-took-away.unit.test.ts` over every kind of calendar, list of tasks and address book, a WebDAV server and Cirrux Drive, a case in `keywords-kept-in-step.unit.test.ts`, and cases at a real Stalwart over both, and at a real Nextcloud |
| T30 What earlier versions left in a third place, and what left a folder before it started over | ✅ **Done 2027-01-01** | Before T13 an item had one copy, and each further folder was told as where it had moved to, so of three only the last was on record. T13, T14, T18 and T22 looked at those again, once, and made the copy for that one. The one in between was on no row, and nothing ever named it. Now each data type of a migration that ran before reads everything from its beginning once, sees what lies where, and makes the copies that are not there, also where somebody had said to leave the move that was none. A new migration has just done so. And a folder that is read from its beginning says nothing of what left it. Outlook, Google Calendar and a Nextcloud name that once, since a cursor. So whatever was thrown away right before such a reading kept its copy, and nobody was asked. That was so at the first copy too, for as long as something in the folder failed or a pass had to stop half-way. Now the cursor that the folder had is kept beside its own, and it is asked what left it since (`WhatLeftMeanwhile`). `what-left-meanwhile.unit.test.ts` over mail at Microsoft, appointments at Google and tasks and contacts at a Nextcloud, cases in `a-mail-in-two-folders.unit.test.ts`, and cases at a real Stalwart and at a real Nextcloud |
| T31 Events and tasks in one calendar | ✅ **Done 2027-01-01** | A Nextcloud calls it *New calendar with task list*, and a calendar that another program makes there without a word of what it is for holds both as well. With *Calendars* and *Tasks* both ticked it is read twice in a pass, and both kept what they had read up to in one place, by the calendar's address. So the second heard that nothing had changed. No task of such a calendar was ever copied, and none was on a list: what was counted before the start stood on the progress line, and no more. An event that was made between the two readings was lost the same way. Now each data type has a place of its own (`ownCursorKey`). Files have one too, whose folder can have the name of a folder of mail: Outlook names what left a folder once, and with the other one in its place nothing that was thrown away in that folder was asked about. A migration that runs already has its tasks with the first pass: what it had read for both says that the list was read before, and no more than that. `events-and-tasks-in-one-calendar.unit.test.ts` over the real readers, and a case at a real Nextcloud |
| T32 What could not be copied stays on the list while it is there | ✅ **Done 2027-01-01** | T28 ends a failure whose item is not in the old account any more, and ended some whose item is. Microsoft, Google and a Nextcloud name what changed and no more, and one that is out of tries is not asked for again. So its row kept the folder of the last try. With that folder under another name, or gone, or with the same mail in a second one, it was taken for over, and nobody would have copied it. A scan without a number of its own went from the list after two quiet passes, since no folder names it. Now a row says where its item was met last (`recordFailurePlace`), and that it is missed is a reason to look: the next pass reads everything from its beginning, and only what that does not meet is over (`endFailuresOfWhatLeft`). A change that is out of tries goes along when its event moves: it is told as moved, and was offered as deleted. Cases for each in `a-failure-of-what-was-thrown-away.unit.test.ts`, with a mailbox at an IMAP server and at Microsoft and every kind of calendar, list of tasks and address book |
| T33 A change is written where its copy stands | ✅ **Done 2027-01-01** | Until alpha.58 a calendar that got another name in the old account went on in a second one in the new account, and the changes of the first were lost there. T21 keeps it in the one that has the most of it. But a change was still written to the address that this one leads to, so from the upgrade on the changes of the others found nothing. They were counted as copies that somebody had deleted. Now a copy is written over by the address that is on its row, for events, tasks and contacts as it was for files, and no calendar is asked for, which made one anew that its owner had thrown away. An account over JMAP has one card in all of its books, and is told the book as before. Cases over the real writers in `calendars-of-one-name.unit.test.ts` |
| T34 What came back is not offered for removal | ✅ **Done 2027-01-01** | *Deleted in the old account* offers to remove a copy, and of something that is there that copy can be the only one. Outlook, Google Calendar and a Nextcloud name what left a folder, and they do so once. So whatever a pass saw and did not keep could end in such an offer. **A move that was undone:** that an item is back is written down at the end of a pass, and its folder had its new cursor before that. A worker that was restarted in between lost it, and all that the next pass heard was that the item had left the other folder. Now that cursor waits until it is written down. **A way back (T25):** what left its folder while the new account decided has a mark, and is asked about once the old account was read again. That it is back in its folder was put down only by a pass that could read every folder. With one that could not be read just then the mark stayed, and the next pass asked about it. Now it goes as soon as the item is seen. **A folder that was missing from the list for one pass:** its item turned up elsewhere and was taken for moved, or lay in the bin as well and was asked about, and its own folder said nothing when it was back. Now that folder is read from its beginning then. **And the one copy that is left of two,** after its owner had the other removed: when the item was put back in that first folder, nothing said that it had gone there, and the copy was offered. Now that copy goes along, as with any other move, and what was removed stays away. `what-came-back-is-not-offered.unit.test.ts` has nine such days over every kind of account, each cut off at every write that it makes, one after another. And a real Nextcloud has one of them. In a new account with one address book a contact goes along from book to book (T22), and there the missing book was forgotten: now it is read from its beginning as well (`a-contact-in-two-address-books.unit.test.ts`) |
| T35 An update brings nothing back after the switch | ✅ **Done 2027-01-01** | An item has a copy for each of its folders, calendars, lists and address books (T13, T14, T18, T22). One that an earlier version left with fewer gets what is missing, for which a migration reads everything from its beginning once (T30). For somebody who is past their switch that was wrong. They live in the new account by then, and may have thrown its one copy away. It came back, in the other place. Now that reading is for migrations whose old account still decides. After a way back the missing copies come. What arrives after the switch goes to each of its places, as before, also when that takes more than one pass. **Open:** an old account that says on every pass all that it holds, as an ordinary mail server does, gets the missing copies in the first pass after an update, also after the switch. So do tasks at a Nextcloud, which start over by themselves with this one (T31). And what an earlier version told as moved, and was thrown away in both places while the new account decided, is not asked about after a way back. **Two more that the same reading found.** An item that was put back in the second of its two places, where its owner had had the copy removed, is T34's case the other way round: now the copy that is left goes along there too, and is asked about once the item is thrown away for good. And T32 reads everything from its beginning to find what is missed. No pass ever read all of an account that takes longer than one pass, so each began anew. Now it is looked for twice, and after that the failure stays on the list, for its owner. `after-the-switch-an-update-brings-nothing-back.unit.test.ts` over every kind of account, and cases in `what-came-back-is-not-offered`, `a-failure-of-what-was-thrown-away` and `a-draft-that-was-sent` |
| T36 What could not be copied has everything read twice at most | ✅ **Done 2027-01-01** | T32 reads everything from its beginning to find what is missed, and T35 ends that after two looks. But a look that met the item in another calendar, list or address book set the count of its absences back to none, and the next pass missed it again where it had been. So everything was read on every second pass, for as long as it was on the list. Now the count goes back only when it is met where it is looked for, and is alive there by the same question that counts it as missed. And when the old account says that it is gone from there, which it does once, everything is read once more, so that it still leaves the list. A case over every kind of account in `a-failure-of-what-was-thrown-away.unit.test.ts` |
| T37 A contact in two address books, where the new account has one, and that leaves the first | ✅ **Done 2027-01-01** | What T22 left. There one in two books has one card and one row, of the first book, and that it is in the second as well kept it from being offered for removal. Out of the first, nothing was heard of it any more: its changes did not come over, and thrown away for good it was not asked about. Now that it left is put down (`LEFT_ITS_PLACE`), and the next pass reads all the books from their beginning. That one meets it where it is, and there its copy is followed from then on. Or it meets it nowhere, and then its owner is asked. Nobody is asked before all of it was read. That two books have one place in the new account is kept beside the cursors (`sharedPlaceKey`), for a second book of which everybody is in the first as well has no row to say so. And an empty book, which has its cursor back at the end of a pass, no longer has it back when the next pass is to read it again. Random days of somebody with three address books, into an account with one: of 800 on the version before, 62 had a card that says something old. Now, of 1,400: none, none was offered that is there, and every one came to rest. `a-contact-in-two-address-books.unit.test.ts` |
| T38 Two old accounts with the same mail bring each letter once | ✅ **Done 2027-01-01** | A mail server takes a second copy of a letter without a word, over IMAP and over JMAP. Calendars, contacts and files have `If-None-Match` or a name that the server keeps once. So whoever writes a letter takes its turn for it first (`packages/shared/src/turns.ts`), by the account and the Message-ID. In an appliance that is a list in memory. In the managed edition each pass is a process of its own, and the worker that started them has the list: a run asks it over the channel on which it answers, and a run that dies gives its turns back. Not an advisory lock: PgBouncer's transaction mode gives a pass no session of its own. With more than one worker on a stack, two passes on different workers would again not know of each other. **Looking, when it has its turn.** JMAP's writer reads the account's list once a pass, and now asks what came in since (`Email/changes`): before every letter while somebody else of ours writes there, and every ten seconds while nobody does. That finds what the old account forwards during a first copy as well. An account whose list is too long to read is asked so too, since a real Stalwart's search by header can miss what just came in. IMAP's writer asked for everything newer already, but a server tells a connection of new mail when it sees fit, so it asks for that first (NOOP), as often. **What came in counts for its own folder.** JMAP's writer takes a letter that is anywhere in the account for being there, since its owner can have filed it. But a mail from somebody's first address to their second is in *Sent* of the one and in *Inbox* of the other, and what they threw away in the one they can have kept in the other. So what came in during the pass is there for its own folder alone. Copied one after the other, such a letter still has one copy: T40. **One reading of a Message-ID** for both writers (`messageIdServersGoBy`): over JMAP one on a line of its own, as Microsoft 365 writes its long ones, was none, so such a letter was written without a look, and a migration that was made anew doubled them. Over IMAP a `Resent-Message-ID` was taken for it. And one that is folded in its middle is the same one in the server's list, which gives it raw. **A server that does not answer for a moment** has the letter wait in its turn while somebody else writes, and the question is asked again, for a minute at most. A refusal for good, as where the sign-in has ended, is not waited for. The log says what the server answered. At first the letter failed, and one second without an answer stopped both passes, by 25 letters that failed in a row. Held by two real passes at once in `two-old-accounts-at-once.unit.test.ts` and, at a real Stalwart and a real Dovecot, in its integration test, by one at a real Nextcloud for the other data types, and by two real processes in `run-in-child.unit.test.ts`. **And a folder that both make at the same moment.** CI found it at a real Nextcloud, hours later: that looks whether the folder is there and then makes it, and where the other pass made it between the two it answers 403, *Could not create directory*. That pass left the folder out until its next round, with everything in it. Now the WebDAV writer looks whether it is there after all, as the calendars' and the address books' writers did (`a-folder-that-two-passes-make-at-once.unit.test.ts`). |
| T39 A letter that got another id in the new account | ✅ **Done 2027-01-01** | By the standard a JMAP id is for good. Stalwart makes one of the conversation and the letter, and when two conversations turn out to be one, the letters of one of them get another id. That happens when a mailbox is copied folder by folder: two letters of the inbox, and later, from *Sent*, the answer between them. At a real Stalwart one of the two had another id within a second. The id in our books is nobody's then. So whether such a letter was read or flagged no longer came over, as if its owner had thrown the copy away (T29). And *Delete it here too* failed the first time, and the second time said that the copy was gone, with the copy in its place. Now what was read goes to the letter with that Message-ID in its mailbox, where there is one that is as long as what we wrote: one that came by another way has other lines of the servers it passed. It is looked for by that size. A search for a header finds nothing at a Stalwart out of the box, which does not index them, and it says so with an empty list. A removal does not go by the Message-ID: that a copy is ours is known by its id alone (ADR-0024, the fourth gate), and its owner can have put one there as well. So where such a letter stands beside the other copies that were written by the books (`otherCopies`: for its other folders, T13, and for another old account, T24), nothing is removed, nothing is called gone, and the app says that nothing changed there. Once its owner put it in the bin by hand, the next press is done. Held over the real pass and the real press in `a-letter-that-got-another-id.unit.test.ts`, and at a real Stalwart in the integration test of that name. |
| T40 A letter in another folder of each old account, one after the other | ⬜ | **Over JMAP alone.** When the second account comes, the writer finds the first one's copy in *Sent*, or in a bin that the server empties, and takes it for this letter's, so this one is not in its folder. IMAP's writer looks in the folder alone and writes it. It was so before T38. Two passes that start together can be one after the other as well: a busy Stalwart took 0.8 s to make a folder for the second pass, and by then the first was done (CI, 2027-01-01). A first try of 2027-01-01 asked the books whether the first account had the letter in a folder of this name, and was taken out again, for the names say too little: Microsoft calls the inbox of a Dutch account *Postvak IN*, and then all that its owner had filed or thrown away since came back with the second account. What says it is the mailbox that a copy was put in. Our rows have that over IMAP (`targetCollection`) and not over JMAP. With it the same rule can answer for an account that goes into a folder of its own (`targetFolderPrefix`), where a letter of both is in the first one's folder alone. To weigh: who forwards their mail and archives it in the first account gets each such letter twice then, as over IMAP now. |
| T41 The check before the switch, for two old accounts with the same mail | ✅ **Done 2027-01-01** | A mail that reached both accounts has other lines of the servers it passed in each, so the two are not the same to the last byte. The check compares bytes, and FAILs above one in a hundred. Two things went wrong there, and each of them held a switch that nothing was wrong with. **(a)** Where the new account has a copy of both, in *Sent* and in *Inbox* under one Message-ID, a row took the copy that was listed last. Now it is the one with its own number, which over IMAP holds in one folder alone (`entriesWithTheirRows`), and the other one is beside ours. That mends the confirmed list as well, in both editions: an appliance says itself which accounts go together (`othersInto`). **(b)** Where the second migration found the first one's copy and left it, it held that copy to its own bytes. So nobody could switch over the second of two accounts that much of the same mail had reached. Now it is held to the bytes of the migration that wrote it. Where it has those it is whole, and is counted apart (`cameAlong`), and the report says it in a sentence of its own. **That copy alone, and mail alone.** A first version let every difference pass of what was there before, and a second reading stopped it: a migration that is made anew finds its own earlier copies, and this check is where a spoiled one shows; and an event that differs there is another version of it, which nobody writes over. The ledger says which items two accounts share (`copiesOfTwoAccounts`), so with one old account nothing in the check is different. Held over real passes in `two-old-accounts-at-once.unit.test.ts`, on the real tables in `the-check-of-two-old-accounts.unit.test.ts`, and for each of the two accounts at a real Stalwart and a real Dovecot in the integration test. |
| T42 An account with more than 50,000 emails, over JMAP | ✅ **Done 2027-01-01** | The writer lists what the new account holds once a pass. Of a larger account it read 50,000 entries, threw them away, and looked for each letter by its header. Found with T39: at a real Stalwart such a search finds nothing. Out of the box it indexes the sender, the recipients, the subject, the text and the attachments, and not the headers, and it answers with an empty list. So there nothing was there, ever: what a migration that is made anew, a second old account or an old account that forwards has in common with the new one was written a second time. Now such an account is not listed at all, which its folders say beforehand, or the server itself where a letter lies in several of them. The days about a letter's arrival are read, which every server can search by (`arrivedAbout`): a copy of ours has the time of its original, or of its `Date:` line where an early version made it, and the same letter in another account came seconds or minutes before or after it. What is read does for the other letters of those days, and the days together hold no more than a list would. After a day is read the server is asked what came in, for that counts for its own folder alone (T38). The search for the header comes last, for a server that has one. **A day that the server does not say for a minute is a day nobody knows of.** Then a letter of that day is looked for by its header, and where such a search finds nothing that is there (the oldest letter of the account is looked for, once), it is not written. It fails, and is tried again with each pass as any other failure is, five times. It is not one of the 25 in a row that end a pass, unless the server says it of no day at all: a busy day held up everything after it. Held side by side with an account that is listed, over random letters, in `an-account-too-large-to-list.unit.test.ts`, and at a real Stalwart in its integration test. Left: a letter that its owner filed, and that gets another id during the pass before its day was read, counts as one that came in, and comes once more. And one that its owner put there by hand, with another time of arrival, is not found where no header is. |
| T43 Two first writes to one address, one after the other | ✅ **Done 2027-01-01** | An event, a contact and a file go to an address that follows from their key, and the write says that nothing may be there yet (`If-None-Match: *`). A real Nextcloud looks first and writes then. Of 24 events that two passes wrote at the same moment five were made twice, and the second went over the first. Two old accounts that each have a *cv.pdf* could so lose one of the two, with both on record as copied. Whoever writes to an address where nothing is takes its turn for that address now, as mail does for a letter (`dav-first-write.ts`, on T38's `inTurn`). The second finds what the first put there: of a file, that another one has its name (0058 T23). Not for a large file that goes up in pieces: nothing stands at its address until the last request, and that one refuses to go over anything by itself. Held by four kinds of writes in `two-first-writes-at-once.unit.test.ts`, and at a real Nextcloud by twelve of each that are not the same in the two |
| T44 What was in the bin when a pass was cut off | ✅ **Done 2027-01-01** | Over IMAP the bin is what says that somebody threw an email away, and each one in it is listed once. A pass wrote down how far it had read the bin before it put down what it had found there. Cut off in between, by a restart for instance, nobody was ever asked about those emails, and their copies stayed without a word. Now the place is kept once all of it is on the rows (`DiscardedListing.keepPlace`), and the next pass reads the rest again. A pass that is cut off at each of its steps, in `several-letters-under-one-id.unit.test.ts` |
| T45 What was thrown away right before *Try again* | ✅ **Done 2027-01-01** | *Try again* has every folder read from its beginning, for what could not be copied waits there. It dropped all cursors for that. But Outlook, Google Calendar and a Nextcloud name what left a folder since a cursor, and they name it once (T30). So what somebody had thrown away since the last pass was never heard of, nobody was asked about it, and its copy stayed. Somebody who looks at that page is tidying up, so it is a likely moment for it. Now how far each folder was read goes beside its own place (`CursorStore.startOver`), where the next pass finds it. The same where an account that was full has room again. An account whose address was put right still drops everything: the old cursors say nothing of a new server. **And a first copy that was cut off**, for the computer was switched off, had put down nowhere how far it had listed a folder, so the next pass did not hear what left it in between. Now that is kept as soon as the folder is listed. In `what-left-meanwhile.unit.test.ts`, for mail at Microsoft, appointments at Google, and tasks and contacts at a Nextcloud, and on real tables in `what-try-again-keeps-of-the-cursors.unit.test.ts` |
| T2b The id guessed out of a sentence | ✅ **Done 2026-08-22** | Same function again: an `alreadyExists` with no explicit `existingId` fell to `/'([a-z0-9]+)'/i`, "try to find the ID in the description" — which in `Mailbox 'Sent' already exists` finds the NAME. Removed; that case now takes T1's re-read-and-adopt, which answers with an id the server actually gave us. |

## Why this exists

The owner ran a real Soverin → Stalwart sync on 2026-08-22, with more than mail selected,
and reported what the screen said. Two of the three things it said were bugs; the third
was the product working exactly as designed and the design being wrong.

### 1. `A mailbox with role 'sent' already exists.`

Verbatim, from the Live progress panel:

```
E-mail  Mislukt  2 gesynchroniseerd
Failed to create mailbox: {"0":{"type":"invalidProperties",
"description":"A mailbox with role 'sent' already exists.","properties":["role"]}}
```

Two messages had copied. Then `ensureMailbox` asked `Mailbox/query` for a mailbox
**named** "Sent", compared the answers by name, found none that matched exactly, and
created one carrying `role: "sent"`. Stalwart refused, correctly: RFC 8621 §2 allows one
mailbox per role per account and that account already had one — under a different name.

The name lookup could not have found it, and would not have found it in any account
whose server localises ("Verzonden items") or spells it differently ("Sent Items").
`trashMailboxId`, forty lines further down the same file, had already written the reason
in a comment — *"filtering by name would depend on the server's language"* — and matched
by role. `ensureMailbox` never got the same treatment.

A role is now matched before a name. A name still matches for the ordinary folders that
carry no role, and still matches **exactly** rather than through JMAP's contains-filter,
which answers "Sent Items" for a query of "Sent" and is how this hid for so long.

Two consequences worth stating because they are not obvious:

**A roleless source folder still adopts a role mailbox by name.** `ImapFlowSource` reads
`specialUse` from the server's LIST attributes ONLY (deliberately —
`imapflow-source.ts:41`), so a source that advertises no SPECIAL-USE gives us `'normal'`
for its own "Sent". Refusing to adopt in that case would create a second "Sent" beside
the first one.

**A name match on a mailbox holding a DIFFERENT role is refused.** A source "Archive"
must not land in the account's Sent because somebody renamed it.

### 2. And the id it would have returned was `"0"`

`createMailbox`'s success path read `Object.keys(created)[0]`. RFC 8620 §5.3 keys
`created` **by the creation id the client sent** — `"0"` — with the server's id inside.
So every mailbox this writer successfully created returned the string `"0"`, and the very
next thing `upsertEmail` does with that value is `mailboxIds: { "0": true }` on an
`Email/import`.

Adopted mailboxes were fine, which is why it survived: the INBOX path returns a real id,
and nothing had ever successfully *created* one against a live server — T1's bug threw
first. `Email/import` in the same file already read its own `created["0"]?.id` correctly.

### 3. `why not set the frequency, and do a first run after the activation`

The owner's question, and the answer is that there was never a reason.

The appliance's `/mappings/{id}/start` called `scheduleMapping`, which hands the cron to
croner, whose first firing is the next one the expression names — then answered *"The
migration is running."* On a quarter-hourly cadence that sentence was true up to fifteen
minutes later. The managed edition was better but not right: `isSyncDue` calls a mapping
that has **never** run due immediately, so a brand-new mapping starts within a tick — but
a mapping that had already run once (which this one had) waits out its full cadence from
the last run's start.

The cadence is how often a sync **repeats**. It was never meant to be how long the first
one is postponed. Both editions now run the first pass at the moment of activation, and
only on the transition into `active` — a second click on an idempotent route is not a
second migration.

The appliance's kick goes through `scheduler.runOnce`, sharing `InProcessScheduler`'s
single-flight key with the schedule armed one line above, so a cron firing landing in the
same moment coalesces instead of running a second pass beside it. The managed enqueue
carries the tick's own `concurrencyKey: mappingId` for the same reason, and carries **no**
`domains` — `run-delta-sync` resolves the mapping's live `scope_selection` itself, and a
copy of the scope taken at activation could name a domain the owner had since switched off.

### 4. The other thing the owner asked, which is not a bug

> `calendar: not selected for this migration — not synced, not checked`

That line is `describeAbsentDomains` (`run-delta-sync.ts:238`) doing its job. It is
accounting for a domain that did not run, so that a pass covering one domain out of four
cannot read as a pass covering everything. It sat next to a real failure in the same
panel, which is what made it look like one.

## T4 — a front door with nothing behind it

The owner asked whether the webpage needs wiring up "to actually registering a client
with its credentials for the App". It does. Here is the whole of the current path from
stranger to signed-in customer:

| Step | Where | What actually happens |
|---|---|---|
| 1 | `www.ownpace.eu` | The only call to action on the site is `mailto:` — `orderHref()`, `site/build.mjs:412`. "Request access" opens an email client. |
| 2 | the owner's inbox | A human reads it. |
| 3 | the reference box | The owner runs `deploy/compose/seed-managed.sh`, which seeds a tenant and **prints a JWT signed with `JWT_SECRET`**. Its own closing line: *"The tokens above expire in 7 days — re-run this to mint fresh ones."* |
| 4 | email, again | The owner sends the customer a JWT. |
| 5 | `app.ownpace.eu` | `Login.tsx` is a **textarea**. The customer pastes the token. It is decoded client-side for its claims and kept in `localStorage`. |
| 6 | seven days later | It expires. Return to step 3. |

**One reading of the question is already built, and it is worth separating.** "Registering
a client with its credentials" could mean the customer's own **OAuth client** — and that
part works: `credential-fields.ts:141` asks an O365 connection for `tenantId`, `clientId`
and a secret, which is ADR-0006's per-customer single-tenant registration exactly, and
Google, Box and Dropbox have their equivalents. A customer can already hand us their app
registration through the wizard. What has no path is one level up: the customer **account**
that the wizard belongs to.

**What already exists, and is more than it looks.** The API's managed auth path is real:
`apps/api/src/middleware/auth.ts` verifies against a remote JWKS with `jose`, honours
`iss`/`aud`/`exp`, and takes precedence over the symmetric `JWT_SECRET` when `JWT_ISSUER`
is set (`:215`). `tenant_member` (`packages/managed/src/schema-managed.ts:138`) keys on a
**`text` `user_id`** — an external subject — with roles, invite status and `invited_at`
already modelled. There is **no password column anywhere in the schema, and that is the
design**: the arch doc puts identity in Zitadel (§7.3, §18), ADR-0035 makes authentication
the prerequisite for Organisation, and the 2026-08-19 restatement is *"owners sign in;
migrated people get links, not accounts"*.

So the server half is built to receive an IdP and no IdP has been stood up. What is
missing is four things, and only the last one is a decision:

1. **An issuer.** Zitadel in `deploy/compose/managed.yml` (nothing in `deploy/` mentions
   it today), with `JWT_ISSUER` / `JWT_AUDIENCE` set on the API — which is all the API
   needs to switch paths.
2. **A sign-in screen** in `apps/web` — authorization-code + PKCE against that issuer,
   replacing the paste box. The token handling downstream (`services/api.ts:31`) does not
   change; only where the token comes from does.
3. **A provisioning path.** `POST /api/tenants` answers 501 *on purpose* — RLS
   (`tenant_isolation_insert`) requires the new row's id to equal `app.current_tenant`,
   which a tenant being created never satisfies. So creating a `tenant` + an owner
   `tenant_member` needs a privileged, non-tenant-scoped route. That route exists as a
   seed script and has never existed as a product surface.
4. **What step 1 on the website leads to** — and this is the owner's call:

> **Decision needed.** Does a visitor **sign themselves up** (site CTA → `/signup` →
> pick a tier → pay → tenant provisioned → signed in), or do they **request access** and
> the owner provisions them (site CTA → a real form → an invite email → the customer sets
> up their own sign-in against the IdP)?
>
> **Answered 2026-08-18, in workplan 0086:** request access, the owner provisions; self-serve
> signup becomes a workplan once demand is real. Recorded here 2026-09-20, so this row stops
> asking a question already answered.

They share items 1–3 and differ in everything after. Self-service is the arch doc's
"self-service onboarding" (§4) and needs ADR-0014's five tiers wired to a Mollie checkout
before an account can exist. Invite-only keeps `mailto:`'s current shape but makes it
honest: a form, a `tenant_member` row with `status: 'invited'`, and an invite link — which
is also the shape `members.ts` already implements for the second and third person in a
tenant. **Invite-only is the smaller step and it is not a detour**: the self-service flow
needs the same issuer, the same login screen and the same provisioning route, and gains
only a checkout in front of them.

Not in scope either way: the appliance. It has no accounts, by design.

## T6 — the choice the JMAP target ignored

The owner asked, on 2026-08-22, that this be a decision rather than a default:
match the source's folder to the target's by role (a source "Sent Mail" lands in
the target's "Sent"), or nest everything under one root folder named for the
source ("Gmail", and the source's own folder names inside it).

**That choice already existed** — `targetFolderPrefix`, decided 2026-08-16, with
a wizard field, a validator, a database column, and the destructive path taught
it separately so an IMAP removal opens the mailbox the copy actually lives in.
Empty means merge; `Gmail` means nest.

**It did nothing on a JMAP target**, which is the primary target protocol
(AGENTS.md) and the one the owner had just synced into. Probed against the real
code path, with `reconcile.ts`'s own composition:

| Source folder, prefix `Gmail` | What `ensureMailbox` received | What happened |
|---|---|---|
| `Sent` (role sent) | `{path: "Gmail/Sent", name: "Sent", specialUse: "sent"}` | Returned the account's **root** Sent Items. **No `Mailbox/set` at all.** |
| `Projects` (ordinary) | `{path: "Gmail/Projects", name: "Projects"}` | Created `{name: "Projects"}` at the **root**. No `Gmail`, no `parentId`. |

One word caused it. JMAP read `folder.name || folder.path` — **name first** —
where `imapflow-dav-target.ts` reads `folder.path || folder.name` and the WebDAV
writer uses `folder.path`. The prefix is only ever composed into `path`, so JMAP
dropped it. And `createMailbox` never sent a `parentId`, so it could not have
built a tree even had it tried.

**A second bug fell out of the same word.** Without any prefix, a source folder
`Archive/2024` became a ROOT mailbox called `2024` — so two folders with the
same leaf name under different parents collided into one.

### Three decisions inside the fix

**A role belongs to a leaf at the ROOT, and to nothing else.** RFC 8621 allows
one mailbox per role per account, so `Gmail/Sent` cannot be the account's Sent —
asking for the role there is asking for exactly the collision T1 was about. A
prefixed special folder is created roleless: a folder that happens to be called
Sent. The wizard hint says so now, in both languages, because it changes what a
mail app does — an app can only have one Sent.

**Split on `/`, and only on `/`.** JMAP has no path property at all; hierarchy is
`parentId`, so the mapping from our path strings to a tree is ours to define. `/`
is the only separator we control — `parseTargetFolderPrefix` enforces it and
rejects a backslash — while a SOURCE path carries the source server's delimiter,
which nothing in this codebase records (`MailFolder` has no delimiter field;
`ImapFlowSource` passes `box.path` through verbatim). So a Gmail or
Dovecot-with-`/` source nests properly, and a Dovecot-with-`.` source yields one
level whose name contains dots — what the source called it, and no worse than
the flattening it replaces.

**Changing the layout cannot duplicate mail**, which is the property that made
this safe to change at all (hard rule 1). `upsertEmail` checks an ACCOUNT-WIDE
snapshot keyed by Message-ID and adopts on a hit regardless of which mailbox the
message is in, so a message already sitting in a flat mailbox is adopted rather
than copied again. Checked before writing a line of it.

### And CI printed the tree

The integration run on PR #494 failed the first time, identically on amd64 and
arm64 — on an over-broad assertion in the new test, not on the code. What it
printed while failing is the evidence this task wanted:

```
+   "Ownpace-IT-p9054-385519",
+   "Ownpace-IT-p9054-385519/Projects",
+   "Ownpace-IT-p9054-385519/Sent",
```

Read over IMAP, from a Stalwart that had just been sent a `parentId` — which
nothing in this codebase had ever done. The prefix is a real parent and the two
folders are real children of it. Every other assertion in that case passed on
the same run: exactly one `\Sent` mailbox on the account, and it is the one that
was there before.

## Gates

`pnpm lint` · `pnpm typecheck` · `pnpm test` — green (2026-08-22).
`pnpm test:integration` NOT run this session: no docker daemon in the sandbox
(`dial unix /var/run/docker.sock: connect: no such file or directory`). Two integration
files wait on it, and until they run neither T3 nor T5 is proven end to end:

- `discovery-routes.integration.test.ts`'s start-route case, extended to assert
  `activated` and the `firstRun` outcome (T3).
- `jmap-mailbox-creation.integration.test.ts`, new and entirely unrun (T5). Its
  fourth case asserts a precondition — that the fixture account already HAS a
  `\Sent` mailbox — because without one the collision it exists for cannot occur.
  `shared-mailbox.integration.test.ts` says Stalwart provisions it as "Sent Items";
  if that assertion fails, the fixture changed, and the fix is the fixture.
