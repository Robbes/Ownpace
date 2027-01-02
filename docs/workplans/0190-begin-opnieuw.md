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
| T9 guides, changelog, and the tests where it runs | 🟡 **Written 2027-01-02, to run in CI** | Both guides, the runbook and the changelog. The tests at real servers are written and did not run yet |

**What ran.** On all parts together, 2027-01-02:

- Typecheck, with the web app's, and lint of every changed file: clean. Every test identifier is used once.
- The whole unit folders of core, shared, ledger, managed, connectors, engines and orchestration: 14,124 passed, 2 failed (both in the last paragraph of this block).
- Those of the API, the worker, the appliance and the scheduler: 6,327 passed. The web app: 6,790 passed.
- `scripts` and `site`: 10,324 passed, 5 failed. Four were about one helper of the tests that stood in the wrong place. It is mended,
  and its guards pass. The fifth asks for the release tags, which were not all fetched there.
- On a real PostgreSQL: ten suites, 277 passed. Random weeks and then a start over, in the real books, are among them.
- In the browser, by the keyboard at a phone's width in Dutch: the whole story passes. The whole browser project: 299 passed, 1 failed (the last paragraph again).
- Every rule was broken once: 204 by those who built it, 202 of them caught by a test. Without its look a writer hung in the one, and the other costs only time.

**What did not run, and why.**

- The suites at real servers, for they need containers and run in CI only: `files-started-over-at-a-real-nextcloud`, `mail-started-over-at-a-real-stalwart`,
  `folders-that-go-while-they-are-empty` and `folders-and-calendars-that-go-from-a-real-nextcloud`. Until they have, this is not proven at any real server.
- `pnpm test:e2e` and WebKit.
- Nobody tried it at a Cirrux drive, at Microsoft or Google as the new account, or with a mailbox of a real size.

**What is not sure.**

- **What a provider does with a condition.** A DAV server that ignores `If-Match`, and the answer of Nextcloud to one on a folder, are read and not tried.
  So are the names of two JMAP options that keep a server from emptying a folder (`onDestroyRemoveContents`, `onDestroyRemoveChildren`), and the bin of a Cirrux drive for a folder.
- **A migration that is ready for the switch** cannot start over, and in the managed edition its owner cannot undo that readiness alone.
- **Stopped halfway,** a kind can read *Not started* on the page though copies of it remain. The mail *your first copy is in* is not sent a second time.
- **The check before the switch over JMAP** can count copies in the bin where the server took no keyword.
- **On the appliance** a check that reads the new account back and had begun already is not stopped by the press.
- **The run history** shows these runs as ordinary ones with no items, and their lines in English.
- **Mail without a Message-ID stays,** and so does an item in a folder that the old account did not let us read.
- **An account that somebody granted access to** is not asked about folders that we have no name for. They stay.
- **The credit of ADR-0014** is kept for each kind of data and not for each item.
- **One commit subject** (*docs,test(worker,web): …*) has two types and the convention takes one. It was pushed already, and nothing pushed is rewritten.

**For who brings it to main.** This branch was cut before the last parts of alpha.62 came to main as one commit, and it holds those parts as they were.
So about thirty files conflict, most of them over the old copies (0058 T31) and not over this. Main has no migration 0084 yet.

**Red before this work and not touched:** two cases in `packages/core/src/permission-map.unit.test.ts` (the sentence about sharing links), two in
`what-a-failed-run-keeps.integration.test.ts`, one browser case about sharing with a group, and the one in `startup-hint.unit.test.ts` that only CI passes.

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
the other. Where one is lost, nothing is removed.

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

**Left, and for the owner to know.** In all of these something can still go, or not come back:

- **What lands in an empty folder in the moment between the last look and its removal.** At Nextcloud and the other drives it goes to the bin with the
  folder. At an IMAP server it is gone, for removing a mailbox there has no condition.
- **A mail server that takes no keyword of ours,** or mail that went to the bin over IMAP, and then a new migration into that account over JMAP: that one
  finds those emails in the bin and calls them there already.
- **Mail in the bin of the old account counts as there,** where its owner chose to have the bin copied.
- **Something that changed in the old account** since we copied it, where it keeps its number: our older copy goes. A pass would have written over it.
- **A server that makes its version from a date and a size** does not show a change within one second to the same size.

