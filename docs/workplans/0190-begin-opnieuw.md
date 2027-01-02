# Workplan 0190 — *Begin opnieuw*: take out of the new account what Ownpace put there

> **In one line:** One button that removes from the new account what this migration copied there, and nothing else, and makes the migration a draft again: counted first, confirmed with the number, removed one by one by the passes, in both editions.

## Status — 2027-01-02 (update this block at the end of every session)

| Task | Status | Evidence |
|---|---|---|
| T0 the plan and the decision | ✅ **Done 2027-01-02** | §1 is the plan as the owner approved it. [ADR-0024](../adr/0024-explicit-owner-deletion-apply.md) is amended, for this is the second way in which the product removes anything |
| T1 the contract | ✅ **Done 2027-01-02** | `packages/shared/src/start-over.ts`: the order, its steps, why a copy stays, what the doors answer. `packages/shared/src/ports.ts`: `onlyLook`, `TargetPlaces`, and what the ledger is asked |
| T2 what we make is written down | ✅ **Done 2027-01-02** | `place_made`, ledger migration 0084: every writer tells which folder, calendar, address book or list it made. An API that refuses to say is no reason to stop: that one is asked about by name |
| T3 the reading and the removal | ✅ **Done 2027-01-02** | `packages/core/src/start-over.ts`, one class with one switch for counting and removing, and `what-the-old-account-holds.ts`, which reads the whole old account first. What is removed is written down before and after, and then forgotten |
| T4 the writers look before they remove | ✅ **Done 2027-01-02, the servers themselves in CI** | `onlyLook` in every `removeItem`, and `removePlace`, which asks right before whether the folder is empty |
| T5 the passes of both editions | ✅ **Done 2027-01-02** | `packages/orchestration/src/starting-over.ts`, in the place of a pass: on the same queue and lock in the managed edition, on the same scheduler in the appliance. An order that was cut off goes on by itself |
| T6 the doors | ✅ **Done 2027-01-02** | `GET` and `POST /migrations/{id}/start-over`, `/confirm`, `/places` and `/stop`, and the same on the appliance. Every other door of the migration refuses meanwhile, and a test walks them all |
| T7 the page | ✅ **Done 2027-01-02** | `StartOverPanel` on the migration's page, in both languages. Every sentence is in §7 |
| T8 somebody who built none of it tries to lose a last copy | ✅ **Done 2027-01-02** | Eleven ways found, ten mended, one left (§5). Whole weeks thrown with dice and then a start over, for six kinds of accounts, over the real parts and over real books |
| T9 guides, changelog, and the tests where it runs | ✅ **Done 2027-01-02** | Both guides, the runbook, the quickstart and the changelog. The tests at real servers run in CI: files and folders at a Nextcloud, mail at a Stalwart and a Dovecot, calendars |
| T10 two more readings of the whole, and their thirty findings | ✅ **Done 2027-01-02** | What they found is in §5. The worst was about two migrations into one new account: the one called copied what the other had just taken out |

**What ran.** All unit tests, the browser project and the guards, on all of it together. In CI as well the suites on a real PostgreSQL and at real servers:
`files-started-over-at-a-real-nextcloud`, `mail-started-over-at-a-real-stalwart`, `folders-that-go-while-they-are-empty` and
`folders-and-calendars-that-go-from-a-real-nextcloud`. Each rule was broken once to see a test go red. Whole weeks were thrown with dice and then a start over,
for six kinds of accounts, with a second migration into the same account, and with owners who send drafts, rename folders and throw things away there.

**What did not.** Nobody tried it at a Cirrux drive, at Microsoft or Google as the new account, or with a mailbox of a real size.

**What is not sure.**

- **What a provider does with a condition.** A DAV server that ignores `If-Match`, and whether Cirrux and Infomaniak give back the mark by which we know that
  nobody is mailed. Where they do not, every appointment with other people in it stays there.
- **A migration that is being prepared for the switch** cannot start over, and in the managed edition its owner cannot undo that alone.
- **The check before the switch over JMAP** can count copies in the bin where the server took no keyword.
- **The run history** shows these runs as ordinary ones with no items, and their lines in English.

## 1. The plan

The owner, 2027-01-02: *"One might then like to empty the target of only what one migrated there using Ownpace."*
And of the plan below, with its five answers as advised: *"ok, also i take your advice you gave for the questions."*
(2027-01-02)

**What goes.** Everything Ownpace copied: mail, files, calendars, contacts and tasks. And the folders, calendars and lists
that Ownpace made, once they are empty.

**What stays, and the page lists it by name.** What was in the new account before we came. What its owner changed there
since. What is no longer in the old account, for ours may be the only copy left. An appointment with guests where the
provider would mail them that it is off. What another migration of theirs brought there as well.

**How it goes.**

1. *Begin opnieuw* stands on the migration's page.
2. The migration stops copying, and Ownpace reads the old account once more, to know what is still there.
3. The page shows how many go and how many stay, per kind, with the reason.
4. They confirm with the number.
5. Ownpace removes them one by one. The page can be closed, and there is a *Stop*.
6. At the end the migration is a draft again: start it, change it, or delete it.

