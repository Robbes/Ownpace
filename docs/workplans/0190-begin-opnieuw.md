# Workplan 0190 — *Begin opnieuw*: take out of the new account what Ownpace put there

> **In one line:** One button that removes from the new account what this migration copied there, and nothing else, and makes the migration a draft again: counted first, confirmed with the number, removed one by one by the passes, in both editions.

## Status — 2027-01-02 (update this block at the end of every session)

| Task | Status | Evidence |
|---|---|---|
| T0 the plan and the decision | ✅ **Done 2027-01-02** | §1 is the plan as the owner approved it. [ADR-0024](../adr/0024-explicit-owner-deletion-apply.md) is amended, for this is the second way in which the product removes anything |
| T1 the contract | ✅ **Done 2027-01-02** | `packages/shared/src/start-over.ts`: the order, its steps, why a copy stays, what the doors answer. `packages/shared/src/ports.ts`: `onlyLook`, `TargetPlaces`, and what the ledger is asked |
| T2 what we make is written down | ⬜ | Each writer says which folder, calendar, address book or list it makes. Ledger migration 0084 |
| T3 the reading and the removal | ⬜ | `carryOutStartOver` in core, with one switch for counting and removing |
| T4 the writers look before they remove | ⬜ | `onlyLook` in every `removeItem`, and `removePlace` |
| T5 the passes of both editions | ⬜ | The same queue and lock as a pass. Nothing else copies while an order stands |
| T6 the doors | ⬜ | `GET`, `POST`, confirm, places and stop, in the API and on the appliance |
| T7 the page | ⬜ | On the migration's page, in both languages |
| T8 somebody who built none of it tries to lose a last copy | ⬜ | |
| T9 guides, changelog, and the tests where it runs | ⬜ | |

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

## 6. For the legal texts

Nothing is changed under `site/legal/`. What a new version would have to say is written here when it is built.

## 7. What a person reads

Every new or changed sentence, for the owner to read.

| Where | Nederlands | English |
|---|---|---|