## 6. For the legal texts

Nothing is changed under `site/legal/`. A next version needs a word in these places, for the owner and the lawyer:

- **Terms**, where they say that Ownpace removes something in the new account only from the pages *Deletions* and *Moves* and on a press: also when an owner
  has a migration start over, as far as the old account still has it.
- **Privacy**, where it lists what is kept of a migration: which folders, calendars and lists Ownpace made in the new account, with their names, for as
  long as the migration exists. And that the names of up to a hundred items that stay, for each kind and reason, are kept with the order.

## 7. What a person reads

Every new or changed sentence, for the owner to read.

| Where | Nederlands | English |
|---|---|---|
| `title` | Begin opnieuw | Start over |
| `intro` | Haal weg wat deze migratie naar het nieuwe account kopieerde. Daarna begint ze als concept. | Removes what this migration copied to the new account. Then it is a draft again. |
| `afterCutover` | U bent overgestapt, dus deze migratie kan niet meer opnieuw beginnen. Wat u in het nieuwe account niet nodig hebt, kunt u daar zelf verwijderen. | You have switched over, so this migration cannot start over any more. What you do not need in the new account you can delete there yourself. |
| `ownerOnly` | Alleen een eigenaar van de organisatie kan dit doen. | Only an owner of the organisation can do this. |
| `unreadable` | Het is niet gelukt om te lezen of deze migratie opnieuw kan beginnen. | Whether this migration can start over could not be read. |
| `open` | Begin opnieuw | Start over |
| `cancel` | Annuleren | Cancel |
| `choose` | Wat moet er weg uit het nieuwe account? | What should go from the new account? |
| `choose.goes` | Alleen wat Ownpace heeft gekopieerd gaat weg, en alleen als niemand het daar heeft veranderd. | Only what Ownpace copied goes, and only if nobody changed it there since. |
| `choose.stays` | Wat er al stond, blijft staan. Wat niet meer in het oude account staat, blijft ook. | What was there before stays. What the old account no longer has stays too. |
| `choose.mail` | Onze kopieën van e-mails gaan ook weg als u ze daar hebt gelezen, beantwoord of verplaatst. | Our copies of emails go too when you read, answered or moved them there. |
| `choose.mail.imap` | Bij een IMAP-server blijft een e-mail staan die u daar hebt verplaatst. | On an IMAP server, an email that you moved there stays. |
| `choose.bin` | Heeft uw aanbieder een prullenbak, dan komen ze daarin terecht. | If your provider has a bin, they go there. |
| `choose.shared` | Deelt u een map of agenda, dan raken de anderen die kwijt. U ziet straks om hoeveel mensen het gaat. | If you share a folder or a calendar, the others lose it. You will see how many people that is. |
| `choose.paused` | De migratie wordt nu gepauzeerd. Ownpace leest het oude account en telt wat er weg kan. | The migration is paused now. Ownpace reads the old account and counts what can go. |
| `choose.nothingYet` | Er gaat nog niets weg. U ziet eerst het aantal, en dan beslist u. | Nothing goes yet. You see the number first, and then you decide. |
| `choose.count` | Tel wat er weg kan | Count what can go |
| `choose.none` | Vink minstens één soort gegevens aan. | Tick at least one kind of data. |
| `counting` | Ownpace leest het oude account en telt wat er weg kan. Er is nog niets verwijderd. | Ownpace is reading the old account and counting what can go. Nothing has been removed. |
| `canClose` | U kunt deze pagina sluiten. | You can close this page. |
| `stop` | Stoppen | Stop |
| `stopping` | Ownpace is aan het stoppen. | Ownpace is stopping. |
| `close` | Sluiten | Close |
| `unread` | Het is net niet gelukt om te lezen hoe ver het is. Ownpace gaat er wel mee door. | How far it is could not be read just now. Ownpace goes on with it all the same. |
| `counted.many` | Er kunnen {count} items weg uit het nieuwe account. | {count} items can go from the new account. |
| `counted.one` | Er kan 1 item weg uit het nieuwe account. | 1 item can go from the new account. |
| `counted.none` | Er kan niets weg uit het nieuwe account. | Nothing can go from the new account. |
| `counted.none.close` | Kies Sluiten om dit te beëindigen. De migratie blijft gepauzeerd. | Press Close to end this. The migration stays paused. |
| `counted.onlyGone` | Alles was al weg. Ownpace kan de migratie weer een concept maken, zodat ze alles nog een keer kopieert. | Everything was gone already. Ownpace can make the migration a draft again, so that it copies everything once more. |
| `counted.draft` | Maak er weer een concept van | Make it a draft again |
| `goes` | Gaat weg | Goes |
| `went` | Weg | Gone |
| `stays` | Blijft | Stays |
| `alreadyGone` | Was al weg | Was gone already |
| `whyItStays` | Wat er blijft, en waarom | What stays, and why |
| `names` | Toon de namen | Show the names |
| `names.more` | en nog {count} | and {count} more |
| `shared.many` | Een deel hiervan is gedeeld. {count} mensen kunnen er niet meer bij als het weg is. | Some of this is shared. {count} people can no longer reach it once it is gone. |
| `shared.one` | Een deel hiervan is gedeeld. 1 persoon kan er niet meer bij als het weg is. | Some of this is shared. 1 person can no longer reach it once it is gone. |
| `shared.link` | Een deel hiervan is gedeeld met een link. Die link werkt niet meer als het weg is. | Some of this is shared by link. That link leads nowhere once it is gone. |
| `remove.many` | Verwijder {count} items | Remove {count} items |
| `remove.one` | Verwijder 1 item | Remove 1 item |
| `question.many` | {count} items verwijderen uit het nieuwe account? | Remove {count} items from the new account? |
| `question.one` | 1 item verwijderen uit het nieuwe account? | Remove 1 item from the new account? |
| `question.again` | In het oude account staan ze nog. Ownpace kan ze daarna dus opnieuw kopiëren. | The old account still has them, so Ownpace can copy them again afterwards. |
| `question.checked` | Ownpace controleert elk item nog een keer voordat het weggaat. Het kunnen er dus minder worden, en nooit meer. | Ownpace checks each item once more before it goes. So it can be fewer, and never more. |
| `removing` | Ownpace verwijdert de kopieën. | Ownpace is removing the copies. |
| `removing.places` | Ownpace verwijdert de lege mappen, agenda's en lijsten die u hebt aangevinkt. | Ownpace is removing the empty folders, calendars and lists that you ticked. |
| `removing.soFar` | {removed} van {count} weg. | {removed} of {count} gone. |
| `removing.notYet` | Het begint zo. | It starts in a moment. |
| `removed.many` | Er zijn {count} items verwijderd uit het nieuwe account. | {count} items were removed from the new account. |
| `removed.one` | Er is 1 item verwijderd uit het nieuwe account. | 1 item was removed from the new account. |
| `removed.none` | Er is niets verwijderd uit het nieuwe account. | Nothing was removed from the new account. |
| `removed.places.many` | Ook {count} lege mappen, agenda's of lijsten zijn weg. | {count} empty folders, calendars or lists went too. |
| `removed.places.one` | Ook 1 lege map, agenda of lijst is weg. | 1 empty folder, calendar or list went too. |
| `draft` | Deze migratie is weer een concept. U kunt haar starten, veranderen of verwijderen. | This migration is a draft again. You can start it, change it or delete it. |
| `draft.selfhost` | Deze migratie is weer een concept. U kunt haar starten, of haar bestand veranderen. | This migration is a draft again. You can start it, or change its mapping file. |
| `paused` | Deze migratie is gepauzeerd. | This migration is paused. |
| `why.theirs` | Deze stonden er al voordat Ownpace begon, of zijn later in het nieuwe account veranderd. Verwijder ze daar zelf als u ze niet nodig hebt. | These were there before Ownpace began, or were changed in the new account later. Delete them there yourself if you do not need them. |
| `why.changed_there` | Deze zijn in het nieuwe account veranderd nadat ze waren gekopieerd. Verwijder ze daar zelf als u ze niet nodig hebt. | These were changed in the new account after they were copied. Delete them there yourself if you do not need them. |
| `why.only_copy` | Het oude account heeft deze niet meer, dus dit kan de enige kopie zijn. Kijk of u zonder kunt voordat u haar verwijdert. | The old account no longer has these, so this copy may be the only one. Make sure you can do without it before you delete it. |
| `why.not_read` | Waar deze in staan, was in het oude account niet helemaal te lezen. Sluit dit en probeer het later, anders blijven ze voorgoed staan. | What these lie in could not be read completely in the old account. Close this and try again later, or they stay there for good. |
| `why.not_read.forGood` | Waar deze in staan, was in het oude account niet helemaal te lezen. Ze blijven dus staan. Verwijder ze daar zelf als u ze niet nodig hebt. | What these lie in could not be read completely in the old account. So they stay. Delete them there yourself if you do not need them. |
| `why.cannot_tell` | Ownpace kan niet nagaan of dit dezelfde items zijn als in het oude account. Kijk of ze daar nog staan voordat u zelf iets verwijdert. | Ownpace cannot tell whether these are the same items as in the old account. Look whether they are still there before you delete anything yourself. |
| `why.guests` | Dit zijn afspraken met genodigden. Gaat er een weg, dan krijgen die een afzegging. Verwijder ze zelf als dat mag. | These are appointments with guests. If one is deleted, the provider mails them that it is off. Delete them yourself if that may happen. |
| `why.another_migrations_too` | Ook een andere migratie van u rekent op deze. Wilt u ze kwijt, sluit dit dan en laat eerst die migratie opnieuw beginnen. | Another migration of yours counts on these too. To be rid of them, close this and have that migration start over first. |
| `why.another_migrations_too.forGood` | Ook een andere migratie van u rekent op deze. Ze blijven dus staan. Verwijder ze daar zelf als geen van beide ze nodig heeft. | Another migration of yours counts on these too. So they stay. Delete them there yourself if neither needs them. |
| `why.no_version` | Ownpace weet niet of deze na het kopiëren zijn veranderd. Bekijk ze, en verwijder zelf wat u niet nodig hebt. | Ownpace does not know whether these were changed after they were copied. Look at them, and delete yourself what you do not need. |
| `why.moved_there` | Deze staan niet meer waar Ownpace ze heeft neergezet, en uw aanbieder zegt niet waarheen ze zijn gegaan. Zoek en verwijder ze daar zelf. | These are no longer where Ownpace put them, and your provider does not say where they went. Find and delete them there yourself. |
| `why.no_answer` | Het nieuwe account gaf over deze geen antwoord. Sluit dit en probeer het later, anders blijven ze voorgoed staan. | The new account gave no answer about these. Close this and try again later, or they stay there for good. |
| `why.no_answer.forGood` | Het nieuwe account gaf over deze geen antwoord. Ze blijven dus staan. Verwijder ze daar zelf als u ze niet nodig hebt. | The new account gave no answer about these. So they stay. Delete them there yourself if you do not need them. |
| `ended.stopped_by_hand` | Het is gestopt voor het einde. Wat toen al weg was, blijft weg. Start u de migratie, dan kopieert Ownpace dat opnieuw. | It was stopped before its end. What went by then stays gone. If you start the migration, Ownpace copies that again. |
| `ended.after_cutover` | U bent overgestapt, dus wat in het nieuwe account staat is in gebruik. Verwijder daar zelf wat u niet nodig hebt. | You have switched over, so what is in the new account is in use. Delete there yourself what you do not need. |
| `ended.old_account_has_less` | In het oude account staat veel minder dan Ownpace eruit heeft gekopieerd. Kijk of u daar alles nog ziet, en begin dan nog een keer opnieuw. | The old account has far less than Ownpace copied from it. Check that you can still see everything there, and then start over again. |
| `ended.not_written_down` | Ownpace heeft iets verwijderd en kreeg dat niet opgeschreven. Daarom is het gestopt. Begin nog een keer opnieuw om verder te gaan. | Ownpace removed something and could not write that down. So it stopped. Start over again to go on. |
| `ended.no_answer` | Een van de twee accounts liet Ownpace niet binnen, of gaf geen antwoord. Controleer beide accounts, en begin dan nog een keer opnieuw. | One of the two accounts did not let Ownpace in, or gave no answer. Check both accounts, and then start over again. |
| `ended.count_lost` | Ownpace is de telling kwijt, en weet dus niet wat u hebt bevestigd. Begin nog een keer opnieuw voor een nieuwe telling. | Ownpace lost the count, and so does not know what you confirmed. Start over again for a new count. |
| `ended.grant_withdrawn` | De persoon van wie dit account is, heeft de toestemming ingetrokken. Vraag om het account opnieuw te verbinden. | The person whose account this is took their permission back. Ask them to connect the account again. |
| `places.question` | Mogen deze ook weg? | May these go too? |
| `places.lead` | Ze zijn leeg en heten zoals iets in het oude account. Ownpace weet niet wie ze heeft gemaakt. Vink alleen aan wat weg mag. | They are empty and have a name from the old account. Ownpace does not know who made them. Tick only what may go. |
| `places.remove.many` | Verwijder deze {count} | Remove these {count} |
| `places.remove.one` | Verwijder deze ene | Remove this one |
| `places.remove.none` | Verwijder wat u aanvinkt | Remove what you ticked |
| `places.none` | U hebt nog niets aangevinkt. | You have not ticked anything yet. |
| `places.leave` | Laat ze allemaal staan | Leave them all |
| `stands` | Deze migratie begint opnieuw en kopieert nu niets. | This migration is starting over, so it copies nothing now. |
| `stands.confirm` | Deze migratie begint opnieuw. De telling is klaar en wacht op uw antwoord. | This migration is starting over. The count is in, and waits for your answer. |
| `stands.link` | Bekijk hoe ver het is | See how far it is |
| refusal `after_cutover` | U bent overgestapt, dus wat in het nieuwe account staat, is in gebruik. Er is niets verwijderd. Wat u daar niet nodig hebt, kunt u zelf verwijderen. | You have switched over, so what is in the new account is in use. Nothing was removed. What you do not need there you can delete yourself. |
| refusal `count_changed` | De telling is veranderd sinds u deze pagina opende, dus er is niets verwijderd. Bekijk haar opnieuw en bevestig nog een keer. | The count changed since you opened this page, so nothing was removed. Look at it again, and confirm once more. |
| refusal `finished` | Deze migratie is afgerond en kan niet opnieuw beginnen. Er is niets verwijderd. | This migration is finished, so it cannot start over. Nothing was removed. |
| refusal `kinds_required` | Kies minstens één soort gegevens die deze migratie heeft gekopieerd. Er is niets verwijderd. | Choose at least one kind of data that this migration copied. Nothing was removed. |
| refusal `places_changed` | Deze vraag staat niet meer open, dus er is niets verwijderd. Laad de pagina opnieuw om te zien wat er nu wordt gevraagd. | This question is no longer open, so nothing was removed. Load the page again to see what is asked now. |
| refusal `places_required` | (none: no page sends this) | Say which folders, calendars, address books and lists may go: which, a list of domain and id. An empty list leaves them all. |
| refusal `starting_over` | Deze migratie begint opnieuw en kopieert nu niets. Druk daar eerst op Stoppen, of wacht tot de migratie weer een concept is. | This migration is starting over, so it copies nothing now. Press Stop there first, or wait until it is a draft again. |
| refusal `switch_under_way` | Voor deze migratie wordt een overstap voorbereid, dus opnieuw beginnen kan nu niet. Er is niets verwijderd. | A switch is being prepared for this migration, so it cannot start over now. Nothing was removed. |
| stage of a migration | Begint opnieuw | Starting over |
| Team, what an admin may not | …behalve de organisatie sluiten of heropenen, een migratie opnieuw laten beginnen, … | …except close or reopen the organisation, have a migration start over, … |
| run history, English only as all of its lines | | starting over: it is counted, and waits for its owner to confirm it. Nothing was copied, and nothing was removed |
| run history, English only | | starting over: there was nothing left to do for it. Nothing was copied, and nothing was removed |
| guide *Hoe een migratie kopieert* | het deel *Opnieuw beginnen* in `docs/guides/nl/start.md` | the part *Starting over* in `docs/guides/en/start.md` |