**The five answers.** Not after the switch. They choose the kinds, all of them ticked. Shared folders are said before, with
the number of people who lose them. An owner only, and on the appliance its operator. Our copies of mail go even where they
were read, answered or moved there, which is said before, and to the bin where the provider has one.

**Folders from before we wrote down who made them:** the page lists the empty ones by name, and asks.

## 2. How it is made

**An order, kept with the migration**, as the one for old copies is (0058 T31). The doors write what was ordered and
confirmed. A pass writes what it counted, and how far the removal is. Three entries beside the cursors, so neither overwrites
the other. Where one is lost, nothing is removed. A fourth has what things are called, for the page and for the end of the removal: it is the only
one with a name in it, and goes once the migration is started again.

**One function counts and removes** (`carryOutStartOver`), with a switch for which of the two. It reads the old account, and
asks each row the same questions. Then it asks the writer to remove the copy. In the count the writer is told to look and
not to remove (`onlyLook`), so it goes through the same checks of the same code. What was counted as staying stays at the
removal too, whatever is true by then. So nothing goes that the confirmed number did not hold.

**The questions, in this order.** Each that is answered with no leaves the copy where it is.

1. Did this migration write it? `copied` or `updated`, and nothing else. Never `adopted`.
2. Was it counted as going? (At the removal.)
3. Was its collection in the old account read to its end, in this run?
4. Is it still in the old account? By the number that the provider gives a file, else by its key. An email that several
   share one Message-ID with is told apart by its date. One that lies in the bin of the old account is not in it any more.
5. Does another migration of theirs hold the same copy?
6. Is it as we wrote it? By the version on the row, asked by the writer right before it removes. No version, no removal.
7. Would its guests be mailed?

**The breaker.** If more than a fifth of what we copied of a kind, and of twenty at least, is not in the old account any more,
and nobody said before that they may stay, then that looks like an old account that was not read well. Then nothing goes at
all, and the page says why.

**Written down before, and after.** Before the first copy goes, the next pass is told to list everything from its beginning,
and the check before the switch is taken back. Before each copy the pass writes which one it is about to remove. After it, the
row goes and the count goes up in one transaction. A worker that is killed in between leaves that one line. The next run finds
it, and then a copy that is gone is the one that we removed.

**Is it the same account?** An old account's name can lead to the new one by now. So after the first copy of each kind went, the old account is asked for that
item over a new connection, at once and once more half a minute later, and each later reading has to have it. Gone there as well, the two are one, and the order ends.

**Never beside another migration.** While its copies go, no other migration copies into the same new account, and one that does is told to stop. A count takes
nothing out, and holds nobody.

**In the place of a pass.** The press pauses the migration. The pass that finds an order carries it out and copies nothing, so
it has the queue, the lock, the hour and the run row of every other pass. The tick, which has passes run for running
migrations alone, has them run for a standing order too. *Start*, *Resume* and *Sync now* are refused with `starting_over`.

**Folders, calendars, address books and lists.** A writer that makes one says so, and it is written down then
(`place_made`, ledger migration 0084). One that it finds is not. At the end those go, the deepest first, and only what is
empty. The server is asked right before, and the removal is held to it where the protocol can: `If-Match` on a WebDAV folder,
the sync token of a calendar (RFC 6578 §5), `onDestroyRemoveEmails: false` and its like over JMAP. Where it cannot, see §5.

## 3. What becomes of every kind of row

| What the books hold | At the end |
|---|---|
| A copy that went (`copied`, `updated`) | Its row is deleted as it goes, with the receipts of earlier removals under its key. A tombstone would keep it away for good, and it has to come again after a new start |
| A copy that stays, for whatever reason | Its row is deleted at the end. The next start finds the copy there and leaves it alone (`adopted`), as it does with anything that is somebody's own |
| `adopted` | The same. It is found there again |
| `failed`, *Migrate without this item* (`left_behind`), `superseded`, `pending`, `skipped` | Deleted. It is tried again, and who chose to do without is asked again |
| Removed with *Delete it here too*, or thrown away in the new account by its owner (`tombstoned`) | **Stays.** It can be something that had to be erased, and starting over is no answer to that |
| The old copy of a file that moved, removed here (`tombstoned`, by a move) | Deleted. Nobody decided about the file |
| A deletion or a move that somebody kept | Goes with its row. It was an answer about a copy |
| The checklist of shares | The lines of these kinds are deleted, and the next reading makes them anew, all open. What was shared is gone with its folder |
| The cursors | Dropped before the first copy goes, and again at the end |
| The check before the switch, and the read-back | Taken back before the first copy goes. A check that passed says nothing of an account that is being emptied |
| *Finished* marks of the first copy, and the state of each data type | Back to *not started* |
| Decisions that wait | Deleted. Those that were answered stay as a record |
| The place in the plan | Kept, as for any paused migration |

When only some kinds were chosen, this is so for those. The others stay as they are, and the migration is paused.

When it is stopped halfway, nothing but the first row and the cursors has happened. *Start* then copies again what went, and
leaves the rest as it was.

## 4. What it costs

ADR-0014 answers this: *"The data axis is cumulative and counts each item's first successful copy. … Re-copies, retries,
updates and delta passes do not count: nobody pays twice for one item"*. What is copied again after a new start is a re-copy.
But its row is gone by then, so our meter would take it for a first one. So the bytes that went are kept with the migration,
and the next passes count so many less. At the data ceiling they may copy so much all the same. Nothing that was billed
changes. **Left:** when the migration is deleted, and made anew as another one, that is not known any more, and it counts
again. That is so today for a migration that is deleted.

## 5. What was found, and is not as the plan says

- **Mail that was moved in the new account goes over JMAP, and stays at an IMAP server.** There a message that is moved gets
  another number, so nobody can tell it from one that its owner had already. The page says so with the count.
- **The bin of the new account.** Over JMAP our copies lie in the bin after this. A new start looked for each email in the
  whole account, found it there, and called it there already. Then the bin is emptied by itself, and the mail is gone. So a
  migration that started over does not count what lies in the bin (`STARTED_OVER_KEY`, `notFromTheBin`).

**What the attempt to lose a last copy found (T8, 2027-01-02).** Mended, each with a test:

1. **The same bin, for another migration.** Somebody deletes the draft and makes a new one, or a second old account has the same mail. That one
   does not know of the start over, and called every email in the bin there already. So did the check before the switch. Each email now gets a keyword as
   it goes to the bin, and while one with that lies there, the bin does not count for anybody.
2. **And for the same migration,** once the address of its old account was put right: that cleared the note that it had started over.
3. **The old account emptied while the copies go.** It was read once, before the first removal, and a run can take most of an hour. It is read again
   after five minutes, or after five times as long as the reading took, and the breaker runs again.
4. **A number in the books that is another email's by now,** after an account was set up anew. The Message-ID and the date have to be the same.
   This holds for the page *Deletions* as well.
5. **An email marked as deleted at an IMAP server** and not taken away yet was taken for one that the old account has.
6. **One key in two calendars or address books,** with something else in each: one that was thrown away was found in the other.
7. **One Message-ID on emails of other dates,** or on a draft only: that was taken for ours.
8. **Another file under the name of one that is gone,** where the provider gives files no number (WebDAV and Nextcloud). It has to be in the version
   that was copied. So a file that changed in the old account since the last pass stays too, as one that cannot be told.
9. **An item in two folders, whose first copy went with *Delete it here too*.** After a new start it came back in neither, and no list said so.
10. **An accent that two migrations write in two ways:** the copy that the other one counts on was not known as the same file.

**What two more readings of the whole found (T10, 2027-01-02).** Mended, each with a test.

*What could be lost:*

1. **Two migrations into one new account at once.** A pass goes by a list that it made when it began. What the other one took out meanwhile it called copied, and
   no later pass asked again. They never run beside each other now.
2. **The old account's name leads to the new one.** Then what goes from the one goes from the other. One copy goes, and the order ends.
3. **A file that is another one's on a disk.** Two names of ours that differ in capitals can be one file there (ADR-0030 §4). The one went, and the other, which was
   to stay, went with it.
4. **An appointment with other people in it, where the server does not keep our mark.** It is read right before it goes, at every server.
5. **A draft that was sent from the new account.** It was the letter itself by then. A copy of a draft goes only while it is one.
6. **Emails that somebody had marked as deleted,** at a mail server that can take out one only together with those. No email is removed there at all.
7. **A folder that is another one by now,** under the path or the number of the one that we made. Each is known by what it was when we made it.
8. **One copy over two protocols.** It has two kinds of id, was taken for two copies, and could go though another migration counts on it.
9. **No version, no date.** Nothing was the same as nothing, so an item without them counted as the one that we copied. It stays now.

*What did not come back, or never ended:*

10. **A copy that went while its order was stopped** stayed on the books as copied. Whoever ends an order takes that row off.
11. **What was gone when it was counted,** and was put back before the removal. It stays, for the number that somebody confirmed did not hold it.
12. **What could not be read for a minute** stayed for good. It is asked about in a later run, five times.
13. **A few that somebody threw away long ago** ended an order near its tail. The breaker measures against all that was copied.
14. **Very many rows or folders.** An order over those did not come to its end.
15. **The books of before, put back by a rollback or from a backup,** say that everything is copied. The command that writes down what happened since the copy names each
    migration that started over, and its file pauses it. Starting over once more heals it.
16. **The mapping file of an appliance,** and a kind that is switched off in it, held an order up or stopped the next start of the appliance.

*What a page said:* that everything was gone already, beside five hundred items that could not be read. That a press was refused, when the same answer was given twice.
Nothing of what goes to a bin and what goes for good. It says each of these now, and not to close the old account yet. Anybody in the organisation can stop an order, and
a count that waits stands under *Needs you*. *Reconnect* to another address waits until the order is over. And no name is in a log, or readable for the role that starts the runs.

**Left, and for the owner to know.** In all of these something can still go, stay or not come back:

- **What lands in an empty folder in the moment between the last look and its removal.** At Nextcloud and the other drives it goes to the bin with the
  folder. At an IMAP server it is gone, for removing a mailbox there has no condition.
- **Where the two accounts are one and the kind has no bin,** the first item is gone for good before we know it.
- **Mail from before 0.2.0-alpha.61 has no date on our books** until a pass has listed its folder whole. Until then it stays, as something that cannot be told.
- **A mail server that takes no keyword of ours,** or mail that went to the bin over IMAP, and then a new migration into that account over JMAP: that one
  finds those emails in the bin and calls them there already.
- **Mail in the bin of the old account counts as there,** where its owner chose to have the bin copied.
- **Something that changed in the old account** since we copied it, where it keeps its number: our older copy goes. A pass would have written over it.
- **A server that makes its version from a date and a size** does not show a change within one second to the same size. Files from one that gives no version stay.
- **At a WebDAV server that is no Nextcloud** an empty folder at our path counts as ours. So does a calendar that was made again at its address with the same name.
- **One account that two migrations reach with two different logins** is not known as one.
- **An order whose runs keep failing** holds the others into that account until somebody presses *Stop*.
- **After going back to 0.2.0-alpha.62 or older** a migration that started over waits, paused, for the next update.

## 6. For the legal texts

Changed on the owner's word of 2027-01-02, under version 1.0 (0139, Status): §2 of the terms names *Start over* as a place where something is removed in the new
account, §4.2 of the privacy policy says that we keep which folders, calendars, address books and task lists we made there, and §8 of the Alpha conditions says that
an admin cannot have a migration start over.

For a next version, and for the lawyer: that the names of up to a hundred items that stay, for each kind and reason, are kept with the order until the migration is
started again.

## 7. What a person reads

Every sentence, for the owner to read.

| Where | Nederlands | English |
|---|---|---|
| `title` | Begin opnieuw | Start over |
| `intro` | Ownpace haalt de kopieën weg uit het nieuwe account. Daarna kunt u opnieuw beginnen. | Ownpace takes its copies out of the new account. Then you can begin again. |
| `afterCutover` | U bent overgestapt, dus deze migratie kan niet meer opnieuw beginnen. Wat u in het nieuwe account niet nodig hebt, kunt u daar zelf verwijderen. | You have switched over, so this migration cannot start over any more. What you do not need in the new account you can delete there yourself. |
| `switchUnderWay` | Voor deze migratie wordt een overstap voorbereid, dus opnieuw beginnen kan nu niet. Wilt u toch niet overstappen, neem dan contact met ons op. | A switch is being prepared for this migration, so it cannot start over now. If you do not want to switch over, contact us. |
| `ownerOnly` | Alleen een eigenaar van de organisatie kan dit doen. | Only an owner of the organisation can do this. |
| `ownerConfirms` | Alleen een eigenaar van de organisatie kan dit bevestigen. Stoppen kunt u wel. | Only an owner of the organisation can confirm this. You can stop it. |
| `unreadable` | Het is niet gelukt om te lezen of deze migratie opnieuw kan beginnen. | Ownpace could not read whether this migration can start over. |
| `open` | Begin opnieuw | Start over |
| `cancel` | Annuleren | Cancel |
| `placesOf.email` | mappen | folders |
| `placesOf.calendar` | agenda's | calendars |
| `placesOf.contact` | adresboeken | address books |
| `placesOf.file` | mappen | folders |
| `placesOf.task` | takenlijsten | task lists |
| `choose` | Wat moet er weg uit het nieuwe account? | What should go from the new account? |
| `choose.switchedOff` | Uitgeschakeld in het mappingbestand: {kinds}. Daarvan kan niets weg. Wilt u dat wel, schakel het dan eerst weer in en herstart de appliance. | Switched off in the mapping file: {kinds}. Nothing of that can go. If you want it to, switch it on again first and restart the appliance. |
| `choose.goes` | Dit gaat weg | This goes |
| `choose.goes.copies` | Wat Ownpace heeft gekopieerd, als niemand het in het nieuwe account heeft veranderd. | What Ownpace copied, if nobody changed it in the new account. |
| `choose.goes.mail` | E-mails ook als u ze daar hebt gelezen of beantwoord. | Emails also if you read or answered them there. |
| `choose.goes.mail.moved` | E-mails ook als u ze daar hebt gelezen, beantwoord of verplaatst. | Emails also if you read, answered or moved them there. |
| `choose.goes.places` | De {places} die Ownpace daar heeft gemaakt, als ze leeg zijn. | The {places} that Ownpace made there, if they are empty. |
| `choose.stays` | Dit blijft staan | This stays |
| `choose.stays.oldAccount` | Alles in het oude account. | Everything in the old account. |
| `choose.stays.before` | Wat er in het nieuwe account al stond voordat Ownpace begon. | What was in the new account before Ownpace began. |
| `choose.stays.onlyCopy` | Wat niet meer in het oude account staat, want dit kan de enige kopie zijn. | What the old account no longer has, for this can be the only copy. |
| `choose.stays.mail` | E-mails die u in het nieuwe account naar een andere map hebt verplaatst. | Emails that you moved to another folder in the new account. |
| `choose.shared` | Deelt u daar iets van, dan kunnen de anderen er niet meer bij als het weg is. | If you share any of it there, the others can no longer reach it once it is gone. |
| `choose.bin` | Bij het aantal leest u wat naar de prullenbak gaat, en wat voorgoed weg is. | With the number you read what goes to the bin, and what is gone for good. |
| `choose.paused` | Gaat u verder, dan pauzeert Ownpace deze migratie. Het leest het oude account en telt wat er weg kan. | If you go on, Ownpace pauses this migration. It reads the old account and counts what can go. |
| `choose.nothingYet` | Er gaat nog niets weg. U ziet eerst het aantal, en dan beslist u. | Nothing goes yet. You see the number first, and then you decide. |
| `choose.count` | Tel wat er weg kan | Count what can go |
| `choose.none` | Vink minstens één soort gegevens aan. | Tick at least one kind of data. |
| `counting` | De telling is nog niet klaar. Ownpace leest daarvoor het hele oude account, en dat kan lang duren. Er is nog niets verwijderd. | The count is not in yet. Ownpace reads the whole old account for it, which can take long. Nothing has been removed yet. |
| `canClose` | U kunt deze pagina sluiten. Het gaat vanzelf verder. | You can close this page. It goes on by itself. |
| `stop` | Stoppen | Stop |
| `stopping` | Ownpace is aan het stoppen. | Ownpace is stopping. |
| `close` | Sluiten | Close |
| `unread` | Ownpace kon zojuist niet lezen hoe ver het is. | Ownpace could not read just now how far it is. |
| `counted.many` | Er kunnen {count} items weg uit het nieuwe account. | {count} items can go from the new account. |
| `counted.one` | Er kan 1 item weg uit het nieuwe account. | 1 item can go from the new account. |
| `counted.none` | Er kan niets weg uit het nieuwe account. | Nothing can go from the new account. |
| `counted.none.close` | Kies Sluiten. De migratie blijft dan gepauzeerd. | Press Close. The migration then stays paused. |
| `counted.allGone` | Alles was daar al weg. Ownpace kan het klaarzetten om opnieuw te kopiëren. | Everything was gone there already. Ownpace can get it ready to be copied again. |
| `counted.someGone.many` | {count} items waren daar al weg. Ownpace kan die klaarzetten om opnieuw te kopiëren. | {count} items were gone there already. Ownpace can get them ready to be copied again. |
| `counted.someGone.one` | 1 item was daar al weg. Ownpace kan dat klaarzetten om opnieuw te kopiëren. | 1 item was gone there already. Ownpace can get it ready to be copied again. |
| `goes` | Gaat weg | Goes |
| `went` | Weg | Gone |
| `stays` | Blijft | Stays |
| `alreadyGone` | Was al weg | Was gone already |
| `toTheBin` | naar de prullenbak | to the bin |
| `forGood` | voorgoed weg | gone for good |
| `partForGood` | {count} voorgoed weg, de rest naar de prullenbak | {count} gone for good, the rest to the bin |
| `placesToo` | De {places} die Ownpace daar heeft gemaakt, gaan ook weg als ze dan leeg zijn. | The {places} that Ownpace made there go too, if they are empty by then. |
| `whyItStays` | Wat er blijft, en waarom | What stays, and why |
| `names` | Toon de namen | Show the names |
| `names.more` | en nog {count} | and {count} more |
| `shared.many` | Een deel hiervan is gedeeld. {count} mensen kunnen er niet meer bij als het weg is. | Some of this is shared. {count} people can no longer reach it once it is gone. |
| `shared.one` | Een deel hiervan is gedeeld. 1 persoon kan er niet meer bij als het weg is. | Some of this is shared. 1 person can no longer reach it once it is gone. |
| `shared.link` | Een deel hiervan is gedeeld met een link. Die link werkt niet meer als het weg is. | Some of this is shared by link. That link no longer works once it is gone. |
| `shared.known` | Ownpace weet alleen wat op de Deel-checklist is gedeeld of afgevinkt. Wat u zelf in het nieuwe account hebt gedeeld, is hier niet meegeteld. | Ownpace only knows what was shared or marked done on the Sharing checklist. What you shared in the new account yourself is not counted here. |
| `remove.many` | Verwijder {count} items | Remove {count} items |
| `remove.one` | Verwijder 1 item | Remove 1 item |
| `question.many` | {count} items verwijderen uit het nieuwe account? | Remove {count} items from the new account? |
| `question.one` | 1 item verwijderen uit het nieuwe account? | Remove 1 item from the new account? |
| `question.toTheBin` | Dit gaat naar de prullenbak van het nieuwe account. | It goes to the new account's bin. |
| `question.forGood` | Dit is daarna voorgoed weg uit het nieuwe account. | It is then gone from the new account for good. |
| `question.partForGood.many` | {count} items zijn daarna voorgoed weg uit het nieuwe account. De rest gaat daar naar de prullenbak. | {count} items are then gone from the new account for good. The rest goes to its bin. |
| `question.partForGood.one` | 1 item is daarna voorgoed weg uit het nieuwe account. De rest gaat daar naar de prullenbak. | 1 item is then gone from the new account for good. The rest goes to its bin. |
| `question.again` | Daarna staat het alleen nog in het oude account, dus zeg dat nog niet op. Als u de migratie weer start, kopieert Ownpace het opnieuw. | After that only the old account has it, so do not close that one yet. Once you start the migration again, Ownpace copies it again. |
| `question.checked` | Ownpace kijkt elk item nog een keer na voordat het weggaat. Het kunnen er minder worden. Meer worden het er niet. | Ownpace looks at each item once more before it goes. It can be fewer then, but not more. |
| `question.unsure.many` | Van {count} items weet Ownpace nu niet of ze weg kunnen. Gaat u door, dan haalt Ownpace die later niet meer weg. | Of {count} items Ownpace cannot tell now whether they can go. If you go on, Ownpace cannot remove them later. |
| `question.unsure.one` | Van 1 item weet Ownpace nu niet of het weg kan. Gaat u door, dan haalt Ownpace dat later niet meer weg. | Of 1 item Ownpace cannot tell now whether it can go. If you go on, Ownpace cannot remove it later. |
| `question.others` | Andere migraties naar hetzelfde nieuwe account wachten tot dit klaar is. | Other migrations to the same new account wait until this is done. |
| `again` | Zet klaar om opnieuw te kopiëren | Get it ready to copy again |
| `again.question.many` | {count} items laten staan en opnieuw beginnen? | Leave {count} items where they are, and begin again? |
| `again.question.one` | 1 item laten staan en opnieuw beginnen? | Leave 1 item where it is, and begin again? |
| `again.lead` | Ownpace weet daarna niet meer wat het daar heeft gekopieerd. Later kan het er dus niets meer van weghalen. | Ownpace then no longer knows what it copied there. So later it can remove none of it. |
| `again.gone` | Wat al weg was, wordt opnieuw gekopieerd als u de migratie start. | What was gone already is copied again once you start the migration. |
| `removing` | Het is bevestigd. De kopieën gaan een voor een weg. | It was confirmed. The copies go one by one. |
| `removing.again` | Het is bevestigd. Ownpace zet de migratie klaar om opnieuw te kopiëren. | It was confirmed. Ownpace gets the migration ready to copy again. |
| `removing.places` | De lege {places} die zijn aangevinkt, gaan weg. | The empty {places} that were ticked go. |
| `removing.soFar` | {removed} van {count} weg. | {removed} of {count} gone. |
| `removing.notYet` | Er is nog niets weg. Ownpace leest eerst het oude account nog een keer, en dat kan lang duren. | Nothing is gone yet. Ownpace first reads the old account once more, which can take long. |
| `removed.many` | Er zijn {count} items verwijderd uit het nieuwe account. | {count} items were removed from the new account. |
| `removed.one` | Er is 1 item verwijderd uit het nieuwe account. | 1 item was removed from the new account. |
| `removed.none` | Er is niets verwijderd uit het nieuwe account. | Nothing was removed from the new account. |
| `removed.places` | Ook weg: lege {places} ({count}). | Gone too: empty {places} ({count}). |
| `draft` | De migratie staat weer aan het begin. U kunt opnieuw starten, iets veranderen of de migratie verwijderen. | The migration is back at the beginning. You can start it, change it or delete it. |
| `draft.selfhost` | De migratie staat weer aan het begin. U kunt opnieuw starten. Of verander eerst het mappingbestand, en herstart de appliance. | The migration is back at the beginning. You can start it. Or change its mapping file first, and restart the appliance. |
| `paused` | De migratie is gepauzeerd. | The migration is paused. |
| `paused.again` | De rest staat er nog, en de migratie is gepauzeerd. Als u weer start, kopieert Ownpace opnieuw wat weg is. | The rest is still there, and the migration is paused. Once you start it again, Ownpace copies again what is gone. |
| `why.theirs` | Dit stond er al voordat Ownpace begon, of is later in het nieuwe account veranderd. Verwijder het daar zelf als u het niet nodig hebt. | This was there before Ownpace began, or was changed in the new account later. Delete it there yourself if you do not need it. |
| `why.changed_there` | Dit is in het nieuwe account veranderd nadat het was gekopieerd. Verwijder het daar zelf als u het niet nodig hebt. | This was changed in the new account after it was copied. Delete it there yourself if you do not need it. |
| `why.only_copy` | Het oude account heeft dit niet meer, dus dit kan de enige kopie zijn. Verwijder het alleen als u er echt zonder kunt. | The old account no longer has this, so this can be the only copy. Delete it only if you can really do without it. |
| `why.not_read` | Ownpace kon dit niet nagaan, want een deel van het oude account was nu niet te lezen. | Ownpace could not check this, because a part of the old account could not be read just now. |
| `why.cannot_tell` | Ownpace kan niet nagaan of dit hetzelfde is als in het oude account. Kijk of het oude account het nog heeft voordat u het verwijdert. | Ownpace cannot tell whether this is the same as in the old account. Check that the old account still has it before you delete it. |
| `why.guests` | Hieraan doen ook andere mensen mee. Als zo'n afspraak weggaat, kan de nieuwe aanbieder die mensen mailen dat de afspraak niet doorgaat. Vindt u dat niet erg, verwijder de afspraak dan zelf. | Other people take part in this. If such an appointment goes, the new provider can mail those people that it is cancelled. If you do not mind that, delete the appointment yourself. |
| `why.another_migrations_too` | Dit hoort ook bij een andere migratie van u, dus het blijft staan. Hebt u het voor geen van beide nodig, verwijder het dan zelf in het nieuwe account. | This belongs to another migration of yours too, so it stays. If you need it for neither, delete it yourself in the new account. |
| `why.no_version` | Ownpace weet niet of dit na het kopiëren is veranderd. Bekijk het in het nieuwe account, en verwijder zelf wat u niet nodig hebt. | Ownpace does not know whether this was changed after it was copied. Look at it in the new account, and delete yourself what you do not need. |
| `why.others_go_too` | Bij de nieuwe aanbieder kan Ownpace geen losse e-mail verwijderen, want dan gaan er misschien ook andere weg. Dit blijft dus staan. Verwijder het daar zelf als u het niet nodig hebt. | At the new provider Ownpace cannot remove one email by itself, for others might go with it. So it stays. Delete it there yourself if you do not need it. |
| `why.moved_there` | Dit staat niet meer in de map waar Ownpace het heeft neergezet. Het kan verplaatst zijn, of al weg. Zoek het in het nieuwe account, en verwijder wat u niet nodig hebt. | This is no longer in the folder where Ownpace put it. It can have been moved, or be gone already. Look for it in the new account, and delete what you do not need. |
| `why.no_answer` | Ownpace kon dit niet nagaan, want het nieuwe account gaf er geen antwoord over. | Ownpace could not check this, because the new account gave no answer about it. |
| `unsure.now` | Wilt u het ook weg, kies dan Stoppen en probeer het later nog een keer. Gaat u nu door, dan haalt Ownpace het later niet meer weg. | If you want it gone too, press Stop and try again later. If you go on now, Ownpace cannot remove it later. |
| `unsure.later` | Wilt u het ook weg, kies dan later weer Begin opnieuw. | If you want it gone too, choose Start over again later. |
| `unsure.forGood` | Het blijft dus staan. Verwijder het zelf in het nieuwe account als u het niet nodig hebt. | So it stays. Delete it yourself in the new account if you do not need it. |
| `ended.stopped_by_hand` | Het is gestopt. | It was stopped. |
| `ended.after_cutover` | U bent overgestapt, dus wat in het nieuwe account staat is in gebruik. Verwijder daar zelf wat u niet nodig hebt. | You have switched over, so what is in the new account is in use. Delete there yourself what you do not need. |
| `ended.old_account_has_less` | In het oude account staat veel minder dan Ownpace eruit heeft gekopieerd, dus voor de zekerheid is het gestopt. Kijk of u daar alles nog ziet. Hebt u er zelf opgeruimd, start de migratie dan weer en geef antwoord bij Verwijderd in het oude account. Kies daarna weer Begin opnieuw. | The old account has far less than Ownpace copied from it, so it stopped to be safe. Check whether you can still see everything there. If you tidied it up yourself, start the migration again and answer what is under Deleted in the old account. Then choose Start over again. |
| `ended.one_account` | Wat Ownpace uit het nieuwe account weghaalde, was daarna ook uit het oude account weg. Het lijkt dus om hetzelfde account te gaan, en daarom is het gestopt. Controleer het adres van het oude account. Ligt wat weg is nog in de prullenbak, zet het dan terug. | What Ownpace took out of the new account was then gone from the old account too. So they seem to be the same account, and it stopped. Check the address of the old account. If what went is still in the bin, put it back. |
| `ended.not_written_down` | Van één item kon Ownpace niet vastleggen dat het weg is. Daarom is het gestopt. Kies weer Begin opnieuw om verder te gaan. | Ownpace could not write down that one item is gone. So it stopped. Choose Start over again to go on. |
| `ended.no_answer` | Een van de twee accounts liet Ownpace niet binnen, of gaf geen antwoord. Controleer beide accounts, en kies dan weer Begin opnieuw. | One of the two accounts did not let Ownpace in, or gave no answer. Check both accounts, and then choose Start over again. |
| `ended.count_lost` | Ownpace is de telling kwijt, en weet dus niet wat er is bevestigd. Kies weer Begin opnieuw voor een nieuwe telling. | Ownpace lost the count, and so does not know what was confirmed. Choose Start over again for a new count. |
| `ended.grant_withdrawn` | De persoon van wie het account is, heeft de toestemming ingetrokken. Zonder die toestemming kan hier niets weg. Vraag om het account opnieuw te verbinden. | The person whose account it is took their permission back. Without it nothing can go here. Ask them to connect the account again. |
| `ended.switched_off` | Een van de gekozen soorten gegevens is uitgeschakeld in het mappingbestand. Kies weer Begin opnieuw zonder die soort, of schakel die eerst weer in. | One of the chosen kinds of data is switched off in the mapping file. Choose Start over again without that kind, or switch it on first. |
| `places.question` | Mogen deze lege {places} ook weg? | May these empty {places} go too? |
| `places.lead` | Ze heten zoals iets in het oude account. Ownpace weet niet wie ze heeft gemaakt. Vink alleen aan wat weg mag. | They have a name from the old account. Ownpace does not know who made them. Tick only what may go. |
| `places.all` | Deze allemaal aanvinken ({count}) | Tick all of these ({count}) |
| `places.more` | Er zijn er nog meer, die niet in deze lijst staan: {kinds}. Die blijven staan. U kunt ze zelf verwijderen in het nieuwe account. | There are more, which are not on this list: {kinds}. Those stay. You can delete them in the new account yourself. |
| `places.remove.many` | Verwijder deze {count} | Remove these {count} |
| `places.remove.one` | Verwijder deze ene | Remove this one |
| `places.remove.none` | Verwijder wat u aanvinkt | Remove what you ticked |
| `places.none` | U hebt nog niets aangevinkt. | You have not ticked anything yet. |
| `places.leave` | Laat ze allemaal staan | Leave them all |
| `stands` | Deze migratie begint opnieuw en kopieert nu niets. | This migration is starting over, so it copies nothing now. |
| `stands.confirm` | Deze migratie begint opnieuw. De telling is klaar en moet nog worden bevestigd. | This migration is starting over. The count is in, and has to be confirmed. |
| `stands.link` | Bekijk hoe ver het is | See how far it is |
| refusal `another_starts_over` | Een andere migratie naar hetzelfde nieuwe account begint opnieuw, en Ownpace haalt daar nu kopieën weg. Tot dat klaar is kopieert deze niets. Daarna gaat ze vanzelf verder. | Another migration into the same new account is starting over, and its copies are being removed there. Until that is done this one copies nothing. After that it goes on by itself. |
| refusal `another_starts_over` | Een andere migratie naar hetzelfde nieuwe account begint opnieuw, en Ownpace haalt daar nu kopieën weg. Er is niets gedeeld. Probeer het opnieuw als dat klaar is. | Another migration into the same new account is starting over, and its copies are being removed there. Nothing was shared. Try again once that is done. |
| refusal `after_cutover` | U bent overgestapt, dus wat in het nieuwe account staat, is in gebruik. Deze migratie kan niet meer opnieuw beginnen. Wat u daar niet nodig hebt, kunt u zelf verwijderen. | You have switched over, so what is in the new account is in use. This migration can no longer start over. What you do not need there you can delete yourself. |
| refusal `count_changed` | Er is opnieuw geteld sinds u deze pagina opende, of het is gestopt. Deze bevestiging geldt dus niet. Kijk hoe het er nu voor staat. | It was counted again since you opened this page, or it was stopped. So this confirmation does not count. Look at how it stands now. |
| refusal `finished` | Deze migratie is afgerond, dus ze kan niet opnieuw beginnen. Wat u in het nieuwe account niet nodig hebt, kunt u daar zelf verwijderen. | This migration is finished, so it cannot start over. What you do not need in the new account you can delete there yourself. |
| refusal `kinds_required` | Kies minstens één soort gegevens die deze migratie heeft gekopieerd. | Choose at least one kind of data that this migration copied. |
| refusal `places_changed` | Deze vraag is al beantwoord, of de migratie is weer gestart. Met dit antwoord is dus niets gedaan. Kijk hoe het er nu voor staat. | This question was answered already, or the migration was started again. So nothing was done with this answer. Look at how it stands now. |
| refusal `places_required` | (none: no page sends this) | Say which folders, calendars, address books and lists may go: which, a list of domain and id. An empty list leaves them all. |
| refusal `starting_over` | Deze migratie begint opnieuw, dus dit kan nu niet. Wacht tot dat klaar is, of kies Stoppen onder Begin opnieuw, op de pagina van de migratie. | This migration is starting over, so this cannot be done now. Wait until that is done, or press Stop under Start over, on the page of the migration. |
| refusal `switch_under_way` | Voor deze migratie wordt een overstap voorbereid, dus opnieuw beginnen kan nu niet. Wilt u toch niet overstappen, neem dan contact met ons op. | A switch is being prepared for this migration, so it cannot start over now. If you do not want to switch over, contact us. |
| *Needs you* | begint opnieuw: de telling is klaar en wacht op antwoord | starting over: the count is in, and waits for an answer |
| another migration's line | Wacht op een andere migratie naar hetzelfde nieuwe account, die opnieuw begint. Daarna gaat deze vanzelf verder. | Waiting for another migration into the same new account, which is starting over. After that this one goes on by itself. |
| stage of a migration | Begint opnieuw | Starting over |
| *Team*, what an admin may not | …behalve de organisatie sluiten of heropenen, een migratie opnieuw laten beginnen, … | …except close or reopen the organisation, have a migration start over, … |
| guide *Hoe een migratie kopieert* | het deel *Opnieuw beginnen* in `docs/guides/nl/start.md` | the part *Starting over* in `docs/guides/en/start.md` |
