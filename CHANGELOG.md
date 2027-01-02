# Changelog

All notable changes are documented here (Keep a Changelog format; SemVer once released).

## [Unreleased]

- **Old copies go four at a time** (0058 T32). *Remove all old copies* took them one by one, and looks at both copies before it removes one. For a
  long list that took hours. Two that have to do with each other never go side by side.
- **The next round of *Remove all old copies* follows at once** (0058 T32). A round gives it a quarter of an hour, and the next one came an hour
  later, or a day. So a long list was mostly waiting. Now one follows the other until each old copy was asked about.
- **An old copy never takes another file's copy with it** (0058 T32). Some new accounts stand on a disk that counts *Photos* and *photos* as one.
  You gave *Photos* another name and made a new folder *photos*: then the old copy can be what the new file has there. Now it stays. We
  know of no account where this happened.
- ***Start over*: take out of the new account what Ownpace put there, and nothing else** (0190). Did you only want to try, or did you choose the wrong
  folder? Until now you had to empty the new account by hand. Now there is a button low on the migration's page. It counts first what can go and what
  stays, with the reason, and says what goes to the bin and what for good. You confirm the number, and then the copies go one by one. At the end
  the migration is back at the beginning. What was there before stays, and what you changed there. So does what the old account no longer has, for ours
  can be the only copy. Folders, calendars, address books and task lists that Ownpace made go too, where they are empty. An owner orders it and confirms it, and
  everybody in the organisation can stop it. It is not possible after the switch.
- **While a migration takes its copies out, no other one copies into the same new account** (0190). The other one waits, and its page says so.
- **After starting over, mail is copied again though its old copies lie in the bin** (0190). Over JMAP we look for each email in the whole account. We do
  not count what lies in the bin after a new start, for your provider empties that by itself. Each email that goes to the bin this way gets the
  keyword `ownpace-started-over`, so that another migration into that account does not count it either. A mail program may show that as a label.
- **A removal looks whether the email is the one it means** (0190). We removed our copy by the number that the new account gave it. Once an account is set up
  anew, that number can be another email's. Now the Message-ID and the date have to be the same too, or nothing is removed.
- **An appointment stays if your provider can mail the people in it** (0190). We read each appointment right before we remove it, also for the buttons on
  *Deletions* and *Moves*.
- **A draft that you sent from the new account is yours** (0190). Our copy of it was the letter itself by then, and a removal took it.
- **At a mail server that cannot remove one email by itself, we remove none** (0190). Others that you had marked as deleted there went with it.
- **What is copied again after starting over does not count for your plan** (0190). It was counted once.
- **API** (0190): `GET` and `POST /api/migrations/{id}/start-over`, and `/confirm`, `/places` and `/stop` under it. While a migration is starting over, every
  other request that would change it or have it run is refused with `starting_over`, and one for another migration into the same new account with
  `another_starts_over` while copies go. `GET /api/attention` has `startOverWaits`.
- **Your own server** (0190): the same five doors under `/mappings/{id}/start-over`, and the same page. Once a migration is back at the beginning its mapping file may
  say anything, another new account too.
- **Who puts the copy of before an update back** (0190) is told which migrations started over since. `copy-before-update.sh since` names them, and its file pauses
  them. The runbook and the quickstart say what to do with each.
- **The terms, the privacy policy and the Alpha conditions name *Start over*** (0139, 0190), each in one sentence, under version 1.0.
- **Before the switch, *Sharing* has no button that shares** (0052 T10). You could confirm each address and press twice, and only then
  read that it was too early. Now one line near the top says when Ownpace can share for you. Until then you can mark rows done or skip
  them. Where your calendars have switched and your files have not, only the files are without that button. In the API the list has
  `beforeCutover`, with the kinds of share that wait.
- **Three lines on *Sharing* say what they are about** (0052 T10). A refresh that got no answer said *The request did not complete.* on
  top of the page until the next one, and that looked like the answer to a button that you pressed later. Now it says that it was the
  reading of the old account. A folder with nothing but links in it says that Ownpace cannot share them for you. And where one of the
  items that you share is a folder, the page says that it is that one, and no longer *the whole folder*.
- **A reading of the old account on *Sharing* ends well when your phone cuts the connection** (0052 T10). It does so when you look at
  another app for a moment. We read on, and the page said that there was no answer. Now it looks by itself until the reading has ended.
- **The guide for a Microsoft app of your own names every permission that a consent asks for** (0140). `docs/microsoft-setup.md` said *exactly* and *nothing else*, and left out the four that say who signed in: `openid`, `email`, `profile` and `User.Read`. They are asked for since alpha.20. A test compares the two lists now.

## [0.2.0-alpha.62] - 2027-01-02

This release is about double copies, and about what could not be copied.

Give a large folder in Dropbox, OneDrive, Google Drive or Box another name, and your new account
has two copies of each file in it. *Remove all old copies* on *Moved in the old account* takes the
old ones with one press, and only where we are sure that the two are the same file (0058 T31). A
photo that you keep in two folders stays in both. It is for doubles of our own making as well:
until 0.2.0-alpha.58 a file from Dropbox could go into a folder with other capitals than the
folder's own name. And an old copy goes only while the new one is as we wrote it. If you worked on
that one, the old copy stays, also when you remove just one.

You can tell us to migrate without an item that could not be copied. We kept that by the name. So a
new *big.zip* in the same folder stayed behind as well, and nobody told you. Now your answer is
about the file that you saw, and the new one is copied like any other (0058 T28). The same goes for
a file whose copy you threw away in the new account yourself: another one of that name is copied
(0058 T30). We tell the two apart by the number that Dropbox, OneDrive, Google Drive and Box give
each file. A Nextcloud gives us none, so there nothing changes.

After you have switched over, a new file in your old account is still copied, and a changed one is
not. Where another file had had its name and had moved, we took a new one for a changed one. So it
stayed behind, and no list said so. Now it stands on *Could not be copied*, with the file whose
copy has its name, and with what you can do (0058 T29).

That list asks less of you now. Five failures are five in a row, so what fails once in a while does
not wait for your answer any more (0125 T9). And *Migrate without all of these* arrives, however
long the list is (0164 T6).

The last screen before you start says a size only where it knows one, and no longer *0 B to copy*
(0171 T14). For mail at Microsoft we now ask for it.

The page *Sharing* keeps what the last reading said, with the day of it (0052 T8). What you have to
note yourself before you switch over stays there until you need it. And if you share nothing, the
steps before the switch do not go on asking for a list.

This release adds no migration of the ledger and no managed one, and no job schema version (49),
pg-boss version or identity provider version moved. A deploy of it over alpha.61, alpha.60,
alpha.59 or alpha.58 is reversible. **A deploy over any release before alpha.58 is one-way**, by
the migrations of the releases between: the way back is the copy the deploy takes before it.

### Added
- **The page *Sharing* keeps what the last reading said** (0052 T8). What you have to note yourself before you switch over stood there
  until you left the page. Now it is there on every visit, with the day of the last reading.
- **All old copies of moved files go with one press** (0058 T31). Give a large folder another name in Dropbox, OneDrive, Google
  Drive or Box, and each file in it gets a new copy in the new account, beside the old one. You could remove the old ones one by
  one, and not at all when there were very many. *Remove all old copies* on *Moved in the old account* takes them with one press.
  It is only for files of which it is sure: Ownpace made both copies, the old account has one number for the file, and what is in
  both is the same. So a photo that you keep in two folders stays in both. What somebody changed in the new account stays as well,
  and you read why. The next syncs do the work. You can close the page, and you can stop it. Folders that are left empty stay.
- **API** (0058 T31): `GET` and `POST /api/migrations/{mappingId}/moves/old-copies`, and `POST …/old-copies/stop`. A row of the list of
  moves has `sameFile` where both its copies are of one file beyond doubt.

### Changed
- **API: the description says what ten doors take** (0178 T7). Of a new migration it had the data types and the schedule in a place
  where the service passes over them, so a program that went by it had the mail copied and nothing else. They stand under
  `syncConfig`, and `sourceType` and `targetType` are needed. An update, an account and the test of one, a count, an invitation,
  the digest and the answer to a question say what they take as well.
- **Five failures are five in a row now** (0125 T9). We counted them over all the time of your migration. So an appointment or a file that
  had failed now and then, and was copied each time after that, came on *Could not be copied* at the fifth hiccup, and waited for you.
- **The terms name the page *Moves* as well** (0139, 0058 T31). Section 2 says that nothing is removed in your new account unless
  you approve it on the migration's *Deletions* page. The *Moves* page has such a press too, for the old copies of files that
  moved. Now it says *on the migration's Deletions or Moves page*. The version stays 1.0.

### Fixed
- **Your own server no longer calls a wrong request its own fault** (0178 T7). An address that cannot be read, half an emoji in a
  text, or an id that is none got *this is a fault in the appliance*, and a line in its log. Now each is refused with what is wrong,
  in the same words as at ownpace.eu. No page sends such a thing, so nobody met it on a screen.
- **API** (0178 T7): `PUT /api/decisions/presets/{category}` refuses a kind of question that there is not (`unknown_category`). It
  kept a standing answer under any word, and that answered nothing.
- **A new file under the name of one that you migrate without is copied** (0058 T28). Say *big.zip* could not be copied, and you
  pressed *Migrate without this item*. Later there is a new *big.zip* in the same folder. That one stayed behind as well, and nobody
  told you. Now it is copied as any new file. The one that you chose to do without still stays behind. We tell the two apart by the
  number that Dropbox, OneDrive, Google Drive and Box give each file. A Nextcloud gives us none, so there nothing changes.
- **API: a wrong setting of an account is refused with what is wrong** (0178 T7). Saving an account or testing one with an export
  format that there is not, or with a kind that there is not, could be answered as a fault on our side.
- **The steps before the switch ask for your list of shares only while nobody has read it** (0052 T8). If you share nothing, they went
  on saying *No list yet*, however often you read it.
- **A Google migration without mail is told of no blind spot in Gmail** (0055 T6). *Finish* named *Gmail delegation and send-as* for a
  migration of files or calendars alone. Its list of shares has not named it since 0.2.0-alpha.61.
- ***Migrate without all of these* arrives, however long the list** (0164 T6). On *Could not be copied* we sent a request for each row,
  all at the same moment. On a list of more than a thousand, some of them were refused. Now it is one answer for 500 rows at a time,
  and the page says so once if it stops on its way.
- **After the switch a new file in the place of one that had moved is not passed over** (0058 T29). Say you gave *cv.pdf* another
  name, switched over, and made a new *cv.pdf* in your old account. We took that one for a change of the first, and after the switch
  a change is not copied. So it stayed behind, and no list said so. Now it is on *Could not be copied*, with the file whose copy has
  its name in the new account. Give either of the two another name and press *Try again*, and it comes over.
- **The confirmed list no longer names a try that is over** (0058 T21). Say a file could not be copied, you gave it another name, and then
  it came over. The list went on calling the old name *Never placed*.
- **A new file under the name of one whose copy you threw away is copied** (0058 T30). Say you threw the copy of *report.pdf* away in
  the new account yourself, and later made another *report.pdf* in the old one. We took it for the same file and left it out, and only
  the check before the switch said *Missing*. Now it comes over. And where you had worked on that copy, yours stays and the new file is
  told as *Name taken*. It was called *Yours already*. At Dropbox, OneDrive, Google Drive and Box, for those give each file a number.
- **After you undo a switch, a file that is back under its old name keeps its copy** (0058 T30). Another file that got its name in
  between could be written over it.
- **An old copy goes only while the new one is as we wrote it** (0058 T31). You moved a file, and worked on its new copy in the new
  account, or put another file in its place. *Remove the old copy* then removed the last one that held what came over. In a
  Nextcloud it went to the bin, and the file in your old account was never touched. Now the old copy stays, and you read why.
- **A moved file says where its two copies are** (0058 T31). Until 0.2.0-alpha.58 a file from Dropbox could go into a folder with
  other capitals than the folder's own name. At a Nextcloud it is there twice by now, and the page named one place two times and
  said that somebody had moved the file. Now you see both places, and read that nobody needs to have moved it.
- ***Sharing* says what a press shares** (0052 T9). For some items in a folder that is not shared itself it said *Share this folder in the
  new account*. It always shared those items, and never the folder. Now it says *Share these items in the new account*.
- **The size of your Microsoft mail is on the last screen before a start** (0171 T14). In a list of emails Microsoft gives no size, so
  that screen had a dash there. Now we ask how large each folder is, and add that up. Where you copy the last 90 days alone there is
  still no size, for that is less than a folder holds. And where Microsoft does not say it, you read that.
- **That screen no longer says that there is 0 B to copy** (0171 T14). It did so of a full mailbox, under a table with two columns of
  dashes. Now a column is there only where something is in it. Where your old account gives the size of a part, you read *At least
  2.0 GB to copy*, and below it what has no size.

## [0.2.0-alpha.61] - 2027-01-02

This release is about what stayed behind without a word, and what we told you wrongly.

Some scanners and printers give the same number to every email they send. We knew an email by that
number alone. So of three scans in your inbox only the first came over, and nobody told you. Now
each of them does, and from there on it is an email like any other (0092 T17). After the update
your mail is read from its beginning once, and the scans that stayed behind come over, unless you
have switched over already.

With the same photo in two folders of your Dropbox, we could tell you that the one had moved to the
place of the other. And a file that had moved and changed stood on *Deleted in the old account*
while it was there. Dropbox, OneDrive and Google Drive give each file a number that it keeps, and
now we go by that (0058 T25). What was told wrongly before is put right by the next round, and what
you answered stays.

A new file under the name of one that you had removed comes over again (0058 T26). Say you threw
*report.pdf* away and pressed *Delete it here too*, and made a new *report.pdf* a month later. That
one stayed behind, and nobody told you. The file that you had removed still stays away when it
comes back. We tell the two apart by the same number, so with a Nextcloud as the old account
nothing changes here.

A list can be long, and then each line wants an answer. *Moved in the old account* now has one
press that leaves every file where it is, and *Keep all copies* on the other list works with
thousands of lines (0164 T6).

Ownpace can now read who you share with at Dropbox, if you allow it: there is a box for it on
*Accounts*, and it is off until you tick it (0055 T6). The page *Sharing* says in short what was
not read and why, and not the same thing three times. And a press on it shares that very file or
folder, or nothing. It went by the name alone, so somebody could get to see another file that had
that name by then (0052 T7). A Google Drive list from an earlier version has to be read again
before you share from it.

This release adds no migration of the ledger and no managed one, and no job schema version (49),
pg-boss version or identity provider version moved. A deploy of it over alpha.60, alpha.59 or
alpha.58 is reversible. **A deploy over any release before alpha.58 is one-way**, by the migrations
of the releases between: the way back is the copy the deploy takes before it.

### Added
- **Sharing reads who you share with in Dropbox** (0055 T6, 0140 question 5). You see the people and groups in each folder you
  share, who has a single file, and the links that still open for somebody. Dropbox has a permission of its own for this, so there
  is a box to tick beside *Connect with Dropbox*, and it is off. A Dropbox that you connected earlier has to be connected once more,
  and *Sharing* takes you there. It only reads, and the address of a link is never kept.
- **A whole list of moved or deleted items can be left as it is with one press** (0164 T6). Give one folder in your old account
  another name, and every file in it is on *Moved in the old account*. There you had to answer them one at a time. Now *Leave them
  all where they are* stands above the list. It removes nothing: of each file the old copy and the new one both stay. *Keep all
  copies* on *Deleted in the old account* was there already, but on a list of thousands most of it was refused, because we
  asked too much at once. Now it gets to the end. And where something stops it, you read that once, with the reason, and what
  is left keeps its buttons.

### Changed
- **A new file under the name of one that you had removed is copied again** (0058 T26, ADR-0024). Say you throw *report.pdf* away in
  your old account, and press *Delete it here too*. Later you make a new *report.pdf* in the same folder. That one never came over, and
  nobody told you. Now it is copied as any new file, and what stayed behind this way comes over by itself. The file that you had removed
  still stays away when it comes back under its own name. We tell the two apart by the number that Dropbox, OneDrive, Google Drive and Box
  give each file. A Nextcloud gives us none, so there nothing changes.
- **The page *Sharing* says what is true, and says it once** (0052 T7). It speaks only of what the migration copies, in one short
  line for each thing that was not read. Once you have switched over, it no longer tells you to note something before you do. And an
  empty list says whether nothing is shared, or nothing was read.
- **Who lost access goes off the list** (0052 T7) when you read the old account again before the switch. Everybody who ever had
  something stayed on it. After the switch a reading takes nobody off, so you can empty the old account.
- **For operators: the service's Dropbox app needs `sharing.read`** (0055 T6) on its *Permissions* tab, before anybody ticks the box.
  Without it Dropbox refuses the whole sign-in of whoever does (`docs/managed-bring-up.md`).
- **API** (0055 T6, 0052 T7): `POST /api/migrations/dropbox/authorize` takes `readSharing`, and a sharing rescan answers with `notRead`
  and `kindsRead` as well. `blindSpots` and `blindSpotsNl` stay as they were.

### Fixed
- **The type of an item stands on one line** in the list of what the new account can confirm (0117 T2). In a narrow
  window *Calendar* and *Contacts* were broken in two, for the long folder names beside them took the room.
- **Every scan arrives, also when the scanner gives them all the same number** (0092 T17). Each email has a number of its own, its
  Message-ID, and that is how we know which one we copied. But some scanners and printers give the same one to every email they
  send. Then only the first scan of a folder was copied, and nobody was told. Now we go by the date in the email as well, as
  Exchange does when it looks for doubles. So each scan is copied, filed, marked, and asked about when you throw it away. After
  the update your mail is read from its beginning once, and the scans that stayed behind come over, unless you have switched over
  already. Scans that say no date, or all the same one, stay as they were. And where the new account itself keeps one email for
  each number, the others are on *Could not be copied*, with that reason.
- **What you threw away is asked about, also when we were stopped just then** (0092 T44). Over IMAP we read your bin to know what you
  threw away. Were we stopped right after that, for an update for instance, nobody asked you about those emails any more, and
  their copies stayed. Now the next pass reads them again.
- **What you threw away right before you pressed *Try again* is asked about** (0092 T45). Outlook, Google and a Nextcloud tell us once
  what left a folder. *Try again* has every folder read from its beginning, and it forgot how far we had come. So nobody asked you
  about what you had thrown away since the last round, and its copy stayed. Now the next round asks that as well. The same goes for
  a first copy that was cut off, because the computer was switched off for instance.
- **A file that you moved or renamed is told with its own new place** (0058 T25). Dropbox, OneDrive and Google Drive give each file a
  number that it keeps. Until now we knew a moved file by what is in it, and only when its new copy came in the same round. So with the
  same photo in two folders we could tell you that the one had moved to the place of the other. And a file that moved and changed
  stood on *Deleted in the old account* while it was there. Now we go by that number. What was told wrongly before is put right by the
  next round, and what you answered stays. What you throw away in Dropbox you read one round later than before, for a file can also
  have moved while a round ran.
- **An old account without an address is read too** (0055 T6). A Dropbox has none, and the files of a Nextcloud or a Google Drive
  can be without one. *Sharing* and its report told you to contact us. Now both are made, on your own server as well.
- **The report no longer warns about what a migration does not copy** (0052 T7). A migration of files alone had your mailbox and your
  calendars among what stops working when you switch over. They stand at the end now, as not part of this migration.
- **Whoever has a folder is no longer called *missing* on a file in it** (0052 T7). Where that file is shared by itself too, *Sharing*
  says who is *only on the folder*.
- **A finished migration says so in Dutch on a Dutch page** (0052 T7). That sentence was in English on *Sharing* and on every other
  list.
- **A press on *Sharing* shares that very file or folder, or nothing** (0052 T7, 0055 T6). It went by the name alone. Where another file
  had that name by then, or the new account had something of its own there, somebody could get to see that instead. Now our books say
  which copy it is. A folder is shared where all that we put in it came from that folder, and the button says that everything in it is
  shared. What a migration began at is never shared by a press: that would be your whole new account. Whatever you have to share
  yourself says why.
- **A Google Drive row says in which folder the file is** (0052 T7). A row from an earlier version has the name alone. Press *Refresh
  from the old account* before you share it.
- **At a Nextcloud, a file that you saved and later moved is no longer told as thrown away** (0058 T27). Many programs save a file by
  throwing the old one away and making a new one. The old one then lies in the bin under the same name. When the new one moved to another
  folder, we read that name in the bin. So it stood on *Deleted in the old account*, with a press that removes its copy. Now it stands on
  *Moved in the old account*. Not yet where it moved within one or two rounds after you saved it.
- **An address or a reason that is no text is refused on *Sharing*** (0178 T7). Only a program can send that, never the page. It
  was told that something went wrong on our side. Now it reads which of the two it has to send as text, and nothing is changed.

## [0.2.0-alpha.60] - 2027-01-01

This release is about two old accounts that go to one new one, and about what is in the new account
already: mail, and files whose name is taken.

Somebody forwards their mail from one account to the other for years, and then brings both to one
new account. Most of the mail is in both. Copied at the same time, each of those emails arrived
twice. Now each arrives once (0092 T38). The second of the two accounts could not switch over, for
the check before the switch compares an email to the last byte, and one that reached two addresses
has other server lines in each. Now it is held to what the first account brought (T41). And when
both bring the same folder to a Nextcloud at the same moment, both bring its files (T38).

A mail server of your own can be connected over JMAP, as Stalwart can. That one gives an email
another number when two conversations turn out to be one. From then on *read* and *flagged* no
longer came over, and *Delete it here too* could say that a copy was gone while it was still there
(T39). In a new account with more than 50,000 emails it never found one that was there already, so
what your old account had forwarded came in a second time (T42). And an email whose number stands
on a line of its own, as Microsoft 365 writes many, was not recognised. So a migration that you
removed and made again copied those once more (T38).

A file in your old account whose name another file has in the new one was never copied, for we
leave yours alone. All you read of it was *Yours already*. Now *What can the new provider confirm?*
calls it *Name taken*, the report names it, and the check before the switch tells you, so that you
can give one of the two another name (0058 T23). Where two old accounts bring a file, an event or a
contact of the same name at the same moment, the second no longer goes over the first (0092 T43).
And that check no longer calls a whole large file a different one (0058 T24).

Somebody who is in two of your address books is followed when you take them out of one of them,
where the new account has one book, as Cirrux has (0092 T37). What could not be copied no longer
has your old account read over and over (T36). And a file that the new account cannot tell from
another one by its name is now on the list of what could not be copied, in two cases that we passed
over in silence (0058 T19).

This release adds no migration of the ledger and no managed one, and no job schema version (49),
pg-boss version or identity provider version moved. A deploy of it over alpha.59 or alpha.58 is
reversible. **A deploy over any release before alpha.58 is one-way**, by the migrations of the
releases between: the way back is the copy the deploy takes before it.

### Fixed
- **Somebody in two of your address books is followed when you take them out of one** (0092 T37). Where the new account has
  one address book, as Cirrux has, their card followed the first of the two. Once they were only in the second, what you
  changed there did not come over, and nothing said so. Now it does. And when you throw them away altogether, you are asked
  about the card in the new account.
- **What could not be copied no longer has your old account read over and over** (0092 T36). It happened to an event, a task or
  a contact that you had moved, and that is in a third calendar, list or address book as well.
- **A file is no longer passed over in silence because its name looks like another one's** (0058 T19). Two cases were left. At Cirrux Drive:
  two files in one folder whose names differ by a space at the end alone. At a Nextcloud: two that differ in the way an accent is
  written, while the server could not list their folder. Now the second one is on *Could not be copied*, and you read which two
  names clash.
- **Two old accounts with the same mail bring every email once** (0092 T38). Bring two old accounts to one new account, and much of
  the mail can be in both: one was forwarded to the other for years. When both were copied at the same time, those emails arrived
  twice. Now each arrives once. The same goes for an email that your old account forwards to the new one while the first copy
  runs, at a mail server of your own that is connected over JMAP.
- **Two old accounts that bring the same folder to a Nextcloud at the same moment both bring its files** (0092 T38). Nextcloud can
  tell one of the two that it could not make the folder, while the other has just made it. Then that one's files waited for
  the next round. Now we look whether the folder is there.
- **Emails from Microsoft 365 are recognised by a mail server over JMAP** (0092 T38). Many carry their number on a line of its
  own, and we read that as none. So a migration that you removed and made again copied them a second time.
- **An email that your new mail server gives another number is still recognised** (0092 T39). Stalwart, over JMAP, does that
  when two conversations turn out to be one. After it, whether you had read or flagged the email in your old account did not
  come over any more. And *Delete it here too* could say that the copy was gone while it was still there. Now the first comes
  over again, and for the second you read that nothing changed there, so that you can delete it yourself.
- **Two old accounts with the same mail can both switch over** (0092 T41). An email that reached both of your addresses differs a
  little in each: every mail server adds lines on the way. The check before the switch called that a difference in the copy,
  and with more than one in a hundred you could not switch over. Now it says that those emails had come along from your other
  account, and it does not hold you back. Everything else is checked as strictly as before.
- **In a very large mailbox at Stalwart, an email that is there already is found** (0092 T42). Over JMAP, with more than 50,000
  emails in the new account, we asked the server for each email by its number, and a standard Stalwart never finds one that way.
  So an email that was there already came in a second time: one that your old account had forwarded, or all of them when you
  removed a migration and made it again. Now we look at the days around its arrival. Where the server cannot say, the email
  waits for the next round, for a second copy would stay.
- **You hear of a file that was not copied because its name was taken** (0058 T23). You have a *cv.pdf* in your old account, and
  another *cv.pdf* in the new one. We leave yours alone, so the old one does not come along. All you read of it was *Yours
  already*, and whoever then emptied the old account had lost it. Now *What can the new provider confirm?* calls it *Name taken*,
  the report names it, and the check before the switch tells you. Give the file in the new account another name, and the one
  from your old account comes in the next round. Or copy it over by hand, and it is no longer missed. The same goes for a file
  that you had copied over yourself, and that changed in the old account since.
- **Two old accounts that each have a file, an event or a contact of the same name no longer write over each other** (0092
  T43). At a Nextcloud, when both were copied at the very same moment, the second could go over the first. Where the two were
  not the same, one of them was gone, and nobody said so. Now the first one stays, and of a file you read that its name was
  taken.
- **The check before the switch no longer calls a whole large file a different one** (0058 T24). It happened to files of more
  than 8 MB that were copied at a second try, or again after a change, and over JMAP to every one of them. With one of those
  among the samples you could not switch over.

## [0.2.0-alpha.59] - 2027-01-01

This release is about things that share a name, about an email you are still writing, and about the
time after the switch.

Of two things with one name, one could be missing in the new account, or both could be one there.
Rename a mail folder in Outlook and make a new one under its old name, and no mail in the new one
was ever copied (0092 T20). Two calendars of one name became one, and so did all calendars with a
name in another script. A list of tasks with the name of a calendar failed task by task at a
Nextcloud (0092 T21). In OneDrive, a folder that took the name of one you deleted could miss its
files, and a file you moved was not told as moved (0058 T16), nor as deleted from its new place
when you threw it away (T22). Now each is followed as itself, and what stayed away comes by itself.
Only a task that had failed five times waits for your *Try again*.

One name in other capitals is one name to some accounts, and two to others. To Cirrux Drive
*photos* and *Photos* are one folder. After such a change in the old account every file in it was
listed as deleted, and later changes to it no longer came over. Now it is still the same file (0058
T19). To a Nextcloud they are two. Dropbox goes on showing the files of a renamed folder under its
old name, so they stood in a second folder there, beside an empty one. Now they go into the right
one (0055 T4). And a file that you rename or move in Dropbox is told once, as moved. It was among
what was deleted as well (0055 T5).

A folder that got the name of a file you threw away could not be made in a Nextcloud, because the
copy of that file was in its place. We went on trying each file in it, and with a full folder
nothing after it was copied. Now only that folder waits, and you read what to do (0058 T20). From
Google Drive, where both can lie beside each other, both arrive (0042 T13). And a file that could
not be copied leaves the list once you gave it another name in the old account, as we advise there,
or threw it away (0058 T21).

Ownpace looks by itself, in the middle of a sentence as easily as after the last one, and it copied
the email you were writing. That copy kept those first words until you sent it. A draft waits now
until nothing in it has changed for a day (0092 T19). The migration's page says how many wait.
*Sync now* takes them along at once, as they are, and so does the last pass before you switch.

A task that you move to another list is still followed (0092 T18). Its copy stays in the list it
was copied to, and what you change after the move is written there. Until now a task you ticked off
after moving it stood open in the new account. The same goes for somebody you put in another
address book: their new number comes over. And one who is in two of your address books is in both,
where they arrived in one (0092 T22).

After the switch you can tidy up your old account as you like. Whatever you moved there was still
asked about here, and each file of it was copied once more. Nobody asks any more (0092 T23), and a
file from Google Drive, OneDrive, Dropbox or Box keeps its one copy, where it is (0058 T22).
Folders that you make there to put things away no longer come along empty. What is new still
arrives.

A change that could not be written to the new account, for an item you then deleted, stayed among
what failed for good, and a deletion in the old account was not told (0168). It leaves the list
now, and what you deleted in the old account is offered for removal like anything else.

An event in two calendars gets its second copy also in a migration that ran before alpha.58 and
copies Outlook mail as well (0092 T13). There alpha.58 passed over it. The missing copies come by
themselves.

The confirmed list, which you read before you delete your originals, called copies missing that
were there: since alpha.58 one of the two copies of a mail in two folders, and the second one of an
event in two calendars (0117 T2). Press *Read everything back* once more, and it says what is so.

Two old accounts can go to one new one. An email that was sent to both your addresses is in both,
and has one copy in the new account. When you threw it away in one old account and chose *Delete it
here too*, it was gone from the new one, though your other old account still had it. Now it stays,
and you read why (0092 T24).

A large file goes to a Nextcloud in pieces, and putting it together can take longer than the server
in front of it waits. We then took our own copy for one that you had already, and what you changed
in that file later no longer came over. Now we know it again, as we do an event or a contact whose
answer got lost (0149 T8). A copy that was taken for yours before stays so.

What could not be copied leaves the list once you throw it away, for email, events, tasks and
contacts as for files (0092 T28). The check before the switch called it missing until now. An email
that you filed in another folder, and deleted there later, is offered for removal over IMAP too
(T27). An event that you deleted, and put back in another calendar while its first one could not be
read, gets no second copy (T26). And when a switch is taken back, what you read, moved, changed or
threw away in the old account meanwhile comes along (T25).

What you throw away in the new account before the switch is not put back. But when it then changed
in your old account, every pass fetched it and sent it again, to be refused again, a large file as
well. And every pass asked about an email that you read in the old account after you had filed its
copy elsewhere. Now each change is tried once (0092 T29).

A calendar can hold tasks as well as events. In Nextcloud that is a *New calendar with task list*.
With both *Calendars* and *Tasks* ticked, its events came over and its tasks did not, and nothing
said so. They come with the first pass after this update (0092 T31). An email in three folders gets
all three copies, in a migration that runs already too, and so do a task and a contact in three
lists (T30). One that has switched stays as it is, for you may have thrown something away in the
new account since (T35). What you throw away while the first copy is still going on is asked about.
And where a calendar got another name in your old account, changes reach all of its copies (T33).

*Deleted in the old account* offers to remove a copy, and could offer the copy of something that is
there. You had moved an email, event, task or contact and put it back, and the pass that saw it was
broken off at that very moment. Or you had renamed a file in Dropbox to a name that is taken in
your new account. That copy can be the only one. It is no longer offered (0092 T34, 0055 T5).
Nothing was ever removed without your press.

A OneNote notebook in OneDrive is said to be one, and so is a shortcut to a folder that somebody
else shares with you (0058 T18). We took both for files, tried five times, and then showed
Microsoft's own words. Now you read at once what it is, and what you can do.

Google and Cirrux are no longer called *Experimental*, but for photos through an export from Google
(0141 T5, 0160 T2). And the site calls things what the app calls them (0189 T8).

This release adds no migration of the ledger and no managed one, and no job schema version (49),
pg-boss version or identity provider version moved. A deploy of it over alpha.58 is reversible. **A
deploy over any release before alpha.58 is one-way**, by the migrations of the releases between:
the way back is the copy the deploy takes before it.

### Changed
- **Google and Cirrux are no longer called *Experimental*** (0141 T5, 0160 T2). Both have been tested in full
  with real accounts. The tag is gone from Google's mail and tasks, in the app and on the site, and the page
  of known limitations no longer names Cirrux. Photos through an export from Google keep it for now.
- **The site calls things what the app calls them** (0189 T8). It said *your new home*, *your destination* and
  *the source*, where the app says *your new account*, *your new provider* and *your old account*. In Dutch
  *uw nieuwe thuis* is *uw nieuwe account* or *uw nieuwe aanbieder*, an account is *verbonden*, and mail and
  files are *gekopieerd*. The legal texts are as they were.
- **A draft is copied once nobody is writing in it any more** (0092 T19). Ownpace looks by itself, in the middle
  of a sentence as easily as after the last one, and what it copied then stayed in the new account until the
  email was sent. Now a draft waits until nothing in it has changed for a day. The migration's page says how many
  wait. *Sync now* takes them along at once, as they are, and so does the last pass before you switch.
- **A test that failed once now says why, should it do so again** (0132). After Ctrl-C the daily duties of the
  server's own checks stop within a moment. On 31 December one test saw them still running after fifteen seconds,
  and could not say what they waited for. It lists what still runs now.
- **After the switch nobody asks about what you move in the old account** (0092 T23). Tidy it up as you like: each email,
  event, task or contact that you put in another folder there stood on *Moved in the old account*, as a question that no
  longer had a use. What was there before the switch stays, until you answer it.
- **The confirmed list is asked at real servers before anything new goes in** (0117 T2). At a Nextcloud and at mail
  servers, right after the check. Until now it was asked there for tasks alone, once a night.

### Fixed
- **A task you moved to another list is still followed** (0092 T18). Its copy stays in the list it was copied to,
  and what you change after the move is written there: ticked off in the old account, it is ticked off in the new
  one too. Until now it stood open there, under its old name. One that is in two lists arrives in both.
- **An event in two calendars gets its second copy in a migration that ran before, too** (0092 T13). What earlier
  versions told as a move is looked at again, once. With Outlook mail in the same migration, alpha.58 passed over
  its calendars. The copies that stayed away come by themselves.
- **What you deleted no longer stays on the list of what failed** (0168). When a change could not be written to the
  new account, and you then deleted that copy, or the item in the old account, there was nothing left to write. It
  stayed among what failed all the same, and a deletion in the old account was not told. Now it leaves the list,
  and what you deleted in the old account is offered for removal like anything else.
- **A folder in Outlook that gets the name another one had is copied** (0092 T20). Rename *Projects* to *Projects 2025*
  and make a new *Projects*: the mail in the new folder did not arrive, because Microsoft was asked what had changed in
  the old one. Now each folder is followed as itself. What stayed away comes by itself.
- **A file you move in OneDrive is told as moved** (0058 T16). It stands at its new place, and is listed under *Moved in
  the old account*, where you can remove the old copy. Until now nothing was said about it. And when a folder takes the
  name of one that you deleted, all its files arrive.
- **An invoice address with an invisible character in it is refused with a clear message** (0111). A copied address
  can bring along a character that nobody sees. For one of them the app answered with a fault of ours, and the
  others were stored, with no mailbox behind them. Now it says that it must be an e-mail address.
- **Two calendars of one name stay two** (0092 T21). So do calendars whose names are in another script, or only an
  emoji: until now all of those became one calendar in the new account. The same goes for lists of tasks and address
  books. A calendar you rename halfway goes on where its appointments already are, instead of in a second one.
- **A list of tasks with the name of a calendar arrives** (0092 T21). At a Nextcloud it went into that calendar, which
  takes no tasks, and every task failed. Now it has a list of its own. A task that was tried five times by then waits
  under what failed, for your *Try again*.
- **A new file with the name of one that moved away is followed too** (0058 T17). It was copied, but when you moved or
  deleted it later, you were not told. It happened where the old copy of the first file had been removed.
- **A OneNote notebook in OneDrive is said to be one** (0058 T18). Microsoft does not hand it over as a file, but we took
  it for one, tried five times, and then showed Microsoft's own words. Now it is one line on *Could not be copied*, at
  once, with what you can do: export the notes from OneNote. A shortcut to a folder that somebody else shares with you is
  told in the same way.
- **Change only the capitals of a name, and it stays the same file at Cirrux** (0058 T19). Cirrux Drive makes no
  difference between *photos* and *Photos*. After such a change in the old account each file in that folder was listed as
  deleted, and later changes to it no longer came over. Now nothing happens to it, and changes come over as before.
- **Two files that are one at the new account are told** (0058 T19). Does your old account have both *Photos* and
  *photos*, with a file of the same name in each? Cirrux Drive has room for one of them, and nothing said so. Now the
  second is on *Could not be copied*, with both names, so that you can rename one.
- **A new file under an old name arrives after a failed try as well** (0058 T17). You moved a file, had the old copy
  removed, and later put another file under the old name. When the first try to copy that one failed, for example because
  the new account did not answer, it was never copied. Now the next try copies it.
- **Files from Dropbox go into the folder they are in** (0055 T4). Rename *photos* to *Photos* in Dropbox, and it still
  names the files in it by the old one. At a Nextcloud they then stood in a second folder, beside an empty one. Now they
  go into the right folder. One that stands in the wrong folder gets a copy in the right one, and the old copy is listed
  under *Moved in the old account*, where you can remove it.
- **A folder with the name of a file no longer stops the rest** (0058 T20). You threw a file *Notes* away and made a
  folder *Notes*. In a Nextcloud the copy of the file was in the way. Each file for that folder was tried five times,
  and with more than 25 of them nothing after it was copied either. Now only that folder waits. You read which file is
  in the way and what you can do, and once it is gone the folder comes by itself.
- **From Google Drive, a file and a folder of one name both arrive** (0042 T13). The file gets a number, as in
  `Notes (1)`.
- **A file that you renamed or threw away leaves the list of what could not be copied** (0058 T21). Of a name that the
  new account does not take, the app says to rename the file in the old account. Then it was copied, and its old name
  went on waiting for your answer. Now that goes by itself.
- **A file that you renamed or moved in Dropbox is told once, as moved** (0055 T5). It was on *Deleted in the old
  account* as well, as if you had thrown it away. What stands there already goes with the next pass. The same for a file
  from anywhere whose first try under its new name failed.
- **A contact in two address books is in both** (0092 T22). It arrived in one of them, and was listed as moved. In a
  migration that runs, the other copy comes by itself.
- **A contact you put in another address book is still followed** (0092 T22). Give them a new number there, and until now
  the new account kept the old one for good, with nothing said. Where the new account has one address book, as Cirrux
  has, such a contact did not move there, and you are no longer asked about it.
- **What you throw away after the switch and put back in another folder is not copied twice** (0092 T23). It happened with
  email from Outlook, and with events and contacts.
- **The confirmed list finds both copies of a mail in two folders** (0117 T2). Since alpha.58 there is a copy in each, and
  the list called one of the two missing, though it was there. The same for an event in two calendars, and for a file
  whose name a Mac had written with an accent. Press *Read everything back* once more, and it says so.
- **A file that you move in the old account after the switch is not copied once more** (0058 T22). Its copy stays where it
  is, for files from Google Drive, OneDrive, Dropbox and Box. Whoever put one folder into another there got everything in
  it a second time. From a file server over WebDAV it is still copied at its new place. A new file that takes the old name
  is not copied, and says why.
- **Folders that you make in the old account after the switch no longer come along empty** (0058 T22). One comes along once
  something new is in it.
- **Two old accounts in one new one: a copy that they share is not deleted for one of them** (0092 T24). An email that was
  sent to both your addresses is in both, and there is one copy of it in the new account. You threw it away in one old
  account and chose *Delete it here too*. The copy was gone, though your other old account still had the email. Now it stays,
  and you read why. Once both have thrown it away, it goes.
- **A file in OneDrive that you moved and then deleted is offered where it went to** (0058 T22). It was on *Deleted in the old
  account* under the name it had left, and of the copy at its new place we only *assumed* it. Such a copy Ownpace does not
  delete. Now that is the one on the list, and the copy it left behind is on *Moved in the old account*, as it was.
- **After a way back, what changed in the old account meanwhile comes along** (ADR-0047, 0092 T25). Somebody switches, goes
  on in the old account all the same, and has us set the switch back. What they had read, moved or changed there in
  between stayed as it was in the new account, and nothing said so. Nor were they asked about what they had thrown away.
  Now everything is read once more after a way back, and it is all as if there had been no switch.
- **What you threw away and put back somewhere else gets no second copy** (0092 T26). An event was deleted, and a day later
  it was back in another calendar. If its first calendar could not be read at that moment, it came into the new account
  twice. The same went for an email in Outlook. Now it is the one that moved.
- **An email that you filed in another folder and then deleted is offered for removal** (0092 T27). For an old account over
  IMAP it stayed on *Moved in the old account* for good, and nobody asked whether the copy may go. Now it is on *Deleted in
  the old account*, as it already was for Outlook.
- **A large file is no longer taken for one that you had already** (0149 T8). Nextcloud puts a large file together from
  pieces, and that can take longer than the server in front of it waits. We then heard that it had failed, found the file
  there on the next pass, and took it for yours: *Yours already*. When you changed it in your old account, the new one
  kept the old version. Now we look: as large as ours, and with the date that we gave it, so ours. The same goes for an
  event or a contact when the connection breaks right after we sent it.
- **What could not be copied leaves the list when you throw it away** (0092 T28). Your new account refused an email, and
  you threw it away in the old one. It stayed under *Could not be copied*, and the check before the switch called it
  missing. The same went for an event, a task and a contact. Now such a line goes by itself, as it already did for a
  file. After the switch the list stays as it is, so tidying your old account does not hide what was never copied.
- **What you took away in the new account is asked for once, and not on every pass** (0092 T29). Throw a copy away
  there, or file an email in another folder, and Ownpace does not put it back. But when that file, event or contact
  then changed in your old account, every pass fetched it and sent it again, to be refused again. With a large file
  that was a lot of traffic. And every pass asked about an email that you read in the old account after you had filed
  its copy elsewhere. Now each change is tried once.
- **An email in three folders gets all three copies, in a migration that runs already too** (0092 T30, T35). Until alpha.58
  it arrived once, and that version added the copy for the last folder it had been seen in. The one in between never
  came, and nobody was told. The same went for an event in three calendars, and until now for a task or a contact in
  three lists. Each migration reads your old account once more from the beginning, and what is missing comes by itself.
  One that has switched does not, for you may have thrown something away in the new account since.
- **What you throw away during the first copy is asked about** (0092 T30). Outlook, Google Calendar and Nextcloud say
  once what left a folder. While the first copy was still going on, or something in that folder could not be copied
  yet, we did not hear it. The copy stayed in the new account, and nobody asked you about it.
- **Tasks in a calendar that also holds events arrive** (0092 T31). In Nextcloud that is a *New calendar with task list*.
  With both *Calendars* and *Tasks* ticked its events came over and its tasks did not, and nothing said so. They come
  with the first pass after this update.
- **After a calendar got another name, changes reach all of its copies** (0092 T33). Its copies could stand in two
  calendars of the new account, and only one of the two was kept up to date. The same for lists of tasks and address
  books.
- **What is back in the old account is not offered for removal** (0092 T34). *Deleted in the old account* could offer
  the copy of an email, event, task or contact that you had moved and then put back, when a pass was broken off at that very
  moment. It could be the only copy. The same went for the copy that was left after you had another one removed. Nothing
  was ever removed without your press.
- **A file that you rename to a name that is taken in the new account keeps its copy** (0055 T5). When you renamed
  one in Dropbox, and the new account already had a file of your own by that name, the copy under the old name was offered
  for removal. That was the only one. Now there is no button for it while the file is there.

## [0.2.0-alpha.58] - 2026-12-31

This release is about what you send, what you move, and what you have in two places.

An email arrives as you sent it (0092 T16). When Ownpace came by while you were writing, it copied
the draft. What you sent after that could be taken for the same email, and was not copied. Then the
new account had half an email in *Drafts*, and nothing in *Sent*. What you send is copied now, and
a migration that already runs gets the emails it missed by itself. Every release until now has this
mistake.

A mail server keeps an email once for every folder it is in (0092 T13). One you send to yourself is
in the Inbox and in Sent, and it arrived in the first of the two only. It was told as moved as
well, although nobody had moved it. It arrives in both now, from Outlook and from every other mail
server. From Gmail it still arrives once, because the labels there are no folders. A migration that
already runs gets its second copies by itself, and they take room in the new account, as they do in
the old one.

An event that you set in the team's calendar and invite yourself to is in your own calendar too,
and it arrives in both as well (0092 T14). And one that moves to another calendar is followed after
that (0092 T15). Until now its copy kept the time it had when it moved, and stayed when it was
called off.

Outlook lets a slash stand in the name of a mail folder, such as *Invoices 2023/2024*. With a
folder *2024* in *Invoices 2023* beside it, the email of one of the two was never copied (0092
T12). Each is a folder of its own now, and a running migration copies the rest on its next pass.

On the site, *About Ownpace* is in the menu.

This release adds two migrations of the ledger (0082 and 0083, each a column that starts empty and
its index), no managed one, and no job schema version (49), pg-boss version or identity provider
version moved. **A deploy of it is one-way over every release before it**, by these two: the way
back is the copy the deploy takes before it.

### Added
- **About Ownpace stands in the menu of the site** (0152 T2), right before *Sign in*. It could only be found at the
  very bottom of a page.
- **An email in two folders arrives in both** (0092 T13). One you send to yourself is in the Inbox and in Sent. It
  arrived in the first of the two, was listed under *Moved in the old account* although nobody had moved it, and the
  number copied never reached the number found. It arrives in both now, from Outlook and from every mail server. From
  Gmail an email with more than one label still arrives once, in one of those folders. A migration that already runs
  gets its second copies by itself. They take room in the new account, as they do in the old one.
- **An event in two calendars arrives in both** (0092 T14). One you set in the team's calendar and invite yourself
  to is in your own calendar too. It arrived in the first of the two only. A migration that already runs gets its
  second copies by itself.

### Changed
- **The scan of the running API knows one answer that is right on its own stack** (0178). It takes every
  answer from 500 up for a fault of ours. The VAT check asks a service of the European Commission, and says
  503 when that could not be asked, which on a stack with no way out is always. A scan that had saved a VAT
  number by chance was then red, on a pull request that had nothing to do with it. That one status of that
  one operation is no finding any more. A 500 there still is. Nothing a release ships changes.

### Fixed
- **An Outlook folder with a slash in its name is a folder of its own** (0092 T12). Outlook takes a slash in the
  name of a mail folder, such as *Invoices 2023/2024*. Here that read as a folder *2024* in *Invoices 2023*. Who had
  both got the mail of only one of them, and nothing said so. A migration that runs gets the rest on its next pass.
  And such a folder arrives as one folder, *Invoices 2023-2024*, where it was a folder in a folder. One that was
  made so already stays as it is. A search folder in Outlook is left out: what it shows is in other folders, and comes
  along from there.
- **A letter that the new mail server rewrites by itself is not called different** (0092 T11). Some old mail has a
  line feed on its own in it, or a zero byte, and a Dovecot stores those as a whole line end and as 0x80, whoever
  puts the letter there. The check compares the bytes, and one such letter in a sample of ten held up a finish.
  It says now that it could not measure such a letter, and every other one is compared as before.
- **The keyboard goes along in the same step as the page** (0189 T17). Where you press a button and its answer or
  its question takes its place, the keyboard focus goes there. In 24 places it followed one step later. For a moment
  it was nowhere, which a screen reader could say aloud. Nothing looks different.
- **An event that moved to another calendar is still followed** (0092 T15). Its copy stays where it was copied to,
  and *Moved in the old account* asks you about it, as before. But when you changed the time after the move, the
  new account kept the old time. It gets the new one now. And when you called it off, nothing said so. It is listed
  under *Deleted in the old account* now.
- **An email arrives as you sent it, not as you were writing it** (0092 T16). When Ownpace came by while
  you were writing, it copied the draft. A mail program can keep an email's Message-ID when you send it, as Outlook
  does. What you sent was then told as moved from *Drafts* to *Sent*, and was not copied. So the new account had half
  an email in *Drafts*, and nothing in *Sent*. What you send is copied now. In a migration that already runs, the ones
  that were missed come by themselves.

## [0.2.0-alpha.57] - 2026-12-31

This release is about a migration in which everything is copied. It looks for what is new less
often now, and Ownpace asks whether to keep it or finish it. And it says more of what did not go
right: an account that is full, a server that is away, and which items were not copied.

A migration on *Automatic* does look less often: every hour for 14 days after its first copy, then
every 6 hours, and once a day from day 30 (0157 T7). That was decided in October and built, and it
never happened, because the days were counted from the last pass and not from the first copy. For a
migration that already ran, the days count from this update.

Ownpace asks whether to keep a migration in which nothing is left to do, or to finish it (0189
T21). It asks 30 days after there was nothing left, and then every month until there is an answer:
on the migration's page, under *Needs you*, and in one mail to the organisation's owners and
admins. *Keep* is one click, and gives three months of quiet. Without an answer nothing changes.
Everybody is asked, during the Alpha too.

And nobody is billed for longer than twelve months without saying so again (0189 T21; ADR-0014).
Every deliberate choice counts as saying so. Without one the copying stops, after two mails, and
what was copied stays. None of this happens on Free, nor while nobody is billed, so not during the
Alpha. With these two, both promises of terms section 8 are kept.

A password that is renewed while Ownpace is copying is not called ended any more (0176 T4). The
copy that still ran with the old one was refused, and that was said as a sign-in that had ended: by
mail, on *Accounts*, and on a relative's own link. It carries on with the new password now.

Files over WebDAV, and so at a Nextcloud, are read and checked whole now (0058). From an old
account only the top folder and one level below it were copied, and nothing said so. A migration
that still runs copies the rest on its next pass. And the check said of a new account that every
file was missing, where the user name or the folder has an `@`, a space or an accent in it.

A new account that fills up after the first copy is told to its owner now, and what waited goes along
by itself once there is room (0110). A server that is away for a while is called that: the migration
keeps its pace, nothing waits for a decision because of it, and one mail says so after a day (0030).
And the report names each item that was not copied, with the reason, as the mail at the end of a
migration says that it does (0047). The check, for its part, no longer misses a copy that you had
removed yourself (0179 T11). And what people see at once in
their new account is right: sent mail is in its own *Sent*, and a folder in a folder stands where it
stood, at whatever mail server (0092 T7, T10); a copied file keeps the date it had (0058 T12), and the mail folders made
over JMAP are there in Thunderbird and Outlook (0092 T9).

A long description of an event keeps its spaces (0058 T13). Where a program had cut a long line before a
space, two words arrived as one, in every calendar read over CalDAV, and the first pass after this mends
the copies that were made so (T15). An event or a contact with a slash in its UID is copied, where it was
refused each time, and the check finds a file whose name a Mac wrote (T14).

From Google Drive, files with the same name in one folder all arrive (0042 T11). They were written over each
other, every pass, and of two folders with one name only one was read. What is in a folder with a slash in its
name comes along as well. And no name puts a copy outside its folder any more: in a path two dots mean
one folder up, and in a folder that is shared somebody else can choose a name (0042 T12).

The site has a page *About Ownpace*, in the maker's own words: why it was made, who makes it, who owns
what, and how you can help (ADR-0040). And Dropbox is no longer called *Experimental*, in the app or on
the site (0055 T3).

The nightly run on the test stack does more of what a tester does. It reports a problem with a
picture as large as the form takes, and reads the mail that arrives (0130). It invites somebody by
mail, who joins and is taken out again (0156 T3). It fills an account up, makes room again, checks
that migration and finishes it (0110, 0047). It tidies an old account, and answers what it is asked
about that. It adds a data type to a migration, stops one, and lets it go on (0179 T11). And the
test stack's site goes along with its app (0132 T1g).

This release adds one migration of the ledger (0081, one column that starts empty) and one managed
one (0083, two comments), and no job schema version (49), pg-boss version or identity provider
version moved. **A deploy of it is one-way over every release before it**, by these two: the way
back is the copy the deploy takes before it.

### Added
- **Keep it, or finish it?** (0189 T21). Terms §8 promise that nobody pays for inattention: *"we ask
  you periodically whether you want to keep this migration or finish it; you answer in one click"*.
  Nothing asked, until now. Where nothing is left to do in a migration that still holds its place,
  its own page, its person's page and *Needs you* ask, and a mail of its own does: the first time 30
  days after everything was copied, or after it was paused, then once a month. *Keep* is one click
  and gives three months of quiet. It says beside the button what it does: nothing changes, and
  where the month costs something, you confirm that the migration counts for your plan. *Finish*
  opens the page that takes you through it, and says first what has to come before it. Without an
  answer nothing changes. Everybody is asked, on Free and during the Alpha too. The first question
  can come 30 days after this update.
- **The report names what was not copied, and says why** (0047). An item that somebody left behind goes
  off the page of failures. The report then only counted it, while the mail that says a migration is
  finished tells you that the report names each one. So nothing said which files to fetch from the old
  account by hand. It names them now, each with its folder, under the reason: too large, the new account
  was full, the old provider did not hand it over. So do its print and the file. When you press *Migrate
  without it*, the answer says that the item stays in the report. Of an account that a relative connected
  themselves it says why and how many, and not which. The page of a finished migration links the report,
  where it had only the file, in English. The nightly run of the managed service presses *Finish* to prove
  it, for the first time.
- **About Ownpace: why it was made, who makes it, who owns what, and how you can help.** A page of the
  site tells it in the maker's own words, and says that you can run Ownpace yourself. It says whose the
  data, the software, the name and the service are, and what you may do with each. And it names the ways
  to help: taking part in the Alpha, trying what still needs a good test, saying what is not right, helping
  somebody move, and working on it. Every page of the site links it at the foot, in both languages. The
  contribution guide says that what you contribute stays yours, and the trademark policy names *powered by
  Ownpace* as something you may say.

### Changed
- **After twelve months without a confirmation the copying stops, and so does the bill** (0189 T21).
  Terms §8 promise that nobody is billed beyond twelve months without an explicit confirmation.
  Nothing kept that promise. Every deliberate choice is one: starting a migration, *Keep*, *Keep
  copying*, ordering a plan, and a year paid ahead, for its own twelve months. When a year goes by
  without one, the question *Keep it, or finish it?* says on which day the migration stops. A mail
  says so a month before, a week before, and when it stopped. What was copied stays, the migration
  no longer counts for the plan, and *Review and start* goes on where it was. Nothing stops on
  Free, nor while nobody is billed, as during the Alpha.
- **The nightly gate presses *Report a problem*** (0130). At a migration whose sign-in just ended, the
  owner reports it from that page, through the web app's own server and with a picture as large as the
  form takes. The gate then reads the mail that reached support: their words, every fact the form showed
  them first, an address to answer to, and the picture byte for byte. Until now each part of that had
  tests of its own, and nothing had sent a report on a running stack.
- **The nightly gate invites somebody by mail** (0156 T3). An owner invites the run's own person as an
  admin, the mail reaches them in the inviter's name and signs nobody in, they join, and the owner takes
  them out again. The gate walked the three answers to an invitation already, on rows it wrote itself.
  Nothing had pressed the button that makes one on a running stack.
- ***Recommend someone* looks as the app's other pages** (0177 T6). Its text and its buttons were larger
  than on any other page of the menu. The card you give keeps its large letters, and so does the page
  where somebody types the code.
- **Two of CI's scanners move: Semgrep 1.190.0 and Schemathesis 4.36.5** (0119). Each is pinned by its
  tag and index digest, read from Docker Hub's registry and its tag API, and each is past its
  three-day floor. Semgrep reads the same languages. Schemathesis writes the same report, with the same
  failure codes, and asks one thing more of the running API: a media type that an operation does not
  produce, where a server error is a finding. Nothing a release ships changes.
- **The test stack's site goes with its app** (0132 T1g). The nightly gate brought the app on the test
  stack to `main` every night, and its site moved only when a person rebuilt it, so whoever went to look
  at a release there before it went to live could find an older site beside it. The gate moves it now,
  after everything else passed, with `www-ota.sh`, and asks it for its version and for every page. Your
  own look at the test stack is a step of a release now (`docs/release.md`).
- **The nightly gate tidies an old account, and its owner answers** (0179 T11). Two letters move there and
  two are thrown away after they were copied. The owner is asked about all four, has one of each removed
  and keeps the other, and the worker carries it out. The job that removes a moved file's old copy had never
  run on the managed service's test stack.
- **The nightly gate adds a data type to a migration, stops one, and lets it go on** (0179 T11). A migration of
  somebody's calendar alone gets their tasks as well, and the next copy brings those. Then the tasks stop
  while the calendar goes on, and the calendar, the last one that still copies, cannot be stopped too. When
  the tasks go on, what came in meanwhile is copied. Nothing had pressed any of these on a running stack.
- **Dropbox is no longer called *Experimental*** (0055 T3). It has copied from a real account since
  November, many times. The tag is gone in the app and on the site. What is not covered is still said there:
  a Paper document as a file, and team folders of a business Dropbox.
- **Mail as people have it, at two real mail servers** (0092 T7, T8). Folders called `Reizen & vakantie`,
  `Île d’Oléron`, `v1.2 concept` and `日本語`, three deep, and a tree between Stalwart, which has slashes, and
  Dovecot, which has dots. And 25 letters of the odd kind, compared byte for byte: accents from before UTF-8,
  lines of five thousand characters, a date that is none, a letter whole inside another. The tests had tidy
  letters in folders with plain names, one deep, at one server.
- **Events, tasks, people and files as people have them, at a real Nextcloud** (0058 T13, T14). The tests copied an
  event with a title and an hour, a contact with a name, and a file called `plan.txt`. Fifteen events, three tasks,
  nine people and 24 files now go into a real account, and every line and every byte is compared. Among them are a
  weekly meeting of which one was moved and one was called off, a meeting with guests, an appointment in Outlook's
  own time zone, a birthday from 1952, a person without the year they were born in, two files that differ in a
  capital alone, and names in Japanese and Arabic. That is what found the four mistakes above.

### Fixed
- **A migration on *Automatic* now does look less often once everything is copied** (0157 T7). The
  schedule says: hourly for 14 days, then every 6 hours, and once a day from day 30. It stayed
  hourly for good. The days were counted from the last pass that got through instead of from the
  first copy, so every hour the count began again, and the mail that says it never went. The moment
  a first copy finished is kept now, and the days count from it. For a migration that already ran
  they count from the day of this update.
- **The link to the export guide opens the guide** (0189 T21). On *Migrations* a press anywhere on
  a card opens that migration, and so did a press on *how to make one*, beside *Waiting for the
  export*. A link on a card goes where it says now.
- **A password renewed while Ownpace was copying is not called ended** (0176 T4, 0094 T5). Whoever renews
  a password stores the new one first, and then takes the old one back at the provider. A copy that was
  still running with the old one was refused on it, and that was said as a sign-in that had ended: by
  mail, on *Accounts*, and on a relative's own link, which asked for the password again. Now that data
  type starts over with the new one, in the same run. A sign-in that really ended is said as it was.
- **An old account over WebDAV is copied whole** (0058 T9). Where files come from a Nextcloud or
  another WebDAV server, only those in the top folder and in the folders right below it were copied.
  What stood deeper was passed over, nothing failed, and the check could not tell. Every folder is
  read now, however deep, and one that will not open is named with the reason. A migration that still
  runs copies the rest on its next pass. For one that is finished, a new migration does.
- **The check finds every file that was copied, whatever a name holds** (0058 T10). At a Nextcloud or
  another WebDAV server, with an `@`, a space or an accent in the user name or in the folder the copies
  go to, all files were copied and the check said that not one had arrived, so nobody could switch over.
  The app names such a folder itself where two accounts go to one place: `anna@gmail.com`.
- **A file deleted in one folder of a Nextcloud is seen as deleted** (0058 T10). Where the address of
  the old account leads to a folder, a file thrown away there was never found in the bin. *Deleted in
  the old account* then only guessed that it was gone, and offered no way to delete it in the new
  account too.
- **Other WebDAV servers than Nextcloud** (0058 T11). A server such as Apache writes its answer in
  another form. Its files read as having no size and as changed on every pass, and from a server that
  uses no prefix at all, an account read as empty. Both forms are read now.
- **The check does not miss a copy that you had removed yourself** (0179 T11). Somebody deletes a file in the
  old account and has it deleted in the new one too, or has the old copy of a moved file removed. The check
  then went on counting that copy among what belongs in the new account, and said that it was missing. Of a
  few files that was enough to keep somebody from switching over. It counts what belongs there now, and
  still misses what is really gone. The nightly gate found it, on the first night it had a copy removed and
  checked afterwards.
- **A new account that fills up after the first copy is told to its owner** (0110). An account with no
  room left was said on the migration's page, on *Accounts* and by mail only when 25 items in a row did
  not fit. After a first copy there are a few new items at a time, so each failed by itself and the pass
  read as finished. The weekly summary counted items that could not be copied, without the reason. A pass
  that could write nothing for want of room says so now, however little it had to write, and the mail
  goes at the third one, once. And when there is room again, what had waited for a decision goes along by
  itself, where it waited for a press on *Try again*. Where small items still fit and a large one does
  not, the large one is its own failure, as before. The nightly gate fills an account up to prove it.
- **A server that is away is called so, and costs nothing that waits a try** (0030). A Nextcloud in
  maintenance, a mail server that is being moved and a line that is down seldom give a network's words:
  `fetch failed`, or a 503. When it was the old account's server, the migration's page said that we did
  not know what went wrong, the passes were slowed down, and a mail went out after three of them. When it
  was the new account's, each message and file that came in was counted a try by every pass, and after
  five it waited for somebody to decide, also once the server was back. A pass says now that the server
  could not be reached, keeps its pace and counts nothing against an item, and the first pass after it
  copies everything. A server that is still away after a day is told by mail, once, in the words there
  are for a migration that keeps failing. Nobody was told until now of a mail server that took no
  connection, however long it was gone.
- **The check does not count what Nextcloud keeps by itself** (0058 T10). Nextcloud makes a calendar of the
  birthdays among somebody's contacts, and an address book of the other accounts on the server. The old
  account leaves those out, and the check of the new one counted them. So for each birthday it named a
  calendar item, and for each other account a contact, that was "in the new account and not in the old one".
  Found by a new test, with two accounts named after a mail address at a real Nextcloud. Calendars, tasks
  and contacts go over whole between them.
- **A copied file keeps the date it had** (0058 T12). Nextcloud dates a file the moment it is written, unless
  the write says otherwise, and Ownpace said nothing. So after a migration every file was from the day of the
  copy, and nobody could find *that letter of last spring* by its date any more. Each file now goes with its
  own date, small or large, new or changed. From Dropbox, OneDrive and Box that is the date the file itself
  carries, and not the day it was uploaded. A file that was copied before this keeps the date of its copy.
- **The mail folders that Ownpace makes over JMAP are there in Thunderbird and Outlook** (0092 T9). Such
  programs show only the folders somebody is *subscribed* to. A mail server should take a new folder as one,
  says the standard, and need not. Stalwart does not, and Ownpace did not ask for it. So the mail was copied,
  and its folders were not to be seen there. A folder that was made before this has to be subscribed to by
  hand, in the mail program's own menu.
- **A zero byte in an address is the caller's mistake, not ours** (0178 A1). A text with a zero byte cannot be
  stored, so a request that holds one is refused with that reason. The path of a request was passed over, and
  two doors asked the database about it: they answered that something was wrong on our side. So did the
  operator's log for a time in the year 0. Every operation of the API was then asked with made-up input,
  171,000 requests in all, and none answers so any more.
- **A mail folder keeps its place in the tree, whatever the server puts between folders** (0092 T7).
  Ownpace writes a folder in a folder with a slash between them. Some mail servers put a dot there, and every
  folder under `INBOX.`. From such an old account *2024* in *Werk* arrived as one folder called
  `INBOX.Werk.2024`, and its *Sent* as `INBOX.Sent`. As the new account such a server refused `Werk/2024`, and
  the mail in it stayed behind on every pass. Each folder is now made at its own place, in the words of the
  server it is made at. A folder that an earlier pass made otherwise stays the one in use.
- **Sent mail goes to the new account's own folder for it** (0092 T10). Gmail keeps sent mail and drafts in
  `[Gmail]`, a name that only leads to them. In the new account they became two folders in a folder by that
  name, and its own *Sent* stayed empty. Over IMAP, Outlook's *Verzonden items* became a second folder beside
  *Sent*, and a Dutch Outlook's *Postvak IN* one beside the inbox. A folder with such a role now goes to the
  one that the new account has for it, whatever each calls it, and so do drafts and the archive. A folder that
  lies in one goes with it, as *2019* in *Archief* does, or *Project* in the inbox.
- **New mail joins the mail that is there** (0092 T10). A folder of the old account goes on where its earlier
  copies are, also when a mail program has made one by its old name in the new account since. A migration that
  runs goes on as it is. And a server that takes no folder where one would go gets it by its own name, where it
  was refused on every pass.
- **A removal opens the mail folder that the copy was put in** (0092 T7), and so does a change of its marks. At
  an IMAP account a message is a number within its folder. The folder is now written down with each copy, and
  no longer worked out from the old account's name for it.
- **Over JMAP a letter is known by its whole Message-ID, and by the last of two** (0092 T8). The check named a
  letter that has two of them as missing, and as one too many. And in a new account of more than 50,000 letters
  one was looked for by a text in the id: asked for `12@host`, a server answers `112@host` too, and the letter
  was left out as already there.
- **A long description of an event keeps its spaces** (0058 T13). A calendar file holds no line of more than 75
  bytes, so a program cuts a longer one and puts a space before the rest. Where it cut before a space of the text
  itself, we took off both, and two words arrived as one: *tot morgen* became *totmorgen*. It held for every
  calendar that is read over CalDAV, so Google's, iCloud's and Nextcloud's.
- **The copies that miss a space are mended by themselves** (0058 T15). The first pass after this lists each
  calendar whole once, and writes the copies again of which the text was cut so, and no others. One that its owner
  edited in the new account stays as they made it, and so do those of a migration that has switched over.
- **An event, a task or a contact whose UID holds a slash is copied** (0058 T13). A copy is called by its UID in
  the new account, and some programs give an item a whole web address for one. As a name that is a path through
  folders that are not there, so a Nextcloud refused it on every pass, and its owner could do nothing about it.
  Such an item gets a name of its own now.
- **The check finds a file whose name a Mac wrote** (0058 T14). An accent is one sign, or a letter with the accent
  after it, and a Mac writes the second in a file's name. A Nextcloud keeps the first. So of a Google Drive or a
  Dropbox that was filled from a Mac, the check called each file with an accent in its name missing, while it was
  there.
- **A contact arrives with the end of its last line** (0058 T13). Half of it was lost on the way. No program is
  known to mind.
- **Files of one name in a Google Drive folder all arrive** (0042 T11). Drive lets two files in one folder have
  the same name. They had one path here, so the second was written over the first, and every pass after that wrote
  them over each other again, with nothing said. The oldest keeps the name now, and the next get a number:
  `scan.pdf`, `scan (2).pdf`. Of two folders with one name only one was read. They become one folder, with the
  files of both. And nothing came along from a folder with a slash in its name, which arrives with a dash:
  *Tax 2024/2025* as *Tax 2024-2025*. A migration that runs gets what was missing on its next pass.
- **No name puts a copy outside its folder** (0042 T12). In a path two dots mean *one folder up*, and Google
  Drive takes them in the name of a file. So a copy of a file called `../notes.txt` was written beside the folder
  that it is in, or outside the folder that the copies go into. In a folder that is shared, somebody else can
  choose such a name. A file that stood there was not written over. Those dots are underscores now, and no
  address is made with them any more, whatever account the name came from.

## [0.2.0-alpha.56] - 2026-12-30

Until now, what a relative and an owner are told when a connection stops was tested with the
servers replaced. The nightly run on the test stack takes a password back at its own Nextcloud for
it now, once halfway a relative's own link and once on an owner's own account. Building that found
three mistakes which every other test had passed, and this release mends them.

A new account that no longer lets Ownpace in is said at once, also long after the first copy (0150
T1). Until now a pass with only a few new items marked each of them as failed and ended as if all
was well: nothing on *Accounts*, no mail, and after five tries each item waited for somebody to
decide about it.

A relative's own link asks no more for a password they have just given on it (0176 T4). After the
owner had pressed *Ask again*, it asked on for thirty days. After a connection that stopped by
itself, it asked on until a pass with the new password had finished, which for a large mailbox
takes days. *Accounts* said the same of an account that its owner had just reconnected. What was
typed was stored and worked, each time. And when an owner asks again for both accounts of a
migration, both are asked for: connecting the first took the other off the link before.

A deploy of the hosted service is one command from the hold to the last check (0187 T8). It waits
for the hold, counts the site's visits, deploys and checks, and it stops at the first thing that is
not well. The runner, the hold and the check from outside stay by hand.

The terms say what a year keeps of a plan somebody chose (0189 T21; 0139): it applies in every
month of that year, also when nothing runs, until they lower it. The three legal texts no longer
list each change under the same number. They keep version 1.0, on the owner's word, so nobody is
asked to accept again.

The library that sends the service's own mail, nodemailer, goes from 11.2.0 to 11.4.1 (0119).
Nothing changes in how a mail of the service looks or arrives.

This release adds no migration of the ledger and no managed one, and no job schema version (49),
pg-boss version or identity provider version moved. A deploy of it over alpha.55 or alpha.54 is
reversible. **A deploy over alpha.50, alpha.51, alpha.52 or alpha.53 is one-way**, by alpha.54's
three migrations: the way back is the copy the deploy takes before it. After a way back to
alpha.55, an *Ask again* pressed on this version has to be pressed once more.

### Changed
- **The nightly gate finds this night's mails, and looks for the new ones** (0144 T8, 0189 T22). The
  managed gate closes an organisation of its own every night and asks its mail catcher whether the
  operator was told. That organisation had the same id every night, and the catcher keeps older
  mails, so one of those could answer when nobody was told. Each run now makes its own, and a guard
  reads every search the gate makes for that. The gate also looks for the mail that an organisation
  is closed, to its own owner, and for the mail that a migration is finished. The mail that a grace
  period ends tomorrow has a test of the morning job as it runs, on a real database and over SMTP.
- **The terms say what a year keeps of a plan you chose** (0189 T21; 0139). If you chose a higher
  plan yourself for a year paid ahead, that plan applies in every month of that year, also in a
  month in which no migration runs, until you lower it. *Billing* and the pricing page said so
  already, and section 8 of the terms did not. The version stays 1.0.
- **The legal texts say what changed when their number changes** (0189, small finding o; 0139). The
  privacy policy, the terms and the Alpha conditions listed each change since the launch under
  version 1.0. Those lists are gone. The date at the top still says when a text last changed, and
  a new version will say what is new in it.
- **A deploy of the hosted service is one command from the hold to the last check** (0187 T8).
  `deploy-day.sh` asks the check before until the hold is ready, counts the site's visits, deploys,
  waits ten minutes and asks the check after. It stops at the first thing that is not well, and says
  whether anything was moved. A deploy with no way back but the copy has to be asked for with
  `--one-way`. The runner, the hold and the check from outside stay by hand.
- **The nightly gate walks a relative's one link, from the first grant to a password that stopped
  working** (0176 T4, 0179 T3 and T4). It still made the two kinds of link from before alpha.54. Now
  one link asks, is the person's page, and does not ask for what they stopped. It asks when the owner
  presses *Ask again*, and by itself when the password stops working, which the gate does for real at
  its own Nextcloud.
- **nodemailer 11.4.1** (0119). The library Ownpace sends its own mail through, five releases on. A
  message with a screenshot costs it less work, an address with letters outside ASCII is read in
  linear time, and a long subject is encoded. Two security notes in these releases are about settings
  given as one web address, which Ownpace never does.
- **The nightly gate presses an owner's *Reconnect*** (0094 T5). It takes a password back at its own
  Nextcloud, sees *Accounts* say that the sign-in there ended, replaces the password as the button does,
  and sees the migration carry on. Until now that promise had been tested with the server replaced.

### Fixed
- **A new account that no longer lets Ownpace in is said at once, also long after the first copy**
  (0150 T1). When the password of the new account was changed, or its access was taken back, a pass
  with only a few new items marked each of them as failed and ended as if all was well. Nobody was
  told that the sign-in had ended. After five tries each item waited for somebody to decide about it,
  and still did once the account was connected again. Now the pass stops at once and says so: on
  Accounts, by mail to the organisation's owners and admins, and on a relative's link, which asks for
  the account again. Once it is connected, everything that waited is copied. It was so since alpha.1.
- **A password just given on a relative's own link is not asked for again** (0176 T4). After *Ask again*, a
  typed password stayed on the list of what the link asks for, for thirty days. And after a connection
  that stopped by itself, the link asked on for as long as the first pass with the new password ran.
  *Accounts* said the same of an account that was just reconnected. What a link asks for again is named by the
  account now, no longer by the migration, which has two.

## [0.2.0-alpha.55] - 2026-12-30

The third step of workplan 0189 begins: what a bill counts and when it stops, and mails that say
who and what. With it come the last parts of the second step: the words that follow the one link in
the legal texts, the last two guides, and Apple's export asked for in Apple's words.

A month in which no migration runs costs nothing (T21). The pricing decision (ADR-0014) says that
what was copied sets the least a month bills, and that this ends with the last migration. That end
was never built. It is now: what was copied counts again from the first migration that starts,
*Start* says so before the press, and *Billing* says how paying stops. A plan somebody chose rests
in such a month too, and counts again with the next migration, unless a year was paid ahead for it.
Then it goes on for that year: the owner's answer of 2026-12-29, which amends ADR-0014. No plan is
drawn as the chosen one, on the pricing page or at *Start*. While the 14 days to withdraw run, the
card to withdraw stands right under the usage, and every order button says that the price includes
VAT. A GB is 1,024 MB for the plans, the data limit and the invoice too, as it was for every size
on a screen, so one mailbox reads the same on every line. The plans' words are the same, and each
of their GB holds a little more. The owner chose that unit on 2026-12-29, which amends ADR-0014.
Nothing is charged during the Alpha, so no tester was billed by an old rule.

A mail's subject says who and what (T22): who invites and to which organisation, whose connection
to which account expired, whose first copy is done. The first-copy mail ends with the person's page
and the summary with the app's address, and a link to the app pasted in a chat shows its name and
one plain sentence. Three mails are new, on the owner's yes of 2026-12-29, all three to the
organisation's own owners and admins. A migration is finished: whose it is, what was not copied,
and that the old account is better kept for now. An organisation is closed: until when it can be
reopened, and on which day its data goes. A grace period ends tomorrow: which kinds of data stop
being copied, and where to choose. A long name in a subject is cut between two characters, as every
shortened text is now (0178): an emoji at the cut could be halved, which a mail shows as a question
mark in a box and the database refuses to store.

When a provider no longer accepts Ownpace's own application, which every account connected with a
button uses, that is said as a fault on our side (0182 T10). Until now it read as a sign-in that
ended, so each organisation would have been mailed to press *Reconnect*, in vain. At Microsoft that
day has a date, and the daily watch on it is red in the last week now (0142). Before, it opened an
issue a month ahead and stayed green to the last day.

A relative's password box keeps what was typed when no answer came, as it did when the server could
not be reached (T15). A person's report says once, under its title, which language its files are in
(T16). The Box guide and the export-archive guide open with what you need, what you press and what
you see at the provider, so every guide does now (T19). In *Start a migration*, Apple's export of
iCloud Drive and photos is asked for in Apple's words and waits in a folder of its own,
*Apple-export*. It was told in Google's words before, and with both exports ticked neither could be
read.

The privacy policy, the terms and the Alpha conditions say *a link* where they said *grant link*
(0176 T10). The privacy policy also says that the same link is afterwards the person's own page,
for how long, and that it asks for an account again when a connection stops by itself. All three
keep version 1.0, on the owner's word, so nobody is asked to accept again.

alpha.54 was tagged on 2026-12-29 and was not deployed before this release was folded, so whoever
deploys this one over alpha.50 gets alpha.51's, alpha.52's, alpha.53's and alpha.54's changes with
it.

This release adds no migration of the ledger and no managed one, and no job schema version (49),
pg-boss version or identity provider version moved. A deploy of it over alpha.54 is reversible. **A
deploy over alpha.50, alpha.51, alpha.52 or alpha.53 is one-way**, by alpha.54's three migrations:
the way back is the copy the deploy takes before it.

### Changed
- **The legal texts say *a link*** (workplan 0176 T10). The privacy policy, the terms and the
  Alpha conditions said *grant link* for the link you make for a person. The app calls it *a
  link* since alpha.54, and now they do too, in English and in Dutch. The privacy policy also
  says that the same link is afterwards the person's own page, for ninety days or longer if you
  extend it, that it asks for an account again when a connection stops by itself, and that we
  keep the day until which it asks. The Alpha conditions say which link to send to somebody who
  wants to follow a migration. The versions are still 1.0, and each list of changes under *Last
  updated* has it.
- **A relative's password box keeps what was typed when no answer came, and a person's report
  says once which language its files are in** (0189, F27 and F23). The box was emptied after an
  answer that never came. It keeps what was typed now, masked, as it did when the server could
  not be reached. And a person's report said *The file is in English.* beside every download.
  It says once, under its title, *What you download is in English.* That line is for a reader
  of Dutch.
- **The Box and export-archive guides start with what you need** (0189 T19). The last two guides
  open with the same five short parts as the others. Box has no button, so its guide says first
  that an app is needed, which a Box administrator authorises, and which four things you then
  fill in. The export-archive guide says first how Google's photos come along: the tick box in
  *Start a migration*, what to press at Google, and where to put the export.
- **Apple's export is asked for in Apple's words** (0189, small finding s). In *Start a
  migration*, the tick box under Apple's tile set up a migration that waited *for the Takeout
  export*, said to ask Google *with only Google Photos ticked*, and named the folder *Takeout*.
  Each sentence now names whose export it is, and Apple's export has a folder of its own,
  *Apple-export*. With both exports ticked, both were sent to one folder, where neither could
  be read. A card's line says *Waiting for the export*.
- **A month in which no migration runs costs nothing** (0189 T21). What you copied sets the
  least a month bills, and that held after everything was finished: 200 GB copied and nothing
  running still billed Small, every month. A month in which no migration ran bills nothing now,
  as the pricing decision says. What was copied counts again from the first migration that
  starts. *Billing* says how paying stops, and *Start* says what a start brings back before
  you press it. Nothing is charged during the Alpha, so no tester was billed.
- **No plan is drawn as the chosen one** (0189, small finding p). The pricing page drew *Small*
  with a coloured edge and the only filled button, on a page that says it does not steer you.
  Every plan's card is drawn alike now, and the page still opens on yearly. Past your plan,
  *Start* asks which way you want, and the way that costs money had the only filled button too.
  Both ways have one shape. The order button after it is still the filled one.
- **Billing, for when paying starts** (0189, small finding q). While your 14 days to withdraw
  run, the card to withdraw stands right under your usage. It stood under the invoice form, far
  down the page. Each order button now says *The price includes VAT*, under the sentence that
  names the money. And two notes about your data limit said a plan's English name on a Dutch
  screen. They say *Klein*, *Middel* and *Groot* now.
- **One unit for a size: 1,024 MB is 1 GB** (0189, small finding q; ADR-0014). Sizes on a screen
  counted 1,024 MB to a GB, and the plans, the data limit and the invoice counted 1,000. So one
  mailbox read 3.2 GB on one line and 3.4 GB on the next. Everything counts by 1,024 now. A
  plan's words are the same, 150 GB, 500 GB, 1.5 TB and 6 TB, and each of those GB holds a
  little more than it did. Gmail's daily limit is the same number of bytes and reads 2.3 GB a
  day, where it read 2.5. For the operator, `ceilings` reads `15TB` as 15,360 GB.
- **A mail's subject says who and what** (0189 T22). An invitation names who invites you and
  the organisation. The mail about a migration that stopped names whose connection to which
  account expired, where it said *a migration needs you* for every one. The first-copy mail
  says whose first copy it is. That mail now ends with the person's page, and the summary with
  the app's address. And a link to the app pasted in a chat shows its name and one plain
  sentence, in English and in Dutch.
- **A plan you chose yourself rests in a month in which nothing runs** (0189 T21; ADR-0014). Such
  a month cost nothing for what you had copied, and still billed a plan you had picked, until you
  lowered it. The picked plan rests now too, and counts from the first migration that starts. If
  you paid a year ahead for it, it counts all year, and the question above the order button says
  so. *Billing* says which it is, and *Start* says when a start makes your plan count.
- **A long name or message that is cut ends in a whole character** (0178). Where Ownpace shortens
  a text, an emoji at the very end could be cut in half. A mail's subject then ended in a
  question mark in a box, the draft to unsubscribe from one sender could not be opened, and the
  answer of an account's test could not be saved. A text is cut between two characters now. And a
  request that holds half a character is refused as one the service cannot read, where it could
  end as a fault on our side.
- **A mail says that a migration is finished** (0189 T22). When somebody ends the last data type
  of a migration, the organisation's owners and admins get a mail. It says whose migration it
  is, how much was not copied, not to close the old account yet, and on which page the report
  is. It says so too when that person has another migration that is not finished. The
  self-hosted edition already sent such a mail, and it uses the same words now.
- **A mail says that your organisation is closed** (0189 T22). Its owners and admins get it when
  one of them closes the organisation, or when we do so because they asked. It says who closed
  it, until when it can be reopened, on which days the data goes, and which access only they can
  end. That list used to stand on a page that nobody can open after the erasure. For the
  operator, the support page says whether that mail went.
- **A mail says that a grace period ends tomorrow** (0189 T22). After a switch a migration goes
  on copying for 72 hours, and then it stops by itself. Its owners and admins heard of that
  afterwards. They get a mail on the morning before now: for which data types, at what time,
  what happens when nobody chooses, and where to choose. It is said once for each period.
- **A refusal of Ownpace's own application is said as ours** (0182 T10). An account connected with
  a button uses Ownpace's application at that provider, and at Microsoft the secret of that one
  ends on a date. From then on each such migration would have said that the connection had expired.
  Its organisation would have been mailed to press *Reconnect*, which is refused in the same way,
  and its passes would have slowed to one a day. Now it is a fault on our side: nobody is mailed,
  the pages say that there is nothing to change, and copying carries on by itself once we have put
  it right. An appliance shows the provider's own words, as before.
- **The daily watch on end dates turns red in the last week** (0142). It keeps an issue open from a
  month before a certificate, `security.txt` or the Microsoft client secret ends, and its runs
  stayed green to the last day. With fewer than 7 days left the run now fails, every day until a
  later date is read.
- **minimatch 11.0.28, past a new advisory** (0119). ESLint uses it to match file names, and
  nothing that ships does. Its two dependencies move with it.

## [0.2.0-alpha.54] - 2026-12-29

The second step of workplan 0189, and one link for a person's whole journey: connecting an account
on a phone, *Start a migration*, a pause, the pages *Deleted in the old account* and *Could not be
copied*, a relative's pages, the report on paper, questions and answers that a screen reader says,
the cards of *Add an account*, the list of steps before a switch, and guides that open with what
you need. With it the mail library's new major release, and the appliance's embedded database one
release on. Folded a third time on the day it was made: neither of the first two folds was tagged,
because the owner chose twice to put more in this release before its tag.

Connecting an account on a phone (T11). A box no longer makes an iPhone zoom in, and it shows the
keyboard that fits. After the provider's window the answer stands under the button and in view,
and a sign-in that was not finished says so. Where Google asks three times, the address is typed
once and the lines about the button stand once. On the Accounts page a refused test can be tested
again, *Setup steps* opens a tab of its own, and *Delete* asks first (T12).

*Start a migration* remembers its screens and its answers for the tab, and never a password (T13).
Google Docs, Sheets and Slides come along as files that can be edited unless a person chooses
otherwise: the owner's decision of 2026-12-27, which amends ADR-0046. A migration that exists
keeps the formats it has. The last screen always says which format each kind arrives in, with one
press to change it there, and it holds nothing back: the owner's wish of 2026-12-28. A paused
migration that copied before starts again at once (T14). On *Deleted in the old account* and
*Could not be copied* the rows come first, keeping is one press, and the answer that cannot be
undone asks a second one.

A relative's pages fit a phone with an address of an ordinary length, and with large text (T15).
After an answer the sentence stands at the password box and the focus is back in it. After *not
reachable* the box keeps what was typed. The form that makes a relative's link asks for the
member's phone number too, where none was given, and neither the name nor the number is required. A
migration's page that cannot be read says which cause, and one that is not there says so with the
way back (T16). The report can be printed, or saved as a PDF: the page as it is read, in the
reader's language, without the menu and the buttons. A person's report prints every migration of
that person at once. The download stays beside it.

A question in two presses is heard before its yes (T17). On *Finish* the question takes the
keyboard's focus, so a screen reader reads it, and after the yes the line that says what happened
is read too. A button that asks twice took its question back after five seconds. It now waits until
the person leaves it, presses Escape or presses somewhere else. On *Deletions*, *Moves* and
*Failures* a row says what a press did, and the keyboard goes on to the next row where it fell back
to the top of the page. With the text twice as large on a phone, the step buttons of *Start a
migration* no longer cover each other and the report's counts no longer run together. The bar at
the top scrolls away with the page once it would take more than a fifth of the screen. What has the
keyboard's focus is outlined in Windows' forced colours, and on the site the sentences grow with
the browser's text size. A box to type in has an edge that can be seen: a darker grey on every
field. It changes a look, so it waited for the owner, who agreed to it before it merged. *Sync now*
and *Pause* say what they did in a line under the migration, and keep the keyboard. The sharing
checklist and *Add an account* keep the keyboard too, and say how a press went. *Sign in* asks the
sign-in page for the language chosen in the app, and a line under it says that you sign in there
and come back. During the Alpha the form that invites somebody says what the Alpha's conditions
ask, in their own words, and blocks nothing (T18). The list a person reads before Start names six
more things that stay behind, which the site's *Known limitations* page named alone: a mailbox's
filter rules, signatures and out-of-office replies, a calendar's colours and notifications, a
file's earlier versions, comments and stars, single files somebody shares in Google Drive, two
files of one name in one folder, and team folders in a business Dropbox. The site's *Leaving* pages
are held to that list. No code that copies changed.

A person gets one link (0176 T4). While an account of theirs waits it asks, and afterwards it is
their own page, for ninety days. It is never used up, so nobody opens a link a week later and reads
that it no longer works. A sign-in through it lands on a page that can be opened again (0189 T15).
When a connection stops by itself, as Google's does after about seven days during the Alpha, the
person's own link asks for that account again, and a member can press *Ask again* or *Extend the
page* beside it. After a person's own stop the link asks nothing for that account by itself. A link
sent before keeps working until it expires. This amends ADR-0035, on the owner's decision of
2026-11-26. The other screens, the refusals and the guides say *link* where they said *grant
link*. An invitation says who invited, under the organisation's name (T18).

The list of steps before a switch says what is true (T1). *Confirmed* is *Optional* until something
was read back, where it said *Done* once the check had passed. Sharing is worked right after the
switch, as ADR-0032 says: before it the step asks for the list, which is read from the old account,
and the panel on *Finish* says the same. The owner chose that on 2026-12-29, with the rule beside
the question. *Add an account* shows what a family needs first (T12): five cards, one of them
Google's, and the rest under *More ways to connect*. The number beside *Needs you* counts only what
stops (T18), and says deleted and moved items beside it as what can wait. A line whose copy is
complete says *All 412 copied*, one Google file is called by its own name, and a count of one is
said as one.

The browser no longer keeps who is signed in (T18): its storage holds one random mark for each
sign-in, and a page loaded again asks the server. *Sign out* forgets what was typed in *Start a
migration*. A person can be deleted from their page, as the privacy policy already said. *Team*
and a new link fit a phone of 320 pixels (T20), and the tab says which page it is (T17). The
accessibility statement lists what is known and not fixed. All guides but two open with what you
need, what you press and what you see at the provider (T19).

nodemailer 11.2.0 refuses an entry that is no address, where release 10 repaired it into one. The
forms Ownpace hands it were tried against it first. When a recipient of a mail gets none, the log
now says so, with counts and no address. A recipient of a mail is one address and nothing else
(0119): `NOTIFY_TO` and `REPORT_MAIL_TO` hold addresses alone, an entry with a name beside it gets
no mail, and the start-up line says how many do not. PGlite moves to 0.6.4 with its dump tool, PostgreSQL 19.0
both, so a data directory needs no carry-over.

The privacy policy no longer says that a person reads what arrives at its contact address. And its
line about the pages of the people you send a link to names both places where a member gives a name
and a phone number: *Team & organisation*, and the form that makes a link. Nothing new is stored.
The three legal texts list, under *Last updated*, what changed since the Alpha opened. And the
privacy policy says two things more: that the page of an invitation names who invited, and what a
link shows while it asks a person to connect an account. All of it keeps version 1.0, on the
owner's word each time, so nobody is asked to accept again.

alpha.53 was tagged on 2026-12-28 and was not deployed before this release was folded, so whoever
deploys this one over alpha.50 gets alpha.51's, alpha.52's and alpha.53's changes with it.

This release adds one migration of the ledger (0080) and two managed ones (0081 and 0082), and
all three only add. No job schema version (49), pg-boss version or identity provider version moved
since alpha.50. **A deploy of this release over alpha.50, alpha.51, alpha.52 or alpha.53 is
one-way**, by those three migrations: the way back is the copy the deploy takes before it.

### Changed

- **Boxes a phone can fill** (0189 T11). On a phone every box you type in has letters of 16
  pixels, so an iPhone no longer zooms in when you tap one. A box for an address shows the e-mail
  keyboard, and a box for a server shows the one for web addresses. Neither starts with a capital
  or corrects what you type. A password box is no longer marked as a new password, so a phone
  stops offering to make one up. *Show* beside it lets you check what you typed, on *Add an
  account* and *Replace credentials* as on a relative's own card. On the Dutch screen the example
  in the address box is *naam@voorbeeld.nl*.
- **The privacy policy no longer says that a person reads what arrives** (0139). Under its contact
  address it said *"A person reads what arrives there."* and *"Een mens leest wat daar
  binnenkomt."* The owner had those words taken out of four other places in alpha.53, and of the
  policy too: *"Yes, remove it from both"*. The policy stays version 1.0, on the owner's word
  (*"Privacy policy stays on 1.0"*), so nobody is asked to accept again. The five working days
  and the GDPR's one month stay.
- **The answer after the provider's window, in view** (0189 T11). Back from Google, Microsoft or
  Dropbox, the line that says you signed in stands directly under the button, and so does the
  result of the test. On a phone both were out of sight, under five lines about the button. The
  page brings them into view when they land. After a no at the provider, or a window you closed,
  the page said nothing. It now says: *"The sign-in at Google was not finished. Nothing was
  saved. Press Connect with Google to try again."* Once the test has answered, the line that
  said it was being tested goes.
- **One address for the Google cards** (0189 T11). Where Google asks for mail and files apart, you
  sign in three times. Each card asked for the address again, and said the same four paragraphs
  about its button. The address is typed once now. The later cards say *Same address as above*,
  with a tick you can take off. The paragraphs stand once, above the cards. One line says how
  often and for what: *"You sign in at Google three times: for calendar and contacts, for email,
  and for files. It is the same account each time."* On a phone the screen is 150 words shorter.
- **Three traps on the Accounts page** (0189 T12). A test that is refused saves the account all the
  same. The button then said *Added*, greyed out, and nothing could test again. It says *Test
  again* now, and the result says first: *"Saved, but the sign-in does not work yet."* However
  often you test, the list keeps one account. *Setup steps* opens a tab of its own, so what you
  typed stays. And *Delete* asks first: *"Delete {name}? The saved sign-in is deleted here, and
  its access at the provider is revoked where that is possible."*
- **PGlite 0.6.4, with its dump tool pglite-tools 0.5.4** (0119). The appliance's embedded database
  moves from 0.6.3 to 0.6.4, PostgreSQL 19.0 both, so a data directory needs no carry-over. The
  dump tool moves with it, as each release of the tool names the one PGlite it pairs with. The
  appliance's end-to-end suite ran on it, with a data directory that the previous release wrote
  and this build opened, and so did the Windows payload.
- ***Start a migration* remembers** (0189 T13). Each screen is a step in your browser's history.
  The phone's own Back goes one screen back, where it left for Migrations and threw your answers
  away. A reload stays on the screen you were on, with what you answered. A password is never
  kept: after a reload its box is empty. After *Set up* there is no way back to these screens,
  and the screen says so before you press: *"If something is not right, delete the migration on
  the Migrations page and set it up again."*
- **Google Docs, Sheets and Slides come along unless you choose otherwise** (0189 T13, ADR-0046
  amended). *Start a migration* started each kind on *Leave behind*, so they stayed in Google
  unless you found four boxes under *Files*. It now starts each kind on a format you can edit:
  Microsoft Office, and `.svg` for a Drawing. You can still choose another format, or leave a
  kind behind. Where the last screen names a kind that stays behind, the choice now stands under
  that sentence, and a new choice counts the files again. A migration you already set up keeps
  the formats it has. Its own page can change them.
- **A paused migration starts again at once** (0189 T14). *Pause* is one press, and the way back
  was a page with *Start* greyed out until a count was in, fifteen minutes at most. A migration
  that copied before is now headed *Continue this migration*, and *Start* is open as soon as the
  page is. The count is still taken and shown. The first start of a migration is as it was: it
  follows its count.
- **On *Deleted in the old account* the rows come first, and keeping is one press** (0189 T14).
  The page opened with three things that delete and 120 words before the first row. Now the rows
  stand first, under *"Doing nothing is safe. The copy stays."* and a press *Keep all copies*.
  What deletes stands under the rows, with *What a delete does* folded beside it. On *Could not
  be copied* the answer for all rows stands under them, says *"This cannot be undone."* and asks
  a second press, and each row says *"It is still in your old account."* The list and the summary
  mail now say *deletions to look at*, where they said *to confirm*.
- **The last screen always says which format Google's documents arrive in** (0189 T13). Since
  *Start a migration* starts each kind on a format, the count named nothing, and the last screen
  named no format at all. Now it says under the count what each kind arrives as, for example
  *"Google Docs, Sheets, and Slides arrive as Microsoft Office files (.docx, .xlsx, and .pptx)."*
  One press under it, *Change the format*, opens the same choice there, and a change is counted
  again. It only informs. *Start* waits for nothing of it. A Dropbox migration says the format of
  its Paper docs the same way, and *Review and start* says it too.
- **A relative's pages fit a phone with an address of an ordinary length, and the password box
  is ready for the next try** (0189 T15). A sentence that held an address of 45 characters kept
  its line as wide as the address, and a phone of 390 pixels zoomed out to fit a page of 480. Now
  such a word breaks. With large text a label stood beside its value one letter to a line. Now
  the value goes under its label where the two do not fit. After an answer the sentence stands at
  the password box, and the focus is back in it. After *not reachable* the box keeps what was
  typed, masked again. After every other answer it is emptied, as before.
- **The form that makes a relative's link asks for your phone number too** (0189 T15). A
  relative's page offers a number to check, and the form asked for your name alone: the number
  was asked on *Team & organisation*. Now the form asks for both where you have given none, and
  says what each is for. Neither is required.
- **A migration's page that cannot be read says which cause** (0189 T16). It said *"Could not read
  this migration's details. Try again"* for a migration that is not there, for a fault of ours
  and for no network alike. A migration that is not there now says so, with the way back to
  *Migrations*, and offers nothing of it. Every other failure says the server's own sentence,
  with the reference to quote for a fault of ours.
- **The report can be printed, or saved as a PDF** (0189 T16). The report's page offered a
  Markdown file in English to keep. It now has *Print or save as PDF*, which prints the page as
  you read it, in your language. The sheet carries the report alone, with no menu and no
  buttons. The download stays beside it, and in Dutch it says that the file is in English. A
  person's report has the same press, for every migration of that person at once.
- **A question in two presses is heard, and waits for you** (0189 T17). On *Finish*, the question
  about ending or keeping a data type now takes the keyboard's focus, so a screen reader reads it
  before its yes. After the yes, the line that says what happened is read too. A button that
  asks twice, such as *Delete it here too*, took its question back after five seconds. It now
  waits until you leave it, press Escape, or press somewhere else.
- **Answering a row keeps you in the list** (0189 T17). On *Deletions*, *Moves* and *Failures*, a
  press on a row put a keyboard back at the top of the page, and a screen reader said nothing
  of what the press did. Now the row says it, and the keyboard goes on to the next row. A
  screen reader also says which item a row's buttons belong to.
- **Larger text and forced colours** (0189 T17). With the text twice as large on a phone, the
  step buttons of *Start a migration* no longer cover each other, and the report's numbers no
  longer run together. The bar at the top scrolls away with the page once it would take more
  than a fifth of the screen. In Windows' forced colours, what has the keyboard's focus is
  outlined. On the site, the sentences grow with the text size you set in your browser.
- **A box to type in has an edge you can see** (0189 T17). The edge of a text field was a pale
  grey that many people cannot tell from the page. It is a darker grey now, on every field.
- ***Sync now* and *Pause* say what they did** (0189 T17). *Sync now* on the Migrations list
  said nothing once you pressed it. It now says that a pass was asked for. *Pause* says that
  the migration is paused and what that means. Both keep the keyboard where you were.
- **The privacy policy names both places where you give your name and number** (0139, 0189 T15).
  It said that the pages of the people you send a link to show a name and a phone number you gave
  under *Team & organisation*. The form that makes a link asks for both too, the number since
  this release. They are saved in the same place and shown on the same pages, and nothing new is
  stored. The line in §4.6 now says *under Team & organisation or where you make a link*, in both
  languages. The policy stays version 1.0, on the owner's word (*"The privacy policy sentence:
  ok"*), so nobody is asked to accept again.
- **The sharing checklist and *Add an account* keep the keyboard** (0189 T17). On the sharing
  checklist a press put a keyboard back at the top of the page, and a screen reader said nothing
  of what the press did. The buttons now stay while a press is on its way, and then the keyboard
  is on the line that says how it went. A folder says why when a press for all of it was
  refused. *Add an account* does the same: its form takes the keyboard when it opens, and how
  the test went is said.
- **The sign-in page comes in your language** (0189 T18). *Sign in* now asks the sign-in page
  for the language you chose here. A line under the button says that you sign in on that page
  and come back.
- **The invite form says what the Alpha asks** (0189 T18). During the Alpha the form on *Team*
  says, above its boxes, what the Alpha's conditions ask: invite nobody else, and send a
  progress link to somebody who wants to follow a migration.
- **The list before Start says more of what stays behind** (0189 T18). Six things that the
  site's *Known limitations* page names are now also in the list you read before you start. A
  mailbox's filter rules, signatures and out-of-office replies. A calendar's colours and
  notifications. A file's earlier versions, comments and stars. Single files somebody shares
  with you in Google Drive. Two files of one name in one folder. And team folders in a business
  Dropbox. The site's *Leaving…* pages list them too.
- **You can delete a person** (0189 T18). The privacy policy says a person's name, their email
  address for links and how their pages speak to them are kept until you delete that person.
  No screen could. The last card of a person's page now can. It asks first, and says what goes
  and what stays: what you entered goes, the links you made stop working, and the migrations
  stay as they are, under *Not with a person yet*.
- **Team and a new link fit a small phone** (0189 T20). On a phone of 320 pixels the boxes on
  *Team*, and the box that shows a link you have just made, were wider than their card, and the
  phone zoomed out to fit them. Each is as wide as its card now. In a report, the address of
  your provider's own settings breaks inside its card.
- **The Google, Microsoft and Apple guides start with what you need to connect one account**
  (0189 T19). What you need, what you press, what you will see at the provider, what to do
  when it does not work, and how to stop. No code, and under 400 words. What an administrator
  needs comes after it, as it was.
- **The tab says which page it is** (0189 T17). A page that does not exist, an invitation and
  the screen with the conditions said *Ownpace - Sovereign Data Migration* or *Migrations* in
  the tab, also in Dutch. Each says its own name now. So does each screen of *Start a
  migration*, and a person's page and report. A guide's tab says which guide it is, where
  each said *Help*.
- **A count of one is said as one** (0189 T18). The Check page said *1 email items are in the
  old account*, a report *1 old copies of moved items removed*, and the tick before Start
  *(1 files)*. Each says one as one now. Five lines that wrote *file(s)* or *day(s)* have a
  sentence for one and a sentence for many.
- **The Soverin, Infomaniak, Nextcloud and Cirrux guides start the same way** (0189 T19). What
  you need, what you press, where you make or find the password at the provider, what to do
  when it does not work, and how to stop. No code, and under 400 words.
- **So do the guides for Dropbox and for any other provider** (0189 T19). The guides for IMAP,
  JMAP, CalDAV, CardDAV and WebDAV say where you find the server's name and make an app
  password at your own provider. And each Google card's part of the Google guide points back
  to the short start.
- **A recipient of a mail is one address, and nothing else** (0119). `NOTIFY_TO` and
  `REPORT_MAIL_TO` hold addresses alone, with commas between them. An entry with a name before
  the address, as in `Jan <jan@example.org>`, was read as that address, and an entry with a
  semicolon in it as two. Such an entry gets no mail now. The line at start-up counts it, and
  the log says how many recipients got no message. If a setting of yours has a name in it,
  write the address alone. The sender, `NOTIFY_FROM`, keeps both of its forms.
- **The privacy policy, the terms and the Alpha conditions say what changed since the Alpha
  opened** (0189 T18). Their words changed under version 1.0 on some days after 22 December,
  and the pages did not say so. Each now lists those days under *Last updated*, with what
  changed, in English and in Dutch. The version is still 1.0, and nobody is asked to accept
  again.
- **A line whose copy is complete says *All 412 copied*, and one Google file is called by its own
  name** (0189, small findings e and r). A line said *412 of ~412* of a copy that was complete.
  Once a first pass is in, the copies are the whole total and nothing failed, is tried again or
  waits, it says *All 412 copied* / *Alle 412 gekopieerd*, and *1 copied* for one: on a member's
  card, on a migration's page and on a relative's own page. And the tick before Start read *1
  Google Docs (1 file)*. It says *1 Google Doc* / *1 Google-document* now, and likewise for a
  sheet, a presentation, a drawing and a Dropbox Paper doc. The site's four pictures of a
  person's page were taken again.
- **A sign-in through a link lands on a page you can open again, and an invitation says who
  invited** (workplan 0189 T15 and T18, F24 and small finding i). A relative who signed in at
  Google, Microsoft, Dropbox or Cirrux through a link ended on a page that answered once: pull to
  refresh, and it said the sign-in could not be finished. The sign-in now ends on their own page,
  with *Thank you, that is done* on top for an hour, its address for keeping and *Copy link*. With
  accounts left on the link they land back on the link, which says which account is connected and
  how many are left. Their page says under *The access you gave* what the permission the provider
  recorded allows, for as long as it stands. The page where an invitation is answered says who
  invited: the address the inviter signs in with, and the name they gave before it. Two
  migrations, one in each chain. Ledger 0080 keeps what a sign-in recorded and when, and a
  trigger holds both to the sign-in they were written with. Managed 0081 keeps who invited with
  the open invitation. Both only add.
- **The privacy policy says that the page of an invitation names who invited** (0189 T18). It
  said that the mail tells an invited person who invited them. The page where they answer says
  it too now, so the policy says so, in one sentence, in English and in Dutch. The version is
  still 1.0, and the list of changes under *Last updated* has it.
- **The browser no longer keeps who is signed in** (0189 T18). Its storage held your name,
  address and role until you signed out, also on a computer that others use. It holds one
  random mark for each sign-in now, which says that somebody signed in and not who. A page you
  load again asks the server who you are before it shows anything. What an older version kept
  is removed the first time this one loads. And *Sign out* forgets what you had typed in *Start
  a migration*.
- **The accessibility statement lists what we know does not work yet** (0189 T17). It said the
  site and the app do not meet the standard in full, and under *Known gaps* that no problem was
  known. It lists five now, in English and in Dutch: the site's phone menu and the Escape key,
  the smaller text of a link made for one migration, one English name in a Dutch report, one
  table that is too wide on a narrow phone, and text at twice its size on a phone.
- **Add an account shows what a family needs first** (0189 T12). The page listed fifteen cards,
  sorted by technique, so somebody who looked for their provider met *Via the Graph API*. Five
  cards come first now, and the rest are under *More ways to connect*. One of the five is
  Google's, where there were five Google cards, and its line says what it covers on this
  service. The page asks whether this is the account you are leaving or the one you are moving
  to, where it asked *Source or destination?*. And the card for any other mail provider is
  called *Another mail provider*, as in *Start a migration*.
- **You are asked for the list of your shares before you switch, and to share again right after**
  (0189 T1). *Finish* said to carry the permissions across before the switch, while the button that
  shares works only after it (ADR-0032). The list of steps and *Finish* say one thing now. The list
  is read from the old account, so *Sharing* needs you while there is *No list yet*. With a list it
  waits: *3 for after the switch*. From the switch on it needs you until each share is settled. The
  list of steps also says at once what you just did on a step's own page.
- **Confirmed is a choice until something was read back** (0189 T1). That step said *Done* in
  green once the check had passed, though nothing was read back, and its button starts a job of
  hours. It says *Optional* in grey now, with *Not needed to switch. Takes hours.* It is *Done*
  once a read-back has finished.
- **The number beside *Needs you* counts only what stops, or what waits for your answer** (0189
  T18). It also counted deleted and moved items, which stop nothing, so it grew whenever
  somebody tidied their mailbox. Those are said beside it in small grey words now: *3 can wait*
  in the menu, and *3 deleted or moved items can wait* on Migrations and on a person's page,
  with the way to them. In the steps before a switch, Deletions and Moves say *Can wait* where
  they said *Needs you*.
- **One link for a person's whole journey** (workplan 0176 T4, the first part; ADR-0035, amended).
  A person was sent two addresses: one that asked and then said it would not work again, and
  one that showed how far the copying was. A person's page now makes one link. It asks for each
  of their accounts once, and afterwards the same address is their own page. You choose how long
  they can connect: 1, 7 or 30 days, thirty first. The page works for ninety. The two sections on
  a person's page are one, *A link for {name}*, and its list holds every link of theirs, each
  for what it is. After a person stopped an account themselves, their link asks nothing for it:
  it lists the account without a button and says why. A new link from you does ask again, and
  the screen says so when you make it. A grant link or a progress link sent before keeps working
  until it expires. *Start a migration* no longer waits for a link to be used up, which the one
  link never is: it reads which of its migrations still wait for the person. When the member
  who made a link is removed, it stops asking, and it stays the page of somebody who gave
  access, where *Stop copying* stands. Managed migration 0082 adds the date until which a link
  asks. It only adds. Not in this part: the link asking
  again by itself when a connection stopped by itself, *Ask again* on the same link, and the
  guides and legal texts that still say two links.
- **A link asks again by itself when a connection has stopped** (workplan 0176 T4, the other
  half; ADR-0035, amended). Google ends a sign-in after about seven days while its application
  is in testing. Until now that meant a new link for the person, made and sent by you. Their own
  link now offers the same steps again for that account, for as long as their page works. Their
  page says the connection has stopped and that it is mended there. You make nothing: tell them
  to open their link. Beside a person's link there are two new presses. *Ask again* opens the
  asking on the link they have, for thirty days: after they stopped an account themselves, or
  when the date to connect had passed. *Extend the page* gives their page ninety days from that
  moment. A new link made while every account is connected asks nothing now, and says so. Seven
  sentences that told you to make a new grant link say this instead: on Accounts, on a person's
  card, on a migration's page, in two refusals and in the mail about a connection that ended.
  A grant link or a progress link sent before does not ask again. For that person you make a
  new link once, and each sentence says so: *If that does not work, make them a new link.*
- **The words follow the one link** (workplan 0176 T10 and T15, step C). Where a screen, a
  refusal, a guide or the site said *grant link* for the link you now make as *a link*, it says
  *link*. On Accounts, for example: *Waiting for Anna: they sign in themselves, with their
  link.* The Google guide no longer says that a link is spent once every account is connected.
  It says how long a person can connect, that the same link stays their own page for ninety
  days, and that it asks again when Google ends the sign-in. The tester guide says what to do
  when Google asks again for a family member's account: they open their own link once more.
  Links sent before keep their names, such as *A grant link, sent before.* The three legal
  texts are not changed.
- **The privacy policy says what a link shows while it asks** (0176 T4). One link now asks a person
  to connect their accounts and is afterwards their own page. While it asks, it shows the account's
  address and who sent the link, and section 7 says so, in English and in Dutch. The version is
  still 1.0, and the list of changes under *Last updated* has it.

### Fixed

- **A recipient that got no mail is said in the log** (0119). A mail to several recipients is
  sent when one of them takes it. When the mail server refused another, or an entry was no
  address, nothing said so. The log now has one line for it, with counts and no address.

### Security

- **nodemailer 11.2.0** (0119). The library Ownpace sends its own mail through no longer repairs
  an entry that is no address. It refuses it. Until its release 11, text after an address, an
  address inside quotes or an address where a name stands were made into an address, sometimes
  another mailbox than it looked like. Now such a recipient gets no mail while the good recipients
  beside it get theirs, and a sender that is no address, or a list without one, fails the send.
  The forms Ownpace hands it were tried first, and arrive as they did: a bare sender, a name in
  quotes before an address, a list of recipients and a reporter's reply address.
  Release 11.2.0, taken right after 11.1.0, also reads one kind of login challenge from a mail
  relay in linear time.

## [0.2.0-alpha.53] - 2026-12-28

The words of the first step of workplan 0189, and two security releases of libraries the product
runs mail through. Folded a second time on the day it was made: the first fold was not tagged, and
the sentences of that step came in after it.

One thing has one word. What happens to mail and files is *kopiëren* on a member's screens too,
as on a relative's pages, and the stage reads *Wordt gekopieerd* (T8). In English a *pakket* is a
*plan*, on the screens, in the mails, on an invoice's line, on the site and in the conditions,
where it was a *tier* or a *package*. The terms and the privacy policy keep version 1.0 for it,
on the owner's word. The Dutch no longer follows the English where a Dutch reader would say it otherwise:
no sentence opens with *Kon*, one person is never *zij*, and what somebody did stands in the
perfect. The guides say the screens' words. The menu has *Privacy and conditions*, which says
which version of each text was accepted and on which day (T6). The yes mail opens in the owner's
own words.

The sentences one by one (T10). The long dash leaves the screens' sentences, and two thoughts are
two sentences. A relative's pages, connecting an account and Start, a migration while it runs,
the answer after a press, what erasing covers, the mails, and getting in and Billing say one
thought at a time. A test that could not find out says *Not measured: …*, and the page that ends
a sign-in says once that nothing was stored. A sentence the owner wrote or chose changed with the
rest, and its pull request lists it. The no mail, the recommendation card and the page after a
request no longer say that a person reads what is sent: the page says, in the owner's words,
*Uw aanvraag wordt beoordeeld, veelal binnen een dag.*

imapflow 2.15.2 is that library's security release of 2026-12-23: an IMAP server that somebody
enters as their own could stall or crash the process that reads it. nodemailer 10.6.11 hardens
how a mail address is read. With them come Node 26.15.1, in the images and in the Windows
payload, and Dependabot's weekly group.

alpha.52 was tagged on 2026-12-28 and was not deployed before this release was folded, so
whoever deploys this one over alpha.50 gets alpha.51's and alpha.52's changes with it.

No migration of the ledger and no managed one, and no job schema version (49), pg-boss version or
identity provider version moved since alpha.50. **A deploy of this release over alpha.50,
alpha.51 or alpha.52 is reversible**; over alpha.49 it is one-way, by alpha.50's four migrations.

### Added

- **Privacy and conditions, in the menu** (0189 T6). After the yes at the gate, the three texts
  stood in no menu, and nobody could see what they had accepted or when. *Privacy and conditions*
  sits by *Sign out*. Its page links each text in your language and says under it *You accepted
  version 1.0 on December 28, 2026.* The day is the record's own. `GET /api/me` now sends when
  each text was accepted (`acceptedAt`), beside its version.

### Changed

- **What happens to mail and files is *kopiëren*, on a member's screens too** (0189 T8). One
  screen said *er wordt niets gemigreerd vóór Starten* beside *3,2 GB te kopiëren*, and a reader
  hears in *gemigreerd* that the mail goes away. The stage reads *Wordt gekopieerd*, the count
  *gekopieerd*, the hold *Het kopiëren is gepauzeerd*. *De migratie* stays the name
  of the thing, and *migreren* what a person does as a whole. English says *copied* where it
  still said *migrated*. Billing's own numbers keep the conditions' word. The home page's
  picture of the app is taken again, with the new word.
- **Dutch that followed the English, said as a Dutch reader would** (0189 T8). No sentence opens
  with *Kon* any more: *Het is niet gelukt om deze persoon te laden.*, and a label does without
  a verb, so the page of failures is *Niet gekopieerd* and the report's column *Niet meegekomen*.
  One person is no longer *zij* or *hun*: *Typ eerst het adres van Anna.* What somebody did is
  in the perfect: *U hebt Ownpace om toegang gevraagd.*, *U hebt zich aangemeld als …*. A
  migration is *nog niet aan de beurt*, and *de persoon van wie het account is* stands where it
  said *degene die gemigreerd wordt*. Only the Dutch changed.
- **The guides say the screens' words** (0189 T8). A guide stands beside a screen in the app, and
  the guides still said *bron*, *doel* and *bestemming*, in English *source*, *target* and
  *destination*, and *gemigreerd* for a copied file. They say *het oude account* and *het nieuwe
  account*, *gekopieerd*, and in Dutch *verbinden* for connecting an account. The part *IMAP als
  bron* is *IMAP voor het oude account*, and links to it keep working. The Accounts page keeps
  the names of its two lists, and a guide quotes them.
- **The yes mail opens in the owner's own words** (0189). Its first Dutch sentence reads *"U hebt
  Ownpace om toegang gevraagd, en bent toegelaten."*, as the owner wrote it on 2026-12-28. It said
  *"… gevraagd. Het antwoord is ja."* The mail for somebody who came in with a code already ended in
  *"U bent toegelaten."* The English keeps its two sentences.
- **Node 26.15.1 in the four images and in the Windows payload** (0119). The patch release of
  2026-12-17 in the LTS line: mends in `url`, `util` and `zlib`, and no security fix named.
  Dependabot proposed it for the images (#2581). The payload's `node.exe` moves with it, held to
  the sums of the release's signed list, which was checked with the pinned keys.
- **Dependabot's weekly group of twelve** (0119, #2583): axios 1.23.0, croner 11.2.1, vite 8.4.6 with
  rolldown 1.6.0, @vitejs/plugin-react 6.4.0, typescript-eslint 8.77.0, TanStack Query 5.108.9,
  lucide-react 1.96.0 and zustand 5.1.1, beside the two under *Security*. Each is more than three
  days old. Two are left for a pull request of their own: the PGlite tool 0.5.4, which wants a
  newer PGlite than is installed, and nodemailer 11, a major that refuses malformed addresses
  where 10 repaired them.
- **The long dash leaves the screens' sentences** (0189 T10). A dash joined two thoughts in 75
  texts. They are two sentences now, or a list after a colon: *"Showing the newest passes only.
  Older ones exist but are not listed."* A receipt reads *"Removed for good. Ownpace cannot
  bring it back."* The note about a message without a Message-ID ends its bold part with a
  full stop. The name a new migration is given keeps its dash, because it is a name.
- **A relative's pages, one thought at a time** (0189 T10). A link that cannot be used *no longer
  works*, and the page says it in three short sentences. Under the heading with those words the link
  page shows the rest, and a screen reader still hears the whole sentence. What nobody there can
  mend ends: *"You cannot fix this yourself. Please tell the person who sent you the link."* The
  sign-in line reads *"Google tells Ownpace which address signed in. Only that account will work."*
  In English a question followed by *Then* is one sentence: *"If you do not know the password, stop
  here and do this together with {who}."* The informal Dutch follows each change.
- **Connecting an account, one thought at a time** (0189 T10). A test that got no answer says *"Er
  kwam binnen 20 seconden geen antwoord. Het account is wel bewaard. Test het later opnieuw."* In
  English a question followed by *Then* is one sentence: *"If this is the right account, press
  {button}."* The line about somebody else's accounts says in English what the Dutch says: *"They
  connect their own accounts, so their passwords never reach you."* Three Dutch lines called the
  button *Test*, and it reads *Testen*. They say *"Testen controleert ze."* now, and so do three
  guides.
- **While it runs, one thought at a time** (0189 T10). The line under *Pauzeren* reads *"Alles
  blijft staan, en met Controleer en start gaat u later verder."* What somebody did is in the
  perfect: *"Iemand heeft deze verwijderd na het kopiëren."* Under a hold each fact has its own
  sentence: *"Scheduled copying starts again on its own once the update is done."* The page of a
  migration says *Vergelijk de twee accounts*, where it still said *systemen*. After *Set aside* the
  answer reads *"Set aside. Nothing was done with it. If things stay as they are, the question may
  come back."*
- **After a press, the answer in plain words** (0189 T10). *Acknowledged.* reads *"Choice
  recorded."*, and a retry says *"The count of attempts is reset for 3 items. The next scheduled
  pass goes through everything again and tries them once more."* One item has its own singular, and
  no answer says *item(s)*. After the switch the queues say *"You have switched over for Calendar.
  From then on, what happens in the old account removes nothing in the new one."* The button outside
  the Alpha reads *Keep copying, at the same tier*.
- **What erasing covers, without the dashes** (0189 T10). The page after closing an organisation
  says what erasing never touches. Each sentence keeps every reassurance and loses its long dash and
  its capitals: *"What we erase is our record of the migration, not the copies themselves."* It says
  *your own account* where it said *your own system*. The line above the closing form reads *"Als u
  sluit, stopt de dienst voor iedereen in deze organisatie."*
- **The mails, one thought at a time** (0189 T10). The mail about a connection that ended says
  *"Tijdens de Alpha stopt Google een verbinding na ongeveer zeven dagen. Dat is normaal. Er is
  niets stuk."* and *"Ga in de app naar Accounts en kies bij dit account 'Opnieuw verbinden'. De
  migratie gaat dan verder waar die was gebleven."*, as the screens say it. After a rollback it
  reads *"If you changed the MX record for your mail, change it back yourself. Ownpace does not
  change DNS."* The digest's Dutch footer says *"Open de app om te zien wat u kunt doen."*
- **Getting in and Billing, in plain English** (0189 T10). A page that has a newer version says
  *"There is a newer version of this page. Reload the page to go on. Anything you have not saved yet
  will be lost."* Outside the Alpha, Billing's line under its title reads *What you use and what you
  pay*, and after a pick *"Done. You now have Small's pace and data room, and each month you pay at
  least the Small price."* The request form's hint is one sentence: *"A guess is fine, because your
  package follows what you actually copy."*
- ***Not measured: …*, in one shape** (0189 T10). A test of an account that could not find something
  out said *"Unmeasured — the probe was refused: …"* in fifteen sentences. Three already said *"Not
  measured: …"*, in a tester's words. All of them do now, and in Dutch *"Niet gemeten: …"*. The long
  dash is gone from every sentence of the screens. What was measured before keeps its words until
  the next test.
- **The page after a sign-in says *Nothing was stored* once** (0189 T10). After a sign-in with
  another account it said so in the reason, and again in the line under it. The line under it says
  the rest now: *"Your link still works."* Where the reason does not say it, the page says *"Nothing
  was stored. Your link still works."* The same in Dutch, formal and informal.
- **A *pakket* is a *plan* in English** (0189 T8). English had three words for it: *tier* on
  Billing and in the mails, *package* on the request form, and *plan* on the site. The owner chose
  *plan*. Billing says *Pick a plan*, the request form asks *Which plan looks right?*, and Finish
  says *Keep copying, on the same plan*. The mails and the server's answers say it too. A new
  invoice's line reads *the plan you picked*. An invoice made before keeps its words. Dutch did
  not change.
- **The site and the conditions say *plan* too** (0189 T8). The pricing page opened with *Plans
  are counted in people* and said *You may choose a higher tier* eight lines on. Its twelve places
  say *plan* now, and so do the home page's *All four plans, in full*, the gift page and the
  description a search result shows. The English conditions say *plan* where they said *tier*,
  eleven times, and the privacy text says *the plan you named*. Both stay version 1.0, on the
  owner's word, so nobody is asked to accept again. The Dutch texts said *pakket* all along.
- **The no mail, the recommendation card, the request page and the accessibility page no longer
  say that a person reads what you send** (0177, 0189). The mail closed *"Reply to this email. A
  person reads it."* and *"Beantwoord dan deze e-mail. Een mens leest uw antwoord."* The owner:
  *"that is over the top: ofcourse a human reads mail."* It now closes with the request to reply.
  The card's help line reads *"Or write to {support}."* and *"Of schrijf naar {support}."* The
  page after *Send request* said *"Een mens leest elke aanvraag, dus het kan een paar dagen
  duren."* It says, in the owner's words, *"Uw aanvraag wordt beoordeeld, veelal binnen een
  dag."*, and in English *"Your request is reviewed, usually within a day."* The accessibility
  page keeps *"We aim to answer within five working days."* and *"We streven naar antwoord binnen
  vijf werkdagen."*

### Security

- **imapflow 2.15.2, its security release of 2026-12-23** (0119). Its notes say that an IMAP server
  could stall or crash the process that reads it, with short answers that name millions of
  messages, and that one of its limits did not hold for every kind of answer. They name services
  where people enter their own IMAP host, which is what Ownpace is. The library now bounds what
  such answers cost. Ownpace asks nothing new of it: a move is read by whether it was done.
- **nodemailer 10.6.11** (0119), the last of four patch releases of 19 to 22 December that all
  harden how a mail address is read: text that could be taken for two mailboxes, or for another
  one than it looks, now names no mailbox. Ownpace sends its own mail through it.

## [0.2.0-alpha.52] - 2026-12-28

The first release after a review of the site and the app as a family tester meets them, in Dutch
and English on a phone, held against the privacy policy and the other statements (0189). The
owner asked for that review on the day alpha.50 went live, and for its first step to be built at
once. The review found that the product keeps its two promises on the screens: nothing is deleted
at the old account, and the person decides when to switch. What lets it down is the joins between
the screens, where a screen speaks the system's language or says nothing. So this release is
words and order, with almost no new behaviour. A style note and a guard hold every new sentence
to one thought (T9). A password box says which password a provider wants, and the form says what
becomes of a typed password (T4). The page before Start says what a start does (T3). A sign-in
that Google ended reads *Needs you* and says where it is mended (T2). The Check page speaks the
reader's words, and Finish says what switching over means and what stays (T1). A relative's
pages say what Ownpace does, what a spent link is and how long a sign-in may take (T5). The
screen that asks for the yes says the Alpha's facts in five lines, closing an organisation says
what stays longer, and Billing during the free Alpha reads as a measurement (T6).
The page after a request says what a waiting person needs, and five pale buttons say why they
are pale (T7). And one thing has one word (T8): the two places are *the old account* and *the new
account* on every screen, and what acts there is *the provider*. In Dutch an account is
*verbonden*, the test phase is *de Alpha*, and the choice of who signs in names the person.
Two findings that the first step left alone are mended with it: a link opened where nobody is
signed in ends on its page, and going backwards with the keyboard nothing takes focus under the
bar.

Each of these changes lists its sentences in its pull request, the old words beside the new, and
lists apart the sentences the owner wrote or chose. The owner's rule for those is *"Change them,
list them"* (2026-12-27), so that any of them can be put back.

alpha.51 was tagged on 2026-12-27 and not deployed: the owner chose to have these changes first.
So whoever deploys this release over alpha.50 gets alpha.51's changes with it.

No migration of the ledger and no managed one, and no job schema version (49), pg-boss version or
identity provider version moved since alpha.50. **A deploy of this release over alpha.50 or over
alpha.51 is reversible**; over alpha.49 it is one-way, by alpha.50's four migrations.

### Added

- **A guard that counts how the sentences sound** (0189 T9).
  `scripts/one-thought-then-a-full-stop.unit.test.ts` reads every area of the dictionary in both
  languages, the mails, the site's copy and pages, and the guides. For each file it holds how many
  texts carry a long dash, a semicolon, a colon that joins two sentences, a sentence of more than
  twenty-five words, a Dutch sentence that opens with *Kon*, *u heeft*, or a word in capitals. A
  number only goes down, and a new file starts at nothing.

### Changed

- **Ten sentences where trust is asked are written again, one thought at a time** (0189 T9). A
  review of the site and the app found that what the words say is good, and that in places their
  shape gives them away: 102 texts on the screens with a long dash, 294 with a semicolon, and
  Dutch translated mark for mark from the English. The owner said yes to a style note of eleven
  lines, `apps/web/src/i18n/VOICE.md`, and the first ten sentences follow it in both languages.
  The box on a person's link page no longer says its aside between dashes: *"Read-only. Ownpace
  cannot delete or change anything in your account. You sign in to Google yourself, on Google’s
  own page. Nobody else sees your password. The organisation does not, and Ownpace does not
  either."* A copy that
  waits for an update or for a provider's daily limit says what happens next, and says once that
  nothing is lost. The site's first paragraph and three of its cards changed, among them the card
  that said *"It is a move, not a copy"* on a site whose first sentence says that Ownpace copies:
  it reads *"It keeps copying until you switch"*. No word stands in capitals for stress any more,
  on the screens or in the mail that a check did not pass, and the Dutch says *u hebt* everywhere.

- **A sign-in that Google ended no longer reads as a failure** (0189 T2). Google ends a sign-in
  after about seven days while Ownpace's application there is in Testing. A person's card then
  said *Failed* in red, with no reason, and a tester who leaves Google read that about once a
  week. The chip now says *Needs you* in amber, in Dutch *Wacht op u*. Under the migration the
  card says what happened: *"Google ended the sign-in, so copying has stopped for now. Nothing is
  lost. Reconnect and it carries on where it was."* Its link is named *Reconnect* and opens
  Accounts, where that account's button says the same word. For an account a relative signed in
  to through their link, the card says to make them a new link and links to where that is done.
  *Failed* stays for what did fail. A migration's own page shows the same chip.
- **The Accounts page names no button a row does not have** (0189 T2). The row of an account its
  person signed in to has no *Reconnect*, and its line about a sign-in that ended said to press
  it. It now says to make that person a new grant link, and links to their page, which brings the
  card that makes one into view.
- **A relative's first screen says what Ownpace does, in three short sentences** (0189 T5). It
  said *"Ownpace leest daar alleen"*. To somebody asked for the key to their mail, *leest* is the
  frightening word. It reads: *"Ownpace only makes a copy. It does not delete or change anything
  there. You can stop it whenever you like."* Where the member makes the link, the line under
  their own name says what the name is for.
- **The second day's link says what it is** (0189 T5). A relative who taps their link again, to
  see how it is going, read under *Connect your account* that it cannot be used and to ask for a
  new one. The heading now says *This link no longer works*, and one sentence follows: if
  permission was already given through it, nothing is wrong, and their own page is at the address
  they got afterwards. A progress page that no longer opens says that the access can be ended
  without it, at the person's own provider.
- **Ten minutes at the provider, said before the button** (0189 T5). The server waits ten minutes
  for a sign-in to come back. Two screens earlier the page says there is no hurry, and somebody
  who took longer was told it had failed. The screen before the button says it, with the number.
- **The page after the sign-in fits a phone, and opens the person's own page** (0189 T5). The
  address a relative is told to keep could not break, so the page was wider than the phone. It
  breaks anywhere now, and a button above it opens the page: *Open your own page*.
- **The screen that asks for the yes says the Alpha's facts in five lines** (0189 T6). It asked
  for a yes to three texts of some thirteen thousand words together, and showed none of what is
  in them. Above the texts it now says, under *In short*: it is free, there are no backups so
  keep the old account, the Alpha lasts a few weeks and its end comes by mail at least 7 days
  ahead, what happens to somebody who does not accept the conditions that follow, and that what
  was copied stays at the new provider. A test holds each line to the conditions' own sentence,
  in both languages. Under the buttons the screen says what *Not now* does.
- **Closing an organisation says that a few things stay longer** (0189 T6). The form said that
  what we keep is erased on the day chosen, and the answer to the press said when the erasure
  completes. Section 9 of the privacy policy keeps a few things longer, such as the sign-in
  service's history and support mail. The form now names what goes on that day, says that a few
  things stay longer and that section 9 lists them, with the policy beside it. The answer to the
  press says it too. A test holds the form to the policy's rows.
- **After *Send request* the page says what a waiting person needs** (0189 T7). It said thank
  you and that an answer would come by mail, and then the Alpha's welcome, which read as *you
  are in*. It now says where the answer goes, that a person reads every request so it can take a
  few days, and that a yes brings a link to make the account. It offers the form again, and it
  is still there after a reload. The welcome has left that one state.
- **The request form shows the address back before the press** (0189 T7). Once an address is
  typed, a line above the button repeats it and asks to check it, as the door for a code does.
  What is kept, and for how long, stands above the button too, in the page's own text size.
- **The *Experimental* fold says what the Alpha conditions say** (0189 T7). It said *"needs more
  testing"*, which reads as tested somewhat. The conditions say that it was never used with a
  real account of that kind, and the fold now says that, in the app and on the site.
- **The door for a code says in its own words that Yes or No is still to choose** (0189 T7). The
  browser's own bubble pointed at a radio one pixel wide. And what a yes does, that the address
  goes on Google's list for the test phase, is said under the question before the press.
- **A relative's progress page names what is copied** (0189 T7). It said *email, calendar and
  files* whatever was asked. It names the kinds of that person's migrations. Under an account it
  says that Ownpace reads it, and for whom, and no longer names an organisation the person may
  never have met.
- **Five pale buttons say why** (0189 T7). *Add person*, *Create grant link*, *Save this
  schedule*, *Invite* and *Close the organisation…* each say under them what comes first.
- **A calendar's right is said in words on the sharing checklist** (0189 T7). A Dutch page showed
  `read-write` and `reader (group)`. It reads *mag wijzigen (read-write)*.
- **Two Dutch sentences say what their English says** (0189 T7). *Een probleem melden* promised
  an answer *zo snel mogelijk*, a speed the English and the conditions do not promise. And the
  Alpha paragraph of both mails ended on *"voordat u iets verwijdert uit uw oude systeem"*
  where the English says to keep the old account. It now says that too.
- **The choice of who signs in names the person, in Dutch** (0189 T8). *Zij zelf, met een link*
  stood on a screen that had just asked for one name. Dutch has no *they* for one person, so it
  read as *she herself* or as several people. It reads *Anna zelf, met een link*, and *Die
  persoon zelf* until a name is typed. The Dutch setup guides name the choice as it now reads.
- **One word for connecting an account, and one name for the Alpha** (0189 T8). An account is
  *verbonden* on every screen, where some sentences said *gekoppeld*. The test phase is *de
  Alpha* in the app, on the site's top line and in both mails, where some said *de Alpha-fase*
  beside it. A new guard keeps the words that went from coming back.
- **The old account and the new account, on every screen** (0189 T8). The two places a
  migration is between had six words in each language: *system*, *source*, *destination*,
  *target*, *new home* and *provider*. The place is *the old account* or *the new account*
  now, and what acts there is *the provider*. 163 sentences of the screens changed, and the
  server's sentences that a screen shows as its own. The chips on Deletions read *Reported by
  the old provider* and *In the old account's bin*. The Accounts page keeps its two lists,
  *Sources* and *Destinations*. Text the server writes in English only, such as the report and
  *Technical details*, still says *source* and *target*.
- **Billing during the free Alpha reads as a measurement** (0189 T6). A tester opened Billing and
  read *"Not needed while your tier is free: nothing is invoiced."* at the top, where it had lost
  the form it speaks of, and under it *Small · €5.00 per month · €30.00 for a year*. A person
  afraid of a charge reads a price under the word Billing. The line now ends: *"This page shows
  what you use. It is not a bill."* A paid tier's name stands without a price beside it, and one
  sentence under it says what this use would cost after the Alpha, by the month and by the year.
  The invoice form sits in a fold under its own *"Not needed"*, shut until somebody gave details.
  The sentence the owner chose for the top on 2026-09-24 stays on that card.
- **Keeping a data type copying costs nothing during the Alpha, and says so** (0189 T6). On
  Finish only the safe choice came with money words: a tier that does not fall, and billing for
  twelve months. That pushed towards the final one. During the Alpha the panel says the same
  two facts about deleting and changing, then *"During the Alpha this costs nothing."*, and its
  button reads *Keep copying*. Outside the Alpha the words are as they were.
- **A password box says which password many providers want** (0189 T4). The cards for another
  mail provider, the DAV servers, Soverin and Nextcloud asked for *Password* and said nothing
  under it. A normal password came back as *"The server did not accept these sign-in details"*,
  and the frightened answer was to type it again. Under the box now: *"Many providers want an app
  password here, not the normal password."*, and in its fold what an app password is. After a
  refused sign-in on such a card the form adds what to do if that was the normal one.
- **Where a member types a password, the form says what becomes of it** (0189 T4). The notice
  stood beside the Google, Microsoft and Dropbox buttons only. Under a password box, on Accounts,
  in *Start a migration* and in *Replace credentials*: *"We store it encrypted, and no screen
  shows it again. Whoever runs Ownpace's server could technically read it. Delete the account
  under Accounts and our copy is gone."*, with the privacy policy beside it.
- **The sign-in window ends in words a screen still uses** (0189 T4). Its last page said
  *"Handing the result back to the wizard"*, and no screen has been called a wizard since the
  flow replaced it. It says *Signed in* and that Ownpace carries on in the tab the person came
  from. After a no at the provider it says that the sign-in was not finished, that nothing was
  saved, and which button to press in that tab. A sign-in that was used already, which is where a
  refresh of that page lands, is told what holds either way: if it worked it did, and if not,
  nothing was saved. The page behind the window says *"Signed in. The account is being saved and
  tested."* where it said *"Consent received"*.
- **Before Start, the page says what a start does** (0189 T3). The two screens with a Start
  button said what they hold a person to, the counts and the limits, and nothing of what Ownpace
  promises. Above the button now: *"Ownpace copies what is listed above to the new account. You
  can close this page. The copying carries on. Nothing is deleted in the old account, and it keeps
  working until you close it yourself."* Where mail is copied it adds that new mail keeps arriving
  there, and that whoever writes to that address notices nothing until the switch. It ends with
  *"You can pause whenever you like."* The page a start lands on says once that it started, and
  that copying usually begins within a few minutes.
- **A paused migration says what paused means** (0189 T3). Under its lines: *"Nothing is copied
  until you start again. What was copied stays."*
- **A line that is still copying says when it last moved** (0189 T2). *"1,204 of ~2,000 · last
  active 4 minutes ago"*. The count alone read the same four minutes after a pass as a day
  after it.

- **The Finish page says what switching over means, and its buttons say what ends** (0189 T1).
  For weeks a card says *Ready to switch*, and on the page where it happens no button said the
  word. *End email* read as ending the mail to somebody afraid of losing mail. The page now opens
  with what switching over means: the new account comes into use, nothing is deleted in the old
  one, and there is no hurry between the steps. Each press names what it does to the copying:
  *End copying email* and *Keep copying email*, in Dutch *Kopiëren van e-mail beëindigen* and
  *E-mail blijven kopiëren*. The sentences on Check, on the address pages and in the report that
  name the button follow it.
- **Ending a data type says what the check said** (0189 T1). A data type could be ended while its
  check had failed or had never run, on the same question as after a pass. The question now opens
  with it: *"No check has run yet, so nobody has compared the two accounts. Run the check first
  (step 1)."*, and likewise for a check that did not pass, is not enough to finish, or runs now.
  The yes is then *End copying email anyway*, outlined and not filled. It is said and not
  blocked: the mail is still in the old account.
- **After the last press the page says what stays and what is left to do** (0189 T1). One grey
  word changed, *Ended*. A data type now says that its copying has ended, that what was copied
  stays and that nothing was deleted in the old account. A finished migration says what is still
  the reader's own to do for mail, links the guide *Your address changes*, and says not to close
  the old account yet, and that the report says how the access Ownpace has is taken back.

- **The Check page says its four last findings in the reader's words** (0189 T1). A Dutch check
  that had passed listed under *Problemen (2)*: *"2 calendar item(s) exist on target but not
  source"*. Four findings the check writes had no sentence of the screen's and were shown in the
  server's English. Each has one now, in both languages: items that are in the new account and
  not in the old, with the three ways that comes about, content that could not be compared for
  want of a fingerprint, nothing sampled, and a sample the new account answered nothing for.
  Where nothing found is an error the heading says *What the check found*. The sample reads *50
  of 50 the same*, and a size has its unit.
- **A step page says where it is in the list** (0189 T1). Each of a migration's seven step pages
  says *Step 5 of 7* beside its way on. Finish, which has no next, says that it is the last and
  links back to the list.

### Fixed

- **A link opened where nobody is signed in ends on its page** (0189). The mail *a migration
  needs you* links Accounts, a person's page or a migration's page. Opened on a phone that was
  never signed in, it went to the sign-in page without a word and, after the sign-in, to the
  list of migrations. The page that was asked for is kept for that tab now. The sign-in page
  says *Sign in to open the page you asked for.*, and whoever signs in next goes to that page,
  by the sign-in service or by the token box. Nothing is kept for the page a sign-in lands on
  anyway, for the sign-in's own pages, or for somebody who signed out. A sign-in that ended
  keeps its own sentence and its own page, as it has since alpha.42.
- **Going backwards with the keyboard, nothing takes focus under the bar** (0189). The bar with
  the screen's name stays at the top of the window, and so does the site's header. A control
  that took focus above the window was scrolled to the window's top edge, which is under the
  bar: with Shift+Tab a person pressed through stops they could not see. The app now says how
  high its bar is drawn, and what takes focus keeps that distance from the top of the window.
  On the site it keeps the height of the header.

## [0.2.0-alpha.51] - 2026-12-27

Made the day alpha.50 went live. It carries no new feature: it mends what was met and found that
day. The rest of the app's presses were read against their doors, as its forms were the day
before, and four more places are mended where a screen and its door disagreed: somebody going
back to an address they left is told what stands and the way out (0168), the export format can be
changed on the page of a migration through the Drive card (0153), the switch on Deletions is
offered to the owner alone (0019), and the folder press on the Sharing checklist finds a folder
whose name begins or ends with a space (0104). A name refused for a dot between two words, such
as *Fam.Jansen*, is told to put a space after the dot (0093).

For whoever runs a stack: the deploy's own check reads the two switches of *who writes* and holds
them to the privacy policy (0139), and the deploy guide's first step says where an old shell
opens (0187).

No migration of the ledger and no managed one, and no job schema version (49), pg-boss version or
identity provider version moved since alpha.50. **A deploy of this release over alpha.50 is
reversible**; over alpha.49 it is one-way, by alpha.50's four migrations.

### Added

- **The deploy's own check reads the two switches of *who writes*** (0139, 0188). The example
  settings file said to set `OWNPACE_WHO_WRITES` only on a stack whose published privacy policy
  has the section about that list, and to leave `OWNPACE_WHO_WRITES_ACCOUNTS` unset on every stack
  whose policy does not say a list for a mailbox that is in no migration. Nothing read whether
  live did. `settings-check.sh`, which runs after every deploy and once a day, now reads both, in
  the api's and the worker's container, as the code reads them: only exactly `true` is on. The
  first, on, rests on §4.7 standing in both languages. The second, on, is *not as published*
  until the policy says such a list in both languages, which it does not today. Any other word
  is named as one the code does not know. Nothing changes for a stack that sets neither.

### Changed

- **The deploy guide's first step says where an old shell opens** (0187). A `tmux` session left
  from another day opens in the directory it was left in, which may be another checkout. The
  step now says to go to live's checkout after attaching, and that the check before a deploy
  says so in its first line when it is asked from elsewhere.

### Fixed

- **A name refused for a dot alone is told what to do** (0093). *Fam.Jansen*, *St.Jan* and
  *Gebr.Bakker* are names as many write them, and each is refused: a dot between two words is how
  a web address is written, and the rule cannot tell the two apart. The answer was the one
  sentence for every refusal, which names a web address, an email address and a line break, and
  the name holds none of them. Such a name is now told what was read and what to do: *"A dot
  between two words is read as a web address. Put a space after the dot, as in "Fam. Jansen"."*
  That goes for the form that asks for access, for an operator who lets somebody in, and for
  *Rename* on the Team page. What is refused does not change, and a name with something else
  wrong keeps the sentence it had.

- **Somebody going back to an address they left is told what stands and the way out** (0168).
  The table of address changes holds *A becomes B*, and somebody who left A for B goes back: the
  change they ask for is that row the other way round. It was refused with a chain's sentence,
  *"A is changing too, to B. Use B as the new address"*, for a change whose old address is B.
  Nothing can be changed into what they mean: the earlier row has to go, since while it stands
  every pass still writes B where it finds A. The refusal now says that: *"A already becomes B,
  and this would turn that around. To go back to A, remove that address change first."* And the
  step *Your new address* says it before the answer, under the question, where it said nothing
  until Start was refused. The step still takes no row away that it did not add.

- **The export format can be changed on the page of a migration through the Drive card** (0153,
  0125). The page of a migration is told what it reads from in the source account's kind, which
  for the Drive card is written `google_drive`, and the section *Export format for Google files*
  asked a list written `google-drive`. It drew nothing: a migration through the card that carries
  Google's files by default had nowhere to change its format after it was made. The section is
  there now, as it was for a migration through the Google account card.

- **The switch on Deletions is offered to the owner alone, and says so to anybody else** (0019).
  Turning the unattended removal of moved files' old copies on or off is the owner's alone, and
  the two presses were drawn for whoever opened the page. An admin pressed, twice for *on*, and
  read *"Insufficient permissions"*. Somebody who is not the owner now reads whether it is on or
  off and *"Only the organisation's owner can turn this on or off."*, and is offered no press.

- **The folder press on the Sharing checklist finds a folder whose name begins or ends with a
  space** (0104). For a WebDAV source a folder is known by its path, and both editions cut the
  spaces off the path they were sent before looking the folder up: such a folder answered *"This
  migration has no folder group under that container"* at every press, and reloading changed
  nothing. The path is compared as it is stored.

## [0.2.0-alpha.50] - 2026-12-27

Made the day alpha.49 went live, and folded a third time the night after. The fault of that
morning was one of a kind, a screen that fills in what nobody typed and whose own door refuses it,
so every form was read against its door and four more of the kind are mended: renaming an
organisation nobody named (0093), a second move at *Your new address* (0168), replacing a
destination's password without its server's address, on a panel that shows that address and no
longer asks for it (0078), and a folder named after a login with a backslash (0153). The release's
end-to-end run now lets somebody in who asked with an address alone (0179).

It also carries who writes to a mailbox (0188), built behind a switch that is **off**: nothing of
it is on for anybody until `OWNPACE_WHO_WRITES=true` is set on a stack. A list made from an
account that is in no migration yet has a switch of its own beside it,
`OWNPACE_WHO_WRITES_ACCOUNTS` (managed only), because the privacy policy does not say that list
yet. The privacy policy says what a migration's list reads and keeps (§4.7, both languages,
approved by the owner on 2026-12-26), and ADR-0056 is accepted (2026-12-26), with amendments that
wait for the owner. After the owner's first reading of it on the OTA stack, where its switch is on,
a list can be made before and while a mailbox's mail is copied, its screens are those of a list to
work down, and its words are shorter; all of the new words wait for the owner.

Two migrations of the ledger (0078, three tables; 0079, a list gets a key of its own in a new
column, and can hang on an account) and two managed (0079, grants for the system role and a
counted view for the operator; 0080, what the system role's nightly clean-up reads), and an
eighteenth background job, `run-correspondent-scan`. No job schema version (49), pg-boss version
or identity provider version moved since alpha.49. **A deploy of this release over alpha.49 is
one-way**, by those four migrations: the way back is the copy the deploy takes before it.

### Added

- **A guide: your address changes, who to tell and how** (0188). `docs/guides/en/new-address.md`
  and its Dutch, served at `/docs/new-address`: how to make the list of who writes to you by hand,
  what to tell them, what still arrives at the old address, and when to close it. It needs nothing
  that is switched off.
- **Who still writes to a mailbox** (0188; ADR-0056; off by default). For a mailbox you
  are leaving, a page lists the newsletters, shops, services and accounts that wrote to it in the
  last twelve months, and helps you unsubscribe or give them your new address. Before anything is
  read the page says what will be read and kept, and asks for a yes for that mailbox; deleting the
  list takes the yes back. The mailbox is read once more for this, header lines only: who sent a
  message, when, and its unsubscribe lines, never its subject or its text. Written rules sort the
  senders, and no language model is involved. A person who simply wrote to you is not on the list.
  The list holds no link: when you open a sender, its last message is read again and the page shows
  the link that message itself offers, which you open yourself, and none for a sender your old
  provider did not confirm. Ownpace sends nothing. Only the person whose mailbox it is sees the
  list: not an owner or an admin, not a person's link page, and the operator sees two counts. It is
  deleted at the latest 90 days after that mailbox's mail migration has finished. Both editions,
  every plan; on the appliance its owner sets the switch in `.env`.
  The menu names it, *Subscriptions/services*, only once there is a mailbox of yours to make a
  list for, and its page lists your mailboxes; a migration's own page and a person's page lead to
  it too. A large mailbox is read in parts of fifty minutes, one after the other by itself. While
  the service is paused for an update, the reading waits and goes on afterwards.
- **A list of who writes can be made from an account, before it is in any migration** (0188 §12;
  **off** unless `OWNPACE_WHO_WRITES_ACCOUNTS=true` beside the list's own switch; managed only).
  On the *Accounts* page, the row of an account mail is copied from gets *Who still writes to
  this mailbox?*, and the list is made as a migration's is: after a yes, from header lines only,
  with nothing sent. An account is with no person, so its yes also says that the mailbox is your
  own, and only the member who said it sees the list: not an owner or an admin. It is deleted at
  the latest 90 days after that yes, or with the account. When the account is later put into a
  migration of yours, the list goes along into it, with what you marked. Not offered for a
  destination, an account with no mailbox, one that waits for its own person to connect it, or
  in a test organisation. **The privacy policy does not say this yet**, which is why it has a
  switch of its own: the words that would say it, and the change to ADR-0056, wait for the
  owner.
- **On *Accounts*, a mailbox that is in a migration of yours leads to its list too** (0188 §12.4;
  wherever the list is on). The same link, *Who still writes to this mailbox?*, on the account's
  row, to the list that mailbox already has under its migration: one list a mailbox, never two.
  Only the mailbox's own person sees it.

### Changed

- **The privacy policy says what the list of who writes to a mailbox reads and keeps** (0188;
  still version 1.0, by the owner's decision, with no new acceptance step). A new §4.7: only after
  your yes for that mailbox; nine header lines of each message and never its subject or text; one
  line per sender and no link; shown only to you; nothing sent; deleted when you delete it and at
  the latest 90 days after that mailbox's mail migration finished. §2, §4.6, §5, §6, §9 and §10
  each gain its line. English and Dutch.
- **A list of who writes can be made before and while a mailbox's mail is copied** (0188; an
  amendment of ADR-0056 that waits for the owner). Until now a reading waited for the first copy
  of the mailbox's mail, and was refused as *Not started* before that. It waits no longer:
  somebody who wants to tidy up first can. Where the list is offered, a sentence now says when
  it can be made: as soon as a mailbox is in a migration, and afterwards too, up to 90 days after
  its mail migration has finished, while the old mailbox is still there to read. Both editions.
- **The list of who writes, after a review of its screens and its words** (0188 §13; the owner,
  after using it on the OTA stack: *"check if the UX can be better for this new feature, more
  fitting the overall UX of Ownpace. Also revisit the explaining texts: can the be more to the
  point?"*). No migration, no new switch, and no door's shape changed. Both editions; what is
  about an account's list is managed only.
  - **The yes fits the first screen of a phone.** Its notice is five labelled lines, in the order
    of the privacy policy's §4.7 (what is read, what is kept, who sees it, what is sent, how
    long and how it is taken back), where it was six sentences in a list. On managed, the policy
    is linked beside a migration's yes. **The words of a yes changed, so both notices have a new
    value** (`2026-12-26b`, `2026-12-26b-account`): a list that exists keeps the notice its yes
    was given to, and a yes given to the words of before is refused and asked again.
  - **The list is one to work down, as the Sharing checklist is.** A row is one press that opens
    its sender, with a mark before its name that says whether it is settled, where each row
    carried a button of its own, *What can I do?*; a count says how many senders are settled;
    a mark closes its sender and shows at once.
  - **In the shapes the other pages use:** a read that failed is red and one that was refused
    amber, as on the queues; a reading that stopped short is amber; the page's name is no
    longer repeated above its heading, and no heading asks who writes to *…* while the mailbox
    is not known; an account's list has the way back to *Subscriptions/services* above its
    heading; *Delete this list* is in red words, as *Delete* on Accounts is.
  - **Shorter sentences** for when a list can be made, and for a list with no new address
    confirmed. The way through a sender's own mail is said only where its lines offer no page
    to open. All of these words wait for the owner.

### Fixed

- **An organisation nobody named can be given a name** (0093). Somebody let in on an address alone,
  or by a code, has an organisation called after that address until they name it. *Rename* started
  its box with the stored name, and the rename door refuses an address: saved unchanged, or with a
  word added, it was refused. For such a name the box now starts empty, the rule stands under the
  box, and the Team page says once to whoever can rename it that their invitations leave the name
  out. Nothing stored changes.

- **Replacing a Nextcloud destination's password no longer asks for its address again** (0078).
  *Replace credentials* starts from what the account already has, and the address of a Nextcloud
  destination was not among it: the one box that kind requires stayed empty, and the answer was
  *"To continue, fill in: DAV base URL"*. The address is filled in now, for every kind that has
  the box. An address that carries a name or a password before an `@` is never sent back to a
  screen: that box stays empty, as before.

- **A folder named after a login with a backslash is no longer refused at *Set up*** (0153). Where
  two migrations send the same kind of data to one destination, each gets a folder named after its
  account. A login such as `KANTOOR\anna` gave a folder the create door refuses, in English, two
  screens later. The parts are joined with a dash now: `KANTOOR-anna`.
- **A second move takes the earlier address change with it** (0168). Somebody who went from an
  older address to this one, and now leaves this one too, has a row *older becomes this* in the
  organisation's address changes. *Your new address* proposed *this becomes new* beside it, which
  the table refuses as a chain, and nothing started. The step now says before the answer that the
  earlier address gets the new one too, and Start writes that first. It stays confirmed where it
  was and whoever presses Start may confirm it; otherwise it waits for its person, and the check
  says so. Somebody going back to an address they once left is still refused, in the table's
  words.

- ***Replace credentials* shows where the server is, and no longer asks for it** (0078). The
  panel showed a server's address, host and port as boxes, filled in and open to typing, and its
  door stored none of them: a rotation replaces a sign-in, not where the migrations on an account
  are rooted. Another server typed there was checked against the old one and called replaced. The
  three are shown as text now, with one sentence that the server stays and that another server is
  another account, and the door neither asks for them nor reads them.
- **A yes for the list of who writes names the notice its own words are** (0188 §5.2; found by
  the review above). The page sent back whichever notice the server had last named, so a page
  left open across a change of the notice, and asking the server again before the yes, said
  yes under the new notice to the words of the old one. It now names the notice of the build
  that drew it; such a yes is refused, and given after a reload. A guard holds the words of
  each yes to the value of its notice, in both languages. Both editions.
- **The list of who writes no longer says that an address stays the same** (0188; found by the
  owner's first reading on the OTA stack, where the switch is on). A mailbox with no confirmed
  new address was told *Your address stays the same*, also when it was leaving its provider and
  its new address was only not confirmed yet. The page now says that no new address is
  confirmed, and where to confirm one. Both editions.
- **No list of who writes is made once its 90 days are over** (0188). A list is deleted at the
  latest 90 days after its mailbox's mail migration finished, but a yes given after that day
  still made one, which the nightly clean-up then deleted. The yes and the reading are now
  refused (`term_over`), and the page says so beforehand in the place of its buttons. Both
  editions; the list's answer and each mailbox of the first door gain `cannotStart`.

## [0.2.0-alpha.49] - 2026-12-26

A small release, made the night alpha.48 went live, and folded once more the morning after for a
fix. Somebody who asked for access with an address alone can be let in again: alpha.48's rule for
an organisation's name refused the card of every such request (0093). An organisation's name that
is too long is refused before anything reads it (0093). The rest is for whoever builds and
releases Ownpace: a merge to `main` has its checks in under a third of the time, a release is cut
only when every part of them ran and passed, and every merge has a run of its own (0163). No
migration of the ledger and no managed one, and no job schema version (49), pg-boss version or
identity provider version moved since alpha.48. A deploy of this release over alpha.48 is
reversible; **over alpha.46 it is one-way**, by alpha.47's two managed migrations.

### Changed

- **Every merge to `main` gets a CI run of its own** (0163 T16). Merges shared one queue: a run
  waited for the one before it, and a third merge took the waiting run's place, so that commit was
  never built. The commit alpha.48 was cut on waited 18 minutes that way. While CI's push jobs run
  on GitHub's runners, each merge now starts its run at once, and none can take another's place. On
  the self-hosted runner they share the one queue as before. CI only: nothing deployed changes.

- **A merge to `main` has its checks in under a third of the time, and a release waits that much
  less** (0163 T15). A merge ran the unit tests as one job of 29 minutes, and runs on `main`
  followed one another, so the release of alpha.48 waited 38 minutes for its commit's run. A merge
  now runs the unit tests over eight runners and the integration tests over three, as a pull
  request does, and a release is cut only when every one of them ran and passed. The same path
  took 8m12s on the branch that made the change. CI only: nothing deployed changes.

- **A name that is too long is refused before anything reads it** (0093). Two of the expressions
  that hold an organisation's name to its shape take time that grows with the square of what they
  read. The limit of 80 characters already stood before them, as one condition among six. It is a
  statement of its own now, and tests watch that no expression reads a name over the limit. Nothing
  a name may be has changed.

### Fixed

- **Somebody who asked for access with an address alone can be let in again** (0093). The card of
  a request filled its name box with what the request says, their address when they gave no name,
  and sent that back as the organisation's name. From alpha.48 a typed name may not be an address,
  so *Grant access* was refused for every one of them, with the sentence about names. The box now
  starts with what they told us only where that can be a name, and shows in grey what the
  organisation is called when it stays empty. The API takes a request's own words, sent back, as a
  box left empty, and refuses any other address as before. On alpha.48: empty the box or type a
  name, then press *Grant access*.

## [0.2.0-alpha.48] - 2026-12-25

What the day brought after alpha.47's commit was frozen. A pass with nothing new no longer warns
that a listing may be failing (0162): seen on live, in the first test migration from a real
Microsoft account. An organisation's name is held to the shape of a name, where it is typed and
before a mail carries it (0093). The deploy check names the copy a deploy would keep, and says when
that copy is a one-way deploy's way back (0187). A body that one of the small HTTP clients cannot
send is refused, where eight of ten would have sent the request without it (0006): found by reading
the copied code an outside check had counted. No migration of the ledger and no managed one, and no
job schema version (49), pg-boss version or identity provider version moved since alpha.47. A
deploy of this release over alpha.47 is reversible; **over alpha.46 it is one-way**, by alpha.47's
two managed migrations.

### Changed

- **An organisation's name is a name** (0093). The name of an organisation goes into the invitation
  mail, which Ownpace sends to any address an owner or admin names. It was free text: whoever asked
  for access, or renamed their organisation, could put a web address or a sentence of their own
  there. A name that is typed or changed may now hold no web address, no email address and no line
  break, and is at most 80 characters; the form says so in one sentence, in the reader's language.
  The invitation mail reads the name again before it carries it, and leaves out one that would be
  refused today: a name stored before this, or an organisation that nobody named, which is called
  after its owner's address. Nothing stored is changed, and the mail still says who invited.
- **The deploy check names the copy a deploy would keep** (0187). While an update is not proven,
  the next deploy keeps the copy taken before it and takes none of its own. `deploy-check.sh
  before` said that the copy is kept, and not which one: live's deploy of alpha.46 kept the copy
  taken before alpha.45, the evening before. Its `copy take` line now names the copy by the time it
  was taken and its age, and for a one-way deploy its `dry run` line says that this copy is the way
  back. A rollback from it loses what was done since that copy was taken, not since the deploy.
  Neither line stops a deploy. The deploy's own sentences named only the copy it takes; they name
  the one it keeps as well.

### Fixed

- **A pass with nothing new no longer warns that a listing may be failing** (0162). The technical
  log of a pass warned, for any data type that listed a folder, a calendar or an address book and
  read no item from it, that *the listing inside them is failing or they are genuinely empty*. That
  is the sentence for a data type that gets nothing out of any of them. It was also said of every
  pass in which nothing was new, for an account that answers what changed since last time: seen on
  live in a test migration from a Microsoft account, the day after its contacts were copied. Such a
  pass now says *nothing new or changed since the last pass*, and warns of nothing. The warning
  stays for a data type that has never read an item from anywhere.
- **A body a client cannot send is refused, and never dropped** (0006). The connectors' small HTTP
  clients send text: XML to a CalDAV or CardDAV server, JSON to Google's and Microsoft's APIs.
  Eight of the ten held a line that sends a body only when it is text, and sends the request
  without one otherwise: a write that empties what it was meant to change, and reports success.
  The writers for calendars and contacts were among them. Nothing handed any of them a body that
  is not text, so nothing was lost. They now ask one rule, which refuses such a body in a sentence
  and sends nothing, and a reading of the sources refuses a client made without it. An outside,
  read-only check that counts copied code named the copies.
- **The first question of a signed-in page lets go of a request that failed, and of nothing else**
  (0006). Asking where somebody in no organisation belongs, the app let go of anything that went
  wrong, a fault of its own included. The rule that the sign-out behind a failed sign-in follows
  is one function now, and both ask it.

## [0.2.0-alpha.47] - 2026-12-25

What the owner decided on 2026-12-25, built the same day. An organisation's people hold one of two
roles, owner or admin: a member became an admin, and a viewer's access ended (0137). Signing out
ends the sign-in at the API too (0158). The outside probe asks a port on the front what it is,
where it read a list kept by hand (0132). Three decision records say what the product does
(ADR-0006, ADR-0032, ADR-0041). **A deploy of this release over alpha.46 is one-way:** it carries
two managed migrations, 0077 and 0078. No migration of the ledger, and no job schema version (49),
pg-boss version or identity provider version moved since alpha.46.

### Changed

- **The outside probe asks a port what it is** (0132). The probe that looks at live from the
  internet failed whenever a port answered on the front's address that was not on a list the owner
  kept by hand. The front is a shared proxy, which holds ports for others that never reach the
  machine, so each new one cost a red run and a look. A port that answers there is now asked what
  it is, and fails the probe when the answer is one of live's own services: the database, the job
  dashboard, the app, the API, the sign-in service or the status page. Any other answer is a note,
  and the list is gone.
- **Two roles: owner and admin** (0137). An organisation's people could hold four roles, and the
  Team page has offered only owner and admin since September: a member could do what an admin does
  on nearly every screen, and a viewer, called read-only, could change things. Both are gone. A
  member is now an admin. A viewer has no access to the organisation any more, and the links that
  person made have ended; give somebody who should only watch a progress link, which shows a
  migration and can change nothing. A viewer's sign-in account goes as a removed member's does:
  seven days later, unless they are a member elsewhere or an invitation or a request for access
  waits for their address (privacy statement, section 9). Each change is in the organisation's own
  record. The deploy that takes this is one-way.

### Security

- **Signing out ends the sign-in everywhere it could be used** (0158). Signing out cleared the
  browser's cookie and ended the session at the sign-in service, and the token behind the cookie
  went on working at the API until its own time ran out, for anybody who held a copy of it. The API
  now writes a sign-out down and refuses that token from then on, wherever it is shown. Only that
  sign-in ends: the same person signed in on another device stays signed in. The deploy that takes
  this is one-way: it adds a table to the database.

## [0.2.0-alpha.46] - 2026-12-24

One fix, found by the owner on live on the evening alpha.45 was deployed, and six changes made the
night after. A test migration from a Microsoft account copies its marked mail (0162): its listing of
a mailbox read no subject, which is what a test picks mail by, so *Email* said *none found to copy*
whatever the mailbox held. An organisation of one's own that holds nothing gives way when its only
member joins another (0099), the links a removed member made end with their membership (0137), and
the room an operator gives one organisation raises how many migrations it may have (0143): all three
are decisions of the owner's, of 2026-12-24 and 2026-12-25. In *Start a migration* a new account's
form stands under the row that asks for it (0145), the readiness address runs its checks once a
second, however many ask (0178), and the limit on password tests on a person's link can be set
(0174). No migration of the ledger and no managed one, and no job schema version (49), pg-boss
version or identity provider version moved since alpha.45.

### Changed

- **An organisation of your own that holds nothing gives way when you join another** (0099). An account
  belongs to one organisation. Somebody we let in has one of their own from their first sign-in, so when
  their family then invited them, *Join* was refused, and only we could end theirs, by hand. *Join* now
  takes somebody out of their own organisation first, when they are alone in it, nobody is invited to
  it, and it holds nothing: no account, person, invoice, billing details, payment method or
  recommendation given from it. The invitation says so above its buttons, before the press. Nothing is
  erased: the membership ends and is recorded as a removal is, and the organisation stays, with nobody
  in it, on the operator's housekeeping list. In every other case *Join* is refused as before.
- **Removing a member ends the links they made** (0137). A link asks nobody who made it, so one made by
  somebody who was then removed from your organisation worked on until its date: a grant link for up to
  a month, a progress link for up to 180 days. *Remove* on the Team page now switches off every link
  they made that could still be used, in the same step, and says so before you confirm. The progress
  page of somebody who gave access themselves stays, because *Stop copying* stands there, and so do
  the links that others made.
- **In *Start a migration*, a new account's form stands under the row that asks for it** (0145). On
  *Where does it go?* the forms for new accounts stood under all the rows of data types. With four or
  five rows on a phone, a form began a screen below the row whose choice made it. Each form now stands
  under the first row that asks for its account, and every later row that asks for the same one says
  that it goes to the account added above.
- **The readiness address runs its checks once a second, however many ask** (0178 T6). `/api/ready`
  and `/api/ready/scheduler` need no sign-in, and the request limit passes them, so that a status page
  is never refused. Each request ran its own checks: a query, and at the first address a request to
  the identity provider too. Whoever asked often so had the API ask both just as often. The checks
  now run at most once a second and one at a time, and everybody who asks in that second gets the
  same answer.
- **One organisation can be given room for more migrations** (0143 T2). An organisation may have 12
  migrations that are not finished, one number for everybody, and a family of five can need more.
  The only way to give one organisation more was to raise the number for all and start the API
  again. The room an operator gives one organisation (`operator.sh ceilings`) now raises that
  organisation's number while it stands, and *Review and start* says the number it is held to. The
  plan an organisation picked raises nothing: during the Alpha a pick costs nothing.

### Fixed

- **A test migration from a Microsoft account copies its marked mail** (0162). A test migration copies
  only what carries its marker, `[Ownpace-test]` unless another was typed, and it picks mail by the
  subject. The listing of a Microsoft account's mail read no subject, so no message was ever picked:
  *Email* said *none found to copy*, whatever the mailbox held, while the calendars, contacts and tasks
  beside it were copied. The listing is asked for the subject now, by a test migration only. One that
  ran before this reads each mail folder from its beginning once, and copies what carried the marker
  all along. A migration that is not a test was not affected.
- **A limit that could not be set** (0174). How many times an hour one address may have a password
  tested on a person's link is a setting, `GRANT_PASSWORD_TESTS_PER_HOUR`. The API read it, and the
  compose file handed it to nobody, so setting it in `.env` changed nothing. It is handed over now and
  named in `managed.env.example`. Empty is 30, as it was.

## [0.2.0-alpha.45] - 2026-12-24

A small release, with what was found on the evening alpha.44 was deployed. On *Accounts*, the fields
of a new account come right under the provider that was picked, where a phone showed them two or
three screens further down, and a new account no longer starts with the name of the one added before
it (0145). The check after a deploy no longer stops on two things that are right (0187). And the
pricing page's Dutch says *gegevenshoeveelheid*. No migration of the ledger and no managed one, and
no job schema version (49), pg-boss version or identity provider version moved since alpha.44.

### Changed

- **On *Accounts*, the fields come right under the provider you pick** (0145). *Add an account* drew its
  fields under the whole list of providers. On a phone that list is some fifteen cards one under the
  other, so the fields began two or three screens below the card that was pressed, and nothing on the
  screen said so. A pick now folds the list away: the picked card stands alone at the top of the
  window, *Choose another provider* under it opens the list again, and the fields follow.
- The pricing page's Dutch says *de gegevenshoeveelheid* instead of *het gegevensgetal*.

### Fixed

- **A new account no longer starts with the name of the one added before** (0145). On *Accounts*, *Name
  for this account* kept what the account before it was called: at another provider's card, on the
  other side, and the next time *Add an account* was opened. Each new account now starts with an empty
  box. That box was never marked as required, and *Add and test* waited for it all the same. Left
  empty, the account is named after its address, or after its provider where it has no address, and
  the box shows that name in grey until something is typed.
- **The check after a deploy no longer stops on two things that are right** (0187). `after` said that a
  file of the copy was missing: the copy's note, under the name it has while it is being written, which
  every take listed and renamed a moment later. And it could not read the sign-in service, the one
  container it looks at that has no health check, because it asked Docker for the CPUs by a name
  Docker's own type does not have, and Docker then refuses the whole question for such a container. The
  note no longer lists itself, the check knows that name in the notes made before, and a dump made by
  hand that the daily duties deleted at its time is no missing file either. The integration tests ask a
  real Docker each question the deploy's scripts ask about a container's health.

## [0.2.0-alpha.44] - 2026-12-24

What a migration does when something beside it goes wrong, and two things that a person can now do
themselves. One folder that the new account will not make, or that the old one will not open, no
longer keeps the others from being copied (0055 T3 (e), 0170). The address of a saved account can be
put right, and never to somebody else's once something was copied (0108 T8 (e)). Who an own calendar
is shared with is carried over to Nextcloud, one person at a time, when somebody says so (0171 T7).
What somebody changes on a contact at a JMAP server is kept, and a large address book or drive there
goes on after its first copy (0031 T2, T3). What was withdrawn after a copy stays withdrawn when an
update is rolled back to it (0134), the mail that a migration has stopped is owed until it is sent
(0030 T2), and a removal that happened is no longer said to have failed (0017). The audit log says
who changed what a migration does (0137 T4). And what a page says is true when it is read, and Dutch
for a Dutch reader (0182, 0174, 0168, 0099, 0085). No migration of the ledger and no managed one, and
no job schema version (49), pg-boss version or identity provider version moved since alpha.43.

### Added

- **The address of a saved account can be put right** (0108 T8 (e)). Asked whether somebody may
  change it, the owner answered on 2026-12-24: *"yes to all"*. An account saved with a typing mistake,
  or under another address of the same person's, was refused at every *Reconnect*, and only a new
  account and a new migration helped. The username in the panel of *Reconnect* and of *Replace
  credentials* is what the account becomes now, for a source and a destination alike, and a line under
  the box says so while another one is in it. A migration never goes on with somebody else's account
  by it, because everything copied before would then count as deleted. So it is taken while nothing
  was copied through the account and no pass of it runs, or where Google, Microsoft or Dropbox say
  that both are one account, and refused everywhere else, in words that say what to do instead. It
  changes in every place that keeps it, in one transaction; what had been counted and checked of
  the old address is taken back, and counted again; and the audit log says that it changed, and never
  what it was. The panel opens with the login of a CalDAV, CardDAV or WebDAV account too, which had
  to be typed again.
- **The audit log says who changed what a migration does** (0137 T4). It had who moved a migration to
  another state and who added a data type. Now it also has who changed the name, the schedule, the
  folders, the file format, *Copy everything*, or which of the calendars that somebody else shares are
  copied: one `mapping.revised` row for one press, with the names of the settings and never what they
  hold. A press that changes nothing leaves none.
- **Who a calendar is shared with is carried over** (0171 T7, ADR-0032). Your calendars were copied,
  and nobody else had them in the new place until you had shared each one again yourself: at Google
  and at a Nextcloud the sharing list said that it had not looked. It has a row now for every person on
  each calendar of your own that the migration copies, from Google, from a calendar server that keeps
  such a list, and from Microsoft 365 as before. Where the new system is a Nextcloud, a press shares
  the calendar there once the calendars have switched, with the access that person had. A row is done
  only when that Nextcloud's own list has the person, and a share you made there yourself stays as you
  made it. A group, a whole organisation, a public calendar and somebody who could only see when you
  are busy stay yours to decide, each in words of its own, and so does every calendar anywhere else.
  Where Google or a server does not say, the list says that it was not read, and why. What a real
  Google account and a real Apple account answer has not been seen yet.

### Fixed

- **A file shared with somebody by the address of their account reaches them** (0104). Most people are
  in the sharing list by their address, and a press gave that address to the new Nextcloud as if it was
  the name of an account. A Nextcloud before 35 said yes and kept the share under the address, where no
  account ever sees it: the row was done, and nobody had the file. One since 35 knew nobody by that
  name, and mailed a link to a person who has an account there. The account that has the address is
  found first now, and gets the share under its own name. Where two accounts have one address nobody is
  guessed, and the address gets the mail. A file that was shared by address before this release, at a
  Nextcloud before 35, has to be shared there once more by hand.
- **A new password no longer takes a migration to another account** (0108 T8 (e)). *Replace
  credentials* took any login the server knew beside the new password, and for a CalDAV, CardDAV,
  WebDAV, Nextcloud, Soverin, Cirrux or Infomaniak account, and a Google one with a service account's
  key, every migration on it went on with that account, unasked. For an IMAP, an Apple and a JMAP one
  the page showed the new login and mail still used the old. Another login goes by the rule above now,
  the mailbox's own login at Infomaniak and the user ID at Box among them.
- **A Microsoft tenant is put right where it is typed** (0108 T8 (e)). For *Via the Graph API*,
  *Replace credentials* answered that all was replaced, and mail was still asked for at the old
  tenant. One stored before alpha.27 in a form that is refused since was refused even with the right
  one typed, where alpha.27 promised that typing it again ends that. It is tested at the tenant that
  is typed now, and kept there, by the same rule, and so is one left out with another app. A
  Microsoft account that signs in through your own app has a box for it in *Reconnect*, beside that
  app's two.
- **Somebody else's sign-in no longer takes over an account without an address** (0108 T8 (e)). A
  Dropbox account and a single Google Drive one kept none until alpha.42, so *Reconnect* showed who
  signed in and stored whoever it was. The sign-in the account has is asked whose it is now. Once
  something was copied, another account's is refused, in words. While nothing was, the migration
  begins again with the new one, where it went on from the place the old one was read to.
- **An account or a tenant sent to a migration that exists is refused, not dropped** (0125).
  `PUT /api/migrations/{mappingId}` answered 200 with the `username`, `userId` or `tenantId` it was
  sent, and stored none of them. It is a 409 `revision_refused` now, which says where it is put right.
- **A Google account saved with a character nobody can see is read again** (0108 T8 (e)). Its mail,
  calendars and contacts were asked for under the address with it, and no *Reconnect* took it out. The
  next one does, whatever was copied.
- **A folder the new account will not make no longer stops the folders after it** (0055 T3 (e)). A
  destination can refuse one folder: it holds as many as it may, or keeps that name to itself. The
  pass ended there, and since every later pass met the same folder at the same place, nothing after
  it was ever copied. It is left out now, as a folder that the old account will not open already was.
  Everything else is copied and kept in step, the next pass asks for it again, and the migration's
  page names it with what the server answered. A destination that cannot be reached, or that makes no
  folder at all, still ends the pass.
- **A folder that cannot be opened no longer holds back the older items of the others** (0170). A
  first copy brings the last 90 days first, and went on to what is older once every folder had given
  them. With one folder that the old account would not open that moment never came, and of all the
  others only the last 90 days were copied.
- **A server's words no longer make a migration's page wider than a phone** (0145). A long folder name
  in them did, on the row of its data type and in the history.
- **A confirmed change of address is used by every press that shares something again** (0168 T6).
  Only the press for a whole folder used the organisation's table of addresses. The one for all rows
  at once sent each share to the old address, and so did the one for a single row when a request
  named no other.
- **A file can be shared again at a Nextcloud that was connected through its own card** (0104). The
  card keeps the address in one line, and the press looked for it in three parts, so it asked an
  address with no server in it and every share was refused.
- **The appliance lists what was shared for a migration without mail** (self-hosted). Its sharing list
  and its report answered that no mailbox was stated wherever the main source is not a mailbox, such
  as files alone. They go by the name that the migration signs in with now.
- **Two changes of one migration at the same moment are both kept.** Its settings are stored as one
  value, and a change was laid over what the server had read a moment before. So when two people
  pressed together, one for *Copy everything* and the other for a calendar, one press was lost
  without a word.
- **An API that could not open its port no longer says that it runs** (0006 §AJ). Express hands the
  callback of a start the error as well, and ours took every call for a start that had worked: with
  its port taken the API logged *API server running* and ended with code 0. It now says which port
  it could not open, and ends with 1.
- **The integration tests no longer end because Docker Hub did not give an image** (0163 T14). Three
  pull requests had gone red that way before a test had run, two of them on one morning. The tests
  ask again, and in CI Docker asks Google's copy first. And a run in which a suite skipped itself,
  because the server it needs was not there, is red now.
- **A calendar ticked on a finished migration is refused in words that fit it** (0171 T6). Whoever
  had the page still open read how to *copy everything*, which they had not asked for.
- **Three answers a Dutch reader read in English have their Dutch** (0182, 0174). What a *Test*
  found out about each data type (*Not measured: the server did not accept this user name and
  password*), why the old copy of a moved file was not removed, on *Moves*, and that a migration is
  not there, once somebody else had deleted it. An account that was tested before this keeps its
  English line until it is tested again. A server's own words stay as they came.
- **Somebody who is signed out because they belong to no organisation any more is told so** (0099).
  They were taken to the sign-in page without a word, and signing in again only led to a page that
  says they are in no organisation. It says why now, and what they can do: sign in with another
  account, or ask whoever manages the organisation to invite them again.
- **An invitation is asked first, whichever page somebody opens** (0099). Whoever was invited and
  opened *Team*, *Billing*, the setup checklist or a guide first was not led to it, as they are from
  every other page.
- **A change of address says what it waits for when no pass comes for it** (0168). For a data type
  whose grace period ended while nobody chose, the report, *Check* and the migration's page said
  that the next pass applies it, or a press, and neither did. They say now that somebody must first
  choose *Keep migrating* on *Finish*, and the page offers no press that changes nothing. The API
  answers it as `choice`.
- **The reminders of access say of no copy that it is deleted** (0085). A migration's report, the
  close of an organisation and the appliance's `forget-me` said *We have deleted our copy* of a
  password that was still kept, on somebody's own appliance too. They say what is true at that
  moment: the password still works, and deleting the copy Ownpace keeps does not end it. The report
  says how long that copy is there.
- **An appliance that may not write its data gives advice that keeps it** (self-hosted; 0010). It
  said to recreate the volume with `docker compose down -v`, and not that this deletes everything
  the appliance keeps. It gives the command that repairs the volume now, or says what the config
  folder needs. Every `down -v` that a document or a program gives names its compose file or its
  project.
- **The export by hand reads its migrations' ids where no name can disturb them** (0155 T0). A line
  break in a migration's name made files named after its words, in what an operator sends to
  somebody who asks for their records.
- **A transaction is asked one thing at a time** (0138). Six places of the API asked one connection
  several things at once, which `pg` warns about and refuses from version 9 on: the list of
  migrations and a migration's own page among them. A guard reads the source of every package for a
  new one.
- **An IMAP account is measured with the certificate setting its *Test* uses** (0174). On a
  development server that signs its own certificate, an account read *Connected* and, on the next
  line, that its mail could not be measured. The API's description no longer offers `tlsVerify`,
  which no door of it takes.
- **What was withdrawn stays withdrawn when an update is rolled back** (0134). A rollback puts the
  database back from the copy made before the update, and then does again what was erased or
  withdrawn since. It left out a link its sender had withdrawn, which worked again until it expired,
  and the password a person had removed on their link, which was stored and used again; a
  recommendation that was taken back let its reader in again too, and so did access that was taken
  back and then given again. All four are done again now, each at its own time, and the migrations
  into an account whose password was removed wait for a new link. A file that an earlier release
  wrote still goes through, without them. The mail to the testers says what stays withdrawn, where it
  asked them to do it again.
- **The mail that a migration has stopped is no longer lost when the worker stops first** (0030 T2). A
  pass wrote on its row why it failed, and then sent the mail, and that row counted as told. A
  restart of the worker between the two, an update for one, meant that nobody heard of it: each later
  pass read that somebody had. The row says that nobody was told until the mail server has the mail,
  and the next pass that fails sends one that is still owed. In the ordinary case it is still one
  mail. A second copy can go out when the worker stops just after the mail did.
- **A removal that happened is no longer said to have failed** (0017; ADR-0024). A deletion or a move
  you approve takes the copy from the new system first and is written down second. When our own
  database failed right in between, the page said that removing had failed while the copy was gone,
  and a second press could say that nothing had been changed. The record is tried again now, and on
  managed the page goes on waiting until it is there. Where it still cannot be written, the page says
  that the copy is gone, and that pressing once more only writes that down. A mail that its owner
  moved elsewhere in the new system is not taken for one that was removed. Nothing is removed when
  our database takes no write to begin with.
- **What somebody changes on a contact at a JMAP server is kept** (0031 T2). For a contact copied over
  JMAP, to a Stalwart for one, we kept a version that said nothing of the name, the numbers or the
  addresses on it. So an edit of those on the new system was not seen: the next change of that contact
  on the old side went over it, and a press on its deletion took it. The version is of all that somebody
  can change now. And what is taken off a contact on the old side, a note or the last phone number, is
  taken off the new one as well; it stayed there. A contact copied before this release still follows its
  changes, and until the first of them a press does not delete it, because nothing can tell whether
  somebody edited it.
- **A large address book or drive on a JMAP server goes on after its first copy** (0031 T2, T3). Such a
  server gives so many items in one answer, 500 at Stalwart, and refuses a question for more. We asked
  for everything in one go before each pass. So from the pass after the one that filled it, every new and
  every changed contact or file failed, and the check could not read the account. It is asked for page by
  page now, and so are the folders of a mail account, which were asked for in one go as well. Both kinds are tried against a real Stalwart now with an item that changed, one that somebody
  edited there, what the server refuses and more items than one answer holds, and by a whole pass of the
  service.

## [0.2.0-alpha.43] - 2026-12-24

What the first testers from outside would have met first, and the owner's answers of 2026-12-24. An
operator can hold one organisation while every other goes on (0143 T2d). A page that one person left
open no longer acts as another who signed in after them (0099). A calendar that somebody else shares
is left to its owner's migration, and copied when somebody asks for it (0171 T6). Of an account that
a person connected themselves, the organisation is told how much is in it and never what (ADR-0035),
and the operator's log names nobody's folder (0055 T3 (e)). Ten wrong codes lock an account, as ten
wrong passwords do (0135 T4b). The API goes on when the database ends a connection, and ends by
itself when it is stopped (0006 §AJ). The site says what is not proven yet and what cannot come along
(0144 T2). Ending the service on your own appliance works as its page says (0085 T9). And what was
built since 27 November is tested where it runs, as every new feature is from now on (0179 T11). Two
managed migrations, 0075 and 0076, so a deploy of this release is one-way. No migration of the
ledger, and no job schema version (49), pg-boss version or identity provider version moved since
alpha.42. A deploy from alpha.42 recreates the identity provider's container, for its new limit.

### Added

- **One organisation can be held while every other goes on** (0143 T2d). The operator's hold stopped
  everybody, and one tester's migrations were stopped by SQL on the machine, one by one. Now an
  operator holds that organisation from its support page: none of its migrations starts a pass, one
  that is copying stops after the item it is on and keeps what it copied, and a button of theirs
  that would start work answers 409 `organisation_held` with the operator's sentence, or ours in
  the reader's language. Its members read the same at the top of every page. *Lift the hold* and
  what is due starts again within a minute or two; nothing of theirs was changed, so nothing has to
  be put back. A check, a count or a removal that was asked for before it is still done, and links
  keep working. `operator.sh jobs run` refuses a held organisation too, a problem report says that its
  sender's is held, and the daily summary counts the holds that are on, so none is forgotten.
  Managed migration 0075. The runbook has a section, *Holding one organisation*.
- **A calendar that somebody else shares is left to its owner's migration** (0171 T6; the owner's
  *"yes to all"*, 2026-12-24). When two people who share a calendar both moved, each got a copy, and
  a change in the one never reached the other. A migration made from now on leaves such a calendar
  out, lists it on *Review and start* with its owner and how many events it has, and copies it when
  you tick it. The same list stands on the migration's own page. Of an account that somebody connected
  themselves it says how many there are, and no names. Taking the tick away stops the copying and
  deletes nothing. On your own appliance the choice is `calendars.copyNotOwned` in the mapping file,
  and a file without it copies every calendar. Whose a calendar is, the server says: a CalDAV server,
  Microsoft, and Google where its Calendar API is on in the Google Cloud project
  (`docs/google-workspace-setup.md`). Where nothing is said the calendar is copied, and a migration
  from before copies every calendar, as it did.
- **What is new is tested where it runs** (0179 T11). The owner's rule, for every feature from now
  on: *"Make sure you add features into the E2e and/or integration tests."* The definition of done and
  the pull request's checklist ask for it, and `docs/testing.md` says which test fits what. What
  alpha.42 and this release brought with its unit tests alone is asked now of a real PostgreSQL, a
  Nextcloud, a mail server, a browser and the managed stack: among it a migration that stops and who
  is told, a grant that lands during a hold, a destination that is full, a mail that was in two
  folders, a folder the pass may not open, two sign-in windows open at once, an invitation left open,
  and how the app's files are sent. So are 23 older features and fixes, back to 27 November: among
  them the API as the service starts it, with its limits on requests and on a body; the audit log,
  which only grows; a check or a removal that fails on our side; the operator's two commands and the
  numbers on *Support*; the Microsoft 365 tenant each door keeps; mails with an empty Message-ID;
  and, in a browser, a new screen's heading under a keyboard and help under a finger. What no test
  can reach is listed by name in the same document.
- **A page of known limitations on the site** (0144 T2). What is built and not proven yet, what
  cannot come along, and what is good to know before you start, in Dutch and English:
  `/known-limitations.html` and `/nl/bekende-beperkingen.html`. All of it was written down, in
  English and for developers, and a person met each point on the screen where it bites. The home
  page's *Whatever cannot be moved* leads there now, where it led to a file of code, and so do the
  tester guide and the fold beside the app's *Experimental* tag (0131 T2 (b)). A site built for the
  Alpha adds what holds during the Alpha only. The page is held to the feature matrix's open gaps
  and to the app's own list of sources that have not met a real account: a gap or a source it does
  not answer for fails a test, and so does an answer whose gap has closed.

### Changed

- **The code scan leaves our own tests out** (0178 T6). CodeQL read the tests too, which type bad
  input on purpose and never ship, so each alert there was read and dismissed by hand. The scan's
  report still fails when any other source file was not read.
- **Four lines of the legal texts** (0139 T3; the owner's *"yes to all"* and *"Yes, add"*,
  2026-12-24). The privacy policy says that ten wrong codes lock a sign-in account as ten wrong
  passwords do (§4.4, §5, §9), and that the sign-in service logs the address you register with when
  you arrive from the mail that invites you, as from the one that grants you access (§4.5). The Alpha
  conditions (§10) and the terms (§11) say that you can close your organisation yourself, on the
  *Team* page, beside the mail to support. And the privacy policy says that the count before *Start*
  also stores whose a calendar is that somebody else shares with the account (§4.3, §4.6). The texts
  stay 1.0, as the owner decided for the last such edit.
- **`SECURITY.md` says when the last connection across organisations goes** (0138 T3): before the
  hosted service admits anybody whom neither the owner nor a recommendation's code let in. Somebody
  with such a code counts as let in by the owner (the owner's *"yes to all"*, 2026-12-24).

### Fixed

- **A page one person left open no longer acts as another who signed in after them** (0099). The
  sign-in is one cookie for a whole browser, so on a computer two people share, a press on the first
  one's page went out as the second one's once they had signed in in another tab: an account typed
  there was saved in their organisation. A page says whose it is with every request now, and the API
  refuses somebody else's (409 `somebody_else_signed_in`) with nothing done. The page stops by itself
  too: it says who this browser is signed in as now, and offers to go on as them or to sign in again
  as whoever it was. Signed out in one tab is signed out in the others. An older page, or anything
  else that calls the API, names nobody and is served as before.
- **An answer from a provider's window reaches the press it is for** (0108 T8 (e)). With two windows
  open at one provider, two new accounts on one page (Gmail and Google Drive, on *Start a migration*)
  could take each other's answer, and of two saved ones the first heard nothing. The answer names its
  press now, and each takes its own, whichever comes first. A panel closed while the address was still
  asked for opens no provider's page and closes the blank window it had opened.
- **A recommendation's code lets in somebody whose organisation was closed before they came** (0177
  §5). The code's door said that their address *already has access*, and to sign in, and no sign-in
  takes anybody into a closed organisation, so until the purge neither door let them in. It leaves
  such a row out now, as the operator's grant does. Managed migration 0076.
- **A finished migration's open shares are not left off *Attention*** (self-hosted; 0006 §AI). The
  page read every migration's status twice, and a finished one whose second read failed was nowhere
  on it, with nothing said. It is read once now.
- **The organisation is not shown the folders of an account that somebody connected themselves**
  (ADR-0035). The count before *Start*, the run history and the check's technical details could still
  name them. The count keeps its numbers and says *Trash* or *Spam* for what stays behind, the history
  says which data type failed, and a finding of the check leaves out what it quotes from the account.
  An account that the organisation connected itself shows everything, as before.
- **Nor the names of what is in it, on *What is confirmed*** (ADR-0035). The page and its download
  named every item: a mail's subject, an appointment, a contact, a file. For an account that somebody
  connected themselves they say how many items of each type have which result, and no more. So does
  the export of the migration records that an operator makes by hand (0155 T0), whose words for an
  item also follow the app's again.
- **An item copied again after it was read back no longer says *Verified*** (0117 T2). A document that
  changes is copied again, and the page that says what the destination can confirm went on answering
  for the copy before: *Verified*, in the download too, on the page somebody decides on before they
  empty the old account, or *Missing* about one that a later pass had put right. Such an item reads
  *Not checked* now until the next read-back, as one copied for the first time since does, and one
  that is copied again while a read-back runs gets no answer from it.
- **When a hold began is sent in the form the API promises** (0143 T2d). `GET /api/platform-pause`
  and a refused press answered it as the database writes a time (`2026-12-24 03:28:00.123456+00`),
  where the API's description says an ISO 8601 `date-time`.
- **So is every time on the operator's pages** (0143 T2d). The organisations, their connections,
  migrations, invoices and people, one migration's data types, a person found and what an erasure
  kept were read with raw statements and answered in the database's own form.
- **A time that a browser cannot read no longer takes the page with it** (0143 T2d). Which forms
  beside ISO 8601 a browser reads is its own choice, and a page that wrote out one it could not read
  drew nothing at all. It shows what was sent now, and the rest of the page stands.
- **The operator's log names no folder, file or calendar** (0055 T3 (e), 0129, 0168). A pass names an
  item in its log by a hash, and a line about a folder left the name out, but could then repeat a
  server's words that held it. A folder has a hash there now too, the same on every line, and an
  error is printed without the names of what it was about, as it already was without the values and
  addresses it carried. That holds for a line that quotes only the error's words as well, in every
  package, the worker and the API. The owner's own pages keep the server's words whole.
- **Ending the service on your own appliance works as the page says** (0085 T9, 0179 T12).
  `docs/selfhost-ending-the-service.md` asks you to withdraw the access to your accounts with
  `forget-me` before you delete the data. The command was in neither the appliance's image nor the
  Windows zip, and from a checkout it reaches no database that compose keeps: followed to the letter
  on the standard appliance, the page ended *WITHOUT THE DATA* over a database that was there. Both
  carry it now: `docker compose -f deploy/selfhost/compose.yml run --rm app forget-me.mjs`, with
  `--dry-run` to look first, and `node.exe forget-me.mjs` on Windows. On the appliance without a
  database server it refuses while the appliance runs, as before; it now says that the appliance has
  the database open, that looking may take over a minute, and how to stop it. *Done* gives the
  command that deletes the data. The self-hosted gate follows the page to its end on both databases,
  and the Windows check runs the command from the zip.
- **A database that restarts no longer ends the API** (0006 §AJ). PostgreSQL ending a connection
  ended the whole process, with every request it was answering, and most of the worker's jobs were
  built the same way. Such a connection is one line in the log now, and the next query opens another.
  A request that was using it fails, as it did.
- **The API ends by itself when it is stopped** (0006 §AJ). In its container it did not hear the
  signal, so an update waited the ten seconds after which Docker kills it, while it still took
  requests, and then cut whatever it was answering. Asked to stop, it takes no new requests now,
  gives those that run up to five seconds, closes its connections and ends.
- **Opening another screen keeps the keyboard and the screen reader at its heading** (0145 T3 (b)).
  Accounts, Billing and a first visit to Migrations draw their title over *Loading…*, and again once
  their data is read, and focus went with the first. The title that replaces it takes focus now,
  until you press something yourself.
- **One page heading on the appliance's Accounts and log** (0159), where the bar's name was a second.
- **A link to a card on a page brings it into view once everything above it is drawn** (0145), so it
  is not pushed down again. It leaves you where you are if you scrolled or pressed something meanwhile.
- **Support's numbers are read again when an operator comes back to the screen** (0184 T4). An answer
  up to five minutes old stood there before.

### Security

- **Ten wrong codes lock a sign-in account, as ten wrong passwords do** (0135 T4b). The sign-in
  service locked nobody for wrong codes, its maker's default, so whoever had somebody's password
  could try codes from an authenticator app without end. The bring-up sets the limit and reads it
  back; an operator unlocks the account at the person's request.

## [0.2.0-alpha.42] - 2026-12-24

What the Alpha still needed before its first testers from outside. An owner closes their
organisation from the app (0144 T8), and a migration that stops until somebody acts is told by mail,
once (0030 T2). What this service does not copy is said before *Start*, and a report says *Complete*
only when nothing was left (0144 T2, 0154). A member's own sign-in at Google, Microsoft or Dropbox
is compared with the account it is for (0108 T8 (e)). A read-back finishes on a large account, and a
pass that was killed lets its migration go (0117, 0143). What a pass could not read is said, where
it was passed over (0055, 0114, 0164); an account has one organisation; and the first screens speak
the reader's language and lead on (0093, 0099, 0182). The deploy, the way back from it, the daily
checks and the nightly gates look at more than they did (0134, 0142, 0158, 0179). Take this version
and not 0.2.0-alpha.41, whose api, web and selfhost images carry no signature. No migration of the
ledger or the managed database since alpha.40, and no job schema version (49), pg-boss version or
identity provider version moved. A deploy recreates three containers once: Postgres takes 200
connections now (0138), and the identity provider's and the status page's images are pinned by
digest (0119).

### Added

- **The box checks say when live's jobs wait and none runs, and when clients wait in its pooler**
  (0142 T4). Every ten minutes, a queue with a job due for ten minutes or more, none of whose jobs
  started in that time, while no job runs, is one mail, *Jobs waiting, none running*, and *Jobs
  running again* follows; a hold, a deploy's window, tells nothing. Clients that waited a second
  or more for a database connection at two checks in a row are one mail, *Connections waiting*,
  then *Connections free again*. The daily summary adds the jobs due and running, those that
  failed in the last day by queue, live's warnings and errors of the last day by event, and the
  pooler's longest wait. The incident runbook has a row for each new mail, and the architecture
  document's §19 now lists what is watched and what is not (0142 T8).

- **What a Test may read has a limit** (0136 T8). A Test reads at most 16 MB of what the server
  answers and ends at 20 seconds, where it went on reading behind an answer that said it had timed
  out. A server that sends more gets a sentence of its own, in both languages. A member has at most
  four Tests under way at once, and the fifth says so. A folder with more than 20,000 files directly
  in it can be too large to test; a pass copies it as before. The api's container has a memory
  limit, `API_MEMORY`, 2 GB when `.env` leaves it empty. On the appliance a Test only gains the end.

- **An owner closes their organisation from the app** (0144 T8). The last section of the *Team*
  page, for the owner only: choose when the data is erased, at once or after 7, 30 or 90 days, with
  nothing filled in beforehand, press, and confirm; for *at once* the organisation's name is typed
  too. It then says on which day the data goes, which access only they can end and where, and what
  an erasure never touches, and it offers *Reopen* while there is a way back. Every member reads at
  the top of each page that the organisation was closed, and until when it can be reopened
  (`GET /api/tenants/{tenantId}/closure`). The operator is mailed, because two steps after the
  erasure are theirs by hand; the runbook's *Tenant offboarding* now has the one for Google's list
  of test users, with a statement that finds an address nobody noted. The tester guide says both
  ways to stop: do it yourself, or ask us.

- **An accessibility checker and two phones in the UI tests** (0145 T8 (b), (c)). axe-core reads
  the screens people meet first, in Dutch, at a desktop's width and a phone's: signing in, asking
  for access, a guide, *Migrations*, every screen of *Start a migration*, and the grant and
  progress links. A serious or critical violation fails the run. The sign-in page and a person's
  grant link also open as an Android phone, in Chromium, and as an iPhone, in WebKit; neither is
  the phone itself, and the walk on two phones stays. On GitHub's runner, which every pull request
  and `main` use, a WebKit that is missing fails the run. Its packages come from Ubuntu's archive,
  which was slow for a whole evening, so each of three tries has a limit of its own. The
  accessibility statement says what is read this way, and what is not.

- **What runs on the machine is read before a merge** (0163 T13). A new check, `deploy-files`, has
  Docker Compose read every compose file in `deploy/`, in each set it is used in, with settings
  made on the spot, and fails on a variable that is not set. Until then CI asked Compose about the
  appliance's file alone, and `managed.yml` was first read in the managed E2E or a bring-up. The
  same check runs ShellCheck over every shell script and every workflow step, which nothing
  linted, against a committed list of what it finds: a finding more fails, and so does one fewer.
  CI only: nothing deployed changes.

- **A migration that stops until somebody acts is told by mail, once** (0030 T2). On managed a
  migration whose passes kept failing told nobody. While the service's Google app is in Google's
  test phase a Google connection ends after about seven days, and every migration on it then
  failed in silence, tried less and less often. The pass that fails now mails the organisation's
  active owners and admins, in its language: at once when a sign-in has ended, and at the third
  pass in a row for another cause that only a person can end. A rate limit, a daily allowance, the
  network and a fault of ours send nothing. It is one mail until the data type gets through again.
  It names the migration, the person and the provider, says that nothing is lost and nothing was
  changed in either account, and links the page where the migration is put right. During the Alpha
  it says that Google ends a connection after about seven days, and that this is normal. The worker
  now needs `WEB_URL`, which `managed.yml` hands it, for the link.

- **An erasure that is overdue mails the operator** (0142, 0085). An organisation that is closed is
  erased on the day it was given, and a purge that failed on it, or held back from it, was a line
  in the worker's log and nowhere else. The box checks now ask every ten minutes, by the purge's
  own condition, which closed organisations are still there two hours after their day: each is told
  once, in a mail, *Erasure overdue*, with its id and where to look, and *Erasures up to date*
  follows when none is left. The incident runbook has a row for both.

- **The daily summary says what was erased, whether a hold is on, and what erasure is overdue**
  (0142). The organisations erased in the last 24 hours, because two steps by hand are due that
  day, with the runbook's section; a hold on new passes that is on, and since when, because one
  left on stops every migration and told nobody; and how many erasures are overdue. What it cannot
  read is *not read*, never none.

- **Docker's unused images and build cache are pruned once a day** (0143 T7). Every deploy, the
  nightly gate and CI built and pulled new ones on the machine, and nothing removed what they
  replaced. The new daily duty `images` removes images without a name, old versions of the images
  `deploy/` names, and build cache, each once nothing has used it for 14 days. Never a
  container, a volume, or an image that a container has or a rollback needs: those of the release
  that runs, of the last three deployed and of the one the copy before an update holds stay. The
  daily summary says what went and how much room there is. `IMAGE_PRUNE=false` in live's `.env`
  switches it off.

- **The settings behind the privacy policy are held to it** (0139). A mistyped `OWNPACE_STAGE`
  would have ended the Alpha's rules without a word, and three more settings make a published
  sentence true or not: `BACKUP_RETENTION_DAYS`, `LEDGER_RETENTION_DAYS` and `ZAMMAD_URL`. The new
  daily duty `settings` compares what live's api and worker run with against the policy, in both
  languages, and names the setting that does not agree, never its value. `deploy-check.sh after`
  asks the same right after a deploy (0187).

- **The queries that answer *what do you hold about me*** (privacy §10, 0155 T4). The operator
  runbook said to answer by hand from four tables. It now has a query for each kind of record,
  with the person's own fields only, a count over every table for what no query has, and what to
  look at outside the database. A test runs them on the schema of today and fails when a table is
  on no list.

- **The support mailbox has its monthly step** (privacy §9). The policy says support mail goes 6
  months after its question is resolved, and nothing said who deletes it or how.

- **The limits are said before *Start*** (workplan 0144 T2). The largest file this service copies,
  how many migrations an organisation can have at once, that mail in Trash and Spam stays behind,
  and that migrations take turns: each was said only when somebody met it, the last one not at all.
  *Review and start* and the check step of *Start a migration* now say them in one short list. The
  numbers come from `GET /api/limits` (signed in), which reads each through the function that
  enforces it; `deploy/compose/managed.yml` hands the api the worker's `LARGEST_FILE_MB` and
  `MAX_PASSES_PER_ORGANISATION` for it, so the next bring-up recreates the api. The Billing page no
  longer says that every tier is free *whatever its concurrency*, and says that the limits it lists
  count from the end of the Alpha. The appliance has none of these limits and says none.

- **A migration that waits its turn says so** (0143 T1). As many passes run at once as the machine
  was sized for, and a migration that was due past that waited with nothing on any screen: somebody
  who had pressed *Start* saw a migration that did not move. The list, the person's page and the
  migration's own now say *"Waiting its turn: the next pass starts by itself as soon as there is
  room."* The sync tick names the ones it held in what it returns, the API reads the newest tick's
  from the job queue, and marks the organisation's own; never how many others wait.

- **The managed gate signs in by the cookie, as a browser does** (0158 T2, 0179 T9). Since alpha.40
  a browser signs in by a cookie no script can read. The nightly gate went on signing every request
  by header, which the API reads first, so a stack on which nobody could sign in with a browser
  would have passed. It now hands the token over through the web's own address, checks the cookie's
  attributes, reads and changes something with the cookie alone, has another site's change refused,
  and signs out, after which the next read is a 401.

- **The managed gate presses *End*, *Keep copying* and *Read everything back*** (0179 T10). None of
  the three had been pressed on a real stack. The gate ends one data type and keeps another, on two
  migrations of its own, and waits for the scheduled tick: what was kept runs again, and what ended
  does not. Before that, everything one of them copied is read back until it says it is done with
  nothing missing. It takes one to two minutes a night, and what it adds it takes back.

- **The app's database is restored on the test stack every night** (0134 T5). The copy live takes
  before an update is its one way back, and no gate had ever restored one of the app's database.
  After the smoke, the gate dumps it with that copy's own command, restores it into a second
  database beside it, runs both migration chains on that, compares the rows of every table, and
  drops it again (`restore-drill.sh`). The database in use is only read. On live it is refused.

### Changed

- **The announcement of shares carried over by hand has a number a day** (0104 T3). On managed an
  organisation sends at most 50 of these mails a day; a press that does not fit sends none of them
  and says so. The same people are mailed again at most once a day, and an organisation that is
  closed mails nobody. No screen presses it: this is the API's
  `POST /api/migrations/{mappingId}/sharing/announce`. The appliance is unchanged.

- **Ownpace is a registered trademark.** The word mark, filed on 2026-08-30 as application
  1556706, is registered. `NOTICE`, `TRADEMARK.md` and the README say so, with ®, and every page's
  footer on the site says *"Ownpace® is a registered trademark of Archico B.V."*, in Dutch on the
  Dutch pages. The guard that forbade the ® now holds that they do (ADR-0040, amended 2026-12-23).

- **A pull request has its checks in about half the time** (0163 T12). CI ran its longest suites one
  after the other: the integration tests waited for the unit tests, and the browser tests for the
  linter, though neither read anything of what it waited for. They now start together, the unit
  tests over eight runners where they had four, and the integration tests over three for each
  architecture where they had one, dealt over them by the seconds they take: the two longest had
  fallen to one runner. The first three took 10 to 12 minutes, where the median was 24. CI only:
  nothing deployed changes.

- **The release's preflight waits for the commit's own checks** (0146 T2). Dispatched while CI
  still ran on the commit, which then took some 37 minutes after a merge, it refused, and the
  release had to be dispatched again. While a run that has not ended is all that refuses, it now reads that
  run again every minute, for 75 minutes at most. What a wait cannot change is still refused at
  once, and a run that ends red ends the wait.

- **A release whose nights are waived still needs its end-to-end runs** (0146 T2). 0.2.0-alpha.41
  was tagged on a commit that neither E2E (managed) nor E2E (self-hosted) had run, and nothing had
  asked for a run. The owner's waiver now waives the wait for scheduled nights and not the proof: the
  preflight refuses a commit without one green run of each, dispatched or scheduled, names the gate
  and says how to start it, and waits for one that still runs. A red run refuses until that run is
  run again and passes; a cancelled one is named and counts for nothing. The form says what to start
  first.

- **Words changed under a legal text's number need the owner's recorded decision** (0139 T3). Before
  the launch a text could be edited in place under 1.0. Now a check refuses it, unless the pin of the
  new words says that the owner decided to keep the number, on which day and where that is written,
  and that record names these very words.

- **The outside probe is a step of every deploy of live** (0132 T3 (c)), run once and green before the
  hold is lifted. No step named it, and nothing said when it had not run for long. The daily clock
  watch now keeps its issue open while the last green run on `main` is older than 14 days.

- **Code scanning lists what still needs somebody** (0119). The daily image scan sent it the findings
  the owner had accepted every morning, beside the ones nobody had read. It now leaves out what
  `scripts/image-scan-accepted.json` has judged, to the last day of each entry. The file has a second
  list for that, of findings no version fixes yet that were read and found out of reach; a release
  never reads it, and one of them is sent again once a fix is named. The scan's report and the
  release's gate read every finding, as before.

- **A kept copy's last day is said for what it is** (0134, 0187). On the last day of the copy made
  before an update, no new update can be deployed, and the daily duties fail to say so.
  `deploy-check.sh before` read that as something broken. It now says that it is that day, and
  names the one thing to do and from when: run the duties once when the copy is past its limit,
  which deletes it. `copy-before-update.sh take` names the time too, and
  `docs/security-fix-fast-path.md` has the ways through for a fix that cannot wait. A copy is
  still never kept longer than its limit.

- **The deploy check no longer stops on what is not the deploy's** (0187). `deploy-check.sh afternoon`
  counted a tester's own failed run, which one expired password makes, as this deploy's. It says how
  many there were, and stops on one of the service's own, or when no pass has succeeded since. And
  `after` no longer refuses a migration that an earlier deploy applied under its own hold before it
  stopped. `docs/release.md` and the operator runbook no longer ask for a dump by hand on live:
  `deploy-live.sh` takes the copy, and nothing would delete that dump within the policy's 7 days.

- **After a rollback, the testers are told** (0134). Going back to the copy made before an update
  undoes what people did in Ownpace after it, and nothing told them. The operator runbook's
  rollback ends with that step now, and with a mail in Dutch and English: what was undone, from
  when to when, what to look at again, and that nothing was removed at either provider.

- **The tester guide names both moments a copy is made** (0186). It said that the only one is
  right before an update. Replacing the key that encrypts the stored access makes one too, and the
  guide says so in both languages. It is kept no longer than 7 days either.

- **A first visit to the app downloads 0.6 MB instead of 2.1 MB** (workplan 0145). The web image's
  nginx sent the app's script, stylesheet and page as they are; it now compresses them for a
  browser that asks (gzip, with `Vary: Accept-Encoding`). Never an answer of the API: one can hold
  a secret beside something a stranger chose, and its size, compressed, would give the secret away
  (BREACH).

- **Checks that could not fail where they should do now** (0163 T13, 0178 T10, 0141 T13). A pull
  request that changes any file but a workplan runs the unit tests: twelve files that tests read
  were left out, `.gitleaks.toml` and `.dockerignore` among them, so a change to one of those alone
  skipped its guard. The unit tests that read a workplan run on every change. A record of
  another organisation that Schemathesis's second identity reads fails a pull request, where it
  was a warning in a green job. zizmor reports on every pull request. And the nightly lane against
  a target we do not host, which found nothing configured and ended green every night, is skipped
  until the repository variable `LIVE_TARGET_ARMED` is `true`, and red when it is armed with
  nothing configured. CI only: nothing deployed changes.

- **The identity provider's and the status page's images are pinned by digest** (0119). They were
  the last two pinned by a tag alone for no reason that stands, and a tag can be pushed again. Both
  versions stay. The first deploy of live to this release recreates both containers and says
  *one-way*, as it does for any change of the provider's image line.

- **Connecting Cirrux Drive is finished by the person who started it** (0160, ADR-0052). The page
  Cirrux sends the browser back to now asks who is signed in to Ownpace there, before anything is
  exchanged, and stores the sign-in only for the member who pressed *Connect Cirrux Drive*. Anyone
  else reads that nothing was stored, and what to do. A person's own link works as before.

- **A data type that waits for somebody says so on every screen** (0153 T3, 0154 T1, 0030 T3). The
  Migrations list went on saying *Kept in step*, in green, for a migration whose sign-in had ended,
  and neither *Needs you* nor the digest counted it. Its stage is now *Failed* (*Mislukt*), and *On
  hold* (*Ligt stil*) on the person's own page. The menu, *Needs you*, the person's card and the
  digest count it as one thing that waits, name its data types, and link its page, which says what
  to do. The appliance's digest does too.

- **An account has one organisation, until the app lets a person choose** (0093). Somebody in two
  could open neither: the web app never says which one it means, so the API refused every signed-in
  screen, in English, about a header. Now no door adds a second one: *Join* on an invitation, *Grant
  access* on a request, the first sign-in after a grant and the statement `operator.sh` prints each
  refuse it before anything is written, as a recommendation's code did already. The first two answer
  409 `already_in_an_organisation`, and the invitation page says why and what to do, in English and
  Dutch: an organisation somebody closed counts until its data is deleted. *Create a second
  organisation* is gone from the access queue, and
  `alsoCreateSecondOrganisation` does nothing. Somebody in two from before reads on those screens
  what is so and what to do, in their language. **For the operator:** how one of the two ends is in
  the runbook, *Somebody in two organisations*.

- **A new organisation's mails begin in the language its first person used** (0095). They were
  English until somebody chose a language on the *Team* page, also for a person who had asked for
  access in Dutch. A grant now writes the request's language into the new organisation, and a
  recommendation's code the language of its door. **For the operator:** for the organisations from
  before, the runbook has one statement that first shows what it would change (*The language of an
  organisation from before 2026-12-23*).

- **The invitation mail's link opens registration with the address filled in** (0095 T6), as the
  mail that says access is granted does. It linked the bare sign-in page, where somebody without an
  account was offered only *Request access*, for an organisation of their own. Its sentence *There
  is no link or code in this email* went. Its steps are the ones the person meets now: a code from
  the sign-in service, where it spoke of a confirmation email, and then *Join* or *Decline*.

### Fixed

- **The clock watch fails while the Microsoft client secret has no expiry date recorded** (0142). It
  noted *no date* and was green, and on that date every Microsoft connection would have failed its
  next token refresh. Now the run fails, and its issue says which repository variable to set
  (`CLOCK_WATCH_ENTRA_EXPIRES`) and in what form.

- **A published image is signed under the index its tags name** (0146 T2). The images' workflow
  read a new index back by its `sha-<commit>` tag. A release's tag of that name exists already,
  from `main`'s run for the same commit, and for 0.2.0-alpha.41 the registry answered that older
  index for a moment: for `api`, `web` and `selfhost` it was signed a second time and its SBOM files
  went to the release, while the version's own index had no signature. The digest is now the sum of
  the index's own bytes, and the run fails when a tag still names another one after three minutes.
  The three images of alpha.41 are the right ones, but checking their signature fails: take
  alpha.42. The nightly gate that upgrades the release before passes alpha.41 over and says why.

- **During the Alpha a close no longer speaks of backups that expire** (0134 T1, 0144 T8). The
  Alpha conditions say that none are made, apart from one copy before each update, kept up to 7
  days; the sentence on when an erasure is complete now says the same, at every door. The dates
  are unchanged.

- **A member's own sign-in is compared with the account it is for** (0108 T8 (e)). *Connect with
  Google*, *Microsoft* and *Dropbox* saved whatever sign-in came back under the address in the form,
  and *Reconnect* saved it over the account. Google Drive and Tasks, and everything at Microsoft and
  Dropbox, read the account that signed in, whatever address stands beside it. So somebody who
  prepared a relative's move in a browser of their own could copy their own files into the
  relative's new account, while every screen named the relative. Now the account that signs in is
  compared with the one the form names, and at a *Reconnect* with the saved account's own address,
  by the rules a grant link has had since 2026-09-23. Google is asked to offer it first, and
  Microsoft asks which account. Another account's sign-in is not saved, and the window and the page
  say who signed in, who was named and what to do. Where the provider does not say, the page asks
  before it saves, and forgets a sign-in that nobody said yes to. With two saved accounts open on
  one page, each takes only its own answer. A sign-in that is pasted is compared too, and *Test*
  says when a saved account holds another one's. A caller of the API names the account at the three
  *authorize* routes: `account`, or `connectionId` for a *Reconnect*.

- **A Google Drive or Dropbox account keeps the address its form asks for** (0108 T8 (e)). Google
  Drive on its own card and Dropbox dropped it, so no grant link could be made for one: the link had
  no account to name. An account saved before now keeps the address typed at its next *Reconnect*,
  where the provider says that this is the account that signed in. And a character nobody can see,
  which an address copied from a page can carry, no longer turns an account's own owner away, on a
  grant link either. Nor is one saved any more, with any account or login. Google's mail, calendars
  and contacts are read under the saved address, so a link could let the right person in and the
  first copy still be refused. An account saved with one before keeps it.

- **A grant link for a Microsoft account no longer sends a pair Microsoft does not take** (0171 T3,
  0108 T8 (e)). Since 0.2.0-alpha.20 it named the account (`login_hint`, `domain_hint`) beside the
  question which account (`prompt=select_account`). Microsoft's documentation says that the two
  cannot be used together, and its own sign-in library says that the service refuses them. A link
  sends the question alone now, as a member's own *Connect with Microsoft* always has: the person
  picks the account the page names, and the account that signs in is compared with it. Whether a
  link ever failed on this is not known: no test here meets a provider's real page.

- **A rollback to the copy made before an update goes through again** (0134). Its last SQL file does
  again what was erased, closed, reopened or deleted after the copy. It updated every erasure
  record, and since 0.2.0-alpha.39 the database refuses any change of a completed one (managed
  0074). So on a copy that holds one, the file stopped and none of it was done. It now leaves the
  completed ones as they are, and completes those completed after the copy. For a file written by
  alpha.39, alpha.40 or alpha.41, the operator runbook's step 6 has the correction.

- **A key rotation takes a copy of its own, and its check does not wear out** (0186).
  `rotate-secret-key.sh begin` went on with a deploy's kept copy as its way back, which holds the
  databases from before that deploy. It refuses a copy older than its own start now, and says why.
  `check`, which `begin` and `retire` ask too, read a line the api and the worker log once, at
  start, from a log that is capped. It asks Docker which keys their containers were started with,
  so it answers the same days later. It prints ids, never a key.

- **Every tick box is inside its card on a phone** (0145 T8 (a)). On the second screen of *Start a
  migration*, in Dutch, the word *Experimenteel* stood beside a long name and pushed the tick box
  of two cards over the card's edge, and that of a third into its margin. The word now follows the
  name and goes to the next line with it. The phone checks in the UI tests looked at the page's
  width only, which the margin hid this from; they now also fail on a control or a line of text that
  reaches over the edge of its card.

- **The demo's scripts refuse live, run by hand too** (0139). `setup-managed-demo.sh`,
  `seed-managed.sh`, `seed-demo-dav-content.sh` and `setup-stalwart.sh` make accounts whose
  passwords are in this repository, and nothing stopped one in live's checkout. Each now refuses
  live's `.env`, or what could be a slip of its marker, before it calls anything, in the words
  `bootstrap-managed.sh --with-demo` refuses it with. So does `smoke-managed.sh`, the nightly gate's
  own check, which makes organisations, deletes an item and ends every hold that is on.

- **A guide's command lines can be scrolled with a keyboard in Safari too** (0145 T8 (b)). The
  Microsoft guide's commands are wider than the page and scroll inside their own block, and Safari
  does not let a keyboard into such a block by itself. The block now takes the focus, as a guide's
  tables do. axe found it.

- **The Alpha's line above the guides underlines its link** (0145 T8 (b)). A visitor who is not
  signed in could tell *Request access* from the words beside it by its colour alone. axe found it.

- **A tab left open across a deploy no longer goes blank** (workplan 0145). The app's files are
  named by their contents, so such a tab asks for a name that is gone the first time it opens
  Billing or reaches *Start*. nginx answered with the page in the file's place, and nothing in the
  app caught the fault. A file that is gone is now a 404, and the app says where the part would
  have been that Ownpace has been updated, in English or Dutch, with a button that reloads. It
  reloads by itself only on the Billing page, where nothing was typed yet, and once in a tab. A
  file that did not load for another reason, a dropped line, is not called an update. Any other
  fault, anywhere in the app, was a blank page too: it now says something went wrong, never in the
  error's own words, and offers the same button. A browser keeps the app's files for a year and
  asks for the page again at every visit, so a visit after a deploy gets the new version, as the
  appliance already had it.

- **A part of a page that takes long to load says so** (workplan 0145). The two notes at *Start*,
  about the data ceiling and the paths, showed nothing while their file came in. After a second
  they now show the *Loading…* line other pages show.

- **The Dutch 404 page's way home is the Dutch home page** (`/nl/`). It led to `/nl`, which costs a
  redirect.

- **The database has room for every connection the managed stack can open** (0138). The pooler's
  file said that its pools were checked against PostgreSQL's limit, and nothing checked. Added up,
  the four pools and the services that connect by themselves can open at least 123, and PostgreSQL
  had room for 97; past that it refuses whoever comes next, a sign-in included. It takes 200 now,
  and a test adds the two up. No run is known to have come near the old limit: the busiest measured
  used 24. The next deploy replaces the database's container once, inside the hold.

- **The bring-up's refusal of a loopback issuer prints all of its advice** (0163 T13). With
  `ZITADEL_EXTERNALDOMAIN` set to `localhost`, `setup-zitadel.sh` stops and says what to do. Two
  pieces of that text were run as commands and not printed, so it had two holes in it, under three
  errors of bash's.

- **The index of lessons is the same in the middle of a merge** (0163 T13). Regenerated while files
  were still in conflict, as `AGENTS.md` asks, `docs/LESSONS.md` left those files out, and CI was
  red on it after the merge was committed.

- **A mail that is alive in another folder is not offered as deleted** (0164). One mail in *Inbox*
  and in *Sent* is copied once. With the *Inbox* one in the bin, *Deleted on the old system* offered
  that copy, the only one of both, and once it was deleted no pass made it again. An item on record
  in a second place is not offered any more, in any data type, whether the bin or the old system
  itself says it is gone. A claim an earlier version recorded is not listed, is refused when
  pressed, and is taken back by the next pass. And a file renamed in Dropbox is not read as binned
  while its new name has no copy here.

- **A mail folder a pass could not list is said on managed too** (0055 T3 (e)). The worker's mail
  pass left it out of its answer, so mail read as completed after a first copy that had missed a
  folder, with nothing to say so. Mail now stays in progress, with *Not read on the last pass* and
  the folder's name, as every other data type did, and as mail did on the appliance.

- **A message without a Message-ID is read again after a fetch that failed.** Its folder's place
  moved past it after one failure, so no later pass asked for it and nothing said it was missing.
  It stands on *Failures* now, under its folder, is tried five times as any item is, and then waits
  for a decision while the folder goes on.

- **An item a listing could not read stands on *Failures*.** A contact or an event with no UID, a
  repeating event whose changed occurrences Microsoft would not give, a file OneDrive or Dropbox
  lists without its place: the listing left it out, and at most a log line said so. The pass records
  it, by its name where there is one, tries it again with the next listings, and the Check counts it
  as missing until it is copied or left behind. A copied file listed that way no longer counts as
  missing on the old system. What an earlier version passed over is found when its folder, calendar
  or address book is next read whole, which *Try again* on any item of the migration does.

- **Contacts a server names without their cards are copied.** CardDAV lets a server name a contact
  without sending it. The contact source passed those over and kept its place in the server's list:
  a contact changed since kept its old copy, and an address book answered that way with one deleted
  contact in it was never copied at all. It is read whole now whenever a server answers so, and once
  for every address book whose place an earlier version kept.

- **A contact deleted in Microsoft 365 is a deletion, not a card named *Unknown*** (0114). Microsoft
  names a deleted contact by its id and `@removed`, which was not read: a contact made and deleted
  between two passes arrived at the destination as *Unknown*, one whose addresses are rewritten had
  its copy overwritten with that empty card, and no deletion was reported. It now goes to
  *Deletions* for a person to decide, as a deleted message or file does, and nothing at the
  destination changes by itself. A card named *Unknown* that is there already stays until somebody
  removes it.

- **A folder is read again when Microsoft no longer takes its change link** (0114). Contacts, mail
  and files at Microsoft 365 are read from the link the last pass ended on. Once Microsoft refused
  that link, as it does for one that has expired, every later pass asked with it again and the
  folder or drive was never read again. It is now read from its beginning in the same pass: nothing
  is copied twice, and nothing missing from that reading is taken as deleted. What was deleted in
  the meantime is not reported.

- **A full destination says that it is full** (0110). A mailbox or drive with no room left read as a
  daily limit that *"resumes tomorrow on its own"*, or as a refusal with a list of causes, and was
  retried at the normal pace. It has a category of its own, `target_full`: *"The destination is
  full: this no longer fits there. Make room there, or ask that provider for more. Then try
  again."*, in English and Dutch, and it slows down like anything else that needs a person. A
  provider's limit for a day still resumes by itself. A `507` is no longer sent five times over.

- **A mail server's refusal is read by its own code** (0110). Writing to a mailbox passed on only
  *Command failed*, and reading one left out the code beside the words, so a full mailbox and a
  changed password were both filed as not known. The password now asks to connect again.

- **A Cirrux Drive sign-in is renewed without a long sleep** (0160, ADR-0052). Asked to wait before
  renewing, a pass slept for as long as Cirrux named. It waits a minute at most; a longer wait is
  left to the next pass, and the sign-in is kept.

- **A refused password on your own Test says so** (0174). *Test* on *Accounts* and *Check the
  sign-in* on *Start a migration* answered with a status code or a mail server's line, where a
  person's link already said it plainly. They now start with *"The server did not accept these
  sign-in details. Check them and test again."*, in English and Dutch, and what the server answered
  follows as it came.

- **Reconnect stores the connection it was given** (0140 T2 (b)). The Accounts page said *Consent
  received — saving and testing this connection.* and saved nothing: the token was in the form, and
  nothing was stored until *Check and replace* was pressed too. A consent that lands for a
  *Reconnect* is now stored and tested at once, for Google, Microsoft and Dropbox, and the
  migrations on the account carry on. When that fails the page says so, and the form stays to try
  again. A consent for a new account keeps its form.

- **A new grant link restarts the migration at once** (0153 T5 (b)). A person who connected again
  through a new link had their grant stored, and a migration that had stopped waited for its next
  pass, up to a day. Each running migration the grant reaches is now asked for a pass at once, as
  after a *Reconnect* on the Accounts page, and so is each running migration into an account whose
  Cirrux Drive its owner connects again. And a grant that lands while new passes are held, for an
  update, no longer leaves its migration unstarted for good: it starts once the hold is over.

- **One data type that keeps failing no longer slows the whole migration** (0143 T5). After three,
  six and twelve failed passes a migration is tried once an hour, every four hours and once a day,
  and a pass in which one data type failed counted, though another copied. So a calendar the
  destination refused held the mail to one pass a day. Only a pass in which nothing got through
  counts now, and one that was cut off once a data type had got through is no such pass either. The
  run still says that it failed, and on what.

- **A sign-in the provider refused is not tried again within seconds** (0143 T5). A pass that ended
  on a refused sign-in, a rate limit or a spent daily allowance was run again after 5 and 10
  seconds, three tries in a row at a provider that may lock an account for it. It now fails once,
  and waits for its next turn.

- **The step that stops one organisation stops all of it** (0143 T2d). The incident runbook's SQL
  named the migrations that are `active` or `continuous`. The sync tick also starts passes for one
  in its grace period after the switch-over, for one past it that keeps a data type copying, and
  for a draft once the person it is for gives access, so those went on in the incident the step
  was meant to end. It now lists, stops and brings back every one, and takes the grant links with
  it. A test runs the runbook's own statements against the tick's own query.

- **A sign-in that ends says so, and brings the person back** (0158 T2). A sign-in lasts a day at
  most. The first request after that sent the browser to the sign-in page without a word, and
  whoever signed in again was on the list of migrations, wherever they had been. The sign-in page
  now says that the sign-in has ended, and signing in leads back to the page they were on: only for
  the same person, in the same tab, and only to a page of this app. *Invitations* goes there too: it
  told somebody whose sign-in had ended that nothing was waiting for them. The page comes back
  without what was not saved yet, and the sign-in page says that as well.

- **The first screens say why, in the reader's language** (0093). *Request access*, sign-in, the
  page after it and *Invitations* showed the transport's own words for a refusal, *Request failed
  with status code 429*, and lost the reference of a fault on our side. They say the API's sentence
  now, and what goes wrong with the sign-in service has sentences of ours, in both languages, a
  browser that keeps nothing for this site among them. The page a sign-in comes back to checks first
  that the sign-in started in this tab. The screen for an account in no organisation has *Sign out*.
  A guard finds the next page or component that shows a caught error as it is.

- **The first screens lead on, where they stopped** (0093, 0099, 0158, 0177). Somebody who was
  invited and had not answered yet met a refusal on every page that needs an organisation; the app
  opens the invitation now. An invitation that was answered in another window, or withdrawn, no
  longer leaves buttons that can only fail, and *Not now* no longer signs out somebody who was let in
  after they signed in. Where somebody else had signed in in another tab of the same browser, a press
  on the first person's invitation answered for the second one, signed them out, or opened the app as
  them: the page says now who this browser is signed in as, and does nothing. Where that cannot be
  read, *Not now* says why and stays, where it signed out. The page that says an account is in no
  organisation yet can be reloaded and come back to: it asks again, and whoever was let in or invited
  meanwhile goes on from there, where it had called their sign-in a failure and signed them out.
  Somebody let in after they signed in has the whole menu at once, not from their next sign-in. And
  *already has access*, at the code's own door, leads to a sign-in page that also makes the account.

- **Refusals that a Dutch reader met in English are in Dutch** (0182). *Start* after the switch,
  after a withdrawal and while a permission or a password is missing; *Sync now* on a paused
  migration and after a withdrawal; *End* and *Keep copying*, the refusal over open failures among
  them; the default sentence of a hold; and a refused *Delete it here too*. Five places that did
  get the Dutch and showed the English beside it read it now. A fault on our side is in Dutch on the
  link pages and in the queues too, with its reference. The English of *Start*, *Sync now*, *End* and
  *Keep copying* named a state by its code, or a route; it says what the Dutch says now.

- **The Alpha guide says what Google's *Access blocked* means** (0144 T1), in the section the app
  links above the first Google sign-in: most likely the address is not on Google's list of test
  users yet, so mail it to us and try again after our answer.

- **The first-copy email says what arrived, and is not sent while there is more to come**
  (workplans 0154 T7, 0170). It said *"Everything has arrived"* for a migration of only the last 90
  days, and with items that could not be copied. It now counts per data type what arrived, what was
  left as it is and what was not copied, and says where to read why. It waits while one of a
  person's migrations copies only the last 90 days; *Copy everything* reopens the first copy of
  mail, files and calendars, and the pass that finishes it sends the email. It is still sent once
  per person, and once more after *Copy everything* to somebody who had it before. While one of
  their migrations has stopped until somebody acts, it says neither that things are kept in step
  nor that nothing needs attention.

- **The report says *Complete* only when nothing was left** (workplan 0154). A migration of only the
  last 90 days read *Complete*, and so did one whose items failed or were left behind. Those are now
  `last_90_days_only` and `complete_with_items_not_copied`, two new values of `report.verdict`. Once
  the copy is done, the sentence says how many items arrived, and how many could not migrate. Of the
  last 90 days it names the data types they apply to, and says when items still wait on a decision.

- **Mail in Trash and Spam is no longer counted as if it would come along** (workplan 0162).
  Discovery counted both, no pass ever copied them, and nothing said so: a finished mailbox stayed
  at *100 of about 150*. Both editions now leave them out of the count. *Review and start* says how
  many messages stay behind, in which folders, and to move a message to another folder to take it
  along; the list of what does not migrate and the site's pages name them. A migration's stored
  count changes at its next count. A folder inside Trash or Spam, such as one deleted in Outlook,
  was copied as a folder of its own, and now stays behind too; what was copied that way stays, and
  is not reported as deleted. At Microsoft 365 a folder of the person's own that is called *Junk* or
  *Trash* was left behind for its name, and is copied now.

- ***End* asks once more, and says what ends** (workplan 0128 T3). It was one press, which a member
  cannot take back, on a page whose *Deletions* line said that undoing the cutover would bring a
  copy back. The first press now says what stops and that it cannot be undone, and the second ends
  it. The line says what to do instead. For mail, both presses of *End* and of *Keep* wait for the
  tick that delivery goes to the new system.

- **A finished migration's open shares are on *Needs you*, and an unread count is not a zero**
  (ADR-0032, workplan 0154 T5). Shares are settled after finishing, and a finished migration was
  left out of `/attention`, so they were nowhere; its steps showed every queue *Done* with a zero
  nobody had counted. Its open shares are now reported, marked `finished`, and its deletions, moves
  and failures say that they are no longer reported. Where those shares could not be read, the menu
  still counts what waits on the other migrations. The digest emails are unchanged.

- **A migration of only the last 90 days cannot be ended, kept or finished** (workplan 0170 D8). The
  switch-over was refused for one, and *End*, *Keep* and *Finish* were not, so it could be closed as
  if it were whole. All three are now refused, `recent_only`, in both languages and on both editions,
  with what comes first: *Copy everything*, or on the appliance its mapping file. *Finish* says why
  its data types have no press, also when it is kept copying after a switch-over, or finished.

- **No page says *Ready to switch* of a migration of only the last 90 days** (workplan 0170 D8). Its
  own page knew. The Migrations list, the person's page and the page behind a progress link did not,
  and the steps said *Finish: Needs you*. All of them read *Kept in step* now, from one rule, for
  which `GET /api/migrations/progress` says `recentOnly`.

- ***Copy everything* takes back what was said of the 90 days** (workplan 0170). A check that had
  compared 90 days with 90 days went on as *Passed*, so the steps asked for the switch-over while
  nothing older had been copied, and the page set what was copied against a count of the 90 days. The
  check and the counts of mail, files and calendars go with the press now, in one transaction, and a
  new count is asked for. It is not offered on a finished migration, and is refused there: no pass
  runs for one, so nothing older would come.

- **A shared calendar is a step for a person** (workplan 0171 T7, ADR-0032). The sharing checklist
  offered to apply one, through the new system's share call for files with the calendar's name for a
  path: refused every time, and one of the shares an account may create in ten minutes spent on it.
  Its row, one stored before this included, now says to share the calendar by hand, and with whom.

- ***Apply the new addresses here too* is not offered for a data type that has ended** (workplan
  0168 D5). No pass runs for one, so the press changed nothing. The migration's page, the report and
  *Check* now say that those copies keep the old address, and that *Keep migrating* comes first.

- **Sentences that said more than the code does** (workplan 0144). The password card said that
  nobody can see a password again: no screen shows it, it is stored encrypted, and whoever runs the
  server has the key and could technically read it. The list of what migrates promised mail *tags*
  and *every field* of a contact: it now names the marks that travel and what a Microsoft contact
  brings, and says that a calendar somebody shares with you arrives as your own copy. The
  site's page for a mail provider said that calendars and contacts do not move; they do, over CalDAV
  and CardDAV. The Apple card promised reminders that no app but Apple's can read. The page about a
  recommendation said that each person in the Alpha may recommend somebody; only the people Ownpace
  let in itself may. And *Finish* told a migration paused half way that it was never started, and to
  remove it.

- **"Read everything back" finishes on a large account, and a killed one no longer locks its
  button** (0117 T2). It was one job of an hour, some 36,000 items at ten reads a second. On a
  larger account it was killed every time, began at the first item again at the next press, and
  left a run row that said *running*, which every later press joined. A read-back now goes in parts
  of 50 minutes. Each one writes down what it read and asks for the next, which reads what is not
  read yet, until everything is. *Confirmed* says how far it is over all the parts, and one that was
  cut off reads as that, once no part of it waits or runs any more, with the button working. Two
  presses still give one read-back, also while the first waits to start. It reads what was in the
  new system when it began: an item copied while it ran was called missing. A deploy of live waits
  for the part that runs and not for the next one, which waits in the queue and goes on after it.
  The appliance reads back by the same rules.

- **A read-back no longer holds the migration's passes** (0117 D9). The sync tick took an open
  read-back for a pass: it started none beside it, and counted the schedule from it. D9 has the two
  run side by side and share the provider's rate.

- **A pass that was killed no longer holds its migration for two hours** (0143 T1). A deploy, a
  worker out of memory and a run at its time limit leave a run row that says *running*. The tick
  believed it for two hours: no pass for that migration, and a place taken under the cap. The row is
  closed now by the same job's next attempt, or by the tick about a minute after the job queue says
  the job is over, never while its process may still run, whichever worker it runs on. The run's
  history calls it *Cut off* (*Afgebroken*), not *Failed*, and says that what it copied is kept. The
  appliance closes the rows its last process left open when it starts.

- **A check that was killed no longer holds its button** (0143). A check whose worker was killed at
  each of its three attempts said *running* for good, and *Run the check* only joined it, so that
  migration could not be checked again. After four hours it reads as no check, and a press starts a
  new one. The page's sentence for a check that is gone named the appliance on the service too.

- **Access that was taken back is not used by a count, a check or a read-back that is running**
  (0108 T8 (c)). A pass asks between items whether it must stop, and stopped within a quarter of a
  minute after somebody withdrew their permission. A count and a check read on to their end, and a
  read-back too. They ask the same question now, by the function that already stopped them when an
  organisation was closed (0139 T7).

- **A file that is too slow for one pass waits for a person** (0143 T4). A pass is ended after an
  hour and a file is copied in one go, so a file under the 10 GB limit over a slow connection
  started again from its first byte on every pass, and nobody was told. After three passes that
  began it in their first quarter of an hour, and ended while it was being copied, it is parked,
  with a sentence that says what happened and what to do: copy it by hand, or press *Try again* once
  the connection is faster. A file that comes up behind the first copy of the mail is not judged by
  that pass, and two or more slow files of one folder are copied one at a time before any of them is
  given up on.

- ***Last active* says when something was last copied** (0154 T1). It was when the pass took up the
  data type, so a first copy that was copying read *last active 40 minutes ago*.

### Security

- **The public site says HTTPS only** (workplan 0158 D12). It sent no `Strict-Transport-Security`.
  Every answer now carries the app's line: a year, the names below the site's own too, no preload.
  `www` has no names below it. A test holds the two configurations to one line.

## [0.2.0-alpha.41] - 2026-12-23

A new screen's heading takes the keyboard's focus, so a screen reader says which screen opened,
and help that was only a hover text is on the screen or in a fold a finger can open (workplan
0145 T3 (b), T7 (b)); the accessibility statement lists no known gap. A deploy's afternoon check
says whether the self-hosted runner's own list of jobs is the release's and in use, and the daily
summary counts the organisations the hourly purge passes by (0006 §AF). No migration of the ledger
or the managed database since alpha.40, and no job schema version (49), pg-boss version or
identity provider pin moved.

### Added

- **Help a finger can reach** (0145 T7 (b)). Help that was only a hover text, which a phone does
  not show, a keyboard alone cannot open and not every screen reader reads, is now on the screen or
  in a fold. *Check* says what each result means in a fold under its table, *What the results
  mean*, for the results the report has. Folds or lines also say what *left as they are* means on
  the progress strip, *name not recorded* on *Confirmed*, what *Pause* does, and what an earlier
  export is on *Deletions*. *Set up* and *Sharing* say who settled a step or a share, and when,
  beside it, and *Moves* says the day beside how long ago. The support console shows its times
  under their days, why an address is not a link, and where a link opens. The accessibility
  statement drops its last known gap.

- **A new screen's heading takes focus** (0145 T3 (b)). A link to another screen left the
  keyboard's focus on the menu, or on nothing, so a screen reader did not say that a new screen
  had opened. Now the new screen's heading takes focus, or the section a guide link names, with no
  jump; not on Back or Forward, and never over a field the screen focuses itself or a dialog. The
  accessibility statement moves the line from its known gaps to what has been done.

- **A deploy's afternoon check says whether the runner's own list is the release's, and in use**
  (0006 §AF, question 12). `deploy-check.sh afternoon` runs `install-job-hook.sh --check`, which
  now also says whether the runner's service started after the list was put in place: a runner
  started before it runs every job without it. Step 9 of *A deploy, step by step* installs the
  list from the tag before the runner starts, so a release that changes the list brings it to the
  runner.

- **The daily summary counts the organisations the purge passes by** (0006 §AF, question 7). The
  box checks' *Daily summary* says how many of live's organisations the hourly purge passes by
  because their status and closure disagree, never which: the purge's warning in live's log names
  each, and a person decides (operator runbook, *An organisation the purge passes by*). Its
  condition is the purge's own, held to it word for word by a test; an answer it cannot read is
  *not read*, never 0.

## [0.2.0-alpha.40] - 2026-12-23

The sign-in moves out of the browser's storage into a cookie no script can read, and the sign-out
ends the identity provider's session by a redirect no script reads (workplan 0158 T2). The identity
provider is Zitadel v4.23.2, with two security fixes. A pass stores Microsoft's new refresh token
where the grant it read is kept, so a Microsoft grant no longer ends 90 days after consent
(ADR-0052 amended). Invitations and role changes are recorded in the audit log. The self-hosted
runner takes only the jobs on its own list, once the owner installs its hook. A large file
rewritten on Nextcloud no longer records the version it replaced. No migration of the ledger or the
managed database since alpha.39, and no job schema version (49) or pg-boss version moved; the
identity provider's database moves one way with Zitadel.

### Added

- **An invitation and a role change are recorded** (workplan 0137 T4, open question 4). Beside
  `member.removed`, the Team page's invitation writes `member.invited` and a role change writes
  `member.role_changed`, in the act's own transaction, with the caller as actor and no address,
  so "who let this person in, and as what" has an answer in the operator's log.

### Changed

- **The identity provider is Zitadel v4.23.2** (workplan 0119). It carries two security fixes: an
  identity provider intent's success and failure addresses must be on the instance's own domains,
  and login v1 changes a password only at the flow's change-password step, after every factor.
  The move is one-way for the identity provider's database; live takes it with this release,
  after a dump of its identity provider.

### Fixed

- **A large file rewritten on Nextcloud no longer records the version it replaced.** A file sent
  in pieces is assembled by a final `MOVE`, and Nextcloud has answered a rewrite's `MOVE` with
  the ETag the file had before, seen twice in the integration runs on arm64. Recorded, that
  version was stale at once, and the next rewrite would have been refused as if the owner had
  edited the file. When a rewrite is answered with the version it replaced, the writer now asks
  the file for its version and records that.
- **A Microsoft grant no longer ends 90 days after the person's consent** (0006 §AG, RSK-02;
  ADR-0052 amended on the owner's *"A, B: yes."*). Microsoft answers every refresh with a new
  refresh token and lets the old one run out on its own 90 days; the token provider kept
  redeeming the one it was given, and every pass started again from the token stored at consent.
  The provider now redeems the newest token it holds, and a pass stores each new one where the
  grant it read is kept: the migration's own grant, or the account's. Only over the very token it
  succeeded, so a grant withdrawn or replaced by a new consent is never written to. A Test and the
  appliance keep it in memory.

### Security

- **The self-hosted runner takes only the jobs on its own list** (0006 §AF, question 12; the
  owner's *"A, B: yes."*). The runner holds the Docker socket of the machine live runs on, and a
  branch that added a workflow naming it would have run there at its push, before any guard in
  the repository read it. `deploy/runner/job-started.sh` runs on the runner before every job and
  refuses any job it does not list: five workflows, each with its events, jobs and refs, the
  E2E lanes from any branch and the rest from `main` only. `deploy/runner/install-job-hook.sh`
  installs, checks and removes it, and `scripts/a-runner-that-takes-only-its-jobs.unit.test.ts`
  holds the list to the workflows. The owner installs it on the runner (operator runbook, *The
  runner's own list*).
- **The sign-in is a cookie no script can read** (workplan 0158 T2; an outside, read-only check
  of 2026-12-22, RSK-02). The app kept the identity provider's ID token in the browser's
  `localStorage`, where any script running in the page could read it. The page now hands it to
  the API once, at sign-in (`POST /api/session`), which verifies it and answers with the cookie
  `__Host-ownpace-session`: `HttpOnly`, `Secure`, `SameSite=Lax`, host-only, ending when the token
  does and after a day at most. A request signed in by the cookie that changes something is
  refused unless the browser says it comes from the app's own pages, and one that reads is
  refused when the browser says another site sent it; a request with an `Authorization: Bearer`
  header is read by it, as before. The sign-out is a navigation: the API expires the cookie and
  redirects to the issuer's end-session address, so the issuer's session ends too, and no answer
  a script can read carries the token. The link pages send no cookie.
  Privacy §5 says so in both languages, and the two recipes that copied the token from the
  browser console copy the cookie's value from the browser's list of cookies.

## [0.2.0-alpha.39] - 2026-12-22

Answers to two outside, read-only checks of 2026-12-22. The identity provider reads its masterkey
from its environment, no longer from a command line any user on the host could read, and a guard
keeps every secret off the stacks' command lines. The demo Nextcloud's admin gets a generated
password instead of one written in the repository. The hourly purge names each organisation whose
status and closure disagree. The request path keeps only SELECT and INSERT on the audit log and can
no longer rewrite an erasure receipt. A pull request's image gate reads `main`'s accept list.
Smaller fixes reach the env checker, `env-upsert.sh`, the Nextcloud setup and the DNS wait. Two
migrations, ledger 0077 and managed 0074: live's deploy of this release is one-way. No job schema
version (49) or pg-boss version moved since alpha.38.

### Added

- **A guard that the API runs as one process** (#2460, 0006 §AF, question 3). A Google consent's
  state lives in the API's process memory, signed with a key the process makes when it starts, so
  a second instance would fail about every other consent. `scripts/an-api-that-runs-as-one-process.unit.test.ts`
  fails on `replicas`, `scale`, a dropped `container_name`, `node:cluster` or a process manager.

### Fixed

- **Seven findings of an outside, read-only check of 2026-12-22, fixed** (#2461, 0006 §AG).
  Zitadel reads its masterkey from its environment (`--masterkeyFromEnv`), no longer from a
  command line every user on the host could read, and a guard holds every stack file to no
  secret on a command line. The demo Nextcloud's admin no longer takes a password written in
  the repository: `ensure-env-secrets.sh` generates it, and the demo setup refuses an empty one.
  `check-env-agreement.sh` refuses text after a closing quote and checks an indented line;
  `env-upsert.sh` names a refused pair by its place and never prints it;
  `setup-nextcloud-users.sh` shows its hint when nothing answers; `checkPropagation` reads
  every TXT record and refuses a type it cannot check; and `optionalAuth`, which no route used
  and which passed a failed membership read on as an anonymous request, is gone.
- **Three documents say what runs** (workplan 0006 §AF, an outside, read-only check of 2026-12-22).
  The breach procedure no longer says a task run's output goes when its run ends, which was
  Trigger.dev's until alpha.18: a job run's output is the worker container's, which a deploy
  removes with the container. The incident runbook's disk row names the job worker, not "the task
  runner". The bring-up guide's section on the site's nginx image says that since alpha.35 the
  build takes BusyBox's three packages alone, at a floor, so a newer Alpine build no longer stops
  it, and that the guard's lists are `PINS` and `FLOORED`.
- **The hourly purge names each organisation whose status and closure disagree** (#2460, 0006 §AF,
  question 7, an outside, read-only check of 2026-12-22). It erases an organisation only when its
  status is `closed` and its closure row's day has passed. Where the two disagree (closed with no
  closure row, a closure row beside an open one, or one left `deleting`), it passed the
  organisation by without a word, and the first kind was never erased. Each run now warns once
  per organisation and counts them as `disagreeing` in its summary. It never decides which half is
  right: the operator runbook's *An organisation the purge passes by* says what to do.
- **The Billing screen's Storage and Data transfer tiles leave out a skipped item** (#2460, 0006
  §AF, question 9). Their filter named `skipped` beside `copied` and `updated`, though a skipped
  item writes nothing to the target. Nothing writes `skipped` today, so no number changes, and the
  bill reads the tier, not these tiles.

### Security

- **The request path keeps only SELECT and INSERT on the audit log, and an erasure receipt is kept as written** (#2462, 0006
  §AF, questions 11 and 6, an outside, read-only check of 2026-12-22). Ledger 0077 revokes UPDATE and
  DELETE on `audit_log` from `app_user`. Managed 0074 narrows its UPDATE on `erasure_record` to
  `withdrawn_at`, the one column a reopen writes, and a trigger refuses any change to a receipt the
  purge completed, whoever asks. **These are migrations: the deploy that takes them is one-way.**
- **A pull request's image gate reads the base branch's accept list** (#2462, 0006 §AF, question 8).
  An exception a pull request added counted for its own image; a release reads `main`'s list at C,
  and so does the gate now. An exception goes in by a pull request of its own first.
- **CVE-2026-97047's four accepted entries out, in Zitadel's and Gatus's images** (#2449, workplan
  0119). The owner accepted it in both images' own Go binaries, in `golang.org/x/net` and in Go's
  standard library, to 2027-01-17 (*"Go findings: yes"* of 2026-12-18). The image scans of
  2026-12-21 read it in neither image: the scheduled one (Security Scan run #7705) and the one of
  alpha.36's commit (run #7709) each say the four entries *match no finding of this scan: it can
  go*, and so do the two of 2026-12-22, the scan of alpha.38's commit (run #7740) and the scheduled
  one (run #7742). Neither image changed; what changed is what the scan's advisory data says of
  their builds. `scripts/image-scan-accepted.json` holds 19 entries, Zitadel's 7 and Gatus's 12, to
  2027-01-17.

## [0.2.0-alpha.38] - 2026-12-22

A deploy of live that checks itself, and two fixes testers meet on their first day. Live's deploy
is eleven steps, each one command or one action in the app: `deploy-check.sh` works out what live
should show before the deploy, right after it and in the afternoon after it, and says per check, in
one short line, whether it does (workplan 0187). The Accounts page asks the company question before
an organisation's own fields, and a new account starts with everything it can serve ticked (0153).
The visits' count by hand no longer stops when the site's new container has served nobody yet
(0183). No migration, and no job schema version (49) or pg-boss version moved since alpha.37: live
goes from alpha.37 to this release reversibly, in its first deploy that checks itself.

### Added

- **A deploy of live that checks itself: `deploy-check.sh before`, `after`, `afternoon` and
  `hold`** (workplan 0187; the owner, 2026-12-21: *"The deployment now costs a lot of steps, that I
  copy paste. Can you perhaps merge most of the steps into one or a few scripts, or remove steps
  that are no longer needed?"*). Live's deploy ran from a sheet of some 37 blocks, each with its
  expected output written out by hand and read back against prose. `deploy/compose/deploy-check.sh`
  works every expectation out itself, from the tag and its message, `deploys.log`, the copy's note,
  the tag's own files, `.env`'s keys and the running stack, and prints one line per check, at most
  90 characters, `ok` or `STOP` and why, then `ALL OK (<n> checks)` or `STOP: <k> of <n> checks
  failed`, exit 0 only when every check is ok; `-v` says what a stopped check read. `before <tag>`
  (22 checks, ending with the deploy's own dry run) runs right before the deploy, `after <tag>` (20)
  right after it, and `afternoon <tag>` (8) after the first daily duties; `hold` reads the hold and
  the drain. It never prints a value from `.env`, a key or its id, an address or a count of
  visitors, and it writes one line: `after` cites the Release run, what proved the tag and the
  waiver in `deploys.log`, once. The images a release builds on this machine are no longer built
  by hand before the hold (`deploy-live.sh` builds them since alpha.34), and the visits are no
  longer counted by hand after the deploy (the box checks count them every ten minutes): the
  steps are eleven, in docs/managed-bring-up.md, *A deploy, step by step*. The deploy that brings
  the script runs `before` from the tag's copy, through a pipe.

### Changed

- **A new Google or Microsoft account starts with everything it can serve ticked** (workplan 0153;
  the owner, 2026-12-22: *"Yes. By default a user want to be able to migrate all. So tick all by
  default."*). On the Accounts page, a new account's *What this account will serve* started with
  nothing ticked; it now starts with every kind this deployment serves for that account, and the
  consent still asks for exactly what is ticked. *Reconnect* starts from what the account carries,
  and *Start a migration* from *What moves?*, as before.

### Fixed

- **The visits' count after a deploy, before anybody has visited the new site** (workplan 0183).
  `site-visits.sh` stopped with exit 1 when the site's only container had served nobody through the
  public name yet: the run added no line, and the merge then read a file of this run's lines that
  was never made, blamed `totals.tsv`, and wrote no day into live's database. The file is now made,
  empty, before the merge, so the run draws `trends.html` again and writes the days `totals.tsv`
  keeps. Live met it on 2026-12-22, at the first count by hand after alpha.37's deploy, and one
  visit to the site let the count through. The ten-minute count (`--today`) already made the file.

- **The Accounts page asks the company question before an organisation's own fields** (workplan 0153
  T7 (d)). Adding a Google account there showed Google's domain-wide service-account key, marked
  experimental, to anybody, and a Microsoft account its tenant. As in *Start a migration*, they now
  wait behind *Is this a company account with an administrator?*, and appear on a yes.

## [0.2.0-alpha.37] - 2026-12-21

The release testers start on. The texts they accept are approved for the Alpha at 1.0, with four
parked changes made in place and one word the owner chose on reading them: privacy §5 says that a
member of staff (*een medewerker*) decides every request for access made without a code. Privacy
§4.4's gifts are recommendations, the Alpha conditions' §1 says private individuals only, with
family and acquaintances you help, privacy §4.6 says what a person's own pages show, and the Dutch
terms name the free plan *Gratis*; the tester guide says §1 in its own words. The operator's Support
page shows the service's own numbers and the website's visits a day, today's so far among them,
which live counts from the site's own log into its database every ten minutes. Managed migration
0073 holds those day totals, totals only, and two views only an operator reads. No ledger migration,
and no job schema version (49) or pg-boss version moved since alpha.36. Live goes from alpha.33 to
this release in one deploy, past alpha.34, alpha.35 and alpha.36: one way, pg-boss's job schema
moves from 48 to 49 and managed migration 0073 is applied.

### Added

- **Numbers on the support page: the website's visits a day, today so far among them, and the
  service's own counts** (#2450, workplans 0183 and 0184; the owner, 2026-12-21: *"Also do a small
  stats in the UI: i need it before golive to have some idea of number of visitors. Also record them
  for the www site (if you did not do so already)."* and *"I want live stats, not just with each
  deploy."*). Support's first screen has a *Numbers* card: the visits to www.ownpace.eu a day for
  the last 28 days, as bars and a table, today so far and the visits and page views of the last 7
  and 28 days, a day counted before it ended marked *so far*, and when the site was last counted;
  and the blocks `operator.sh numbers` prints, each state in all, in 30 days and in 7. A deployment
  that never counts its site, the OTA stack, says so. **Managed migration 0073** adds
  `site_visit_day`, one row a day of totals only (visits, page views, pages not found, when
  counted), with row security FORCEd, no policy and no privilege for `app_user`, and two support
  views with the operator predicate, `support_site_visits` and `support_numbers`. `GET
  /api/support/numbers` reads both in a READ ONLY transaction, answers anybody who is no operator
  404, and records no support read: the numbers are of nobody. `site-visits.sh` writes every day of
  `totals.tsv` into the table once `totals.tsv` and `trends.html` are written, as one upsert in one
  transaction over the owner connection; a day's numbers never go down, and a database it cannot
  write fails the run with both files kept. `site-visits.sh --today` writes only today's and
  yesterday's day rows, with no image build, no GoAccess and no file, and `box-checks.sh` runs it
  every ten minutes on the timer live already has: a count that fails is one line in its journal,
  never a mail or a failed check. No new systemd unit. The site's take-down also deletes the rows.
  The privacy text is unchanged: the same totals, counted from the same log, kept as long as the
  site runs. Live's deploy of the release that carries this applies migration 0073.

### Changed

- **The texts a tester accepts, approved for the Alpha at 1.0, with four parked changes made in
  place** (#2417, workplans 0139, 0176, 0177 and 0180). On the owner's *"D: yes and now"* of
  2026-12-19, and the owner's read of every new Dutch sentence on 2026-12-21. Privacy §4.4's *Gifts*
  is *Recommendations*: a code lets its person in at once, the giver sees that it was used, and a yes
  at the door that the address is a Google account puts it on Google's list; §5 says that a member of
  staff decides every request made without a code (*een medewerker*, the owner's word of 2026-12-21),
  and that a code lets its person in on the recommendation of the member who made it. The Alpha
  conditions' §1 says *Private individuals only*, with family and acquaintances you help, and
  privacy §3 cites it. Privacy §4.6 keeps how a person's own pages speak to them, and says what those
  pages show of the member who sent the link; the link page says *How Ownpace handles your data:*
  where it said *By continuing you accept how your data is handled:*. The Dutch terms name the free
  plan *Gratis*. Nobody had accepted any version, so all six files stay 1.0, edited in place: privacy
  last updated 2026-12-21, the terms and the Alpha conditions 2026-12-19. The tester guide's bullet on
  who takes part says the conditions' §1 in its own words.

## [0.2.0-alpha.36] - 2026-12-21

A small release that clears the last of Alpine's accepted findings. GoAccess, which counts the
site's visits, takes busybox and busybox-binsh at 1.38.0-r12 or later, Alpine 3.25's fix for
CVE-2026-124747, and its arm64 build took 1.38.0-r13. The databases' two krb5-libs entries go too,
since the image scans of their new base read no such finding. `scripts/image-scan-accepted.json`
holds Zitadel's and Gatus's 23 and none of Alpine's. No ledger or managed migration, no job schema
version (49) and no pg-boss version moved since alpha.35. Live skips alpha.35: its deploy from
alpha.33 to this release takes pg-boss's job schema from 48 to 49, one way.

### Security

- **The databases' two accepted krb5-libs findings taken out** (#2447, workplan 0119).
  CVE-2026-137717 in `krb5-libs` was accepted in both databases' images to 2027-01-02, while
  Alpine's aarch64 index did not serve the fix. On their new base, PostgreSQL 18.7's Alpine 3.24
  build, the image scans of both databases read no krb5-libs finding: the scan of #2445 (Security
  Scan run 50777026192) and the image scan of alpha.35's commit (run #7699) each say both entries
  *match no finding of this scan: it can go*. No Dockerfile changed for them.

- **GoAccess takes BusyBox at 1.38.0-r12 or later, and its two accepted findings are out** (#2447,
  workplan 0119). GoAccess, which counts the site's visits, builds on `alpine:3.25.1`, whose busybox
  and busybox-binsh 1.38.0-r9 the image scan read at one high each, CVE-2026-124747, accepted to
  2027-01-02. The first RUN of the run stage in `deploy/compose/goaccess/Dockerfile` now takes both
  at 1.38.0-r12, Alpine 3.25's fix, or any later build, from Alpine's signed repository, as the
  site's nginx takes BusyBox's three. It refuses a base that already carries the fix, stops with a
  message naming the fix when Alpine's mirror serves no build at the floor, refuses an install that
  moved anything else, and prints what it took. Not ssl_client, which the run stage removes with
  OpenSSL. `scripts/image-scan-accepted.json` holds 23 entries, none of them Alpine's, and the guard
  that refuses an entry for a BusyBox fix an image's own build takes reads GoAccess too, with Alpine
  3.25's fix. Alpine 3.25's aarch64 index serves the fix: this pull request's arm64 build took
  busybox, busybox-binsh and ssl_client 1.38.0-r13, and its image scan of GoAccess read nothing a
  release would refuse and nothing accepted. `site-visits.sh` builds the image again at its first
  run after the deploy that brings this, and that build reaches Alpine's mirror.

## [0.2.0-alpha.35] - 2026-12-21

A maintenance release that takes what alpha.34 left waiting. The five images this repository builds
on Alpine 3.24 take BusyBox 1.37.0-r35 or later, so thirty accepted BusyBox findings are out of the
accept list. The site and the web image run nginx 1.31.11 and the pooler PgBouncer 1.26.2; GoAccess
builds on Alpine 3.25.1, and both databases on PostgreSQL 18.7's Alpine 3.24 build, named by its
line. Each machine builds the renamed images at its next `up`, and each database restarts once. A
pull request that changes a database's Dockerfile builds and starts both databases on arm64 too.
The managed edition's job runner moves to pg-boss 12.43.0 and its job schema from 48 to 49, one
way: once this release's worker has started on a database, the code of alpha.34 or earlier does not
run on it again. PGlite 0.6.3 with pglite-tools 0.5.3 (PostgreSQL 19.0 both, no carry-over),
TypeScript 7.1.2 for the type checks, and Dependabot's npm group with @azure/msal-node 7.2.5. No
ledger or managed migration moved since alpha.34. Live skips alpha.34.

### Changed

- **Dependabot's npm group, seven updates over two pull requests, with @azure/msal-node 7.2.5**
  (#2437, #2444, Dependabot's minor-and-patch group). At run time: @azure/msal-node 7.2.4 to 7.2.5,
  in the connectors, croner 11.1.0 to 11.2.0, the scheduler's cron parser, and for the web app
  `@tanstack/react-query` and `@tanstack/react-query-devtools` 5.108.7 to 5.108.8, lucide-react
  1.93.0 to 1.94.0 and react-router 8.5.4 to 8.5.5. For tests only: playwright-core 1.66.0 to
  1.66.1.

- **The managed edition's job runner is on pg-boss 12.43.0, from 12.41.0, and its job schema moves
  from version 48 to 49, one way** (#2443, workplan 0119). pg-boss's migration adds one partial index,
  `job_i18`, for a fetch by group that the runner does not use. In one transaction under its own
  lock, it replaces `create_queue()` and queues the index's build. The worker then builds it with
  `CREATE INDEX CONCURRENTLY`, which holds up no read or write. The runner's
  `PG_BOSS_SCHEMA_VERSION` is 49, so the worker and API of alpha.34, or of any earlier release,
  refuse the migrated schema rather than run on it. Once this release's worker has started on a
  database, alpha.34's code does not run on that database again; the way back is the copy taken
  before the deploy. The deploy to this release is therefore one-way, which `deploy-live.sh` says.
  Live skips alpha.34 and takes this move with alpha.35. The migration is the same in every release
  from 12.42.1 to 12.43.0, and the rest of what 12.42 and 12.43 change is in parts of pg-boss the
  runner does not use (flows, a fetch by group, pg-boss's own `work()`, options of `findJobs` it
  does not pass) or in how pg-boss starts and stops.

- **PGlite 0.6.3, with its dump tool pglite-tools 0.5.3** (#2442, carrying Dependabot's #2438). The
  appliance's embedded database moves from 0.6.1 to 0.6.3, PostgreSQL 19.0 both, so a data directory
  needs no carry-over. The dump tool moves with it: each release of the tool names the one PGlite
  it pairs with, and the carry-over's dump must pair with the engine
  (`scripts/the-old-engine-only-carries-over.unit.test.ts`). Dependabot's pglite group offered the
  tool alone, since the engine's range `^0.6.1` already admitted 0.6.3; the range now names 0.6.3.
  The old engine, PGlite 0.5.17 under `pglite-postgres18`, is unchanged. The whole unit suite passed
  on the move.

- **TypeScript 7.1.2 runs the type checks** (#2435). `tsc`, installed as `@typescript/native`, goes
  from 7.0.2 to 7.1.2, the first stable 7.1, in the root, `apps/api` and `apps/web`. For
  development and CI only. The name `typescript` stays on `@typescript/typescript6` 6.0.2:
  typescript-eslint 8.76.0 admits TypeScript `>=4.8.4 <6.1.0`, and 7.1.2's package root still
  exports only the version, though it moved its own API out of `unstable/` (AGENTS.md).

- **nginx 1.31.11 for the web image and the site's nginx, and Alpine 3.25.1 for GoAccess** (#2445, workplan
  0119; Dependabot's three pull requests, carried in one change). The site's build stopped at its
  check of the base on both platforms, as its Dockerfile said it would: `nginx:1.31.11-alpine-slim`
  carries libcrypto3 3.5.10-r0, the version the step took from Alpine's mirror (Images run
  50486289810). OpenSSL's two left the site's step and the web image's OpenSSL step went; the pull
  request's builds of both images and its image scans are the check that the base carries both. The
  site's build takes BusyBox's three alone, and `images.yml` reads those three back. GoAccess builds
  on `alpine:3.25.1`: the image scan of Dependabot's pull request read no finding with a fix in it on
  arm64 but busybox's and busybox-binsh's at 1.38.0-r9, both accepted (Security Scan run
  50486288181). The site's image is renamed `localhost/nginx:1.31.11-alpine-slim-9e444723de77`,
  which each machine builds at its next `up`.

- **The pooler is PgBouncer 1.26.2** (`edoburu/pgbouncer:v1.26.2-p0`, #2445, workplan 0119; Dependabot's
  pull request, carried in this change). Its build stopped at its check of the base on both
  platforms: the base carries libpq 18.7-r0, the version the step took (Images run 50745000664).
  Upstream's image is Alpine 3.24.4's root filesystem with PostgreSQL's client added, by its history
  on Docker Hub, so libpq, postgresql18-client, musl and musl-utils left the step, which takes six
  packages: BusyBox's three at their floor and libcrypto3, libssl3 and zlib at exact versions. The
  pull request's builds and its image scan of the pooler are the check that the base carries the
  four. The last step asks for PgBouncer 1.26.2 and psql 18.7, and a guard refuses a base older
  than 1.26.2, the release Dependabot offered. `pgbouncer.ini` is unchanged. The image is renamed
  `localhost/pgbouncer:v1.26.2-p0-77cb28378e4d`.

- **Both databases run the official image's Alpine 3.24 build, named by its line** (#2445, workplan 0119;
  the owner's option A). The bases were `postgres:18.7-alpine`, a tag whose build of 2026-12-16 is on
  Alpine 3.25; they are `postgres:18.7-alpine3.24` at its build of 2026-12-16, the same PostgreSQL
  18.7 on the same Alpine 3.24.4 root filesystem as before. Dependabot is expected to propose 3.24
  builds and 18.x on 3.24 only, and a guard holds the line. The two steps that took libxml2
  2.13.9-r5 and OpenSSL 3.5.10-r0 from Alpine's mirror went with the move; the pull request's builds
  of both databases and its image scans are the check that the base carries both. The integration
  tests' Postgres and migration-lint's dev database move with it, and the pin watch compares a tag
  that names its Alpine line with that line's tags alone. Both databases' image is renamed
  `localhost/postgres:18.7-alpine3.24-8293931113ef`; each machine builds it at its next `up`, and
  each database restarts once.

### Fixed

- **A pull request that changes a database's Dockerfile builds and starts both databases on arm64
  too** (#2445, workplan 0119). The check was one amd64 leg, `build (postgres)`, while Alpine serves each
  platform's packages from an index of its own; on 2026-12-18 the arm64 builds failed where amd64
  passed, and only the image scan's legs showed it. It is now `build (postgres, amd64)` and
  `build (postgres, arm64)`, each on a runner of its platform, each checking the image it started is
  that platform's, and neither cancelling the other.

### Security

- **BusyBox 1.37.0-r35 or later in the five images this repository builds on Alpine 3.24, and the thirty
  accepted BusyBox findings taken out** (#2445, workplan 0119). The site's nginx, the web image, the pooler
  and both databases take busybox, busybox-binsh and ssl_client at a floor of 1.37.0-r35, which
  carries Alpine's fixes for CVE-2026-38754 and CVE-2026-124747; both of Alpine's indexes serve it
  since 2026-12-20, and an index that serves only r32 is refused. The image scan of alpha.34's commit
  read none of the thirty in four of the five already, and the web image's next build takes r35. Four
  accepted findings stay, to 2027-01-02: CVE-2026-124747 in GoAccess's busybox 1.38.0-r9, which
  Alpine 3.25.1 still carries, and CVE-2026-137717 in krb5-libs in both databases, which no step
  takes: the pull request's image scan of each database reads the new base's, and where it finds
  none the two entries can go. A guard refuses an accepted BusyBox finding in an image whose own
  build takes the fix.

## [0.2.0-alpha.34] - 2026-12-20

A hardening release. An outside, read-only check listed fourteen findings on 2026-12-20; each was
read, and the thirteen true ones are fixed. Among them: the IMAP writer read a destination folder
once for every message it wrote, a link share was stored with what opens it, and an API route
stored a payment method nobody checked. That route is retired, a breaking change for any caller
outside this repository. Live's deploy builds the images a tag builds on the machine before
anything moves, or refuses. The scan of the running API fails a pull request on a door without
sign-in or a server error. Every CI job has a time limit. The appliance reads the mapping the
quickstart has you write. Dependabot's npm group brings imapflow 2.15.0 and nodemailer 10.6.7. No
ledger or managed migration, no job schema version (48) and no pg-boss version moved since
alpha.33. The site's nginx, the pooler and both databases build on amd64 again, with BusyBox's
three at a floor rather than an exact build. The BusyBox and krb5-libs findings stay accepted to
2027-01-02 (#2418); #2400 raises the floors once Alpine's aarch64 index serves the fixes.

### Changed

- **Dependabot's npm group, 12 updates, with imapflow 2.15.0 and nodemailer 10.6.7** (#2424,
  Dependabot's minor-and-patch group). At run time: imapflow 2.12.2 to 2.15.0 and nodemailer 10.6.6
  to 10.6.7, in the mail connectors, and for the web app lucide-react 1.90.0 to 1.93.0 and its
  build's vite 8.4.2 to 8.4.4. For development and tests only: eslint 10.17.0, `typescript-eslint`,
  `@typescript-eslint/eslint-plugin` and `@typescript-eslint/parser` 8.76.0, jsdom 31.3.0,
  testcontainers 12.2.3, tsx 4.23.16 and `@types/react` 19.3.4. E2E (self-hosted) on PostgreSQL and
  on PGlite, and E2E (managed), were green on its branch.

- **Live's deploy builds the images a tag builds on the machine before anything moves, or refuses**
  (#2413, workplan 0132 T6, with 0119). Three images are built on the machine itself, never pulled,
  each under a name that ends in the hash of its Dockerfile's instructions: the database's
  and the pooler's (`managed.yml`) and the site's nginx (`www.yml`). A release that changes one of
  those Dockerfiles names an image the machine does not have, and `deploy-live.sh` met its build
  late: inside the hold for the first two, and after the release's migrations for the third. The
  Dockerfiles take Alpine packages at exact versions, and Alpine's mirror keeps only a package's
  newest build, so a build that passed on the day of a release can fail days later. The script now
  builds what is missing among its refusals, from the tag's own Dockerfile read from git's objects,
  so the checkout is not touched. A build that fails refuses the deploy, naming the image, with
  Docker's last words and nothing moved; so do a Docker it cannot ask, a tag without the Dockerfile,
  and a build that leaves the machine without the name. `--dry-run` builds nothing and names what
  the deploy would build, and a name the machine already has is never built again. A deploy runs the
  script of the release live is on, so this holds from the deploy after the one that moves live onto
  this release; for that one, the images are built by hand before the hold, as before
  (`docs/managed-bring-up.md`, *The images a release builds on this machine*).
  `scripts/a-deploy-from-a-named-tag.unit.test.ts` has 24 new cases, against a stubbed Docker;
  nothing in the change ran against a real one.

- **The scan of the running API fails a pull request, and a dispatch, on a door without sign-in or a
  server error** (#2412, workplan 0178 T8; the owner's D4 (a) of 2026-11-26). Schemathesis has
  scanned the running API nightly on `main` since 2026-11-27 and failed nothing it found, so a door
  that lost its sign-in was read the night after its merge. D4 (a) asked for 14 quiet nights first,
  and the nineteen scheduled runs from 2026-11-29 to 2026-12-18 flagged no operation under
  `ignored_auth` or `not_a_server_error`. `schemathesis.yml` now also runs on every pull request,
  with no `paths:` filter, and an operation either of those two checks flags fails the job. A
  dispatch fails the same way: the job is `Schemathesis` on every event, a required check is matched
  by its name, and a dispatch on a pull request's branch reports on that pull request's own commit.
  The night's run on `main` alone reports only, and the two conformance checks and the second
  identity fail nothing on any event. A pull request is scanned with the night's cap of 100 cases
  per operation; its summary counts, names no operation and gives the run's seed, and a re-run draws
  a new seed, so a green re-run is not a fix. `Schemathesis` becomes a required check once the owner
  adds it to the ruleset on `main` (the owner's answer of 2026-12-19, as advised); until then a red
  one stops no merge. CI only: nothing deployed changes.

- **The image scan's report job fails for a missing report, never for an issue it could not keep**
  (#2410, workplan 0119). It failed whenever one `gh` call failed while it kept its issues, though
  every report had been read and `image-gate.json` written, and Release's preflight reads a report
  job that did not pass as *an image scan left no report*: one server error on the scan of a
  release's commit would have refused the tag for the wrong reason. Now only a report that is
  missing or cannot be read fails it. Each issue call is tried three times, with short pauses and
  time limits (20 seconds for one `gh` call, 120 for all the issue calls of a run). An issue the
  scan could not keep is a warning in a green run, a comment whose edit failed is said again by the
  next run, where it was lost before, and the release gate's issue is kept first. The list job asked
  for the repository's tags once, and on 2026-12-08 one refused request cost that day's scheduled
  scan; it now asks three times. Nothing deployed changes.

- **Every CI job has a time limit, and fifteen hooks that start a database get 120 seconds** (#2411,
  workplan 0119). Fifteen jobs in five workflows named no `timeout-minutes`, so each had GitHub's
  360 minutes. On 2026-12-13 the push run of `main` lost `integration-tests` 51 minutes into a job
  that takes 13, and it ended then only because GitHub noticed that its runner had stopped
  answering; a hung push run holds every later push to `main` behind it. Each of the fifteen now has
  about three times what it usually takes, at least twice its longest run that passed, and never
  under ten minutes, read from the 509 runs of the five workflows created from 2026-12-08 to
  2026-12-18; `gitleaks` and `security-scan` have 15. The thirty-six jobs that already had a limit
  keep it. `scripts/a-job-with-six-hours-to-hang.unit.test.ts` fails on a job with no limit, or with
  one over 90 minutes that it does not name (`release.yml`'s `publish-images` keeps its 150).
  Fifteen `beforeAll` hooks that start PGlite and apply both migration chains, four at 30 seconds
  and eleven at 60, get the 120 seconds #2371 gave three others in alpha.32, and
  `scripts/a-fixture-with-ten-seconds.unit.test.ts` holds each of the 269 such hooks to at least
  120. No product code changes.

- **CI's CodeQL action moves to v4.39.7** (#2423, Dependabot's actions group), in the three
  workflows that analyse or upload with it: `codeql.yml`, `security-scan.yml` and `semgrep.yml`. The
  release addresses GHSA-r4rr-x8p7-qv2x and moves the default CodeQL bundle to 2.27.7. Nothing
  deployed changes.

### Removed

- **`POST /api/billing/payment-methods`, which stored a payment method nobody checked** (#2433,
  workplan 0006 §AD; an outside, read-only check of 2026-12-20). It stored what it was sent as an
  active payment method, with a Mollie id made up from the clock when none was sent, and asked
  Mollie nothing. No screen has called it since 0039 T4, nothing charges a stored method, and the
  alpha invoices nothing. An add now answers 404 `route_not_found` and writes nothing; its entry in
  `apps/api/docs/openapi.yaml` and the web client's unused `addPaymentMethod` went with it. The
  list (`GET`) and the default (`PATCH …/default`) stay. **A breaking change** for any caller
  outside this repository; none inside it calls the route.

### Fixed

- **The site's nginx, the pooler and both databases build on amd64 again, with BusyBox's three at a
  floor of 1.37.0-r32** (#2436, workplan 0119). Their Dockerfiles took busybox, busybox-binsh and
  ssl_client at exactly 1.37.0-r32, and Alpine's mirror keeps only a package's newest build: on
  2026-12-20 its x86_64 index served only 1.37.0-r35 of the three, so every amd64 build of the four
  failed at the add, and the image scan of `main` that day left no report for them. Each now takes
  the three at 1.37.0-r32 or later, as the web image does: amd64 builds take 1.37.0-r35, and arm64
  builds whichever build at or past r32 Alpine's aarch64 index serves.
  Every other package keeps its exact version, and each build still refuses an install that moved
  anything else. Each prints the BusyBox build it took, which the image's name no longer says, and
  `images.yml`'s builds read it back. The names move to
  `localhost/nginx:1.31.10-alpine-slim-85f78cdf0dad`, `localhost/pgbouncer:v1.26.1-p0-e8837ad4fad5`
  and `localhost/postgres:18.7-alpine-9629cb6c2e79`, which each machine builds at its next `up`. The
  accepted BusyBox and krb5-libs findings are unchanged, to 2027-01-02.

- **`check-env-agreement.sh --fix` keeps a linked `.env` a link, and every remedy names the file**
  (#2430, workplan 0186). Every place that sent an operator to the checker left out the file it
  takes, so it printed its usage and exited 64; each now names it as the scripts run, from the
  checkout root. `--fix` replaced a symlinked `.env` with a plain file, leaving the file the link
  points to unfixed; it now resolves the link, fixes that file and leaves the link a link.

- **The tester guide says what the tester sends, and the breach procedure tells every tester a
  breach affects** (#2426, workplans 0144 and 0139). The guide says *"Wij sturen ze nooit"* /
  *"We never send them"*: the tester sends the link and its message. The breach procedure's step 5
  tells each tester whose personal data a breach affects, whatever the risk, as the privacy policy
  promises, and a family member who gave access on a grant link; a guard holds the procedure to the
  policy's words.

- **Thirteen true findings of an outside, read-only check of 2026-12-20, fixed** (#2433, workplan
  0006 §AD), each with a test that failed on the old code first. The IMAP writer reads a destination
  folder once per folder and connection, then only newer messages, where it read the whole folder
  for every message it wrote. The IMAP source refreshes its token for a refused login only, not for
  a command whose UIDs hold `401`. A link share is stored without what opens it: Nextcloud's token,
  address and password, and Graph's link addresses, are left out of `share_grant.raw`, and a rescan
  rewrites `raw`; a row stored before keeps them until its migration's next sharing scan. A
  failure's label reads 403, 409, 412, 422 and 507 only as a status or by their reason phrases, not
  as any number in a message. A provider whose addresses are published keeps no typed port, Apple
  keeps no typed address, and a DAV address stays only over https on 443. A failed measure in the
  Test says why without the provider's response body. A JSON body nested deeper than 64 levels is
  the caller's 400, `body_unreadable`, before any handler. The retired delete of an organisation
  promises a reopen only for a window above 0. *Who is this for?* makes a new person once when
  adding the migration to them fails. The appliance's start-up line gives the number of
  notification recipients and their domains, never an address. And two development scripts: the
  product-name check reads a UTF-16 file with a byte-order mark, and the app screen's five files
  are written together, or not at all.

- **The appliance reads the mapping the quickstart has you write** (#2427, workplan 0010). The
  quickstart has a person copy the template to `deploy/selfhost/config/mapping.json` on the host,
  but `compose.yml` mounted only the state volume, so the appliance read the image's own
  `/data/config`, which holds only the template, and started with no migration. `compose.yml` now
  mounts `./config` read-only at `/data/config`, and the launcher only reads that folder: one it
  cannot read stops it, by name. **The checkout and the image go together:** an image built from
  2026-08-06 until this change checks that it can write that folder, so on the new `compose.yml`
  it stops with *The appliance cannot write its config directory*. The quickstart's *Upgrades* and
  Troubleshooting say what to do.

## [0.2.0-alpha.33] - 2026-12-19

A maintenance release: a newer runtime, and the image scan's findings in the images built
on Alpine accepted for a short time. Node is 26.15.0, nodejs.org's security release of 2026-12-09,
with helmet 9.0.0, Dependabot's npm group and semver 7.8.6. BusyBox's CVE-2026-38754 and
CVE-2026-124747 and krb5-libs' CVE-2026-137717 are fixed in Alpine's x86_64 index and not yet in its
aarch64 index, so an arm64 build cannot take them: the owner accepted the 34 findings they make in
six images until 2027-01-02, and the next release takes the fixes. The database, the pooler and the
site's nginx keep alpha.30's images. A release the image scan would refuse now keeps an issue open
on `main`, and the scan accepts Go's December findings inside Zitadel's and Gatus's own binaries
until 2027-01-17, as the owner decided. Three documents catch up with the tree: the breach
procedure says the credentials key has a rotation, `SECURITY.md` says the appliance's screens are
served under a Content-Security-Policy, and the README says the managed jobs run on pg-boss in the
worker. No migration, no job schema version (48) and no pg-boss version moves since alpha.32. Live
takes this release from alpha.30, past alpha.31 and alpha.32 (the owner, 2026-12-18: *"Skip 32:
yes"*), so its deploy applies their three migrations and is one-way.

### Changed

- **Node 26.15.0, helmet 9.0.0 and Dependabot's npm group** (Dependabot, #2395 to #2397). Every
  release here is past the three-day floor.
  - **Node 26.15.0** (#2395), nodejs.org's security release of 2026-12-09, in the api's, worker's,
    appliance's and web build's `FROM node:` line (`node:26.15.0-trixie-slim`, pushed 2026-12-09).
    It fixes 17 CVEs, four of them rated high: one in HTTP/2 (a file handle let go during a read),
    two in TLS (`authorized` kept across a renegotiation, and bracketed IPv6 server identities)
    and one in crypto (a passphrase prompt while parsing a public PEM key). The Windows
    payload's `node.exe` moves with it: `NODE_RUNTIME_SHA256` in `scripts/package-appliance.mjs`
    holds the two sums the release's `SHASUMS256.txt` gives, and `scripts/node-release/` that list
    and its signature, which `gpgv` reads as good with the pinned keyring, by the key that signed
    26.14.0's. The clear-signed copy in nodejs.org's release announcement is good by the same key
    and gives the same 34 lines, and each `node.exe`, downloaded and hashed, has its sum.
  - **helmet 9.0.0** (#2397), the API's security headers. Its breaking changes are all in options
    (a Content-Security-Policy directive's value must be a string, an array or a `Set`; HSTS's
    `max-age` must be under about 100 years; an empty `Referrer-Policy` is refused; Node 22 or
    later). The API mounts `helmet()` with no options, and 9.0.0's defaults set the same 13
    headers, with the same values, as 8.3.0's.
  - **The npm minor-and-patch group, 17 updates** (#2396): croner 11.1.0, `@types/node` 26.6.12,
    `@typescript-eslint/eslint-plugin`, `@typescript-eslint/parser` and `typescript-eslint`
    8.75.0, jsdom 31.2.0, nodemailer 10.6.6, `playwright-core` 1.66.0, undici 8.14.1,
    express-rate-limit 8.7.6, jose 6.3.1, `@tanstack/react-query` and
    `@tanstack/react-query-devtools` 5.108.7, lucide-react 1.90.0, react-router 8.5.4,
    `@testing-library/user-event` 14.6.15 and vite 8.4.2. nodemailer 10.6.5 drops a caller's
    headers when its own fetch follows a redirect to another origin; the senders here never reach
    that fetch, since an attachment arrives as base64 content and SMTP signs in with a password.
  - **PGlite's dump tool stays 0.5.1, with PGlite 0.6.1.** The group also offered
    `@electric-sql/pglite-tools` 0.5.3, which pairs with PGlite 0.6.3. Dependabot now offers the
    two together, in a group of their own (`.github/dependabot.yml`), so a release of the tool
    never comes without the engine it pairs with.
  - A unit test looked for a key's value (`abc`) in everything a refusal said, its stack's file
    paths included, and on the group's run a directory's hashed name under `node_modules` held
    `aabc`. It now leaves the stack's `at …` frames out and reads what was said.

- **CI's CodeQL action moves to v4.39.6** (#2394, Dependabot's actions group), in the three
  workflows that analyse or upload with it. Nothing deployed changes.

- **Three test files take scripts and comments out of HTML by scanning, not with regular
  expressions** (#2392): two of the site's tests and one of the scripts' guards. Test files only.

### Security

- **A release the image scan would refuse is an issue, no longer only a warning in a green run**
  (workplan 0119). The daily image scan says first what a release from its commit would refuse, and
  its run stays green whatever it finds. From 2026-12-16 to 2026-12-18 three scheduled runs on
  `main` said a release would be refused, by 14, then 32, then 49 findings, and nothing else said
  it. Now a run on `main` that reads a refusal also keeps one issue open, *A release from main would
  be refused by the image scan*: what refuses, one by one, and the two ways out, a fix under
  `docs/security-fix-fast-path.md` or the owner's acceptance in `scripts/image-scan-accepted.json`.
  A later run edits it, comments when something new refuses, and closes it once nothing does.
  `scripts/a-refusal-in-a-green-run.unit.test.ts` holds it. Nothing deployed changes.

- **The image scan accepts the fifteen findings Go's December fixes left inside Zitadel's and
  Gatus's own binaries, and keeps the eight earlier ones, all to 2027-01-17** (workplan 0119; the
  owner, 2026-12-18: *"Go findings: yes"*). Go 1.26.12 and 1.27.5 (2026-12-04) and
  `golang.org/x/net` 0.64.0 (2026-12-08) fix six advisories that the image scan of `main` reads in
  Zitadel v4.20.6 (Go 1.26.10, x/net v0.61.0: seven findings) and Gatus v5.38.0 (Go 1.27.3, x/net
  v0.58.0: eight). Neither project has a release with the fixes: Zitadel's newest, v4.22.1, carries
  the same Go and x/net, and Gatus's newest is still v5.38.0. Read against how each runs in our
  stacks, eleven can at worst cost CPU or memory and four are not reached. The eight entries of
  2026-12-02 and 2026-12-13, held to 2027-01-01, are kept to the same day in the owner's same words.
  `scripts/a-fixable-high-nobody-handled.unit.test.ts` holds the 23 entries. Nothing deployed
  changes.

- **The image scan accepts the 34 BusyBox and krb5 findings whose fix Alpine's aarch64 index does
  not serve yet, in six images, to 2027-01-02** (workplan 0119; the owner, 2026-12-19: *"Accept, tag
  now"*). Alpine fixed CVE-2026-38754 in BusyBox 1.37.0-r33, CVE-2026-124747 in 1.37.0-r35
  (1.38.0-r12 for Alpine 3.25) and CVE-2026-137717 in `krb5-libs` 1.22.4-r0. Its x86_64 index serves
  1.37.0-r35, 1.38.0-r12 and 1.22.4-r0 and its aarch64 index does not yet, so an arm64 build cannot
  take them, and CI builds every one of these images on GitHub's arm64 runner (`images.yml`, and the
  image scan's own builds): nothing of ours can fix it today. The image scan of `main` reads them 34
  times in six images: the site's nginx, the web image, the two databases, the pooler and GoAccess
  (#2406). Read from public summaries of the three, against how each image runs in our stacks: the
  shell flaw needs crafted input, and no file here hands a shell anything from outside; the `wget`
  flaw is in FTP resume, and `wget` asks over plain HTTP alone here, in two health checks, each
  against `http://127.0.0.1:80/`, and in the incident runbook's one command, against the stack's own
  API; the krb5 flaw is in the KDC, Kerberos's server, and no stack runs one. The fixes are ready in
  #2400 and merge when Alpine's aarch64 index serves them: the next release takes them.
  `scripts/a-fixable-high-nobody-handled.unit.test.ts` holds the 57 entries. Nothing deployed
  changes.

- **semver 7.8.6, past GHSA-rfgr-cjwv-66j6** (a ReDoS in range parsing, moderate; its fixes, 5.7.3,
  6.3.2 and 7.8.6, were published on 2026-11-02, and `pnpm audit` and Dependabot listed it on
  2026-12-18). The tree's one semver, 7.8.5, comes through jsonwebtoken (the api's and
  msal-node's), which compares only Node's own version with it, against fixed ranges, and through
  better-sqlite3's build: no range from outside reaches it. The three semver overrides in
  `pnpm-workspace.yaml` move to the three fixed versions, the lockfile to 7.8.6, and `pnpm audit`
  then reads nothing.

### Fixed

- **The breach procedure says the credentials key has a rotation** (workplan 0186). Its *Keys*
  section still quoted `SECURITY.md` as saying the stored credentials have no rotation, after
  alpha.32 gave the key one, so a leaked key would have sent every tester to their provider. It now
  says what a leak asks for by what may have been read: the key alone (rotate it, by the runbook's
  *Rotating the credentials key* or its *In an emergency* steps; no tester acts), the key and the
  stored values together (every credential is treated as read and withdrawn at its provider; a
  rotation does not undo that), and a stack on a release before alpha.32 (no rotation).
  `scripts/a-procedure-that-said-no-rotation.unit.test.ts` holds the procedure, the runbook and
  `SECURITY.md` together.

- **`SECURITY.md` and the README say what runs today, and name nothing that is gone** (workplan
  0158). It still said *"the appliance's screens send no policy yet"*, after alpha.32 gave the
  appliance the managed app's policy, and `apps/web/README.md` said the same. Both now say what it
  sends: the policy without the sign-in host, `nosniff`, `X-Frame-Options: DENY` and
  `Referrer-Policy: no-referrer` on every answer, and no HSTS, because it serves plain http and does
  not end TLS. The page's supply-chain line still named the Trigger.dev SDK and images, ClickHouse,
  MinIO and the tasks' Node, which alpha.18 removed; it now names what `.github/dependabot.yml`
  ignores today and no pin that is gone. The README's *Status* still described every managed job
  *"as a deployed Trigger.dev task"* with *"no worker container"*; it now says the jobs run on
  pg-boss in the `worker` service (ADR-0054), lists `-worker` among the managed images, and says a
  scheduled job drafts the month invoices by tier and makes none while `OWNPACE_BILLING_FROM` is
  empty. `scripts/a-security-page-that-named-what-had-gone.unit.test.ts` holds both pages to the
  headers the appliance sets, the stack files' image lines and services, Dependabot's ignores and
  the images the workflow publishes.

## [0.2.0-alpha.32] - 2026-12-13

A gift code says who sent it: the giver's name at the door's second step and in the yes mail, from
the name a member already keeps for the people they send something to (managed 0072). The
credentials key can be rotated with no credential lost: a stored credential names the key that wrote
it, two keys can be held, and `operator.sh secrets rotate` moves every row onto the new one. The
appliance's screens are served under the managed app's Content-Security-Policy. The unread
`allow_apply_deletions` switch is dropped, the plans' records refuse Extra large, and two presses of
one row in the same moment queue one removal (ledger 0076, managed 0071). pg-boss is 12.41.0, its
job schema still 48. The api, worker and appliance images take `libc6`'s fix for CVE-2026-136270,
and the image scan accepts CVE-2026-116591 inside Zitadel's and Gatus's own binaries until
2027-01-01, as the owner decided. Both migration chains move since alpha.31, so live's deploy of
this release from alpha.30 is one-way.

### Added

- **Who sent it: the giver's name at the door of a code and in the yes mail** (workplan 0177 T9,
  step B, D3 (a); the owner, 2026-12-06: *"4 yes"*). Once a code is known, the door's second step
  shows the member who made it under *Sender* / *Afzender*, as something to check, and asks *Did
  Anna tell you about this themselves…*. The yes mail opens *You used a code from Anna. You are
  in.* / *U gebruikte een code van Anna. U bent toegelaten.* The name is the one a member already
  keeps for the people they send something to (0176 T3), read for the code a session holds, while
  it is unused, by one new function (**managed migration 0072**, `the_giver_of_this_code`); no new
  personal data is kept. A member who gave no name is asked for it once, before their first card,
  and may leave it empty: the door and the mail then read as before, never an address. The privacy
  text says so in §4.4's *Gifts* and §5's row for a gift, under 1.0, edited in place.

- **The credentials key rotated, and no credential lost** (workplan 0186 T3, T5, T6 and T9;
  ADR-0037 decision 4, amended 2026-12-08). `./deploy/compose/rotate-secret-key.sh begin` makes a
  new key on the machine and keeps the current one as `SECRET_ENCRYPTION_KEY_PREVIOUS`, in one
  write, printing only the two ids; on live it takes the copy before the rotation first
  (`copy-before-update.sh take`). It refuses a rotation already under way, rows no key reads unless
  their number is named (`--accept-unreadable=N`), an api and a worker that hold other keys than
  `.env` names, CI and tracing. `check` compares the api's and the worker's start lines with
  `.env`. `./deploy/compose/operator.sh secrets rotate` moves every stored credential onto the
  current key, one row per transaction, under the row's lock (the one a Cirrux refresh takes,
  ADR-0052), written only if the row still holds what was read, in the column's own shape; a row
  already on the current key is left, so a stopped run carries on when run again. It prints
  counts per column and the ids and labels of rows no key reads. `retire` empties the previous key
  once no row needs it and no copy of the databases is kept; `retire --give-up-the-copy` is the
  emergency path, which still refuses while a row needs the old key and says what it gives up.
  Each has `--dry-run`, which writes nothing. `operator.sh secrets` ends with one
  `secrets-proof:` line of counts and key ids, which the script reads. A row a later release wrote
  is its own verdict, *later-format*, whose remedy says nothing is lost, instead of *malformed*.
  `deploy-live.sh --dry-run` calls a deploy that moves the format credentials are written in
  one-way, either way round. The procedure is in the operator runbook (*Rotating the credentials
  key*), alpha.32's deploy sheet in the bring-up guide, and `docs/cryptography.md` and SECURITY.md
  say a rotation exists and when it is done. The appliance stores no credential, so holds no key;
  where its key would live if it ever does is written down in ADR-0037 and its docs, and nothing
  is built for it. No E2E lane rotates a key: the end-to-end proof is an integration test on a
  throwaway database.

### Changed

- **The Nextcloud of the demo, the dev stack and the integration tests moves to 35.0.4** (workplan
  0119; the pin watch of 2026-12-12), by its tag and index digest, inside its three-day floor on the
  owner's words of 2026-12-12 for alpha.32: *"I still waive all nights and waiting."* It runs on
  35.0.3's Debian and PHP 8.5.13 layers, with OpenSSL 3.5.10, ImageMagick's next Debian update and
  newer libde265 and libzstd. Its upgrade moves two shipped apps, notifications (one migration
  that drops browser push subscriptions not bound to a session) and text (a repair step that
  releases abandoned file locks), and what it sends out is 35.0.3's. A patch is one way for
  Nextcloud's data, as a major is: E2E (managed) on the branch upgrades the OTA demo's volume and
  database, after the owner's copies, and the merge follows before the next nightly. A developer's
  `dev.yml` Nextcloud upgrades on its next `up`. Live runs neither, and nothing a release ships
  changes.

- **The test stack's mail catcher moves to Mailpit v1.35.1** (workplan 0119; the pin watch of
  2026-12-12), by tag and index digest, inside its three-day floor on the owner's words of
  2026-12-12 for alpha.32: *"I still waive all nights and waiting."* Its notes mark one change as
  security (GHSA-9m8h-fcwh-x67p, a size limit on a proxied stylesheet it rewrites), and its API now
  refuses a browser's form submission. Its release check stays off: `stats.go` is v1.34.1's byte for
  byte. Its database schema is unchanged, so v1.34.1 is still a way back. Live runs no catcher.

- **CI's second Nextcloud major moves to 34.0.7** (workplan 0119 T5; the pin watch of 2026-12-12).
  `nextcloud-second-major.yml` runs the suites that talk to Nextcloud against `34.0.7-apache`, by the
  index digest of upstream's build of 2026-12-13, which `34-apache` names. It is taken inside its
  three-day floor on the owner's words of 2026-12-12 for alpha.32: *"I still waive all nights and
  waiting."* A CI fixture: nothing deployed changes, and the demo stays on 35.

- **pnpm 11.29.1, and the image builds' BuildKit v0.35.2** (workplan 0119; the pin watch of
  2026-12-12, #2373 and #2219), from 11.29.0 and v0.35.1. Each is taken inside its three-day floor,
  on the owner's words of 2026-12-12 for alpha.32: *"I still waive all nights and waiting."* npm
  published pnpm 11.29.1 on 2026-12-10 at 19:51 UTC. It is `package.json`'s `packageManager`, which
  CI, the images and the hosts' installs read, and its notes call it a release with security fixes:
  `cross-spawn`, `tar`, `glob` and `minimatch` inside pnpm move to patched releases, a package
  tarball's directory entries are read as npm reads them, `pnpm list --long` and `pnpm why --long`
  strip terminal control characters, and a package's build scripts wait for its dependencies'
  builds. The lockfile is as it was. BuildKit v0.35.2, pushed on 2026-12-10 at 16:00 UTC, is the
  release `buildx-stable-1` now names, pinned by tag and index digest: a patch release, built with
  Go 1.27.5 and gRPC 1.85.1, with OpenSSL 3.5.10 in its Alpine. It builds every published image,
  and makes its provenance and SBOM attestations, from `main`'s first push after the merge.

- **CI's three scanners move: Semgrep 1.189.0, Schemathesis 4.35.3 and hadolint v2.16.1** (workplan
  0119; the pin watch of 2026-12-12). Each is pinned by its tag and index digest, read from Docker
  Hub's registry and its tag API, and each was past its three-day floor. Semgrep's language list is
  1.188.0's byte for byte, and Schemathesis's report writer and failure codes are 4.35.0's, so
  neither report reads differently. hadolint v2.16.1 carries ShellCheck 0.12.0 and two new rules,
  DL3068 and DL3069, for versions pinned in pecl and composer, which no Dockerfile here runs. Over
  the ten Dockerfiles it finds two things, both known. One is ShellCheck 0.12.0's SC2336 on the
  appliance's build-stage `RUN` with its two `cp -r`, which `KNOWN_FINDINGS` now records with its
  reason, so a lint alone does not rebuild the appliance image. The other is the pooler's `USER
  postgres` (DL3066), which `EXCEPTIONS` explains; its `USER root` is no longer named. Nothing a
  release ships changes.

- **CI's migration lint moves to Atlas v1.4.4, and its migration report to squawk v2.75.0**
  (workplan 0119; the pin watch of 2026-12-12). Both are past their three-day floors, so the owner's
  words of 2026-12-12 for alpha.32, *"I still waive all nights and waiting."*, are not needed for
  them. Atlas v1.4.4 (2026-12-07) is v1.4.3 relabelled: the same upstream commit, build date, Go,
  flags and dependencies, in a file of the same size; only the version it prints differs. Each
  architecture is checked by the SHA-256 of `/atlas` in its community image on Docker Hub; the same
  reading of v1.4.3's image gives, byte for byte, the sums pinned before. squawk v2.75.0
  (2026-12-07) is checked by the SHA-256 of the `squawk` binary in squawk's own npm package for each
  build, whose 2.74.0 gives, byte for byte, the sums pinned before. Nothing deployed changes.

- **Two tests no longer read a random reference as a leak** (workplan 0182; a pull request's CI on
  2026-12-12). The tests that hold a fault of ours to our own sentence check that the sentence names
  nothing of our database, its port `6432` among it. The reference each sentence carries is eight
  random hex digits, and that day one, `6b764322`, held `6432`, so `a-run-that-failed-on-our-side`
  failed on a sentence that leaked nothing. That test and `a-door-whose-enqueue-failed` now match
  the port as a whole number; no product code changes.

- **Live's deploy of this release is one-way** (workplan 0146; the owner's *"1 yes"* of
  2026-12-06). Both migration chains move: ledger 0076 and managed 0071 below, applied by the API
  when it first starts. An API of an earlier release refuses the migrated schema rather than run
  on it, so `deploy-live.sh` calls the deploy one-way; the way back is the copy taken before it.
- **One queued removal per row: two presses of one row in the same moment queue one job**
  (workplan 0164 F13). The *Delete* and *Remove old copy* doors joined a press to a receipt still
  queued for the same row by reading first and inserting after, so two presses that both read
  before either wrote queued two receipts and two jobs for one removal (the target still removed
  it once). Ledger 0076 adds a unique index, `apply_receipt_one_queued`, allowing one queued
  receipt per migration, row and action, and the second press now meets it and is answered as a
  press of a queued row is: 200, `queued: false`, the queued receipt, nothing enqueued and nobody
  recorded as ordering it. A deletion and a move of one row stay two questions, and a receipt that
  has ended lets the next press queue again. A database that already holds a row queued twice is
  refused by 0076 first, with the count, and nothing changes; the extra receipt is ended by hand.
- **The plans' records refuse Extra large** (workplan 0180 L1). Since the four plans (alpha.25)
  nothing writes `xl`, and managed 0069 left the CHECKs of `data_allowance`, `tier_pick`,
  `contract_withdrawal` and `credit_draw` accepting it. Managed 0071 narrows each, under its own
  name, to the plans the code offers. If any of the four still holds a row of `xl`, 0071 refuses
  first, with the count per table, and changes nothing; an operator's read-only count of live and
  of the OTA stack before the merge is to show none, and the deploy reads live once more right
  before its copy is taken. The readers still read a stored `xl` as Large.
- **Three test files that start a database get the time their siblings get** (main's CI on
  `133ea22e`, 2026-12-08). `a-grant-link-for-a-microsoft-account`,
  `a-grant-link-for-a-dropbox-account` and `a-link-that-can-be-reported` start PGlite and run both
  migration chains in `beforeAll`, which had 30 s; most route suites that do the same allow 120 s,
  a few 60 s. On main's loaded run the first of them needed about 40 s and its hook timed out, with
  every test passing. All three now allow 120 s; no product code changes.

- **pg-boss 12.41.0** (Dependabot #2356), published on npm on 2026-12-04 at 02:18 UTC, so past the
  three-day floor. Its job schema stays at version 48, as 12.40.1's, so `PG_BOSS_SCHEMA_VERSION`
  holds and nothing in the database moves. Read from the package's own code, 12.40.1's and
  12.41.0's as npm serves them: a background migration's command now runs only when it is one of
  the release's own migrations', so a role that can write pg-boss's table of those commands no
  longer chooses the SQL it runs, and a command that matches none is recorded as rejected and never
  run; a stored schema newer than the release's is accepted at start; and a LISTEN that fails to
  start is retried. The job runner polls (`useListenNotify: false`), so the last does not reach it.
  By `deploy-live.sh`'s rule a move of pg-boss's version makes live's deploy one-way.

- **A stored credential names the key that wrote it, and two keys can be held** (workplan 0186
  T1, T2 and T4; ADR-0037 decision 4; the owner's decisions of 2026-12-07, *"0186: all advised"*).
  The version byte of a stored credential now dispatches instead of refusing everything but 1.
  Every new write is **format 2**, `{"v":2,"k","n","t","c"}`: the same AES-256-GCM, and `k` the id
  of the key that wrote it (the first 8 bytes of HMAC-SHA-256 of a fixed label under the key, in
  hex). Format 2 is read under the key its `k` names and no other. Format 1, as every earlier
  release wrote it, still reads, under the current key or the previous one. A credential under a key
  this deployment does not hold, and one in a format this release does not read, are each refused
  in a sentence of their own. No error carries a credential, a ciphertext, a key or any part of one:
  JSON's own parse messages, which quote the start of what they read, are no longer passed on.
  A second variable, `SECRET_ENCRYPTION_KEY_PREVIOUS`, holds one previous key during a rotation
  only, and `managed.yml` passes it to the api and the worker. The same key in both, or a previous
  key without a current one, stops the start. Both processes say at start the ids of the keys they
  hold, never the keys. `operator.sh secrets` counts each column's rows by format and key id,
  without decrypting, and how many only the previous key reads. A new guard ties its list of
  columns to the schema, and found `person_link.secret_hash`, a hash, in neither list. **One-way:** no release
  before this one reads format 2, so from this build's first write of a credential, going back to
  an earlier release without restoring the copy taken before the deploy leaves that credential
  unreadable. Live's deploy of this release is one-way for that reason.

- **The upgrade gates have a second leg, from the last release on PostgreSQL 18** (workplan 0181
  T9; the owner, 2026-12-06: *"7 yes"*). Since alpha.28 was published, both upgrade gates start
  from a release whose PGlite is PostgreSQL 19, so the carry-over of an appliance's database from
  PostgreSQL 18 to 19, and its way back, ran in neither, while every release still ships it. Each
  gate now also starts from `v0.2.0-alpha.27`, the last release on 18, as it was published. On the
  PGlite night of E2E (self-hosted), its image by digest and signature: carried over at this
  build's first start, every row of the item table checked equal, the 18 directory kept beside it
  with every row of every table as the release left it, a restart, a pass, and the way back the
  quickstart gives, read by alpha.27's own engine. In the Windows payload's smoke, a second leg of
  its matrix upgrades alpha.27's published zip and refuses the plain path. Both legs run for as
  long as the release line supports an upgrade from a release on 18, and go with the carry-over
  (0181 T8); a test holds the two together. The signature check both Linux legs run is one script,
  `scripts/release-image-by-digest.sh`. CI only: nothing deployed changes.

- **GoAccess, which counts the site's visits, is built on Alpine 3.25.0** (workplan 0119; from
  3.24.4, Dependabot, #2357): both stages of `deploy/compose/goaccess/Dockerfile` start from
  `alpine:3.25.0` by tag and digest. Its base carries busybox 1.38.0-r9, past the fix for
  CVE-2026-140044, so the run stage's BusyBox step goes, as the file's header said it would (its
  change 7, since 2026-12-02), and the header counts six changes against upstream again. Live's
  duty `visits` builds the image again on its first run after the deploy that brings it, which
  needs Docker Hub, Alpine's package mirrors and GitHub. Kept current, not a security fix: the
  image scan read GoAccess's image at 0 critical and 0 high before it (run 47781792815).

### Removed

- **`mailbox_mapping.allow_apply_deletions` is dropped** (workplan 0173 T2, ledger 0076). It was
  ADR-0024's gate 1, the per-migration switch for deleting by hand, and nothing has read it since
  alpha.21, when the owner removed the switch. The managed `PATCH .../apply-deletions` still
  refuses a body that sends `allowApplyDeletions`, by name, and an appliance's mapping file that
  says it still loads.

### Security

- **The image scan accepts CVE-2026-116591 in Zitadel's and Gatus's images, to 2027-01-01**
  (workplan 0119; the owner, 2026-12-13: *"Yes"*, for each). The flaw, a crash in the zstd decoder
  of `github.com/klauspost/compress` before 1.20.2, is inside Zitadel's and Gatus's own binaries,
  which only their releases can clear, and neither has a release with the fix: Zitadel's main branch
  still required v1.19.1 on 2026-12-12, and Gatus's development branch has required v1.20.3 since
  that day, unreleased. Zitadel's binary (v4.20.6, with v1.19.1) does not link the decoder, by the
  owner's count of its function names. Gatus's (v5.38.0, with v1.18.6) links it and feeds it nothing
  from outside, read in its source and its libraries' on 2026-12-13: Gatus reads no request body,
  its web framework decodes only gzip, brotli and deflate bodies, and its HTTP library runs the
  decoder only in calls Gatus never makes. `scripts/image-scan-accepted.json` takes the finding for
  both images, each decided 2026-12-13. Zitadel stays v4.20.6 and Gatus v5.38.0.

- **The api, worker and appliance images take `libc6` 2.41-12+deb13u6, Debian's fix for
  CVE-2026-136270** (workplan 0119; Security Scan's scheduled run of 2026-12-12, 49030887941, read
  it at one high in each of the three images, a finding a release would refuse). Their runtime,
  `gcr.io/distroless/base-nossl-debian13:nonroot`, moves from `4006ac92…` to `a6d287ec…`, which was
  uploaded on 2026-12-09 and read from the registry on 2026-12-12: on amd64 and arm64 `libc6` is the
  one package that moves, from deb13u5. The flaw lets a local user who can start a set-user-ID
  program put format directives into its translated messages through `OUTPUT_CHARSET`. These images
  hold no set-user-ID or set-group-ID file and no shell, so nothing in them reaches it; the move
  clears the finding all the same. Node stays 26.14.0, the build stage's own.

- **The appliance's screens under a Content-Security-Policy** (workplan 0158 T3, D11; the owner,
  2026-12-06: *"5 yes"*). The appliance served the operating UI with `content-type` and
  `cache-control` alone, and its JSON answers had no helmet. It now sends the managed app's policy,
  without the sign-in host (`connect-src 'self'`), and `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer`, on every answer it makes, its
  refusals included. No Strict-Transport-Security: the appliance serves plain http and does not
  know the name it is reached by. The policy is held to the managed template's word for word, a
  real appliance's answers are read off the wire, and the UI suite now starts a real appliance,
  serves the built bundle and opens `/` and 17 screens in Chromium with no policy violation. The
  same on Windows, which runs the same server.

## [0.2.0-alpha.31] - 2026-12-07

Plans are counted in people: Free is one person and 12 migrations at the same time, Small two
people (24), Medium a family of up to five (60) and Large up to ten (120), with prices and data
unchanged, and the estimate page is gone (the owner's decision of 2026-12-06). The website has a
`sitemap.xml`, and its home and pricing pages say what they are as structured data. Apple's data
export is on the screens, in the guides and on the site, and asks how many parts Apple gave.
Connections to Microsoft, Google and Dropbox use TLS 1.3 or are refused before anything is sent,
and the hybrid post-quantum key exchange every connection already makes is a rule held by a test.
The self-host appliance looks names up the way its machine does, and sends none to public DNS
servers. No migration, no job schema version (48) and no pg-boss version moves since alpha.30, so
live's deploy of this release from alpha.30 is reversible by `deploy-live.sh`'s rule.

### Added

- **Apple's data export on the screens, in the guides and on the site** (workplan 0171 T2; the
  owner's yes for alpha.20 of 2026-11-24, built now on 2026-12-06: *"3 now"*). alpha.20 gave
  Apple's export a reader (T1), Experimental, and nothing asked the number of parts it counts, so a
  missing part passed unseen. The archive form now asks **How many parts did Apple give you?**
  while Apple's export is chosen, the create and connections doors carry the number to the reader
  (`sourceConfig.parts`, a whole number from 1; Test and the count before anything moves now open
  the reader with it too), and a folder holding fewer says *Found 2 of 3 parts; add the rest to the
  folder.*, in English and Dutch. Choosing Apple's export, on the Accounts page and under Apple's
  tile on *Start a migration*, says that with Advanced Data Protection on Apple leaves photos and
  Drive out, and why. The *To be tested* tag and its *We cannot read an Apple export yet* line are
  gone, from the screens and the guides. The archive guide says Experimental, puts Advanced Data
  Protection before the request with Apple's own words quoted, and adds the part count and what is
  not proven (the dates, several parts, photos); the Apple guides no longer say the export's
  timestamps are UTC, which the one export opened showed they are not. The Leaving Apple page shows
  iCloud Drive and photos as moving through Apple's own export, Experimental, into a Nextcloud or
  WebDAV only.

- **The website has a `sitemap.xml`, and its home and pricing pages say what they are as data**
  (the owner, 2026-12-06: *"Add `sitemap.xml` and structured data in alpha.31, right after the
  pricing change? Yes."*; ADR-0029, *The 2026-12-06 amendment*). `site/build.mjs` writes
  `sitemap.xml` from the pages `llms.txt` lists, in both languages, each by its absolute address
  with an alternate for each language and `x-default`, and no `lastmod`, since the build has no
  true date for a page. The public `robots.txt` names it (`Sitemap:`); a test build's still
  disallows everything. The home page carries JSON-LD for the organisation and the website, and
  the pricing page for the service and its four plans as offers, generated from `prices.mjs`: EUR,
  VAT included, monthly and yearly as the cards show them, and nothing for the case past Large.
  Nothing personal is in it. The site's Content-Security-Policy is unchanged: a
  `<script type="application/ld+json">` is a data block, which the browser never runs. nginx
  serves `/sitemap.xml` as `application/xml` with the headers every other file carries; that is
  one more change to the website's nginx configuration, which the next deploy reloads for the
  pricing change already, and needs nothing else.

### Security

- **The post-quantum key exchange our connections already make is now a rule, held by a test, and
  the cryptography is written down** (workplan 0185, ADR-0037 as amended 2026-12-06; the owner,
  2026-12-06: *"A, B, C in alpha.31; D in alpha.32"*). Every TLS connection the API, the worker
  and the appliance start runs on Node 26's OpenSSL 3.5 with its defaults, which offer the hybrid
  X25519MLKEM768 first and keep X25519 for a server without it: traffic recorded today on such a
  connection cannot be opened later by a quantum computer. A new test fails when Node's OpenSSL is
  older than 3.5, when the client stops offering the hybrid or stops falling back to X25519, and
  when a product file, an image or a compose file names a key-exchange group, which would replace
  the list, hybrid included. ML-KEM alone is never used: the hybrid holds while either half holds.
  `docs/cryptography.md` says, for a reader outside the project, what is encrypted, with what,
  what a quantum computer changes and what the operator checks.
- **Connections to Microsoft Graph and Microsoft's sign-in, to Google and to Dropbox take nothing
  below TLS 1.3, and every Test says the TLS version its connections used** (workplan 0185 T2;
  ADR-0037 decision 5, its first half, decided 2026-08-19). The hybrid post-quantum key exchange
  needs TLS 1.3, and these all serve it. The floor is set in every path that reaches them: the
  requests through `fetch` and `tenantFetch`, Microsoft's sign-in library (through a network
  client of ours, as msal-node 7 offers no agent options), the IMAP clients for Gmail, and a
  notification relay at Gmail. The hosts are suffix rules in one list
  (`packages/shared/src/tls-floor-hosts.ts`), each taken from a host the code reaches. A provider
  that answers below TLS 1.3 is refused in one sentence, in English and Dutch: its connection is
  older than we accept, and nothing was sent. Exchange Online's IMAP and SMTP, Apple, customers'
  own servers and everything else keep TLS 1.2 as the floor: nothing has read Exchange's mail
  servers negotiate TLS 1.3, and held to it they would refuse every Microsoft mailbox. Each door that tests
  a connection answers `tls`, each host and its version (`null` without TLS), the qualification's
  connections included, and the Accounts page and the add-account form show it on one line. The
  restriction of customers' servers to ECDHE and AEAD suites waits for what those versions show.
- **The self-host appliance looks names up the way its machine does, and no longer sends them to
  public DNS servers** (an outside question of 2026-12-06; the owner's yes for alpha.31; workplan
  0006 §AA). From 20 July 2026 the appliance's `compose.yml` gave its `app` container a list of DNS
  servers, with no comment and no decision behind it: Docker's own address, then Google's and
  Cloudflare's public resolvers. So every name the appliance looked up that the stack did not
  answer itself, the migrations' own servers included, went to those two resolvers instead of the
  resolver of the network the appliance runs on; a name only that network knows (a NAS,
  `nextcloud.lan`) did not resolve; and on a network that lets no DNS out but its own resolver's,
  nothing did. The list is gone: Docker's resolver passes those names to the resolvers the machine
  uses, as it does by default, and `a-name-looked-up-outside-its-network.unit.test.ts` holds that
  no compose file names a DNS server and nothing under `deploy/` passes Docker one. One lookup
  leaves on purpose, as before: on Finish's step 4 the appliance asks three public resolvers over
  HTTPS for the MX records of the person's own, public domain, to see what the rest of the world
  sees. **Upgrading:** take the new `compose.yml` with the image (*Upgrades* in the quickstart);
  an older `compose.yml` keeps the list.

### Changed

- **Plans are counted in people, and the estimate page is gone** (the owner, 2026-12-06: *"Yes,
  as advised, but with Large for up to 10 people (120), in alpha.31"*; ADR-0014, *Amendment
  2026-12-06*). The estimate put a family that only leaves Google on Large, and sent one that also
  leaves Microsoft to *contact us*. Each person now counts for 12 migrations at the same time: Free
  is one person (12, was 6), Small two people (24, was 6), Medium a family of up to five (60, was
  12) and Large up to ten (120, was 24). Prices and data allowances do not change; past Large is
  *contact us*, as before. The pricing page, in both languages, leads with people, then explains
  migrations at the same time and the data moved; the home page, *How it works* and the
  *Leaving…* pages say the same, and a *Leaving…* page's typical cost is one person on Free, up to
  150 GB. The estimate page, its script, its assumptions and its tests are removed, and
  `/estimate.html` and `/nl/schatting.html` answer 301 to the pricing page in the same language.
  The API's default limit on unfinished migrations per organisation
  (`MAX_MIGRATIONS_PER_ORGANISATION` unset) is 12, what Free runs, where it was 6. The website's
  nginx configuration changed, so the next deploy reloads it. The terms' §6 says the same of Free,
  *for one person, 12 migrations at the same time and up to 150 GB*, in both languages, edited
  in place under 1.0 (the owner: *"We have no users yet, so text versioning stayes 1.0"*).
- **A hadolint finding fails the Dockerfile lint** (workplan 0119 §3 item 14; the owner's
  decision of 2026-11-19: report only first, blocking once the two Trigger.dev Dockerfiles had had
  their pass, which went with Trigger.dev in alpha.18). `hadolint.yml` failed nothing whatever
  hadolint found. Now a finding that neither the Dockerfile guard's `EXCEPTIONS` nor
  `KNOWN_FINDINGS` in `scripts/hadolint-report.mjs` explains fails the job, on a pull request as
  on `main`, with an error at its file and line; on `main` today hadolint finds only the pooler's
  two named users, which `EXCEPTIONS` explain. The job is renamed from `hadolint (report only)` to
  `hadolint`, the name to require: adding it to the ruleset that holds `main`'s required checks is
  the owner's step, and until then a red one does not stop a merge.
- **The support screen's three screens across every organisation are buttons, and the
  organisations have a heading of their own** (the owner, 2026-12-06: *"I lacks buttons; the log,
  invoice and money give back are plain links. Please fit in the UX."*). *The log*, *Invoices kept
  after an erasure* and *Money to give back* stood as three plain links between the Alpha's counts
  and the hold. They are now buttons under **Records**, drawn as the screen's *Show more* is, each
  with an icon and each still a link to a screen reader, since all it does is open a screen.
  *No organisations to show.* stood above the hold, far from the list it is about: it now stands
  under a heading of its own, **Organisations**, after *Find a person*, where the list is, and the
  list's scrolling box is named by that heading.
- **CI's scanner moves to Trivy v0.77.0, its migration lint to Atlas v1.4.3, the image builds'
  SBOM generator to `docker/buildkit-syft-scanner` 1.13.0, and the test stack's Mailpit to
  v1.34.1** (workplan 0119; the pin watch of 2026-12-05). Each is taken inside its three-day
  floor, on the owner's words of 2026-12-06 for alpha.31: *"I waive the nights and waiting."*
  Trivy v0.77.0 (2026-12-01) is the minor after v0.76, each architecture checked by the SHA-256 its
  release's checksum file gives; it adds checks of cryptographic assets and fixes many of its
  readers, so an image scan can count differently with nothing shipped changing. Atlas v1.4.3
  (2026-12-03) is checked by the SHA-256 of `/atlas` in its community image on Docker Hub for each
  architecture, a newer upstream commit built with v1.4.2's Go, flags and dependencies. The SBOM
  generator is the release `stable-1` now names, by tag and digest, carrying Syft 1.57.2 where
  1.12.1 carried 1.51.0; it first runs when `main` publishes images. Mailpit v1.34.1 (2026-11-30)
  bounds its HTML and link checks further and hardens its message screenshot; its release check
  stays off, read again at v1.34.1, and `mailpit.db` gains no schema step. Nothing a release ships
  changes.
- **CI's Semgrep moves to 1.188.0** (workplan 0119; the pin watch of 2026-12-05), from 1.187.0, by
  its tag and index digest, inside its three-day floor on the owner's words of 2026-12-06 for
  alpha.31: *"I waive the nights and waiting."* Its notes name a JavaScript and TypeScript grammar
  that reads `using` declarations, TypeScript and TSX parsing fixes, and rule path patterns with an
  inner slash now matched from the project root; none is marked a security fix. Its language list
  is 1.187.0's byte for byte. A newer Semgrep can read more or fewer spots with the same rules, so
  its first scan here is read against `main`'s. Nothing a release ships changes.
- **CI's Schemathesis moves to 4.35.0** (workplan 0119; the pin watch of 2026-12-05), from 4.34.4, by
  its tag and index digest, inside its three-day floor on the owner's words of 2026-12-06 for
  alpha.31: *"I waive the nights and waiting."* Its notes name a coverage phase that also sends a
  malformed `Accept` or `Content-Type` header, fuzzing that ends an operation after 30 responses with
  nothing new, and many fixes, among them false `ignored_auth` failures for alternative security
  schemes. None is marked a security fix. Its report is written as 4.34.4's, and it adds one failure
  code, ST121, a server error on a malformed `Accept` header, which the scan's report now counts
  under `not_a_server_error`. Nothing a release ships changes.

### Removed

- **The old SBOM generator, `@cyclonedx/cyclonedx-npm`, and what it alone brought** (workplan
  0006 §Q, *Left for later*). `pnpm sbom` has written every release's `bom.json` since alpha.20,
  and nothing ran the tool any more, but it stayed a root devDependency. It goes, and so do three
  entries in `pnpm-workspace.yaml` that were there for it alone: the `fast-uri` and `js-yaml`
  floors (both reached only through its library) and `libxmljs2: "-"`, together with
  `js-yaml@4.3.2`'s cooldown exception. The lockfile loses 35 packages, all of them reached only through the
  tool, and the release's `bom.json` the same 35 dev-only components; it still lists every
  production package.

### Fixed

- **Five small slips the screen sweep left** (workplan 0159 §6, items 1, 2, 7, 11 and 15). On the
  appliance a person's page and *Decisions* had two top headings, the bar's and the page's; now
  the page's alone. *Billing* had no heading while its part of the app loaded; it shows its title
  and a spinner a screen reader announces. A person's error and not-found states showed *←
  Migrations* right above the heading *Migrations*; those two states no longer show the link. With *Technical details*
  open, a finding we have no sentence for showed its text twice; the fold now names it by its id.
  And three runbooks said *Trigger sync* where the button says *Sync now*, and two Microsoft 365
  docs quoted *Through our own app* where the screen says *Through your organisation's app*. No
  words on any screen are new or changed.

## [0.2.0-alpha.30] - 2026-12-06

A sync pass that was queued for a migration its owner then deleted ends without an error, where it
failed three times and left a failed job behind (the owner's yes of 2026-12-06). Each published
image now builds its two platforms on runners of their own, so nothing is emulated any more: from
Node 26.14.0 the emulator had killed an arm64 build on `main` now and then. No migration moves
since alpha.28, and pg-boss's job schema stays 48. pg-boss itself moved from 12.40.0 to 12.40.1 in
alpha.29, though, and `deploy-live.sh` calls any move of pg-boss's version one-way: live's deploy
of this release from alpha.28 is one-way by that rule, not reversible as alpha.29's summary said of
its own, and from alpha.29 it is reversible.

### Changed

- **Each published image builds its two platforms on machines of their own, and nothing is
  emulated** (the owner, 2026-12-06: *"Yes"*, to building them natively in alpha.30).
  `images.yml` built linux/arm64 under QEMU on an amd64 runner, and from Node 26.14.0 the emulator
  killed `pnpm install` in an arm64 build now and then (Images runs #3451, #3452 and #3458 on
  `main`: *"qemu: uncaught target signal 4 (Illegal instruction)"*). Each image now builds once per
  platform, on GitHub's `ubuntu-24.04` and `ubuntu-24.04-arm` runners, on a pull request too, so
  the arm64 half is proven before the merge that publishes it. On `main` and on a tag each
  platform is pushed by digest, and a `publish` job per image joins the two under the image's tags
  (`edge` and `sha-<commit>`, or the version), signs that index and reads its SBOMs back, as the
  one build job did before: a release is verified against the same index of both platforms, the
  same signature and the same SBOM files. An image of which one platform did not build leaves every
  image's tags where they were. The emulator's binfmt pin, and its row in the pin watch, are gone;
  `scripts/a-platform-built-under-an-emulator.unit.test.ts` refuses an emulator in any workflow.

### Fixed

- **A pass queued for a migration its owner then deleted ends without an error** (the owner,
  2026-12-06: *"Shall I make the worker end such a pass quietly in alpha.30: yes."*). The sync tick
  queues a pass as soon as one is due, and a pass that is queued has no run row yet. Deleted before
  it started, the migration was gone when the pass opened its run row: the insert failed at the
  row's foreign key to it (`run_mapping_id_fkey`), and so did each of the job's retries, leaving a
  failed job for a migration nobody has any more. It is the product's twin of the managed smoke's
  race (E2E (managed) #659 and #661; the smoke's take-back waits since alpha.29). The pass now asks
  whether its migration is still there before it opens the run row, and ends when it is not: no run
  row, no data type started, nothing failed. Deleted after that question and before the insert, the
  insert's own refusal is read the same way; any other refusal still fails the pass, through the
  same error as before. A final sync that asked for a data type of a migration that is gone is told
  it did not finish. `apps/worker/src/jobs/a-pass-for-a-migration-gone-ends-quietly.unit.test.ts`
  runs the pass over a real ledger: both deletions failed it before the change.

## [0.2.0-alpha.29] - 2026-12-05

The website's visits over time (plan 0183): the daily count keeps totals per day and per week
beside each release's report, and draws one page from them, `trends.html`, a line that runs on
through every release; totals only. The website's nginx runs as an ordinary user with no
capability (an outside, read-only check of 2026-12-05, 0006 §Z), and an appliance clears the
password the baseline migration gives `app_user` at every start. `operator.sh numbers` gives live's
operator the service's own totals, for their eyes only (plan 0184). A Microsoft 365 tenant ID field
says what to type, and two kinds of test that could fail a green run on timing no longer can. A
message's read and flagged state follows the source's own changes until the cutover (plan 0171
T8), and a message unread at the source no longer lands read at an IMAP destination. Node
moves to 26.14.0 and pg-boss to 12.40.1, with Dependabot's npm and actions groups. No migration and
no job schema moves since alpha.28, so live's deploy of this release from alpha.28 is reversible.

### Added

- **The website's visits over time** (workplan 0183; the owner, 2026-12-05, *"Yes, build
  that."*). The daily visit count kept one GoAccess report per release of the site, so nothing
  joined them across deploys. The same run now also keeps totals per day (visits, page views,
  pages not found) and per ISO week (page views per page; visits per site, browser and system) in
  `~/.persistent/ownpace-live/site-visits/totals.tsv`, and draws `trends.html` beside it from the
  whole file: visits a day against the week before, each day of the last 8 weeks with a 7-day
  average and every release marked, week by week, pages and sources over 8 weeks, phone or
  computer, and Dutch or English. Totals only: no address, no visitor's number, no browser string
  and no hour; a name under 3 in a week is counted under "other", and a day the log no longer
  holds keeps its count. `scripts/a-visit-count-that-kept-the-visitor.unit.test.ts` holds it; 13
  of its cases failed on the script before.

- **`operator.sh numbers`: the service's own totals, for the operator's eyes** (workplan 0184,
  decision 1; the owner, 2026-12-05, *"Yes, I am happy with that"*). How many people asked to be
  let in, how many organisations and members there are, and how many migration runs and checks
  ran, each by state, in all and over the last 30 and 7 days, with the organisations and
  memberships an operator is in counted beside them, from live's own checkout. Counts only: it
  selects no name, address or id, so it prints none. It reads in one READ ONLY transaction over
  the owner connection and writes nothing, and it refuses a connection row level security applies
  to, which would count nothing. The numbers are private, and its output says so (decision 5).
  0184 also writes down that nothing counts in the app's or the website's pages (decision 3), and
  what `/metrics` is: both editions serve it, the managed API only on the machine's loopback, and
  it is no analytics source (decision 4). `apps/api/src/scripts/an-operator-reads-the-numbers.unit.test.ts`.

### Changed

- **A message's flags follow the source's own changes, until the cutover** (workplan 0171 T8;
  the owner, 2026-11-24, D2 (a), and 2026-12-05, *"Take on other parked/waiting work into alpha
  29."*). A message's keywords were written once, with its first copy, and every later pass passed
  it by, so a shadow run showed mail read at the old provider as unread at the new one. Now a
  known message whose keywords changed at the source is patched at the destination: only what the
  source changed, set or taken off, so a flag the person changed at the destination stays as they
  left it. JMAP sends `Email/set` keyword patches, IMAP `STORE +FLAGS`/`-FLAGS` by UID under the
  mailbox's recorded UIDVALIDITY. What was last written is kept in the copy's row as `kw:` and the
  sorted keywords (`item_ledger.source_version`, no database change); a row from before this
  release is given the source's whole set once, then recorded. Never after the data type's
  cutover, never on a copy found already at the destination, and nothing is moved, deleted or
  copied again. Left as written: a copy whose row names no folder (from before folders were
  recorded), two messages one folder lists under one Message-ID, and a message moved or archived
  since its copy. The IMAP source reads the known messages' flags from the fetch it already makes;
  where the server has CONDSTORE, only those changed since the keyword cursor it keeps beside the
  content cursor (`keywordCursorKey`, dropped when UIDVALIDITY changes). Graph's delta lists a
  changed message again; Gmail over IMAP is IMAP. A 90-day migration compares only what its window
  holds. `$Forwarded`, `$Junk` and `$NotJunk` are carried as keywords where a mailbox keeps them;
  categories and importance are not carried, as `solution-architecture.md` now says.
  `packages/core/src/keywords-kept-in-step.unit.test.ts` holds the rules, and both destinations'
  patches are proved against Stalwart. Keeping flags in step is upkeep beside the copying: a read or
  a record of a message's flags that fails (the ledger's, or the keyword cursor's) leaves that copy
  as it is, counted and compared again on the next pass, and no longer stops the pass or its copies
  (found in the code while E2E (managed) #661 on `main` was read, 2026-12-06, whose own failure was
  the smoke's race below; the owner, the same morning, *"1. A gap in T8: fix in alpha 29."*). The tests hold a failed record, a failed read, and a keyword cursor not read or not
  kept, each failing the pass before.

- **A Microsoft 365 tenant ID field says what to type** (the owner, 2026-12-03, *"a, but with a
  different example then contoso.onmicrosoft.com. why not somename.onmicrosoft.com?"*, then *"a"*).
  Since alpha.27 a tenant ID is taken only in a form Microsoft takes, and the refusal named the
  forms, but the form did not. A connection's tenant ID now has a line under it, *Your tenant ID
  from Microsoft Entra, or a domain such as somename.onmicrosoft.com.* (Dutch: *Uw tenant-ID uit
  Microsoft Entra, of een domein zoals somename.onmicrosoft.com.*), and the consent's says what to
  type when not left empty: *Empty unless the app is single-tenant; then its tenant ID or domain.*
  (*Leeg laten, behalve bij één tenant: dan de tenant-ID of het domein.*). Both fields show
  `somename.onmicrosoft.com` as their example, and so does the refusal, where they showed
  Microsoft's sample company. `apps/web/src/i18n/a-tenant-id-said-in-the-forms-a-person-types.unit.test.ts`
  holds the words; its six cases failed on the old ones.
- **Node 26.14.0, pg-boss 12.40.1, and Dependabot's npm and actions groups** (Dependabot, #2325 to
  #2328; the owner, 2026-12-05, after alpha.29's first commit and its runs: *"Those are 4
  dependabot pr's. I give you time to add those to alpha 29."*). Every release here is past the
  three-day floor but setup-node's, which the owner waived with alpha.29's nights (*"And i waive
  the nights and all waiting."*).
  - **Node 26.14.0** (#2325), nodejs.org's minor release of 2026-11-30, which names no security
    fix, in the api's, worker's, appliance's and web build's `FROM node:` line
    (`node:26.14.0-trixie-slim`, pushed 2026-12-01). The Windows payload's `node.exe` moves with
    it: `NODE_RUNTIME_SHA256` in `scripts/package-appliance.mjs` holds the two sums the release's
    `SHASUMS256.txt` gives, and `scripts/node-release/` that list and its signature, which `gpgv`
    reads as good with the pinned keyring, by the key that signed 26.13.1's. The clear-signed copy
    in nodejs.org's release announcement is good by the same key and gives the same 34 lines, and
    each `node.exe`, downloaded and hashed, has its sum.
  - **pg-boss 12.40.1** (#2328), job schema 48 as before, so nothing moves one way. Its release
    fixes GHSA-p8x9-v595-qp53: `createQueue()` wrote its options into SQL without escaping quotes.
    The job runner passes only its own queue specs there, never outside input, so nothing here was
    open to it. It also fixes a group's freed slot waiting out the polling interval, a redriven flow
    parent leaving its dependents blocked, and two supervisors racing to create the next day's
    stats partition.
  - **The npm minor-and-patch group, 8 updates** (#2327): `@azure/msal-node` 7.2.4, nodemailer
    10.6.3, `playwright-core` 1.65.2, jose 6.2.19, lucide-react 1.86.0,
    `@testing-library/user-event` 14.6.14, `@vitejs/plugin-react` 6.3.1 and vite 8.4.1. nodemailer
    10.6.2 reports a message that cannot be built through its callback instead of ending the
    process, and 10.6.3 gives each message its own copy of an attachment list that a transporter's
    defaults or a caller shares between messages; both senders here build a new list per message.
  - **actions/setup-node 7.2.0** (#2326) in every workflow that sets up Node.

### Fixed

- **The managed smoke waits for a pass the sync tick queued before it takes a grant's migrations
  back** (the owner, 2026-12-06, *"2. Fix the race in the test, also in alpha 29."*). The
  grant-that-copies section paused its migrations, waited until none of their passes was running,
  and deleted them. A pass the tick had queued but not started has no status row, so it could start
  after the delete, find its migration gone and fail at its run row's mapping on every attempt, and
  the run's pg-boss check then failed it. That is how E2E (managed) #661 failed, as its worker's log
  shows: the section's calendar pass started after the take-back and failed at the run row's
  foreign key (`run_mapping_id_fkey`) on all three attempts. #659's first attempt showed the same
  count.
  `gc_settled` now also waits for the section's jobs on pg-boss, by the mapping id in their
  payload; `scripts/a-pass-queued-before-the-take-back.unit.test.ts` runs it as the smoke has it
  and failed on the old one. No product code changes.

- **A message unread at the source lands unread at an IMAP destination** (workplan 0171 §5.1, found
  on the way). The IMAP writer appended `\Seen` whenever a message had no flags, so an unread
  message with no other flag landed read, while an unread flagged one landed unread. Every mail
  source reports read state: the IMAP sources fetch FLAGS with every message they list, Gmail's
  included, and Graph selects `isRead`, so no flags is a message nobody has read, and it is
  appended so. The old default's worry, thousands of "new" messages on cutover day, is answered by
  the source: the destination shows as many unread as the source does. Should a Graph listing ever
  leave `isRead` out, that message lands read as before, and its flags are not compared. The new
  test in `packages/connectors/src/imapflow-dav-target.unit.test.ts` failed on the old line.

- **Two kinds of test that could fail a green run on timing no longer can** (the owner,
  2026-12-03, *"Continue with alpha.29"*). Each cause was reproduced before the tests were changed
  (`docs/testing.md`, *Tests that failed on timing*); no product code changes.
  - **Nine integration files drop their databases without cutting a connection.** Four dropped
    the database they made `WITH (FORCE)` and five ran `pg_terminate_backend` over it first, all
    after ending their own pools: the race #2311 found in the jobs role's test. A pool's `end()`
    resolves once it has asked its connections to close, not once they are closed, so FORCE or a
    terminate could end one on its way out, and *terminating connection due to administrator
    command* reached a pool with no `'error'` listener, past every test. With each connection's
    server process held still from its pool's `end()` until the drop, all nine failed so, every
    test green (2 to 18 unhandled errors each). None of them ends a connection on purpose, so each
    now drops without FORCE and without terminating: Postgres waits up to five seconds for each
    connection to end by itself, and refuses the drop when one was left open, which names a leak
    (a pool left open in one of them fails its hook: *is being accessed by other users*). Held the
    same way, all nine pass. A guard,
    `scripts/a-drop-that-cut-a-connection-on-its-way-out.unit.test.ts`, refuses a forced drop in
    any integration test, and a terminate outside the one file that ends its runner's connections
    on purpose and listens for the error; it failed on these nine first.
  - **The last wall-clock bound measures growth.** `scripts/a-pattern-that-reads-in-proportion.unit.test.ts`
    held one read of a 100,000 character text under 1,500 ms; with the test's process stopped for
    1.6 s out of every 1.625 s it failed 7 runs of 8 (1,600 to 1,610 ms), for reads of about a
    millisecond. It now measures as `packages/shared/src/runs-at-the-ends.unit.test.ts` does: the
    least of five tries on texts of 500 and 8,000, the growth held under 64, between linear (16)
    and quadratic (256), and a case shows the measure reads a scan that backtracks as the runtime
    sums' old pattern did as quadratic. None of 8 runs under the same stops failed, nor of 30
    stopped 80 ms out of every 90, nor of 20 sharing one core with three busy processes (growth at
    most 24).

### Security

- **The website's nginx runs as its own user from its first process, with no capability** (0006
  §Z: an outside, read-only check of 2026-12-05, GEN-21, read the site's image as one that ends as
  root, which it did). The site ran upstream's model: nginx's master as root, which bound port 80
  and started its workers as nginx, and `www.yml` kept CHOWN, NET_BIND_SERVICE, SETGID and SETUID
  for it. The web image runs all of nginx as uid 101 on the same base (workplan 0119); the site's
  build now does the same, the same way.
  - `deploy/compose/nginx/Dockerfile` adds a RUN and a USER: the RUN takes `user  nginx;` out of
    nginx.conf, moves the pid file to `/tmp` and gives uid 101 `/var/cache/nginx`, reading each
    line before it changes it, and the image ends `USER 101:101`. nginx itself, its entrypoint and
    command, `www-nginx.conf`, the port and the healthcheck are as they were.
  - `www.yml` keeps no capability (`cap_drop: [ALL]`, `cap_add: []`, `no-new-privileges`), and
    opens port 80 to an ordinary user with `net.ipv4.ip_unprivileged_port_start=0`, as
    `managed.yml` does for the web app.
  - `www` runs it as `localhost/nginx:1.31.10-alpine-slim-69a6ede16568`, which a machine builds at
    the site's next `up`, restarting the site once: the OTA site at the next
    `docker compose -f deploy/compose/www.yml up -d` from an updated checkout, live's copy at its
    next deploy's site step. nginx's master now reads `www-nginx.conf` as uid 101, as its workers
    always read the site's build, so both must be readable by others, as a checkout under the
    usual umask (022) leaves them.
  - A pull request that changes it builds it on amd64 and arm64, starts it as `www.yml` runs it,
    and now also reads its user as `101:101` and process 1 and its workers as uid 101
    (`images.yml`, `build (nginx, …)`). `scripts/an-nginx-upstream-has-not-rebuilt.unit.test.ts`
    runs the new RUN on a stand-in nginx.conf, `scripts/a-privilege-no-service-uses.unit.test.ts`
    holds `www` to no capability, and `scripts/a-dockerfile-that-ends-as-root.unit.test.ts` no
    longer excuses the file (`scripts/hadolint-report.mjs`, EXCEPTIONS).
  - The check's other twenty-nine places, on `ed35a459`, are read in 0006 §Z, one by one; none
    needs a change here.
- **An appliance clears the password the baseline gives `app_user`, at every start** (0006 §Z,
  E1: an outside, read-only check of 2026-12-05 quoted the baseline's `CREATE ROLE`, and the
  owner, the same day: *"Yes, I am happy with that"*). `0001_baseline.sql` creates `app_user` with a password this
  repository publishes; live sets the role from `.env` before it migrates (workplan 0006 §Y, D1),
  but an appliance migrates itself, so on its own database server the role kept that password.
  The appliance never signs in as `app_user`: it drops to it with `SET LOCAL ROLE` inside each
  transaction. So it now runs `ALTER ROLE app_user PASSWORD NULL` after its migrations and before
  it serves, on Postgres and PGlite alike, and a database port published by hand no longer takes
  the published password. A server that refuses the statement gets a warning naming it, and the
  start goes on (`apps/selfhost/src/serving-role-password.ts`).
  `apps/selfhost/src/a-password-nobody-signs-in-with.unit.test.ts` reads the role's password before
  and after a start on PGlite; the integration test of the same name signs in over a real server's
  port before (it opens) and after (`28P01`), and the appliance still serves as `app_user`; both
  failed without the change. The integration tests that start an appliance on the server the
  others share give `app_user` its password back afterwards, since roles are the server's.

## [0.2.0-alpha.28] - 2026-12-03

Every refusal says why in one field (plan 0182): an answer that refuses carries a code in `error`
and a sentence of ours in `message`, with `messageNl` where the server has the Dutch, on both
editions; the old fields `reason`, `reasonNl` and `hint` are gone, and a fault of ours is said in
a sentence of ours with a reference, never the raw error. The appliance on PGlite moves to
PostgreSQL 19 and carries its database over by itself at its first start (plan 0181), and the
Windows payload is upgraded in place from the previous release on every release. A job runner
survives a connection the database ends. The images built here take Alpine's fixed BusyBox, the
website's nginx its fixed BusyBox and OpenSSL, and a release is refused over a fixable high in an
image it ships. No migration and no job schema moves since alpha.26, so live's deploy of this
release from alpha.26 is reversible.

### Added

- **The Windows payload is upgraded in place from the previous release on GitHub's Windows
  runner** (workplan 0181 T5; the owner's D6 (a) of 2026-12-01, *"0181: all advised"*). Until now
  the one upgrade ever run on Windows was the runbook's by hand, on 2026-08-13.
  - **The release.** After Phases 1 and 2, `windows-payload.yml`'s `smoke` job reads every page of
    the releases API, with the job's read-only token, which it then takes out of its environment.
    It takes the newest published release not above this build's version and not this build
    itself.
  - **Its zip.** The zip is held to the digest GitHub lists for it, so it is the zip the release
    carries now. The payload in it is held to its own `SHA256SUMS.txt` before anything from it
    runs.
  - **The rows.** That payload starts on a data root of its own. Its own `node.exe` and PGlite
    write 1,000 items in five data types beside its mapping's rows.
  - **This build.** This build then starts on the same data root: healthy, its migrations on top,
    and its `/status` counting per data type what the previous release's did. Its own engine reads
    the same items, by a digest of every column they are written with, and each engine is held to
    the PostgreSQL version of the directory it read.
  - **Which path ran.** The step summary says it, read from `PG_VERSION`: the plain upgrade, or the
    carry-over to PostgreSQL 19 that alpha.28's move makes at the first start. On the carry-over it
    also checks the kept directory and the way back, the previous release started again on that
    directory.
  - **Time.** `smoke`'s limit goes from 30 to 40 minutes and `build` gets one of 6, so the three
    jobs stay inside the hour Release waits for them. A run takes about two minutes.

  Once alpha.28 is published the release before is on PostgreSQL 19 too, and a second leg from the
  last release on 18 is a follow-up. Nothing deployed changes.
  `scripts/a-zip-no-windows-had-started.unit.test.ts` holds the phase, read as it runs, and fails
  each of the changes #2296's review made to it.

### Changed

- **The appliance on PGlite moves to PostgreSQL 19, and carries its database over by itself at
  its first start** (workplan 0181 T2, T3, T6, T7; the owner, 2026-12-01: *"0181: all advised"*).
  **Appliance operators on PGlite: back up the `pglite` directory before this upgrade** (the
  quickstart's *Backup*). PGlite 0.6.1 is PostgreSQL 19 and cannot open the PostgreSQL 18 directory
  every earlier release wrote, so before it opens the database the appliance copies the directory,
  reads the copy with the old engine (PGlite 0.5.17, kept for this alone), writes a PostgreSQL 19
  database beside it, and checks the two agree: every row of every table, by count and a checksum
  in key order, and the roles, rights, policies, constraints, indexes, functions and migrations
  beside them, rights and constraints by what they allow. Only then does it swap them, keeping the
  old directory beside the new one as `pglite.postgresql-18-<date and time>`, the way back to the
  release before, named in the log at every start until the operator removes it. About a minute
  per million items, and the check half as long again (0181 §4.1); it needs free room of twice the
  directory plus 256 MB and refuses before it writes anything without it. When it cannot, the
  appliance does not start, says what failed and that nothing was changed, and the next start
  begins anew. It runs in a process of its own, so the two engines never sit in the server's
  memory. The appliance and `forget-me` now hold a lock on the PGlite database while they have it
  open, because PGlite lets a second process open a directory another holds and both then damage
  it; `forget-me` refuses while the appliance runs on the database, and beside a PostgreSQL 18
  directory withdraws what its own environment holds, ends NOT DONE and says the way on: the
  release before's `forget-me`, or one start of the appliance first. The appliance on the bundled PostgreSQL
  server, live and the OTA stack are not affected. The tests that rehearse live's SQL stay on
  PostgreSQL 18, as live runs it (D5 (c)); the rest of the unit tier runs on 19. ADR-0028 gains the
  rule: a PGlite release that moves PostgreSQL's major carries a directory over at start.
  `packages/ledger/src/a-database-carried-from-postgresql-18-to-19.unit.test.ts` carries an
  appliance's real 18 directory over in its own process, `two-databases-that-do-not-agree-are-not-swapped.unit.test.ts`
  holds the check, `a-database-two-processes-never-open.unit.test.ts` the lock, and the payload's
  test starts the staged appliance on an 18 directory. A lock whose holder died is taken over, and
  only while it is still that lock: two starts that find it at once do not both take it. Its holder
  touches it every 10 s from a thread of its own, so a long statement does not stop the touches,
  and it is judged by the process it names as well as by that touch. On Linux, within one process
  id namespace, the lock names when that process started: the process that took it keeps it for
  as long as it runs, paused or not, and a process that has its id since holds nothing. Elsewhere,
  one left by a process stopped hard (Windows' `Stop-Process -Force`, a reboot), whose id another
  process may have since, is taken over once it is a minute untouched; one from another container
  that shares the hostname is judged by its touch alone, as one from another host; one from before
  the machine last started is not held. A lock is taken over by its age only once it stays
  untouched for two more refreshes on the taker's own clock, so a resume from suspend or a clock
  set forward hands no lock over. A holder paused for longer than about 80 s still loses its lock
  to a process that cannot see it: on Windows and macOS, and across containers (`forget-me` on the
  host or through `docker compose run`, a container under `docker pause`); that is not handled.
  The refusal says the lock may be deleted when nothing else runs on the database. The release's
  bill of materials lists PGlite twice, 0.6.1 that the appliance runs and 0.5.17 that only
  carries over; `scripts/sbom-complete.mjs` names a package installed under an alias by the package
  it is, as `bom.json` does. An independent review of the pull request found more, all fixed in it:
  the new cluster, and the mark that it was checked, are flushed to the disk before the swap, and a
  mark cut short reads as not checked; each carry-over writes in a directory of its own, so the
  process of a start stopped mid-way never writes where the next one does; a checked database is
  never removed unasked, and an 18 database the release before made between the swap's two renames
  is refused rather than carried over in its place; a data directory that is a link is carried over
  where it is; a copy taken while the directory changed is refused; a failure is said without any
  value of the ledger; the check compares, and the carry-over carries, where each sequence stands,
  every column's type and default, and every role's attributes, settings and memberships; on
  Windows a rename held up by another program is tried again; and the refusals give the command to
  run, for the image in the quickstart's helper container. A second review found more, fixed too:
  `forget-me` withdraws what it can again where the data root itself is gone (after `down -v`); a
  database named by a link opens (PGlite cannot open one through a link: the appliance opens the
  directory it names), and a stop between the swap's two renames leaves the link's place, so the
  next start finishes the move; the swap flushes the data root before its first rename too; and a
  refused rename at the finish says what to do, and not to start the release before meanwhile. A
  third review found more, fixed too: a relative link inside a linked directory is read from where
  the link really is, as the kernel reads it (read from its name, it named a directory beside it,
  where the appliance made a new, empty database and started on it); the way back's listing runs
  its glob in the container's shell; a lock from another start of the machine, or naming a process
  id namespace this process cannot read, is taken over only once it stays untouched; and the start
  logs the directory it opened.

- **One writer for a refusal, and a guard that counts every refusal written another way**
  (workplan 0182 T1, on the owner's decisions of 2026-12-01: *"0182: all advised"*). A refusal
  says why in one shape: `error`, a code a program matches; `message`, one sentence for the person
  who pressed; `messageNl`, its Dutch, where the server has it; and a door's own fields beside
  them. `writeRefusal` (`apps/api/src/write-refusal.ts`) writes it. Its types refuse a stray field
  and a code written as a sentence or with a dash, and when it runs it refuses a code that is no
  code or the answered status's own name, a refusal with no sentence, a 500, which stays a fault
  said with a reference by `serverFault`, and the old `reason`, `reasonNl` and `hint`.
  `every-refusal-goes-through-the-writer.unit.test.ts` reads the API's sources with TypeScript's
  parser and lists, by file and count, the 566 refusals written in place today, in 45 files, and
  the 23 answers from 400 up written another way: a status reached through other calls or with no
  answer after it, `writeHead`, `statusCode`, and each call of a local helper that refuses with
  what its caller hands it. Five answers that are no refusals are named, each with a marker its
  source holds. Each list's total is held to a ceiling that every pull request moving refusals to
  the writer lowers with it (0182 T3), and one more refusal written another way fails the guard
  unless the ceiling is raised, an edit the review sees. It does not see a helper of a helper, a
  helper in another file, or `next(err)`. `messagePair` (`@openmig/shared`) puts a sentence and
  its Dutch on the wire as `message` and `messageNl`, as `reasonPair` does for `reason`. Nothing
  the API answers changes yet.
- **The migrations' routes refuse in the one shape** (workplan 0182 T3, group 1; #2302, reviewed in #2294). Every
  refusal the routes in `apps/api/src/routes/migrations/` write themselves (`/api/migrations` itself
  and its doors in `index.ts`; the queues, sharing, Finish, verify, apply and confirm doors in
  `operating-routes.ts`; the Google, Dropbox, Microsoft and Cirrux consents' doors; a migration's
  links; Finish's two checks; *Sync now*; and the destination's space), and their id reader's, now
  goes through `writeRefusal`, and a validation's through `refuseInvalid`. The doors in front of
  them (sign-in, roles, the body reader) answer as they did, and move with the last group. `error`
  is always a code, `message` the sentence, `messageNl` its Dutch where the server has it, and a
  door's own fields (`fields`, `details`, `refused`, `tier`, `existingMappingId`,
  `startsWhenGranted`, `grantees`, `code`, `personId`, `retryAfterMs`, `nextPassAt` and the others)
  beside them, unchanged. A refusal that said its sentence as `reason`, or as both `message` and
  `reason`, says it once, as `message`, and its `reasonNl` became `messageNl`; a `hint`, which named
  what to do instead, now ends `message`. Codes renamed where a program might have matched them:
  `Not found` → `migration_not_found` (a link's → `link_not_found`; for an id that is no UUID, the
  code its door answers a row it does not find with: `migration_not_found`, `link_not_found` or
  `share_not_found`), `Unauthorized` → `not_signed_in`, `Validation error` → `invalid_body` (the
  issues stay as `details`, and `message` sums them up), `mappingId is required` →
  `mapping_id_required`, `hash is required` → `hash_required`, `linkId is required` →
  `link_id_required`, Start's `Conflict` past the cutover → `after_cutover`, *Sync now*'s `Conflict`
  on a paused migration → `paused`, the create door's refusal of a reused account it cannot use
  (`Validation error`) → `invalid_connection`, the sharing rescan's two `Conflict`s →
  `address_unstated` (the appliance's code for the same fact) and `test_migration`, the apply
  presses' and a sharing decision's `not_found` under a 404 → `item_not_found` and
  `share_not_found`, and the sentences that were codes:
  `no confirmed, open disappearance under that natural key` → `deletion_not_found`,
  `no open move under that natural key` → `move_not_found`,
  `no unresolved failure under that natural key` → `failure_not_found`, `unknown action '…'` and
  `unknown action` → `unknown_action`, `unknown domain '…'` → `unknown_domain`,
  `unknown category '…'` → `unknown_category`,
  `a group decision has to say WHICH failures it is for` → `match_required`,
  `this migration's failure text is not shown, so it cannot be matched` → `failure_text_not_shown`,
  Finish's sentence → `finish_refused` (its `code` stays), and the three 502s
  `Could not start the scan` → `scan_not_started`, `Could not queue the removal` →
  `removal_not_queued`, `Could not start the confirmation` → `confirmation_not_started`. The MX
  check's pace (`mx_check_paced`), which said no sentence, now says the Finish page's own English:
  *Checked a moment ago; try again in a few seconds.* The web reads a refused queue or sharing press
  through one reader, `refusalWords`: `message` first, the appliance's `reason` and `hint` after it
  until the appliance moves too (0182 T4), and on the sharing page the Dutch the server sent with
  it, `messageNl`, or the rate limit's `reasonNl` beside the same sentence (0182 §2.4). The managed
  smoke reads a sharing press's `message`. Statuses do not change, and neither do 500s, nor the
  pages a consent's callback answers a browser with.
- **Tenants, members, support and the smaller routes refuse in the one shape** (workplan 0182 T3,
  group 4; #2302, reviewed in #2298). Every refusal the operator's support routes (`/api/support`), the organisation's
  own and its members' (`/api/tenants`), the access queue and the knock (`/api/access-requests`),
  the decision queue, the people, the permission report, the setup checklist, `/api/me`, the
  platform hold, the invitations, the address changes, the shared addresses and the attention list
  write themselves now goes through `writeRefusal`, and a validation's through `refuseInvalid`: a
  code in `error`, the sentence it always said in `message`, its Dutch in `messageNl` where the
  server has it, and a door's own fields (`field`, `allowed`, `held`, `neverTouched`,
  `retryAfterSeconds`, `organisations`, `confirmWith`, `personId`, `stale`, `current`, `code`, an
  address change's `field`, `row` and `file`) beside them, unchanged. The doors in front of them
  (sign-in, roles, the body reader) answer as they did, and move with the last group, among them the
  membership refusal the web knows by its words (*No active membership for this tenant*,
  `middleware/auth.ts`). A refusal that said its sentence as `reason`, or as `message` and `reason`
  both, says it once, as `message`: the close's `bad_window` and `not_open`, the reopen's
  `cannot_reopen`, the retired delete's `use_close`, the phone number's `not_a_phone_number` and
  `invalid_body`, and the setup checklist's `invalid_path`, `invalid_body` and `unknown_step`. The
  acceptance's `acceptance_not_asked` and `version_not_current`, which said their Dutch as
  `messageNl` and `reasonNl` both, say it once, as `messageNl`. The organisation's reopen said the
  text its refusal was thrown with, which names the organisation by its id; it says a sentence of
  ours, *This organisation cannot be reopened: it is not closed, or the time to reopen it has
  passed.*, and both reopens know that refusal by its type, `OrganisationNotReopenable`
  (`@openmig/managed`), rather than by its words. Codes renamed where a program might have matched
  them: `Unauthorized` → `not_signed_in`; `Validation error` → `invalid_body`, or `invalid_query`
  for the decision queue's query (the issues stay as `details`, and `message` sums them up);
  `Bad request` and `Bad Request` → `invalid_path` (a path id that is no uuid), `invalid_query` (a
  cursor, a log filter, a page size or a request state, with `field` where it was named),
  `query_too_short`, `member_id_required`, `tenant_id_required`, `request_id_required`,
  `decision_id_required`, `category_required`, `invalid_body` (a body of the wrong shape),
  `last_owner`, `self_removal` or `missing_mailbox` (the appliance's code for the same refusal);
  `Not found` and `Not Found` → `organisation_not_found`, `migration_not_found`, `member_not_found`,
  `credit_note_not_found`, `access_request_not_found`, `invitation_not_found` or `hold_not_found` (a
  lift with no hold open), and for a hold asked for by somebody who is no operator, to whom that
  door is not there, `route_not_found` with *There is nothing at this address.*; `Forbidden` →
  `not_permitted`; `Conflict` → `already_given_back`, `late_refund`, `already_invited`,
  `already_member`, `no_open_invitation`, `already_an_owner`, `already_decided`, `not_pending`,
  `address_unstated` (the appliance's code for the same fact), `test_organisation` or
  `test_migration` (each also still as `code`); `Too many requests` → `too_many_access_requests`;
  and `method_not_allowed`, the 405's own name, → `tenant_creation_unavailable`. An id that is no
  uuid is answered under the code its door answers a row it does not find with:
  `organisation_not_found` for an organisation, `member_not_found`, `access_request_not_found`,
  `invitation_not_found`, and `migration_not_found` for the permission report's `mappingId`. The
  decision queue is the exception: it answers a well-formed id it does not hold open with the 409
  `not_pending`, because it cannot tell an unknown decision from one answered already, and an id
  that is no uuid keeps the id reader's 404, so it says `decision_not_found`, a code no other answer
  of the queue says. The web reads these refusals through `serverMessage` and the readers it had,
  which read `message` first, and matches the codes it already matched; the Team page and the
  *Needs you* page, which read a refusal themselves, say a validation's refusal in their own words,
  in the reader's language, as before it carried a sentence (`sentenceForThePerson`), since its
  sentence is the schema's English. The web's tests send the codes the API sends. Statuses do not
  change, and neither do 500s.

- **Billing's refusals say why in one shape** (workplan 0182 T3, group 2; #2302, reviewed in #2295). Every refusal the billing
  routes write themselves, `/api/billing`'s and Mollie's webhook's (`/api/billing/webhooks/mollie`),
  goes through the one writer: `error` is a code, `message` the sentence, `messageNl` its Dutch
  where the server has it, and a door's own fields beside them (`ceiling`, `pick`, `year`, a closed
  withdrawal's `why`, a validation's `details`). The doors in front of the routes still answer as
  they did, and move with the last group: `authenticate` and `requireRole` (an expired token is
  still `Unauthorized`, "Token expired"), the 404 for an id that is no UUID, and the body readers in
  front of the webhook. No refusal answers `reason` beside `message` any more, and the VAT check's
  409s and 503, which said their sentence only as `reason`, say it as `message`. Where `error` held
  a status's name or a sentence, it is a code now: `Unauthorized`, where a route found no
  organisation on the request, is `not_signed_in`; `Bad Request` is `invoice_id_required` or
  `payment_method_id_required`; `Not found` is `invoice_not_found` or `payment_method_not_found`,
  and `route_not_found` for the webhook's address check in production; `Conflict`, paying an invoice
  there is nothing to pay on, is `already_paid`, `invoice_void`, `not_issued_yet`, `credit_note` or
  `credited_in_full`; `Validation error` is `invalid_body` (the invoice details and a payment
  method), its issues summed up as `message` and kept as `details`; and the webhook's
  `Missing payment ID` is `payment_id_required`. Every other code stays as it was
  (`invoice_details_first`, `offer_changed`, `nothing_charged_during_the_alpha`, `vat_not_checkable`
  and the rest), and so does every status: Mollie reads the webhook's. The address check's 404,
  which said only `Not found`, says "There is nothing at this address." An unreachable VIES is
  answered "VIES could not be reached — ask again later." where the 503 said what the fetch threw,
  which named the address it tried: that error goes to the server's log now, never to the answer
  (0182 §3). The billing pages say these refusals through `serverMessage`, as before. Billing leaves
  the guard's list of refusals written in place, now 497: 68 moved, and the configuration 500 for
  half a VIES requester pair is named beside the other two configuration 500s, in both guards, as an
  answer that is no refusal (a reclassification, so the guard's starting count is 565).

- **The link holders' pages refuse in the one shape** (workplan 0182 T3, group 3; #2302, reviewed in #2297). Every
  refusal the routes a link holder meets write themselves now goes through `writeRefusal`, and a
  validation's through `refuseInvalid`: a grant link's page, its button, its password card and its
  new address (`/api/grant/:link…`), the progress page, its withdrawal and its new address
  (`/api/view/:link…`), reporting a link (`…/:link/report`), the gift doors (`/api/gifts…`: the
  giver's, the code door's and the operator's), and a person's own links
  (`/api/people/:personId/links`). `error` is a code, `message` the sentence and `messageNl` its
  Dutch, in the register of the person whose link it answers, and a door's own fields stay beside
  them (`limit`, `until`, `live`, `field`, `faces`, `tries`, a validation's `details`). Every
  `reasonNl` these routes refused with is a `messageNl` now, with the same Dutch; a refusal that
  said its sentence as `reason`, or as both `message` and `reason`, says it once, as `message`. A
  card that cannot be asked keeps saying why in its own `notReady`, which is no refusal (0182 D7).
  Codes renamed where a program might have matched them: a button for a provider the API has no door
  for, and the password door for a migration's own link, `not_found` → `route_not_found` ("There is
  nothing at this address."); a card with no tries left, `locked` → `card_locked`, as a code is
  never its status's own name (423 Locked); on the gift doors `Unauthorized` → `not_signed_in`,
  `Bad request` → `no_organisation`, `Validation error` → `invalid_body`, `Not Found` →
  `gift_not_found` (and for an id that is no UUID, in the giver's or the operator's words),
  `rule_not_found` or `member_not_found`, `Conflict` → `gift_not_unused`, and `Too many requests` →
  `too_many_tries`; on a person's links `Unauthorized` → `not_signed_in` and `Not found` →
  `link_not_found`. Every other code stays (`not_ready`, `not_this_account`, `gift_refused`, `full`,
  `too_many_reports`, the view's 409 `not_found` and the rest), and so does every status. The
  password door's answers that were a code alone now carry an English sentence of ours as well
  (`too_many_tests`, `json_only`, `body_too_large`, the body's five, `refused_login`, `unreachable`,
  `face_missing`, `card_locked`), and its `already_connected` and `not_this_account` before a test
  say the sentences, in both languages, that the same door already said for them after one. The web
  reads these refusals by one rule, `refusalSentence` in `link-refusal.ts`, which `linkRefusal`, the
  password card and the code door share, so a Dutch link holder reads each moved refusal in Dutch,
  and the rate limit's `reasonNl` still; `refusalSaid` is gone. The password card says the codes it
  always worded itself in the reader's language, and never the English beside them; and every link
  page, the code door's among them, says a validation's refusal (its issues as `details`, its
  sentence the schema's English) and `route_not_found` in its own words, as it did when they carried
  no sentence. The managed smoke reads `card_locked` and a person's second stop's `messageNl`, as
  its gate's guards now hold, and the grant link's integration tests read `card_locked`. Group 3
  moves 77 refusals written in place and 4 answered another way, so the guard's ceilings on this
  branch are 489 and 19.

- **The connections, the problem reports and the reports of an unreadable answer refuse in the
  one shape** (workplan 0182 T3, group 5a; #2302, reviewed in #2299). Every refusal `apps/api/src/routes/connections.ts`
  (`/api/connections`: the list, the add door, a Test, the folders, a rotation and a delete),
  `problem-reports.ts` (`/api/problem-reports` and its preview) and `unreadable-answers.ts`
  (`/api/unreadable-answers`) write themselves, and the connections' id reader's, now goes through
  `writeRefusal`. The doors in front of them (sign-in, the closed organisation, the texts not
  accepted, the limit on tests) answer as they did, and move with the last group. `error` is always
  a code, `message` the sentence each said before as `reason`, or as `message` beside the status's
  name, and `messageNl` its Dutch where the server has it: a rotation refused for an account the
  person connected themselves keeps its Dutch so. A door's own fields stay beside them, unchanged:
  `fields`, `migrations` and `used`, and `field`. Codes renamed where a program might have matched
  them: the connections' `not_found` → `connection_not_found`, for an id that is no UUID too, and
  `Unauthorized` → `not_signed_in`; every other code stays. A Test's and a folder listing's
  `{ ok: false, reason }`, and a rotation's `notResumed`, are no refusals and stay as they are. The
  managed smoke reads `archive_on_server`'s `message`. Statuses do not change, and neither do 500s.
- **The doors every request passes, a fault, and an address with nothing at it say why in the one
  shape** (workplan 0182 T3, group 5b, and T5; #2305). The last refusals the API wrote in place
  now go through `writeRefusal`: sign-in, the membership gate and the roles (`middleware/auth.ts`),
  the platform hold and a closed organisation at every door that starts work, the texts not
  accepted, the limit on tests, the whole API's request limit, and the readers of a body, a path and
  an id. `error` is always a code, `message` the sentence each already said, `messageNl` its Dutch
  where the server has it, and a door's own fields (`tenants`, `since`, `closedAt`, `purgeAfter`,
  `documents`) stay beside them. The hold, a closed organisation and the texts said their sentence
  twice, as `message` and `reason` (and their Dutch as `messageNl` and `reasonNl`), and say it once;
  the limit on tests said it as `reason`, and the request limit its Dutch as `reasonNl`: both say
  `message` and `messageNl` now.
  - **A fault** (`serverFault`, a 500) answers `{ error, message }`, the sentence with its reference
    in `message`, where it was `reason`; the log line and the reference are as they were. The three
    500s whose sentence is the fix answer the same shape, under a code.
  - **The membership refusal has a code**, `not_a_member`, which the web now signs a dead session out
    by, where it compared the sentence *No active membership for this tenant*.
  - **A refused token says its code's sentence**, *Invalid token* or *Token expired*, whichever
    verifier refused it. The issuer's refusals said the verifier's own words behind `Token
    verification failed: `, and a token without a claim it must carry said *Missing required claims
    in token payload*; `message` is never an error's own text (0182 §3), so those words are in the
    API's log now, `[auth] refused a token (invalid_token): …`, where whoever brings an issuer up
    reads which check refused the token.
  - **An `/api` path no route answers** is 404 `route_not_found`, *There is nothing at this
    address.*, in every method, where Express answered an HTML page. Paths outside `/api` answer as
    before.
  - **Codes renamed** where a program might have matched them: `Unauthorized` → `not_signed_in` (no
    bearer token, or nobody on the request), `token_expired` (*Token expired*, and the issuer's
    expired token) and `invalid_token` (*Invalid token*, and a token the issuer does not verify);
    `Forbidden` → `not_a_member` (no membership), `invitation_unanswered` (none, with an invitation
    waiting), `not_permitted` (*Insufficient permissions*) and `another_organisation` (*Access
    denied to this tenant*); `Bad Request` → `tenant_id_required`; `Tenant required` →
    `tenant_required`; `Too many requests` → `rate_limited`; `Bad request` (a text with a NUL
    character) → `nul_in_text`; `Server Configuration Error` → `auth_not_configured`;
    `Configuration error` → `payments_not_set_up`; and an id that is no UUID's `Not found` →
    the code its door answers a row it does not find with (`invoice_not_found`,
    `payment_method_not_found` on billing's routes, the last to rely on the reader's own default,
    which says `id_not_found`).
  - **The description** (`apps/api/docs/openapi.yaml`) has one `Error`: `error`, a code, and
    `message` required, `messageNl` and `details` beside them, and a door's own fields allowed; its
    siblings carry the same pair, and no refusal is described with `reason`, `reasonNl` or `hint`.
    Its `hint` line, whose comma cut the description short, is gone with `hint`.
  - The support page's Close knows a purge begun since its read by its type
    (`OrganisationNotClosable`), no longer by the words it was thrown with.

  Statuses do not change, and neither do the sentences, but a refused token's. The writer's guard
  lists no refusal written in place any more, and holds that only `server-fault.ts` takes the fault
  path; the four consent callbacks still answer a browser with a page.

- **The appliance's refusals say why in the one shape, as the managed API's do** (workplan 0182
  T4, the owner's D6 (a); #2306). Every refusal the self-hosted appliance writes, the 75 in
  `apps/selfhost/src/index.ts` and the address changes' door's, now goes through a writer of its
  own, `writeRefusal` (`apps/selfhost/src/write-refusal.ts`), on the same rules as the API's:
  `error` is always a code, `message` the sentence, `messageNl` its Dutch where the appliance has
  it, and a door's own fields beside them, unchanged (`refused`, `count`, `forceable`, `code`,
  `field`, `grantees`, `digest`, `rows`, `retryAfterMs`, an address change's `row` and `file`). The
  rules are in one place, `refusalBody` in `@openmig/shared`, which the API's `writeRefusal` now
  answers by too, and whose check of a code and its sentence (`checkCodeAndSentence`) the API's
  `writeFault` checks a fault by; nothing the API answers changes. A refusal that said its sentence as `reason`, or
  as `message` and `reason` both, says it once, as `message`, and a sharing decision's `reasonNl`
  (the new system's limit) is its `messageNl`. Where `error` held the only sentence, that sentence
  is `message`, with a capital and a full stop; where a `hint` said what to do instead, it ends
  `message`. The MX check's pace, which said no sentence, says the API's: *Checked a moment ago;
  try again in a few seconds.* Two refusals of a body that is not JSON said the parser's own
  text, which `message` never is (0182 §3): a decision's (`invalid_json`) says the API's sentence
  for the same refusal, *The request body could not be read as JSON.*, and an address change's
  (`invalid_request`) says *This request is not JSON.*, which its Dutch already said. Codes
  renamed where a program might have matched them:
  `unknown mapping` → `migration_not_found` (the address press keeps its sentence in both
  languages); `not found`, an address nothing answers → `route_not_found`; the 421 for a name the
  appliance does not answer to → `host_not_allowed`; the 403 for a write a page on another site
  sent → `cross_site_write`; `unknown action` and `unknown action '…'` → `unknown_action`;
  `unknown domain '…'` → `unknown_domain`; `unknown category '…'` → `unknown_category`;
  `a group decision has to say WHICH failures it is for` → `match_required`;
  `no confirmed, open disappearance under that natural key` → `deletion_not_found`;
  `no open move under that natural key` → `move_not_found`;
  `no unresolved failure under that natural key` → `failure_not_found`; the two apply presses'
  `not_found` (404) → `item_not_found`; a sharing decision's `not_found` (404) →
  `share_not_found`; the log's and the audit download's `Bad request` → `invalid_query`, `field`
  beside it; the standing answer's `Bad Request` → `invalid_body`; a decision that is not open to
  answer, `Conflict` → `not_pending`; Start's sentence past the cutover → `after_cutover`; Finish's
  sentence → `finish_refused`, its `code` beside it; and *Sync now*'s sentence → `paused` for a
  paused mapping, `not_running` for one that runs no passes otherwise. Every other code stays.
  Statuses do not change, and neither do the appliance's 500s: the fault it answers with a
  reference, and an apply press's `removed_not_recorded`, follow the API's faults (0182 T3,
  group 5b) in a follow-up. The web reads these refusals as it reads the API's, `message` first; no server says a
  `hint` any more, so `refusalWords` and the Delete-all panel no longer read one, and
  `DecisionRefused` (`@openmig/shared`) carries none. `every-refusal-goes-through-the-writer.unit.test.ts`
  in `apps/selfhost/src` reads the appliance's sources with TypeScript's parser and holds that no
  refusal is written another way, naming the answers from 400 up that are none: `sendJson`'s own
  head, the fault, the two `removed_not_recorded`, and the operating UI's two plain-text answers
  for a file. E2E (self-hosted)'s Finish test and the owner-flows gate's fake appliance read the
  new shape.
- **The old fields of a refusal are gone: read `error` and `message`** (workplan 0182 T7 and T8;
  #2310). For whoever reads the answers, the managed API's consumers and the appliance's owner
  alike: from this release on, no refusal and no fault of either edition says `reason`,
  `reasonNl` or `hint`, and `error` is never a sentence. Read `error`, a code a program matches,
  and `message`, the sentence for a person, with `messageNl`, its Dutch, where the server has it;
  a door's own fields, a validation's `details` among them, stay beside them. Where a program
  read `reason`, it reads `message`; where it read `reasonNl`,
  `messageNl`; where it read a `hint`, the end of `message` says it; where it showed `error` as a
  sentence, it shows `message`.
  - **The appliance's faults** answer in the API's shape, through the writer's 500 case
    (`writeFault`, `apps/selfhost/src/write-refusal.ts`), on the same rules as the API's
    (`faultBody`, `@openmig/shared`). A request it failed on said its sentence with a reference
    as `error`, and says it as `message`, under the API's catch's code, `unhandled`; an apply
    press's `removed_not_recorded` said its sentence as `reason`, and says it as `message`. The
    web shows the first as the appliance says it, pointing its owner to its log with the
    reference (the owner, 2026-12-02), and keeps its own words, in the reader's language, for the
    API's fault sentence alone. Statuses and sentences do not change. **Code renamed** where a program might have
    matched it: the appliance's fault, whose `error` was its sentence → `unhandled`.
  - **The web reads the one shape and nothing else.** `serverMessage`, `refusalWords`,
    `linkRefusal`, the Delete-all panel and the permissions download read `message` and
    `messageNl`: no longer `reason`, the old rate limit's `reasonNl`, a validation's `details` or
    `error` as a sentence. A body that says no `message` is said as one with no body.
    `DecisionRefused` (`@openmig/shared`) no longer has `reason` or `reasonNl`.
  - The managed smoke reads a refused share decision's `message`, then its code.
  - What is no refusal keeps its fields (0182 D7): a Test's and a folder listing's
    `{ ok: false, reason }`, a grant page's `notReady`, a refused row of a folder press and its
    `limit`, a receipt's `reason`, a decision's detail.
  - The appliance's guard names no 500 written another way: each of its three faults is a named
    call of `writeFault`, and no exemption says an old field.

### Fixed

- **The upgrade drill reads the appliance's carry-over from PostgreSQL 18 to 19, and counts it**
  (workplan 0181). `scripts/upgrade-drill.sh` from alpha.27 moves no migration, so it called its
  run *mechanics only*, which does not count before a tag (`docs/release.md` §1), and never looked
  for the carry-over that is the point of drilling this release. It now reads the PostgreSQL major
  each side's PGlite writes (`pglite-directory.ts`, or 18 before the file), and on a change it
  fails unless the upgraded appliance logged the carry-over with every row checked equal and the
  restarted one says where the PostgreSQL 18 directory is kept.
  `scripts/a-drill-that-keeps-its-mapping.unit.test.ts` holds it with three cases that failed on
  the old drill, and a fourth that a run on one major still reads as mechanics only.

- **A job runner no longer stops when the database ends one of its own connections** (the owner,
  2026-12-03, *"a"*). Beside pg-boss's pool, a runner keeps a small pool of its own
  (`ownpace-jobs-enqueue`), for reading which queue a run is on and for an enqueue with a key,
  which it holds in one transaction. pg-boss's pool had an `'error'` listener and this one had
  none, so a connection the server ended (a database restart, an operator's
  `pg_terminate_backend`) was thrown past everything and could end the worker's or the API's
  process: an idle one through the pool, one in use through the connection itself. Both are now
  logged, and the next query opens a new connection; an enqueue that held the ended connection
  answers the server's own error, where the rollback that could not be sent after it used to
  answer instead. `packages/scheduler/src/pg-boss/job-runner.integration.test.ts` ends each kind
  on purpose; both cases failed on the old code with the error unhandled.

- **A Dutch reader reads the API's rate limit in Dutch, on the app's pages and a link's**
  (workplan 0182 T2). The rate limit answers its 429 with `message`, and with `reason` and its
  Dutch, `reasonNl`, beside it. The web's one reader of a refusal (`serverMessage`) read `message`
  first and never read `reasonNl`, so every page that said a 429 through it said it in English;
  and the grant and view pages, whose `/api/grant` and `/api/view` sit behind the same limit, read
  it through `linkRefusal`, which did the same to a Dutch link holder. Both now say `reasonNl`
  beside a `reason` that is the same sentence as `message`, and `serverMessage` beside a `reason`
  said alone, which also brings their Dutch to the refusals that say why in `reason` and
  `reasonNl`; a `reasonNl` of another sentence is never said for `message`.
  `apps/web/src/services/api.unit.test.ts` and `link-refusal.unit.test.ts` hold it with the
  limiter's own words; three of their cases failed on the old readers.

- **A scan or a removal that failed on our side keeps a sentence of ours, never the error**
  (workplan 0182 T6, the owner's D5 (a); 0006 §Y left the scan's half for alpha.28). A scan that
  failed (the owner's Finish check) was landed on its `verification_run`, and a removal that
  failed on its `apply_receipt`, with the thrown error's text, whatever threw it; the Check page
  and the receipt read it back through the API's failure rule, which says as stored what it does
  not read as a refusal. So a fault of ours reached the person as it was thrown: what a database
  says names a role, a table, a host or a port, and Drizzle's error for a failed query is the
  query and its parameters; and our own database that could not be reached, or dropped the
  connection, read as the person's own server not answering. Each run now tells a fault of ours
  from a refusal by what threw it: our database (its own error, or, for a connection it could not
  give or a scope statement it did not take, a tag the tenant scope sets where it takes the
  connection), a query of ours, an error in our code. The fault is kept as the sentence every
  fault on our side is said in, *"Something went wrong running the scan — this is a fault on our
  side, …"*, with a reference that the log line, the operator's log page and the run's own error
  all carry; a refusal (a target's words, a closed organisation, a network that did not reach, a
  value somebody typed that Node would not take) is kept as before, for the rule to say. The
  sentence is one function now, `faultOnOurSide` in `@openmig/shared`, which the API's faults use
  too. Managed only. `apps/worker/src/jobs/a-run-that-failed-on-our-side.unit.test.ts` holds both
  runs and each part of the rule to it, with a real failed query over PGlite among its cases, and
  `packages/ledger/src/a-scope-that-failed-on-our-side.unit.test.ts` the scope's tag; both failed
  on the old code.

- **A data type the check could not measure because our own database failed says a sentence of
  ours, not the target's** (workplan 0182 T9, the owner's D5 (a); found in T6's review). The
  check measures each data type on its own, and one whose measurement threw was reported
  NOT_VERIFIABLE with the error quoted, as a target that could not be read: *"…the target could
  not be read for this domain: <error>"*, advised *"the new system did not answer for it … Put
  that right"*. Most of what that measurement reads is our own ledger (what was recorded, what
  was left behind, the samples, the hashes each listing is matched against, the sizes, the address
  table, the window the old account's own count covers, and the organisation's own row), so a
  statement of ours past its timeout put `Failed query: select …`, the query and its parameters,
  on the report, and the Check page told the person the new system did not answer and to look at
  its account; while the old account's own count was read, it was said as that count being
  unreadable. Our own database failing, told by what threw it as the worker's catch-alls tell it
  (the rule is one function now, `isOurDatabaseFailing` in `@openmig/shared`, which both ask), is
  reported for its own data type, still NOT_VERIFIABLE and still holding the cutover, in the
  sentence every fault on our side is said in, *"Something went wrong checking the mail — this is
  a fault on our side, …"*, with a reference: the error goes to the log under it, and the
  operator's log page records `verification.<type>.failed` under it. The finding's id is
  `FAULT_ON_OUR_SIDE_<type>`, where it was `TARGET_UNREAD_<type>`, or `NOT_VERIFIABLE_<type>` for
  the old account's count; a program matching ids sees the new one. Its advice says the fault was
  on our side, gives the reference, and says to verify again: the operator's `verify` prints the
  advice, and a failed cutover keeps it as its reason. The Check page says it as it says every
  fault of ours, in the reader's language (`answer.fault`), the reference kept; the server's
  sentence stays under *Technical details*. A target that refuses, and an old account whose own
  count could not be read, are said as before, word for word. Both editions.
  `packages/core/src/a-data-type-that-failed-on-our-side.unit.test.ts` holds each read and each
  way our database fails, and
  `apps/worker/src/jobs/a-scan-whose-own-database-timed-out.integration.test.ts` a real statement
  timeout on a real ledger; both failed on the old code.

- **A fault of ours is filed under a category of its own, whose remedy is ours** (workplan 0182
  T10; the owner's words of 2026-12-02). A failure's category was read off its words, and our own
  database's words are a login's: our database refusing our own role (`28P01`, *password
  authentication failed*) was filed `auth_expired`. The progress page then told the person to
  reconnect an account that was fine, with the way to the Accounts page, the person following a
  migration read that the connection to their account needed renewing, and the migration was
  asked less and less often, as for a cause only the person can clear. A twelfth category,
  `fault_on_our_side`, is stated by what threw the failure, never read off its words:
  - **our own database failing**, as `isOurDatabaseFailing` tells it, on a data type's status row
    and its `sync.<type>.failed` event in both editions, on an item's row, and on the check's own
    `verification.<type>.failed` (T9);
  - **what a run keeps as a sentence of ours** (#2292's `isAFaultOfOurs`), on the operator's log
    page (`task.<id>.failed`) and in the run's own error.

  A refusal is filed as before, and a target's expired grant is still `auth_expired`. The progress
  page's remedy is the owner's: *"Something went wrong on our side, not at any of your accounts,
  so there is nothing for you to change. It carries on once we have put it right; if it stays,
  send it to us with the reference."*, with *Send it to us* beside it. A person who only follows
  the migration reads *"Something went wrong on our side, not at any of your accounts. It carries
  on once it is put right."*, in Dutch with *u* or with *je*. It keeps the migration's cadence, as
  a rate limit does, the owner's choice, and a reconnect does not press *Sync now* for it. The
  operator's log page lists it among its categories, `last_error_category` and a failure's
  `category` may hold it (`openapi.yaml`), and the operator runbook's export says it; a build
  before this one says no sentence for it, as for any value it does not know.

  Under that remedy our database's own words stood: *password authentication failed for user …*,
  or a failed query with its parameters. A failure filed `fault_on_our_side` now keeps the
  sentence every fault on our side is said in, with the reference its error is logged under (the
  owner's *"3 and 4: yes"*, the same day), as T6 and T9 keep theirs: *"Something went wrong
  copying the contacts — this is a fault on our side, not something your input caused. Reference
  1a2b3c4d: mention it when you contact us."* It is kept on a data type's status row, under the
  `sync.<type>.failed` event's reference, in the run's log in both editions, and on an item's row
  under a reference of its own (*"…copying this item…"*). A target's or a source's refusal keeps
  its words.
  - The progress strip shows the reference on its own line, as before.
  - The Failures page's *Send it to us* carries the reference, read from the sentence.
  - For an account a person granted, the sentence is not withheld, since it names nobody's files.
  - The API's failure rule says it as written.

  Both editions. `packages/core/src/a-fault-of-ours-filed-as-ours.unit.test.ts` (an item, and
  what a failure keeps), `packages/orchestration/src/a-pass-our-own-database-failed.unit.test.ts`
  (a pass, and what its row keeps) and
  `apps/worker/src/jobs/a-fault-of-ours-on-the-operators-log.unit.test.ts` hold each filer;
  `failure-side-recorded.unit.test.ts` holds what both catches keep, and
  `apps/web/src/i18n/a-fault-of-ours-in-the-owners-words.unit.test.ts` the words. All failed on
  the old code.

- **Three tests that failed once each on timing hold under load** (the owner, 2026-12-02,
  *"3 and 4: yes"*). Each cause was found and reproduced before the test was changed
  (`docs/testing.md`, *Tests that failed on timing*); no product code changes.
  - **The jobs role's test no longer fails a green run on its own teardown.**
    `scripts/a-jobs-role-that-owns-only-its-queue.integration.test.ts` dropped the database it
    restores a copy into `WITH (FORCE)` straight after stopping its last job runner. A pool's
    `end()` resolves before the server has let its connections go, so FORCE could end the
    runner's own connection on its way out, and *terminating connection due to administrator
    command* reached a pool with no `'error'` listener: every test passed and the run failed
    (integration-tests on arm64, once). Under CPU load the old drop failed 6 runs of 40, and 2 of 2
    with that connection's server process held still until the drop. It drops without FORCE
    now, so Postgres waits for each connection to end by itself, and one left open fails the
    test instead of being cut: none of 40 under the same load, and 2 of 2 held runs passed.
  - **The job runner's test reads a pass's start and end where the pass runs.** Points 1, 4 and 5
    of `packages/scheduler/src/pg-boss/job-runner.integration.test.ts` compared one run's
    `started_on` with the previous run's `completed_on`, which pg-boss writes with `now()`, the
    start of the writing statement's transaction. A fetch is stamped when it arrives, before it
    waits for its locks and its snapshot, so one that arrived before the other run's completion
    claimed its run after that completion had committed, as the singleton index requires, and
    read as started 188 ms before the other ended (integration-tests on arm64, once). With every
    fetch held at its parse while one pass completed, point 1 failed the same way (896 ms), while
    the database's own order of the changes showed no overlap. Each pass now records its own
    start and end, on one clock; held, the file passes, and a pass that starts before another of
    its key has ended still fails it. The same run's E2 failure (`expected 1 to be +0`) followed
    from point 1's, whose assertion skipped the stop of its two workers: they went on firing the
    schema's schedules, and E2 counted what they sent as the producer's; the held run failed E2
    too. Every case now stops what it started, passed or failed, in an `afterEach`.
  - **The test that a run at the end of a text is read in linear time no longer holds a
    wall-clock budget.** `packages/shared/src/runs-at-the-ends.unit.test.ts` held one call on a
    50,000 character run under 50 ms, and a shared runner took 90 ms once (unit-tests, once),
    for work well under a millisecond. With the test's process stopped 80 ms out of every 90 the
    old case failed 2 runs of 30 (82 ms). It now compares the time on runs of 500 and 8,000
    characters, each the least of five tries, and holds the growth under 64, between linear (16)
    and quadratic (256); a second case shows the same measure reads a scan that backtracks as the
    pattern does as quadratic. None of 30 under the same stops failed (the growth read at most
    12 under load), and with the functions put back to a backtracking scan the case fails.

### Security

- **BusyBox's CVE-2026-140044 leaves the images built here: the databases, the pooler, the web
  image and GoAccess take Alpine's BusyBox 1.37.0-r32** (workplan 0119; the image scan of
  2026-12-02, Security Scan run 46872284145, read it at one high in each of busybox,
  busybox-binsh and ssl_client 1.37.0-r31 in each of those images; GoAccess carries no
  ssl_client). The fix is 1.37.0-r32, which the images take from Alpine's signed repository,
  under the three-day floor's exception for a security fix (`docs/security-fix-fast-path.md`,
  switch 2): no waiver was needed.
  - Both Postgres builds take the three at exactly 1.37.0-r32, in a RUN of their own that refuses
    a base carrying any but 1.37.0-r31, under a new name,
    `localhost/postgres:18.7-alpine-b1608f492988`, which each machine builds at its next `up`,
    restarting its databases once.
  - The pooler's build takes them with its seven packages, ten now, at exactly 1.37.0-r32, as
    `localhost/pgbouncer:v1.26.1-p0-1d6a6a98df74`, which a machine builds at its next `up`,
    restarting the pooler once.
  - The web image's build takes the three at 1.37.0-r32 or later, over the 1.37.0-r31 of its
    base, and refuses a base that carries the fix. It names a floor, as for OpenSSL: live builds
    the image at every deploy, and Alpine's mirror keeps only a package's newest build.
  - GoAccess's build takes busybox and busybox-binsh at 1.37.0-r32 or later, first in its run
    stage, while apk is still there, and refuses a base that carries the fix. Its name,
    `localhost/goaccess:1.12`, stays; the first visit count after a deploy builds it.
  - The site's nginx (`deploy/compose/www.yml`), upstream's image as pulled, which upstream had
    not rebuilt on 2026-12-02, takes the same fix in a build of its own: the entry below.

- **The website's nginx takes Alpine's fixed BusyBox and OpenSSL: `www.yml` builds it from the
  same pinned image, and the seven findings the image scan read in it go** (workplan 0119; the
  owner's decision of 2026-12-02, *"Scan 1: a"*). The site ran `nginx:1.31.10-alpine-slim` as it
  ships, at the digest the web image's runtime stage pins. The image scan of 2026-12-02 (Security
  Scan run 46872284145) read it at seven high, each with a fix: CVE-2026-140044 in busybox,
  busybox-binsh and ssl_client 1.37.0-r31, and CVE-2026-107494 and CVE-2026-124709, two
  denial-of-service flaws in OpenSSL's QUIC, in libcrypto3 and libssl3 3.5.9-r1. None was within
  reach there: the site serves plain HTTP on port 80 behind the front, with no QUIC, and nothing
  starts BusyBox's web server. Upstream had not rebuilt the tag.
  - `deploy/compose/nginx/Dockerfile` is that image and one RUN, which takes busybox, busybox-binsh
    and ssl_client 1.37.0-r32 and libcrypto3 and libssl3 3.5.10-r0, exactly, from Alpine's signed
    repository, under the three-day floor's exception for a security fix
    (`docs/security-fix-fast-path.md`, switch 2): no waiver was needed. It refuses a base that
    carries any of them already, and an install that moved anything else. nginx itself, its user
    (root, then nginx), its entrypoint and command, `www-nginx.conf`, the four capabilities, the
    ports and the healthcheck are as they were.
  - `www` runs it as `localhost/nginx:1.31.10-alpine-slim-15f319ce6ae4`, which a machine builds at
    the site's next `up`, restarting the site once: the OTA site at the next
    `docker compose -f deploy/compose/www.yml up -d` from an updated checkout, live's copy at its
    next deploy's site step. The build reaches Alpine's mirror as well as Docker Hub.
  - A pull request that changes it builds it on amd64 and arm64 and starts it as `www.yml` runs it
    (`images.yml`, `build (nginx, …)`); Dependabot moves its base in an entry of its own; the pin
    watch holds it to the web image's nginx; and the image scan builds it under the name `nginx`,
    so the findings close at its next scan of `main`.
    `scripts/an-nginx-upstream-has-not-rebuilt.unit.test.ts` holds it.

- **The image scan runs every day, a release is refused over a fixable high in an image it ships,
  and a pull request that changes an image has it scanned** (workplan 0119; the owner, 2026-12-02:
  *"Scan 1: a, Scan 2: a"*, Scan 2 being these three). On 2026-12-02 code scanning held 19 open
  alerts from the image scan, each with a fixed version, and nothing would have kept a release from
  shipping them: the scan was report only, ran on Mondays, never read a pull request's image, and
  put no limit on waiting for upstream.
  - **Every day.** Security Scan's schedule runs at 06:00 UTC every day instead of on Mondays: the
    repository scan, the image scans and the end-of-life issues, as before. Every run on `main`
    stays report only, so a CVE published overnight never turns `main` red.
  - **A release is refused.** Release's preflight gains `image-scan-clear` (docs/release.md §1). The
    newest image scan on `main` at exactly C, begun after C's Images run published `:edge`, may
    leave no critical or high finding with a fixed version in an image of a production tier or the
    shipped tier, unless `scripts/image-scan-accepted.json` accepts it. Not a test-only image's, and
    not the newest release's own images, which this release replaces. A finding with no fixed
    version blocks nothing. The list holds one entry per finding, with the owner's reason, the day
    decided and a last day at most 30 days later; the day after, the entry is a refusal of its own.
    It holds six entries, each to 2027-01-01: Zitadel's `golang.org/x/net` finding, the owner's
    standing decision to wait for Zitadel's release, and Gatus v5.38.0's five, inside its own
    binary, where no Gatus release carries the fixes yet (the owner's "5. a" of 2026-12-02). The
    scan's summary now opens with what a release from its commit would refuse, image by image, and
    its run keeps that as the artifact `image-gate` for the preflight.
  - **A pull request's image.** A pull request that changes an image's pin line, a build context of
    an image built here, or an app's Dockerfile has that image scanned by Security Scan, which fails
    on a finding a release would refuse and names it. Nothing of it goes to code scanning. Its one
    check, `image-gate`, becomes a required check once this change has merged: the owner adds it to
    the ruleset that holds `main`'s required checks ("6. Yes", the same day).
  - `scripts/a-fixable-high-nobody-handled.unit.test.ts` holds the list, the rule, the report and the
    pull request's jobs; `a-release-preflight-that-said-yes-too-soon` holds the preflight's check.
    Nothing deployed changes.

## [0.2.0-alpha.27] - 2026-12-01

The edges alpha.26 left open after the outside, read-only check of 2026-12-01 close: closing an
organisation that is closed already is refused instead of writing a second erasure request, the
rollback from the copy before an update withdraws again a request withdrawn after the copy, and
the appliance's `forget-me` still withdraws the Google tokens in its environment after a wipe. A
scan, a removal or a pass whose job could not be queued says so in a sentence of ours with a
reference, no longer in the job queue's own words, the one finding of the same check's "data" list
that was true, for which this release was parked. A Microsoft 365 tenant id is taken only in a
form Microsoft takes. The database, pooler and web images take OpenSSL 3.5.10-r0 for
CVE-2026-124709, and GoAccess is built without OpenSSL; the developer tools' minimatch moves to
11.0.10, and CI's migration lint to Atlas v1.4.2. The nightly upgrade gate now upgrades an
appliance on PGlite too, in place and with its data, from the release before. No migration and no
job schema moves, so live's deploy of this release is reversible.

### Changed

- **The upgrade gate runs on the PGlite night too** (workplan 0181 T4; the owner, 2026-12-01:
  *"Can you add these to 27?"*). The gate that upgrades the previous release's appliance in place,
  with data, to the build the night tested (0179 T5) ran on the Postgres night and a Postgres
  dispatch only. It now runs on both nights and on every dispatch of E2E (self-hosted). On PGlite
  the database is a directory the appliance holds open, so the gate stops the appliance and reads
  the directory in a one-off container, with the image's own Node and PGlite: the released image's
  before the upgrade, this build's after it, the same two queries as on Postgres. An appliance on
  PGlite is upgraded that way at every release, and PGlite's move to PostgreSQL 19, alpha.28's
  (0181), needs exactly this proof with real data. Nothing deployed changes.
  `test/e2e/upgrade-gate-lib.unit.test.ts` holds it, the read run against a real PGlite directory.

- **A Microsoft 365 tenant id is taken only in a form Microsoft takes** (the owner, 2026-12-01:
  *"1 yes"*): a GUID, a domain name such as `contoso.onmicrosoft.com` (whose last label is not all
  digits), or `common`, `organizations` or `consumers`, in any case. A value pasted with a space
  around it is read as the tenant and stored without one, as the consent and a sync pass already
  read it. Anything else is refused where it is entered, before it is stored, with one sentence
  that names the three forms: a migration's source and a connection's values
  (`POST /api/migrations`, its `PUT`, the Test of one side, `POST /api/connections` and a
  rotation, which also asks again for a stored tenant it would keep), the start of a Microsoft
  consent (the tenant sent with a caller's own registration, and the deployment's
  `MICROSOFT_OAUTH_TENANT`), and an appliance's mapping file or the worker's `--config`
  (`source.tenantId`). A tenant stored before in another form could not sign in at Microsoft
  either; it now stops where it is used, with the same sentence, before anything is asked of
  Microsoft: a sync pass, a connection's Test, a directory read and the worker's `check-access` say
  it, and typing the directory's GUID or domain name into the connection again ends it. `apps/api/src/routes/migrations/a-microsoft-tenant-at-every-door.unit.test.ts`
  and `scripts/a-microsoft-tenant-in-one-path-segment.unit.test.ts` hold it.

- **CI's migration lint moves to Atlas v1.4.2** (workplan 0119), from alpha.26's v1.4.1. Docker
  Hub published it on 2026-11-30 at 10:18 UTC, and it is taken inside its three-day floor, on the
  owner's words of 2026-12-01 for alpha.27 and alpha.28: *"I waive nights and waiting for both
  alphas"*. Each architecture is checked by the SHA-256 of `/atlas` in the release's community
  image on Docker Hub. Unlike v1.4.1, which was v1.4.0 relabelled, it is a newer upstream commit,
  built with the same Go, flags and dependencies, and it lints all 143 migrations with v1.4.1's
  findings, line for line. Nothing deployed changes.

### Fixed

- **A scan, a removal, a confirmation pass or a first pass whose job could not be queued says so
  in a sentence of ours, never in the error's words** (0006 §Y: an outside, read-only check of
  2026-12-01, D2, the one finding of its "data" list that was true; the owner parked this release
  for it: *"B"*). When the job queue refused a verification's job, `POST …/verify/start` answered
  502 with the error's own message, and landed the run it had opened as failed with `Could not
  enqueue the scan: ` and that message, which the report route and the Check page read back. What
  a job queue's driver says names what it could not reach or read: a host, a port, a role, a table
  or a setting. Four more doors did the same: a deletion and a relocation followed through, in
  their 502 and on their receipt, a confirmation pass, in its 502, and Start, in
  `firstRun.reason`. Each now says one sentence, in its answer and on its row alike: the one a
  fault on our side is said in everywhere else, with a reference that finds the error in the
  server's log and the fault on the operator's log page. A queue that could not be reached keeps
  its own sentence, *"The job queue could not be reached, so nothing was enqueued. Try again
  shortly."*, which names no address. The statuses, the `error` labels and the rows' `failed`
  stay, so the pages read them as before. Managed only.
  `apps/api/src/a-door-whose-enqueue-failed.unit.test.ts` presses all eight doors that start work
  with an enqueue that throws such words, and failed on the old code.

- **A close of an organisation that is closed already is refused, instead of writing a second
  erasure request beside the first** (0006 §X: an outside, read-only check of 2026-12-01, RSK-01
  F11, the first of the two edges alpha.26 left open). `operator.sh close` on a closed organisation,
  or the owner's close sent again, wrote a second erasure record while the first still stood, and
  the purge completed both: the operator's lists of what an erasure kept named its invoices twice,
  and their paging, which takes one record per erasure, broke. Its window now stands until a reopen
  undoes it, as the support page's Close has always answered: the owner's route and the support
  page answer 409 `not_open`, and `operator.sh close` says so and changes nothing. For another
  window, reopen it while its window is open, then close it again; the record keeps both requests,
  the first withdrawn. Moving the first request instead would have changed a promise the customer
  was given, and marking it withdrawn would have said the organisation reopened when it did not.
  No migration. `packages/managed/src/offboarding.unit.test.ts` holds it, with the routes' and the
  command's own tests.

- **The rollback from the copy before an update withdraws again a request withdrawn after the
  copy, and keeps the numbers of the invoice copies an erasure deleted** (0006 §X, RSK-01 F11, the
  second edge). `copy-before-update.sh since` wrote down every erasure record without
  `withdrawn_at`, so a request an organisation withdrew by reopening came back as one that stands;
  and without `invoice_numbers` (managed 0054), so an erasure after the copy came back without the
  Moneybird numbers it kept, which the purge that erases the organisation again does not write a
  second time. Both are carried now. In a database restored from before managed 0070, which has no
  `withdrawn_at`, the withdrawal is marked as a reopen marked it then, with a window of -1, which
  0070's purge reads as withdrawn once that release is deployed again; the promised window and the
  time are lost there, as they were for every withdrawal before 0070. An organisation erased after
  the copy gets its closure back with the time of the request that stood, no longer of an earlier
  one a reopen withdrew; and a database older than managed 0054, which no copy kept on live is, is
  refused in a sentence rather than at a column. `scripts/one-copy-before-each-update.unit.test.ts`
  holds both shapes, and that the file carries every column of the record.

- **On the appliance, `forget-me` run after the data is wiped still withdraws the Google refresh
  tokens in its environment** (0006 §X: an outside, read-only check of 2026-12-01, RSK-01 F1, the
  part alpha.26 left as it was). `docker compose down -v` deletes the database and leaves
  `deploy/selfhost/.env` and the mapping files, so those tokens still work at Google and are still
  where `forget-me` reads them; run then, it refused and withdrew nothing. Now, when it cannot read
  the database (no organisation in it, none of the appliance's tables, no answer at
  `DATABASE_URL`, no `DATABASE_URL` at all, or no database in the PGlite directory), it withdraws
  each token that is set, as before a wipe; says what it could not read, and why; lists what only
  the operator can remove from the mapping files, or every provider's page when those are gone too;
  and ends *WITHOUT THE DATA*, exit 2, never *Done*, or *NOT DONE*, exit 1, when a line failed. A
  database that answers with an error, a wrong password included, and a PGlite database that will
  not open still stop it before anything is withdrawn. It no longer opens PGlite on a directory
  with no database in it, which made an empty one there, and it now runs on Windows at all: it
  knew itself as the script it was run as by a `/` in the path, so there it printed nothing and
  exited 0. `docs/selfhost-ending-the-service.md` says so, and how to run it on the Windows
  appliance, whose `uninstall-task.cmd -IncludeData` deletes `secrets.cmd` with the rest of its
  data. `apps/selfhost/src/forget-me.unit.test.ts` holds it.

### Security

- **OpenSSL's CVE-2026-124709 leaves the images built here: the databases, the pooler and the web
  image take Alpine's libcrypto3 and libssl3 3.5.10-r0, and GoAccess no longer carries OpenSSL**
  (workplan 0119; the image scan of 2026-12-01, Security Scan run 46677513045, read it at one high
  in each library of each image; for GoAccess, the owner, 2026-12-01: *"Yes, goaccess without
  OpenSSL"*). The flaw is a memory leak in OpenSSL's QUIC stream handling, and nothing here speaks
  QUIC: PostgreSQL's and PgBouncer's TLS run over TCP, and both nginx configurations listen for
  plain HTTP on port 80. Alpine's fix is 3.5.9-r2, and its mirror served 3.5.10-r0, OpenSSL's next
  3.5 release, in its place the same evening, so that is what the databases, the pooler and the web
  image take from Alpine's signed repository, under the three-day floor's exception for a security
  fix (`docs/security-fix-fast-path.md`, switch 2): no waiver was needed.
  - Both Postgres builds take the two libraries at exactly 3.5.10-r0, in a RUN of their own that
    refuses a base carrying any but 3.5.9-r0, under a new name,
    `localhost/postgres:18.7-alpine-71bb631e36a1`, which each machine builds at its next `up`,
    restarting its databases once.
  - The pooler's build takes them with its five packages, seven now, at exactly 3.5.10-r0, as
    `localhost/pgbouncer:v1.26.1-p0-05dc80ac838e`, which a machine builds at its next `up`,
    restarting the pooler once.
  - The web image's build takes them at 3.5.9-r2 or later (3.5.10-r0 since that evening), over the
    3.5.9-r1 of its base, and refuses a base that carries the fix. It names a floor, not an exact version: live builds the
    image at every deploy, and Alpine's mirror keeps only a package's newest build. Its build needs
    Alpine's mirror (`dl-cdn.alpinelinux.org`) as well as Docker Hub until nginx's image carries
    the fix.
  - GoAccess links OpenSSL only for a TLS server of its own, which the site's visit count never
    starts. It is built without it now, and its image removes apk and, with it, Alpine's
    libcrypto3 and libssl3; its build fails if the package database still lists either, if a file
    of theirs is left, or if the binary loads one. The first visit count after a deploy builds it.
  - The site's nginx (`deploy/compose/www.yml`) still runs 3.5.9-r1: it is upstream's image as
    pulled, and upstream had not rebuilt the tag on 2026-12-01, so its pin waits for that rebuild.

- **The developer tools' minimatch moves to 11.0.10** (workplan 0119), from 11.0.3 and 11.0.9,
  for two advisories of 2026-12-01 (Dependabot's alerts #22, high, and #23, moderate) that reach
  it only through eslint, typescript-eslint and the archiver the tests use; nothing that ships
  holds minimatch. npm published 11.0.10 on 2026-11-30 at 19:39 UTC, and it is taken inside its
  three-day floor on the owner's words of 2026-12-01: *"I waive nights and waiting for both
  alphas"*, and, of these advisories, *"Take it"*. `pnpm-workspace.yaml`'s override, which already
  held every minimatch on the 11 line, now names 11.0.10.

## [0.2.0-alpha.26] - 2026-12-01

The managed edition's job runner moves to pg-boss 12.40.0, and with it pg-boss's job schema from
version 47 to 48, so live's deploy of this release is one-way: the way back is the copy taken
before it. The test mail server moves to Stalwart v1.2.2, and the self-hosted E2E's test Nextcloud
publishes its port on loopback alone. Live runs neither test server. The lint tooling's cross-spawn
moves to 7.1.2 for a critical advisory that reached the audit after the fold. It was parked on
2026-12-01 for the fixes an outside, read-only check of that day called for (0006 §X), among them
the morning discovery that asked an owner again, every day, about a shared address they had
answered; a retry without end on `Retry-After: 0`; the JMAP mail target's choice of account; and the
appliance's `forget-me`, which now withdraws the Google tokens it holds. The API no longer starts
without a way to verify tokens outside development and test, `POST /api/billing/estimate` is
retired, and managed migration 0070 comes with them: a second reason the deploy is one-way.

### Changed

- **The test mail server runs Stalwart v1.2.2's Alpine build** (ADR-0022; the owner, 2026-11-30:
  *"All 3 in the order you prefer. I waive waiting/days."* and *"Stalwart 1.2.2: a"*).
  Development, the integration tests, both E2E workflows and the OTA demo start
  `stalwartlabs/stalwart:v1.2.2-alpine`, every copy by that tag and the digest of its index
  (`d3ce3f1b…`). It is two patch releases of v1.2 on the same Alpine 3.24.4 base and build steps,
  with the same packages but `zstd-libs` 1.6.0-r1, the same user (uid and gid 2000), entrypoint,
  command, volumes, ports and healthcheck, and v1.2.0's database schema (version 7), so the OTA
  demo's volume opens as it was: no reset. Its IMAP now offers `COMPRESS=DEFLATE`, which the IMAP
  client here takes, and its stricter IMAP and JMAP checks refuse nothing this product sends
  (`docs/stalwart-integration-fix.md`, "Moving the pin"). Docker Hub published it on 2026-11-30 at
  08:09 UTC; CONTRIBUTING.md's three days are waived for this test image alone, on the owner's
  words above. stalwart-cli stays at v1.0.14. Live never runs it.

- **The managed edition's job runner is on pg-boss 12.40.0, from 12.39.0, and its job schema moves
  from version 47 to 48, one way** (workplan 0119; the owner, 2026-11-30: *"All 3 in the order you
  prefer."*). pg-boss's migration adds one nullable column, `pgboss.queue.paused_on`, in one
  transaction under its own lock; the worker runs it when it first starts on 12.40.0, and the
  runner's `PG_BOSS_SCHEMA_VERSION` is 48, so a worker or API of an earlier release refuses the
  migrated schema rather than run on it. The deploy to this release is therefore one-way, which
  `deploy-live.sh` says; the way back is the copy taken before it. pg-boss's cron pass now sends a
  schedule's job itself, with a completed row on pg-boss's own `__pgboss__send-it` queue beside
  it, and has no send-it worker any more, so the runner stops setting `cronWorkerIntervalSeconds`,
  which 12.40.0 ignores with a deprecation warning. No job, queue or schedule of ours changes.

### Removed

- **`POST /api/billing/estimate` is retired** (0006 §X: an outside, read-only check of
  2026-12-01, RSK-01 F12; the owner decided on 2026-12-01). It priced projected usage by the price
  list ADR-0014 retired, a base fee with per-GB storage and egress and per-hour compute, at each
  organisation's agreed rates, and the API's description said its number matched the invoice the
  customer would get, which no invoice has done since the plans. No screen and no invoice used it.
  The route goes, with its entry and its breakdown's schema in the API's description,
  `resolveTenantPricing`, the cost calculator only the route called, and their tests. The
  `tenant_pricing` table and its rows stay as they are, and the purge still empties an erased
  organisation's. `apps/api/src/routes/billing/an-estimate-no-invoice-matched.unit.test.ts` holds
  it.

### Fixed

- **E2E (self-hosted)'s test Nextcloud publishes its port on loopback alone** (workplan 0132).
  `deploy/compose/dev.yml`'s `nextcloud` published it on every interface, and on 2026-11-30 a run
  at the time of the reference machine's daily duties failed their exposure check. Every
  host-side caller asks it on 127.0.0.1, and a container reaches it by name on
  `ownpace_dev-network`; `scripts/a-port-published-on-purpose.unit.test.ts` holds both.

- **A server answering 429 or 503 with `Retry-After: 0` no longer holds a request for good**
  (0006 §X: an outside, read-only check of 2026-12-01, RSK-01 F5). The JMAP mail target, a JMAP
  server's first read and its quota read, and the Dropbox source waited as long as the header
  asked, and an ask of no wait at all (`0`, a negative number, a date already past) was a wait of
  0ms: it spent none of the two-minute budget, so the request went again at once, without end, with
  a log line each time, and the pass stood still. Such an ask now gets the rising backoff a 429
  without the header gets, no wait is shorter than a quarter of a second, and when the budget is
  spent the 429 is reported as before. `Retry-After` is never read as below zero, and the shared
  throttle limiter backs off on such an ask too. The Microsoft 365 files source's own retry, which
  asked again after each wait with no end, has the same floor and budget and then leaves the 429 to
  the limiter, whose retries end; the Microsoft 365 contacts source without a limiter, which waited
  a minute at a time (or not at all) and asked again without end, now waits once and reports the
  429, as the calendar and To Do sources do. `jmap-rate-limit.unit.test.ts`,
  `graph-drive-source.unit.test.ts` and `graph-contacts-source.unit.test.ts` in
  `packages/connectors/src`, and `packages/shared/src/throttling.unit.test.ts`, hold it.

- **Every message whose Message-ID is `<>` or `< >` is copied** (0006 §X: an outside, read-only
  check of 2026-12-01, RSK-01 F23). Such an id is nothing once its brackets and spaces are off, so
  every message in a mapping that carried one shared one natural key: the first was copied, every
  other was recorded as already there and never copied, and verification, reading the same key on
  both sides, passed. An id that is empty inside its brackets now counts as none, from an IMAP
  listing and from Microsoft 365's alike: the message is counted among those given an id, and keyed
  by the id derived from its own bytes, which replaces the empty one in the copy. A mapping that
  already copied one such message copies that one once more, under its new key, beside the earlier
  copy; the ones that were skipped are copied. `generated-message-id.unit.test.ts` in
  `packages/shared/src`, `packages/core/src/reconcile.unit.test.ts`, and
  `imapflow-source.unit.test.ts` and `imapflow-dav-target.unit.test.ts` in
  `packages/connectors/src` hold it.

- **Revoking a Google grant gives up after thirty seconds** (0006 §X: an outside, read-only check
  of 2026-12-01, RSK-01 T1). The revocation sent when a connection is removed or an account is
  erased had no time limit of its own, so an endpoint that took the request and never answered held
  it for as long as Node's HTTP client waits, five minutes for the answer to start and five for its
  body, and a purge that much again for every connection. Past thirty seconds the request is now
  stopped, and the outcome is `failed`, saying Google did not answer in time and so whether the
  revocation took effect is not known; it is never thrown.
  `packages/connectors/src/token-revoker.unit.test.ts` holds it.

- **An event, card or file deleted on a target with weak ETags is not written there again when
  its source changes** (0006 §X: an outside, read-only check of 2026-12-01, RSK-01 F19; workplans
  0149 and 0168). Both editions. A weak ETag cannot go as `If-Match`, so a CalDAV, CardDAV or
  WebDAV rewrite of such a copy reads it first and compares (0149 D4). A read that found nothing,
  or that failed, counted as "no version to compare", and the write, sent with no precondition,
  made the copy the person had deleted again, where a strong version reports it gone from the
  target (0168). Now 404 or 410 reports it gone and writes nothing; any other answer that is not
  2xx fails the item, and its retry asks again; and a copy still ours is written with
  `If-Match: *`, so one deleted after the read is refused and reported gone too. An edit after the
  read is still overwritten, as D4 accepted. It reaches only a target whose ETags are weak.
  `packages/engines/src/target-edit-protection.unit.test.ts` holds it.

- **A card or event is found by its UID on a target that writes a line end as `&#xD;`** (0006 §X:
  an outside, read-only check of 2026-12-01, RSK-01 F25). Both editions. The reader of a DAV
  target's answers decoded a character reference only in decimal, `&#13;`, so on a server that
  writes the hex form, `&#xD;` stayed in every UID it sent: verification found none of the cards
  and events there, and no lookup by UID matched. It also decoded `&#38;amp;` twice, to `&` where
  the text is `&amp;`, and threw on a reference past U+10FFFF. Now one pass reads each reference
  once, in either form, and leaves one that names no character as it was written.
  `packages/engines/src/dav-multistatus.unit.test.ts` holds it.

- **On the Windows appliance, `uninstall-task.ps1 -IncludeData` asks before it deletes the
  migration ledger, and deletes only the appliance's own data folder** (0006 §X: an outside,
  read-only check of 2026-12-01, RSK-01 F15). The script and the runbook said it asks; it did not,
  because PowerShell asks only for a `ConfirmImpact` of High and the script declared none. So
  `-IncludeData` ran `Remove-Item -Recurse -Force` on whatever `-DataRoot` named straight after its
  warnings, from an elevated prompt, through `-Path`, which expands wildcards. Now it asks, names
  every path it removes literally, and refuses an empty `-DataRoot`, or a folder without the
  `pglite` and `config` folders `install-task.ps1` makes, before it touches the task, so a refusal
  changes nothing. `scripts/package-appliance.unit.test.ts` holds the three on the script's text.

- **The address table's *Apply the new addresses here too* works on an appliance opened over plain
  http on a home-network address** (0006 §X: an outside, read-only check of 2026-12-01, RSK-01
  F17). A browser offers `crypto.subtle` only to a page served over https or from localhost, and
  the page took the press digest with it, so there every press said *Not saved: Cannot read
  properties of undefined (reading 'digest')*. Where `crypto.subtle` is missing, the page now takes
  the same SHA-256 with `apps/web/src/services/sha256.ts`, a small implementation with no
  dependency; elsewhere nothing changes.
  `apps/web/src/services/a-press-either-edition-sends.unit.test.ts` holds it with `crypto.subtle`
  taken away, against the published test vectors, and byte for byte against `crypto.subtle`.

- **A confirmed-list export whose client goes away mid-download ends, and is logged, in both
  editions** (0006 §X: an outside, read-only check of 2026-12-01, RSK-01 F3). Each edition's export
  waited for the socket to drain and for nothing else, and a client that has gone never drains, so
  the request never finished and the log never said the download died. One helper for both now,
  `@openmig/orchestration/write-with-backpressure`, also stops waiting when the response closes or
  errors, and writes nothing to one already closed. `an-export-the-client-left.unit.test.ts` holds
  it, on a real server whose client disconnects mid-export.

- **The fixture UUID guard reads every integration test, and UUIDs in either case** (0006 §X: an
  outside, read-only check of 2026-12-01, RSK-01 F16). `scripts/check-fixture-uuid-collisions.sh`
  matched lower-case UUIDs only and read `packages/` and `apps/` only, so the same uuid written in
  two cases, or in a `scripts/` integration test, passed as no collision in the shared test
  database. It now reads the whole repository but `node_modules`, case-insensitively, and stops on
  a file it cannot read. No collision exists today.
  `scripts/a-fixture-uuid-the-collision-guard-could-not-see.unit.test.ts` holds it.

- **On the appliance, an upgraded mapping claims its old ledger row only in its own organisation**
  (0006 §X: an outside, read-only check of 2026-12-01, RSK-01 F22). The claim found and named the
  row by id alone, and two organisations whose ids share their first sixteen characters share that
  id. Row security already kept each to its own; the statements now say the organisation
  themselves. `apps/selfhost/src/config-dir.unit.test.ts` holds it.

- **An owner's answer about a shared address stays answered** (workplans 0027 and 0028 T3; 0006
  §X: an outside, read-only check of 2026-12-01, RSK-01 F20). In both editions, the discovery of
  shared addresses that runs every morning records an address the old system could not classify,
  as a shared mailbox or a distribution list, without a pattern, and it wrote that over the
  pattern the owner had chosen. The same pass then asked again: a fresh question waiting on the
  owner, and a fresh mail about it, every morning. Discovery now leaves the stored pattern, the
  group's id and its name as they are when it has nothing to say about them, and asks only about
  an address that still has no pattern. `packages/ledger/src/group-def-store.unit.test.ts` and
  `packages/core/src/run-group-discovery.unit.test.ts` hold it.

- **A confirmation writes its last findings before its run is closed** (0006 §X: an outside,
  read-only check of 2026-12-01, RSK-01 F13). In both editions a confirmation pass writes what it
  finds 500 items at a time, and it closed its run as succeeded before the last of them were
  written. A confirmed list read the moment the run finished could miss up to 499 answers, and a
  last write that failed was only logged, under a run that said it had succeeded. The pass now
  writes them before it closes the run, and a write that fails closes the run as failed, with the
  reason. `packages/core/src/a-run-closed-before-its-last-findings.unit.test.ts` and
  `packages/orchestration/src/a-confirmation-closed-before-its-last-findings.unit.test.ts` hold it.

- **A data type ended before its first copy no longer holds back the mail that everything has
  arrived** (0006 §X: an outside, read-only check of 2026-12-01, RSK-01 F14). The mail waits until
  every data type of a person's migrations has finished one complete pass. A data type ended
  before that never finishes one, because ending it stops its passes, so the mail never went. It
  is now left out, as a stopped data type is; one ended after its first copy still counts.
  `packages/shared/src/a-first-copy-of-everything-a-person-has.unit.test.ts` holds it.

- **The appliance refuses a throttle that would never let a request through** (0006 §X: an
  outside, read-only check of 2026-12-01, RSK-01 F9). A mapping file's
  `domains.<type>.throttleConfig` took any whole number for `maxConcurrent` and
  `requestsPerSecond`. Below 1, the appliance's limiter waited for ever before the first request,
  and 0 was quietly replaced by the default. A value below 1 is now refused when the file is
  read, with the field's name. The shared rate budget also refuses a burst below one token, which
  could never grant one. `packages/shared/src/config.unit.test.ts` and
  `packages/ledger/src/pg-rate-budget.unit.test.ts` hold it.

- **Pruning runs up to a billing date needs the organisation whose date it is** (0006 §X: an
  outside, read-only check of 2026-12-01, RSK-01 F10). `pruneRuns` took a dated safe point without
  an organisation and would then have pruned every organisation's runs up to one organisation's
  date. Nothing called it that way: the managed job names the organisation, and the appliance
  bills nobody. The type now requires the organisation with a date, and the function refuses a
  missing or empty one before it deletes anything. `packages/ledger/src/retention.unit.test.ts`
  holds it.

- **A cutover step's details no longer set its ledger row's own fields** (0006 §X: an outside,
  read-only check of 2026-12-01, RSK-01 F8). The cutover store copied all of a step's details onto
  the ledger row it saved, so a detail named like one of the row's fields would have set it: its
  state, its phase, or the migration it belongs to. Every caller passes fixed names today. The
  row now takes only when the grace period started, as text, and whether copying goes on through
  it, as yes or no; the cutover's event trail still keeps every detail.
  `packages/ledger/src/a-cutover-ledger-per-data-type.unit.test.ts` holds it.

- **Reopening a closed organisation keeps the window its close promised, and the erasure that
  follows completes one record, not two** (0006 §X: an outside, read-only check of 2026-12-01,
  RSK-01 F11; the owner decided on 2026-12-01 that it may take a managed migration). A reopen
  marked the withdrawn erasure request by overwriting its `window_days` with -1, and the purge
  never read that mark: after a close, a reopen, a second close and the purge, the withdrawn
  request was completed too, so the operator's lists of what an erasure kept named its invoices
  twice, and their paging, which takes one record per erasure, broke. Managed migration 0070 adds
  `erasure_record.withdrawn_at`; a reopen sets it and leaves the window as promised, and the purge
  completes only a request that stands. A request withdrawn before 0070 keeps its -1 and gets no
  invented time, and the purge passes it by as well. The tasks' system role may now read the two
  columns the purge picks by. `packages/managed/src/offboarding.unit.test.ts` holds it.

- **The audit export's download hands back the cursor it read, so one sent with a line break around
  it no longer answers 500** (0006 §X: an outside, read-only check of 2026-12-01, RSK-01 F21).
  Both downloads, the appliance's `GET /audit-export` and the operator's
  `GET /api/support/audit-export`, read a cursor without the space around it and with its id in
  either case, and when nothing followed it they handed it back in `Ownpace-Next-After` as it was
  sent. A line break around a cursor they had accepted made that header's write throw. They now
  hand back the cursor as read, without the space around it and its id in lower case.
  `packages/shared/src/a-download-that-resumes.unit.test.ts` and
  `apps/api/src/routes/support-audit-export.unit.test.ts` hold it.

- **The confirmed list's Dutch says a missing item was not found when read back, not that it is
  gone** (0006 §X: an outside, read-only check of 2026-12-01, RSK-01 F2; the owner decided on
  2026-12-01, and approved these words). An item the ledger placed whose key the destination's
  listing does not hold is *missing*, and a file moved or renamed at the destination is missing
  too, so *"het is weg"* said more than reading it back knows. The Dutch help is now *"Wij hebben
  het geplaatst, maar bij het teruglezen is het niet gevonden. Bewaar uw origineel."*; the English
  stays. `apps/web/src/pages/Confirmed.unit.test.tsx` holds it.

### Security

- **A JMAP mail target writes only into the login's own account** (0006 §X: an outside, read-only
  check of 2026-12-01, RSK-01 F7 and F24). The account was picked by whether the configured address
  contained the account's name followed by `@`, and the first account the server listed that passed
  won: an account named `shared` passed for `target-shared@…`. A login that could see such an
  account, listed before its own, had its whole mailbox imported into it, with every message
  recorded as copied, and the check after the pick repeated the same test, so it passed. An account
  now matches only exactly: its full address, in any case, or the address's whole local part, which
  is how Stalwart names an account. Of the accounts that match, the login's own mail account (the
  server's primary one for mail) is written into; when only another matches, or the primary does
  not, the target refuses before writing anything.
  `packages/connectors/src/jmap-error-handling.unit.test.ts` holds it.

- **A paging link from Microsoft 365 is followed only on the connection's own origin** (0006 §X: an
  outside, read-only check of 2026-12-01, RSK-01 F4 and F18). The nine Microsoft Graph listings
  (mail, calendar, contacts, To Do, files, the tenant's mailboxes, its groups and the two sharing
  reports) requested whatever next-page or delta address Graph's answer named, and on the next pass
  the one stored as a cursor, with the connection's token, without checking where it pointed.
  Nothing could reach that, as those addresses come only from Graph's own answers over TLS. They
  are now held to the origin of the connection's base URL, a national cloud's included: an address
  anywhere else stops that listing with a sentence naming where it pointed, and is never requested.
  `graph-link.unit.test.ts` and `graph-directory.unit.test.ts` in `packages/connectors/src` hold
  it.

- **The lint tooling's cross-spawn moves to 7.1.2, from 7.0.6** (GHSA-ghv9-86vm-4v8m, critical:
  command injection on Windows when a batch file is spawned; the owner, 2026-12-01: *"Take
  cross-spawn@7.1.2 inside its three-day cooldown: it fixes GHSA-ghv9-86vm-4v8m"*). Every path to it
  is eslint, so it runs in development and CI only; the API and worker images install production
  dependencies alone. The advisory reached the audit after alpha.26's fold: the fold's own Security
  Scan passed on 2026-11-30 at 23:31 UTC, and the next one failed on it at 05:42 UTC. The advisory
  gate blocks at high and critical, dev tooling included, so every pull request waited on this one.
  7.1.2 was published on 2026-11-29 at 03:57 UTC, inside pnpm's three-day cooldown, so
  `minimumReleaseAgeExclude` takes `cross-spawn@7.1.2` on those words; the entry expires by itself
  once the tree moves past it. The lockfile changes this one package, through eslint's own range
  (`^7.0.6`).

- **The test tooling's glob moves to 14.0.6, from 14.0.3** (GHSA-qxr8-q827-836c, CVE-2026-137196,
  moderate: an ignore pattern was brace-expanded without the limit a pattern gets, so a crafted one
  could spend seconds of CPU). Every path to it is the integration tests' testcontainers, so it runs
  in development and CI only. 14.0.6 was published on 2026-11-12, past pnpm's three-day cooldown, so
  it needs no exception: the override that already held `glob` asks for it, and the lockfile changes
  that one package. `pnpm audit` reads no advisory.

- **On the appliance, `forget-me` withdraws the Google refresh tokens the appliance holds, and says
  NOT DONE when anything could not be withdrawn** (0006 §X: an outside, read-only check of
  2026-12-01, RSK-01 F1). The appliance keeps its credentials in its environment, never in its
  database, and `forget-me` read only the database. So it withdrew nothing, while
  `docs/selfhost-ending-the-service.md` said Google refresh tokens were withdrawn at Google; it
  listed what only the operator can remove from the kinds the appliance writes whatever the source,
  so a Gmail migration was sent to a mail password and never to Google; and it ended *Done. You may
  now delete the data*, exit 0, even after a failure. Now each of `GOOGLE_MAIL_REFRESH_TOKEN`,
  `GOOGLE_REFRESH_TOKEN`, `GOOGLE_CALENDAR_REFRESH_TOKEN` and `GOOGLE_CONTACTS_REFRESH_TOKEN` set
  where it runs is withdrawn at Google, one line each, and a mapping that reads one it cannot see
  is a failure that says what to do. The list comes from the sources and targets in the mapping
  files, and any failure ends in *NOT DONE*, with a non-zero exit and no *You may now delete*. The
  page says how to run it with the appliance's environment, and no longer says that `down -v`
  removes `.env` or that anything calls Dropbox. `apps/selfhost/src/forget-me.unit.test.ts` holds
  it.

- **The API reads a token unverified only under `NODE_ENV` `development` or `test`, and does not
  start without a verifier under any other** (0006 §X: an outside, read-only check of 2026-12-01,
  RSK-01 AUTH). With neither `JWT_ISSUER` nor `JWT_SECRET` set, the API decodes a token and checks
  no signature. That was refused only where `NODE_ENV` was exactly `production`, so `Production`,
  `prod` or no `NODE_ENV` at all accepted a token anybody could write. Now `development` and
  `test`, exactly, are the only values that read a token that way; under any other, unset
  included, every token is refused with a 500 whose sentence names `JWT_ISSUER`, `JWT_SECRET` and
  `NODE_ENV`, and the API stops at start-up with the same sentence. Live and the test stack are
  not affected: `managed.yml` requires `JWT_SECRET` and sets `JWT_ISSUER`.
  `apps/api/src/middleware/auth-verify.unit.test.ts` holds it.

## [0.2.0-alpha.25] - 2026-11-30

Four plans, Free, Small, Medium and Large, where there were five: Extra large goes, past Large the
answer is *contact us*, and the operator can set more room for one organisation. Dutch copy names
the plans Gratis, Klein, Middel and Groot. The api, worker and appliance images no longer carry the
system OpenSSL. Managed migration 0069 makes a pick of Extra large a pick of Large, so live's deploy
of this release is one-way: the way back is the copy taken before it.

### Changed

- **Four plans: Free, Small, Medium and Large** (the owner decided on 2026-11-24). Extra large
  goes. Past Large the answer is *contact us*, and the owner quotes it: no price past Large is
  published. Large stays 24 migrations at the same time, 6 TB, €40 a month and €240 a year, and
  Free, Small and Medium are unchanged. So are the top-up, one more band of the plan's data for
  its monthly price, once (on Large another 6 TB for €40, none on Free), and a year paid ahead,
  which stays credit. Dutch copy names the plans Gratis, Klein, Middel and Groot, on the site, in
  the app and in the mails; the ids and the English names stay. The site, the app and the API's
  description offer the four; a pick, a yes or a year of Extra large is refused with 409 and
  writes nothing, and a row written before that names it (`xl`) is read as Large. ADR-0014,
  *Amendment 2026-11-30*; workplan 0180.
- **Past Large, the operator sets the room for one organisation** (workplan 0180 T4).
  `./deploy/compose/operator.sh ceilings <tenant-id> <migrations> <data> [--until YYYY-MM-DD]`
  raises its path and data ceilings, and its grant-link limit with them, until the day named or
  until `--tier` clears it. Each ceiling is the higher of the plan's and the room's, so the room
  never lowers one, and each change writes an audit row. Managed 0069 adds its table,
  `ceiling_override`, under the same row security as `grant_link_allowance`, and makes a pick of
  Extra large during the Alpha a pick of Large, with room for 50 at the same time and 15 TB until
  the end of the Alpha (none expected on live). It deletes, drops and narrows nothing. The managed
  chain gains a file, so a deploy that carries it is undone from the copy taken before it.
- **The api, worker and appliance images no longer carry the system OpenSSL.** Their runtime is
  `gcr.io/distroless/base-nossl-debian13:nonroot` (`4006ac92…`), in place of
  `gcr.io/distroless/nodejs26-debian13:nonroot`: Debian 13 with glibc, CA certificates and tzdata,
  and no OpenSSL. Node is the build's own `node:26.13.1-trixie-slim` binary, at
  `/nodejs/bin/node` as before, with the three libraries it links (libatomic1, libgcc-s1,
  libstdc++6) and their dpkg records, so a scanner and the image's SBOM still list them. Node
  links its OpenSSL statically, so nothing in the images loaded the system one, and the two
  OpenSSL findings in the base image's system library are gone with it: ten Debian packages where
  there were fifteen. Users, entrypoints, healthchecks and environment are unchanged; nothing to
  do on upgrade.

## [0.2.0-alpha.24] - 2026-11-30

The privacy policy says how long the support mailbox keeps the list of testers, and the owner
approves the texts testers accept again, at version 1.0. Live's deploy refuses a support address
testers cannot use, from the deploy after this release is on live. Neither migration chain gains a
file and no pin moves, so live's deploy from alpha.23 can be undone by deploying alpha.23 again.

### Changed

- **The privacy policy says how long the support mailbox keeps the list of testers** (the owner,
  2026-11-29). §9 gains a row, right after the one for support mail: the notice of a request for
  access we granted and our answer, and the copy of an invitation, stay in the support mailbox
  until the end of the Alpha and 6 months more, so that everyone taking part can be reached with
  the mails the Alpha conditions promise. The owner chose that the mailbox is the list (workplan
  0134 T4), and §9's rule for support mail was shorter. Still version 1.0, edited in place in both
  languages, as no tester has accepted any version; Last updated 2026-11-29.
  `scripts/a-version-the-tester-accepted.unit.test.ts` pins the new words.
- **Live's deploy refuses a support address testers cannot use** (the owner, 2026-11-29:
  *"support yes"*). `deploy-live.sh` and `stand-up-live.sh` refuse live's `.env` while
  `VITE_SUPPORT_EMAIL` is empty, so its pages would show a tester nobody to write to before and
  after sign-in, or is not one address, on which the bring-up's `setup-zitadel.sh` stopped after
  the hold and the copy (workplan 0144 T6 (a)). Each names the key, never its value, with the
  line that sets it, before anything is fetched or written. The shape of one address is spelled
  once, `SUPPORT_ADDRESS_SHAPE` in `stack-kind.sh`, which `setup-zitadel.sh` now reads too. A
  deploy runs the checks of the script already in live's checkout, so this one stands from the
  deploy after this release is on live.

## [0.2.0-alpha.23] - 2026-11-29

What the running API's scan found is fixed (workplan 0178). The Mollie webhook asks Mollie only
about a payment, and refuses where payments are not set up. A service that takes no reports answers
404, and `POST /api/tenants` 405, where both answered a server error. The cost estimate refuses an
amount below zero or past any account's. And the API's description says what its doors answer, so
the scan reads the API against a description that is true. Beside the scan's findings,
`operator.sh testers` prints every tester's address, ready to paste into Bcc. Neither migration
chain gains a file and no pin moves, so live's deploy from alpha.22 can be undone by deploying
alpha.22 again.

### Added

- **Every tester's address, ready to paste into Bcc: `operator.sh testers`** (the owner,
  2026-11-29). From live's checkout, `./deploy/compose/operator.sh testers` prints each tester's
  address once, on one line to paste into Bcc: everyone in an open organisation who has signed in,
  and everyone whose request was granted and who has not signed in yet. It leaves out, and counts,
  the operators' own addresses, which send the mail, and the people a tester invited who have not
  joined; closed organisations and removed, declined and suspended members are not read.
  `--list` first names each address's organisation, its role and whether that person has signed
  in. It reads only, over the owner connection, and refuses a connection row security applies to,
  which would see nobody. The operator runbook says how to write to the testers, in *Writing to
  the testers*. `apps/api/src/scripts/an-address-for-every-tester.unit.test.ts` holds it.

### Changed

- **A service that takes no reports, and a door that makes no organisation, answer a 4xx, not a
  server error** (workplan 0178, the running API's scan). Where neither Zammad nor mail is set up,
  `GET /api/problem-reports/preview`, `POST /api/problem-reports` and a link's
  `POST /api/grant/{link}/report` and `POST /api/view/{link}/report` answered 503, which says that
  the service is down for a while. They now answer 404 `reporting_unavailable`, with the same
  sentence: the service has no such door, as for any other it does not have. The web app asks
  first whether reports are taken and offers no form where they are not, so nobody sees a change.
  A link's 503 stays for the one thing that is down for a while: a link that could not be checked
  just now. `POST /api/tenants`, which makes nothing on purpose, answered 501; it now answers 405
  `method_not_allowed`, with `Allow: GET, HEAD` and the same sentence on where an organisation is
  made. The API's description says both.
  `apps/api/src/routes/tenants/an-organisation-is-not-made-here.unit.test.ts` holds the 405, and
  the report tests and `openapi-spec.unit.test.ts` the 404.
- **The API's description says what its doors answer** (workplan 0178, the running API's scan).
  The scan reads every answer against `apps/api/docs/openapi.yaml`, and the description fell
  short of the API by a few rules, not by one door each: the answers the API gives before any
  door. A body it cannot read, or a text with a NUL character, is refused with 400; an id that is
  no UUID with 404; another organisation's id with 403. Each door that can meet one now names it,
  and the `Error` shape is the API's own: `error`, then `message`, `reason`, `details` or `hint`. A
  door's own refusal (an address change's, a support list's) lets the API's through. The deletion
  receipt names `none`, which it answers for a removal nobody asked for; the cost estimate's
  breakdown names the parts it has; and dismissing a decision answered already names its 409.
  Nothing the API answers changes. `apps/api/src/openapi-spec.unit.test.ts` holds each rule, so a
  new door cannot leave one out.

### Fixed

- **The cost estimate refuses an amount no account has** (workplan 0178, the running API's scan).
  `POST /api/billing/estimate` priced whatever number it was given: an amount below zero made an
  estimate below zero, and one so far past any account's that the sum overflowed, above zero or
  below it, answered 200 with no total at all. Each amount is now from 0 up to a billion GB, hours
  or syncs, which is past any account's and still priced to the cent; below zero or past it, the
  estimate is refused with the API's validation 400, which names the amount. The API's description
  says the same bounds. Nothing in the web app asks for an estimate, so nobody sees a change.
  `apps/api/src/routes/billing/an-amount-no-account-has.unit.test.ts` holds it.

### Security

- **The Mollie webhook asks Mollie only about a payment, and refuses where payments are not set
  up** (workplan 0178, the running API's scan). `POST /api/billing/webhooks/mollie` takes no
  sign-in, and asks Mollie, with this service's key, about the payment id it is posted. Mollie's
  own client checks only that an id starts with `tr_`, so an id with a `/`, `?` or `#` in it
  reached past its own part of the path of that request; the host could not change, and Mollie's
  answer never goes back to the caller. Now an id that is not of the form Mollie writes (`tr_`,
  then letters and digits) is refused, 400 `not_a_payment_id`, before Mollie is asked anything.
  Where payments are not set up (no `MOLLIE_API_KEY`), every post was a server error; it is now
  404 `payments_not_set_up`. A payment Mollie does not know is acknowledged, as one that carries
  no metadata of ours already was. A refusal for a post without an id now carries a `message`, as
  the API's description says every refusal does.
  `apps/api/src/routes/billing/a-webhook-that-asks-only-about-a-payment.unit.test.ts` holds it.

## [0.2.0-alpha.22] - 2026-11-29

The Test now tells which kind of Soverin mailbox it was given: a personal mailbox's calendars,
contacts and tasks go to the server Soverin's own server names for it, and its files are a reasoned
no; a mailbox with a Suite licence is not told apart yet. Files at the top of a source are copied
when the destination folder chosen for them does not exist yet. The whole API has one request
limit per caller's address, 1,200 a minute unless `API_MAX_REQUESTS_PER_MINUTE` says otherwise. A
person's print sheet links only a web page; two answers stay one size when one of them wraps; and
the giver's page hears its refusals in Dutch too. A Microsoft 365 tenant id is one part of
Microsoft's sign-in address, never more. The identity provider moves to Zitadel v4.20.6,
one way for its database. The end-to-end gates now walk a recommendation's code and a person's
grant that starts their migration, upgrade the previous release's appliance in place with its
data, and press what an owner presses on the appliance's screens. In CI only, Semgrep, cosign and
Schemathesis move to their newest releases. Neither migration chain gains a file. Live runs
alpha.20 since 2026-11-26, so its deploy to alpha.22 also takes alpha.21's managed migrations 0064
to 0068, one way, and `OWNPACE_COUNTRY` is set in its `.env` first, or its home page names no
country.

### Added

- **The owner's flows on the appliance, on E2E (self-hosted)** (workplan 0179 T6; the
  maintainer's yes of 2026-11-28). A gate of its own, `test/e2e/selfhost-owner-flows.e2e.test.ts`,
  on both backends, before the upgrade gate, presses what an owner presses on the appliance's
  screens and no gate pressed before: a failed item retried until it is copied, and a move applied
  so that the file is at its new place and not at the old one (G9); one data type stopped, a pass
  copying nothing of it, then resumed, and one ended while another is kept copying (G7); the
  sharing queue answered, the share recreated once and not twice on a second pass (G8); and the
  one person the appliance moves, with adding a person or a migration refused with its reason
  (G6). Three mappings and folders of its own, every status read through `statusAfterAPass`, and
  each flow's run time printed. Held off the stack against a fake appliance, one break at a time.

- **The upgrade gate: the previous release's appliance, with data, upgraded in place**
  (workplan 0179 T5; the maintainer's D2 (a) of 2026-11-27). The last steps of E2E (self-hosted),
  on the Postgres night and a Postgres dispatch only. `scripts/previous-release.mjs` names the
  release to upgrade from: the newest in `CHANGELOG.md` whose tag is published and is not this
  commit, so the night after a release, on the tagged commit, it is the release before. The step
  pulls it by digest, only after both `cosign verify` calls a release check makes hold, and
  `test/e2e/selfhost-upgrade.e2e.test.ts` starts it in a compose project of its own
  (`deploy/selfhost/compose.upgrade.yml`), lets it copy the seeded sources, starts this build on
  the same volumes, and checks the migrations, the ledger's counts before and after, and a pass
  after the upgrade. No product code changes.
- **One Soverin card for personal and Suite mailboxes, first half** (workplan 0175 T1, T2's
  personal half, T3, T7, T8; the maintainer's decisions D1, D6 and D7 (a)). The Test now finds
  which kind of Soverin mailbox it was given and says it before *Carries:*: *Soverin
  (personal).* when Soverin's own server, `caldav.soverin.net`, names the mailbox and lists its
  calendars and address books, or *We could not tell which kind of Soverin mailbox this is.* with
  what failed, word for word. A personal mailbox's files are a reasoned no: *A personal Soverin
  mailbox has no file storage; a Soverin Suite licence adds it.* The kind is kept with what the
  Test measured (`qualification.soverin`), and a migration writes calendars, contacts and tasks to
  the server it names; an account tested before this has its kind measured once by its next run,
  before those are written. Soverin's servers are cited from its help desk's articles 26 and 38
  (read again 2026-11-27), and a grant link's password for a Soverin account goes only to them.
  The Soverin guides, in English and Dutch, say what the Test says and warn to activate Suite
  before calendars and contacts move. A mailbox with a Suite licence is not yet told apart, and
  no files go to Suite: both wait for a measured run on a real Suite mailbox (0175 T0).
- **One request limit for the whole API** (workplan 0178 T6; the maintainer's decision of
  2026-11-27). Every request under `/api` now counts against one limit per caller's address, 1,200
  a minute unless `API_MAX_REQUESTS_PER_MINUTE` says otherwise, and over it the API answers 429 with
  `Retry-After` and the reason in English and Dutch. `/api/ready` is never limited, and the public
  doors keep their stricter limits behind it. It is keyed by the address `TRUST_PROXY` makes of a
  request, as the doors' limits are: per visitor on live, and on a stack without `TRUST_PROXY` one
  budget for every caller, sized never to be reached there, which the API says at start. It uses
  `express-rate-limit` (MIT), a library code scanning recognises, so the routes it counted as
  unlimited are counted as limited from the next scan of `main`. The nightly scan of the running
  API raises the limit through the same setting.
- **The managed gate walks a recommendation's code, a person's grant that starts their migration,
  and their stop** (workplan 0179 T2 to T4; the maintainer's D1 (a) of 2026-11-27). Two new
  sections of `deploy/compose/smoke-managed.sh`, run by E2E (managed). The first makes a
  recommendation as the demo owner and uses its code at the door, `/api/gifts/check` and
  `/api/gifts/redeem`: a code nobody made and the spent code are refused, and the request granted,
  the organisation with its owner's invitation and the spent gift are read together from the
  database. The second has the owner start a person's first migration, the person type their
  destination's password on their grant link, and their second migration start by itself and
  complete its first pass; on their progress link, made in *je*, they stop copying to that
  destination, the migration is held, and a second stop is refused in the *je* twin of its
  sentence. Each section takes back what it added, the copies on the demo target first, and an
  earlier run's leftovers before it begins; a code or a password is never an argument and never
  printed. `scripts/a-door-and-a-grant-the-gate-walks.unit.test.ts` runs both against a fake API,
  database and DAV server. No product code changes.

### Changed

- **The identity provider moves to Zitadel v4.20.6** (workplan 0119; the pin watch's #2218), from
  v4.20.5. In what this stack runs, its event store's projection handlers now recover from a panic
  instead of stopping; the rest is login v2, which does not run here, the tarpit's delays logged, a
  faster lookup of users by login name, and documentation. It is not a security release: x/net's
  CVE-2026-78661, which the image scans read in v4.20.5, is still in it. No setup step is expected.
  The OTA instance's `zitadel` database is dumped by hand before E2E (managed) applies it there, and
  live takes it from alpha.22's tag; the move is one-way for the identity provider's database.

- **CI's Semgrep moves to 1.187.0** (workplan 0119; the pin watch's #2219), from 1.186.0, by its
  tag and index digest. Its notes name speed-ups and one fix, for directory reads when only listed
  files are scanned; none is a security fix, and its list of languages and file extensions is
  1.186.0's byte for byte. It runs in CI only, so nothing a self-hoster or live runs moves.
- **The cosign that signs the images and checks them moves to v3.1.6** (workplan 0119; the pin
  watch's #2219), from v3.1.4, in all three places together: `images.yml`, which signs,
  `release.yml`'s verify job and the upgrade gate in `e2e.yml`, which check. v3.1.6 makes
  `cosign verify` stricter about what it accepts as a signature; v3.1.5 moved one dependency. The
  pin watch now holds the upgrade gate's copy with the other two. On the branch, the upgrade gate's
  v3.1.6 verified alpha.21's appliance image, which v3.1.4 had signed.
- **CI's Schemathesis moves to 4.34.4** (workplan 0119; the pin watch's #2219), from 4.34.0, by its
  tag and index digest, inside its three-day floor on the owner's waiver: to 4.34.3 first, then to
  4.34.4 the same night. Their notes name a faster fuzzing phase, every field of a fuzzing case
  generated on its own, and fixes, among them `DELETE` requests that removed what existed before the
  run, and fuzzing that sent one parameter's example or one known resource id in most requests; none
  is a security fix. Their JSON report and their failure codes are 4.34.0's, so
  `scripts/schemathesis-report.mjs` reads it as before. It runs in CI only, against a stack of its
  own on a GitHub-hosted runner, so nothing a self-hoster or live runs moves. On each branch it tried
  every operation, and the two checks that will block read as on `main`'s nights.

### Fixed

- **Files at the top of a source are copied when you choose a destination folder that does not
  exist yet** (workplan 0179; the maintainer's decision of 2026-11-27). Moving files into a
  Nextcloud or other WebDAV target under a new folder, the files at the top of the source could
  fail five times each with `File with name /<folder> could not be located` and be left failed
  until retried by hand, while the files in subfolders arrived. Whether it happened depended on
  which file went first. Ownpace now makes the folder before the first file at the top is
  written, large files sent in pieces included.
- **Two answers stay one size when one of them wraps, and the giver's page hears its refusals in
  Dutch too** (workplans 0176, 0177). On a person's link and progress page, the two answers to a
  question are one height even where a phone's narrow column wraps the longer one, as the door of
  a code's three are; and making or withdrawing a recommendation, when refused (the number
  reached, a full Alpha, a card no longer unused or not the giver's, no organisation), answers in
  English and Dutch alike.

### Security

- **Semgrep's last two spots to read are read, and a person's print sheet links only a web page**
  (workplan 0163). *Pay* on the billing page already went only to Mollie's own checkout (0163 T4);
  Semgrep cannot tell, so that spot is now recorded as known, with why. The sheet to print beside a
  person's grant link now links its address only when it is `http:` or `https:`: React already
  refused a `javascript:` address, and now no such link is offered at all. So Semgrep's summary
  lists no spot to read.
- **A Microsoft 365 tenant id is one part of Microsoft's sign-in address, never more** (workplan
  0178, after the code scan). The address a token is asked at is built from a tenant id that comes
  from outside the code: a saved Microsoft 365 connection, an appliance's mapping file, the
  worker's command line. Ten places wrote it in as it was, so a tenant id with a `/`, `?` or `#` in
  it reached past its own part of the path; the host could not change. Every one of them now goes
  through one helper in `@openmig/shared`, which writes the tenant id URL-encoded and refuses an
  empty one or a dot segment. A GUID, a domain name or `common` is written exactly as before, so a
  connection that worked keeps working. `scripts/a-microsoft-tenant-in-one-path-segment.unit.test.ts`
  holds the helper and that no other place builds such an address.

## [0.2.0-alpha.21] - 2026-11-27

A person's grant link now asks for each account of theirs that a migration reads from or writes to:
a sign-in where the provider offers one (Google, Microsoft, Dropbox, and Cirrux Drive), and
everywhere else the person's own password, tried with the server the page names before it is stored.
A person's own pages ask one thing at a time, in their own words: who sent the link, with a number
to check, and one question first; then what to have ready and what the provider will show, and only
then its button. They speak Dutch with *u* or with *je*, or English, as the member chose for that
person, and so does the server's own Dutch on their link. *Everything on one page* says every step
at once and prints, and a stack can name the country it runs in (`OWNPACE_COUNTRY`). A gift is now a
recommendation: its code lets its person in at once, at a door of its own, `/code`, that asks one
thing at a time, and the operator's screens show the Alpha's two ceilings, 50 and 50. Deleting by
hand needs no switch any more. A removed destination password no longer reads as a withdrawn source,
an account saved for a person is no longer called broken, and a provider's error page is no longer
printed on the screen. A door that names an organisation or a migration that is not the caller's
refuses it, and an id that is no UUID, or a text with a NUL byte, gets an answer instead of a server
error. A DAV reply is read a tag at a time, and a run of characters at the end of a text in one
pass. CodeQL reads the code on `main`, and Schemathesis tries the running API nightly, with a second
organisation's identity at every door, both report only; four repository guards fail a pull request
for what no scanner here held. The api, worker and appliance images take Debian's `libzstd1` fix for
CVE-2026-124851, and both Postgres builds take libxml2 2.13.9-r5, under a new image name that each
machine builds at its next `up`. The privacy policy and the terms change in place, still 1.0.
Managed migrations 0064 to 0068 are added, and none to the shared chain: one way, so a deploy to
alpha.21 is undone only from the copy taken before it. Live runs alpha.20 since 2026-11-26; before
it takes alpha.21, `OWNPACE_COUNTRY` is set in its `.env`, or its home page names no country.

### Added

- **Recommendations: a place in the Alpha, given by someone in it** (workplan 0172; the owner's
  decisions of 2026-11-24, G1 and G3; made a recommendation with a door of its own by 0177 step A,
  under *Changed*). A person in the Alpha makes their one recommendation and gets a card with a code
  to print or save as a PDF, in English or Dutch: their name, an optional first name and message
  (both kept in the browser only), the code, where it is used, a few words on Ownpace, and the date
  it is valid until, two years on. The code is shown once and kept only as a fingerprint; every bad
  code (unknown, used, revoked, expired) gets the same refusal, behind a rate limit; the giver can
  withdraw an unused one, which gives it back to them, so they can make a new one (the owner's
  answers of 2026-11-25). The giver is asked nothing about the person it is for, and nothing about
  them is stored with it. The operator's new **Gifts** screen (English) shows every recommendation
  and whose it is, and sets the number each person may make, for everyone or for one person, without
  a deploy. The site has a page about a recommendation in alpha builds, `gift.html` and
  `nl/cadeau.html`. Managed migration 0065 adds `gift`, `gift_rule` and `gift_allowance`; they are
  erased with the giver's organisation, and so is the operator's number for each of its people,
  unless that person is also in another organisation. The privacy policy says what is kept of a gift
  (§4.4, *Gifts*), why and on what basis (§5), and for how long (§9), in place under 1.0, as the
  owner read it; its words for a recommendation that lets its person in at once follow once the
  lawyer has read them (0177, Q1).
- **A person's own pages, step B: who sends the link, a link made after telling them, and *je* or
  *u* per person** (alpha.21; workplan 0176 step B, T3, T6, T7, T8; managed migrations 0067 and
  0068). A person's link page and progress page say who sent the link: the name the member gave,
  and a number to check, the member's own, else the organisation's, saying whose, beside *Or use
  the number you already have* (never as proof). Nothing asks, keeps or says how the person knows
  the member (the owner, 2026-11-26). Each member gives that name and number under **Team & organisation**, *When
  you send someone a link*. Every sentence of those pages that said *whoever set this up* names
  the sender now. The progress page says, under a migration whose destination is the
  organisation's, that the sender can open the copy there too, and names the sender at its foot.
  A person's link is made after telling them: a tick before the button (*I have told Anna that a
  link is coming*), how the page speaks to them (*Dutch, with u*,
  *Dutch, with je* or *English*, kept with the person), thirty days first, and with the link a
  message to send in the person's language and register, which the member may change, and *Print
  a sheet for …*, which opens the link's one page. With *je*, every sentence on the person's
  pages is its *je* twin, and so are the server's own: a refused link, a stop that could not be
  done, and the page after a sign-in at Google, Microsoft, Dropbox or Cirrux. A page opens in the
  language chosen for the person until the reader picks another. The steps say where the service
  runs, when the stack names a country, and each links to its one page. Unset, a person's pages
  read as before: the browser's language, with *u*.
  **Nederlands:** de pagina's van een persoon noemen wie de link stuurde: de naam die het lid
  opgaf, en een nummer om na te gaan, met *Of gebruik het nummer dat u al van {who} hebt*. Een link wordt gemaakt nadat het lid het heeft
  verteld, met een bericht om mee te sturen in de taal van de persoon. Per persoon kiest het lid
  of de pagina's *u* of *je* zeggen, of Engels; met *je* zeggen de pagina's en de server het
  overal met *je*.
- **A person's link on one page, and where the service runs** (alpha.21; workplan 0176 step B,
  D15 (a) and D16 (a)). *Everything on one page* (`/grant/<link>/all`) says everything the steps
  of a person's grant link say, at once, in their order and in their own words, and prints: one
  button asks the browser to, and the paper carries no control. It reads and does nothing: no
  provider's button, no password box and no answer to the question, and a link leads back to the
  steps. It asks the server for nothing the link page does not ask. The link to it from the steps
  comes with the rest of step B. One new setting, `OWNPACE_COUNTRY`, holds the two-letter code of
  the country a stack runs in. The web build and the site's build both read it, as both read the
  stage, and both refuse a value that is no country. *Everything on one page* says *Ownpace runs
  in {country}.* under its first line, with the country's name in the reader's language from the
  browser's own list, and a person's link page will say it there too; the home page takes its
  country from the same setting. Unset, nothing names a country, and the home page says only that
  the software is open source. The site's build refuses a country its privacy policy (§7) does not
  say the service runs in, and `deploy-live.sh` hands live's own value to every site build. A
  stack whose `.env` sets no `OWNPACE_COUNTRY` names no country on its home page from its next
  deploy on.
  **Nederlands:** *Alles op één pagina* zegt alles wat de stappen van de toegangslink van een
  persoon zeggen, in één keer, in dezelfde volgorde en dezelfde woorden, en kan worden
  afgedrukt; de knoppen komen niet op papier. De pagina doet zelf niets: toestemming geven gaat
  via de stappen. Een nieuwe instelling, `OWNPACE_COUNTRY`, bevat de code van het land waar de
  dienst draait; de app en de website lezen die allebei. De pagina zegt dan *Ownpace draait in
  {country}.*, met de naam van het land in de taal van de lezer, en de homepage neemt het land
  uit dezelfde instelling. Zonder instelling noemt niets een land.
- **Grant links for every account a person can grant** (alpha.21; workplan 0174 T1 and T3 to T6,
  with D3 (a) and §4.3). A person's grant link now asks for each account of theirs that a migration
  reads from or writes to, in two groups on one page. Where the provider offers a sign-in, they
  sign in (Google, Microsoft, Dropbox, and Cirrux Drive for a Cirrux destination's files);
  everywhere else they type their own password: as a source IMAP, Apple (an app-specific
  password), CalDAV, CardDAV and WebDAV; as a destination JMAP, IMAP, CalDAV, CardDAV, WebDAV,
  Soverin, Nextcloud, Cirrux and Infomaniak. The password is tried with the server the page names
  before it is stored, encrypted, and it is never logged, recorded or shown; five wrong ones lock
  that account on that link. Apple, Cirrux and Infomaniak are tried only at their own published
  servers; any other server is shown with its domain in bold, with a warning when it is not one
  the address's mail uses, and a server named by a number or inside a private network is refused.
  A migration starts only when its source and its destination both have a way in. The owner picks
  *They do, with a link* for a password account, saves it for the person without its password
  (*Save for {person}*), and sees *Waiting for {person}* on the Accounts page until it is
  connected; an account the person connected takes only their migrations and offers no *Replace
  credentials*. On their progress page the person can remove a destination's password again,
  which holds every migration into it until they connect it once more. The migration page then
  says *The person being migrated withdrew their permission on {date}, so this migration copies
  nothing.*, which is true of a source and a destination alike, where it said nothing *reads*
  their account. Managed migration 0064
  adds `person_link_try` and `person_granted_connection`; the shared chain is unchanged. Not
  proven against a real Apple, Cirrux, Infomaniak or Soverin login.
  **Nederlands:** een toegangslink vraagt nu om elk account van de persoon waaruit een migratie
  leest of waarnaar die schrijft, op één pagina in twee groepen: aanmelden waar de aanbieder dat
  biedt (Google, Microsoft, Dropbox, en Cirrux Drive voor bestanden), en anders het eigen
  wachtwoord. Dat wachtwoord wordt eerst gecontroleerd bij de server die de pagina noemt en pas
  daarna versleuteld bewaard; na vijf onjuiste pogingen is dat account voor die link geblokkeerd.
  Apple, Cirrux en Infomaniak worden alleen bij hun eigen server gecontroleerd. Een migratie start
  pas als bron en bestemming allebei verbonden zijn. Op de voortgangspagina kan de persoon het
  wachtwoord van een bestemming weer verwijderen; de migratiepagina zegt dan *Degene die
  gemigreerd wordt, heeft op {date} de toegang ingetrokken, dus deze migratie kopieert niets
  meer.*
- **Grant links for a Dropbox account** (workplan 0174 §6, T2; superseding 0171 T4). A grant link
  can now connect Dropbox as it connects a Google or Microsoft account: the person opens the link,
  presses **Continue with Dropbox as** *their account* (*Doorgaan met Dropbox als …*), signs in on
  Dropbox's own page, and the token is stored on their migration and shown to nobody. It asks what
  the owner's own Connect with Dropbox asks: lasting, read-only access to files and the account
  read. Dropbox takes no login hint, so the grant is bound afterwards: Dropbox is asked who signed
  in (`users/get_current_account`), and its address must be the one the migration names, compared
  without case, and one Dropbox has verified. Any other account, or an address Dropbox has not
  verified, stores nothing and leaves the link working. Served where the deployment carries its own
  Dropbox app (`DROPBOX_OAUTH_CLIENT_ID` and `_SECRET`) or the connection carries its own whole
  pair. *Start a migration* offers *They do, with a link* for Dropbox on such a deployment, and a
  Dropbox account saved for somebody else is taken with its address alone; a Dropbox migration
  without a token does not start until somebody has connected it. Not proven against a real
  Dropbox account: no test account exists, and the endpoints are stood in for in the tests.

- **CodeQL reads the JavaScript and TypeScript, report only** (workplan 0178 T5; the owner's
  decisions D1 and D8 of 2026-11-26). `codeql.yml` runs CodeQL's default suite on a push to `main`,
  weekly and on dispatch, never on a pull request, and uploads every alert to code scanning beside
  Trivy's and Semgrep's. It follows a value from a request across files, which Semgrep's free
  engine cannot. It blocks nothing: no alert fails it, and it is no required check. A scan that did
  not finish is red: no SARIF, a file CodeQL could not extract, or a tracked source file it does
  not say it extracted. A dispatch with `proof` reads a known-bad fixture as well, uploads nothing,
  and is red unless both of the fixture's queries report there. The pin watch holds every copy of
  `github/codeql-action` to one commit, and names the CodeQL bundle it ships.
- **Four guards, and Schemathesis with a second identity against the running API** (workplan
  0178 T1 to T4, T7 and T10; the owner's decisions D2 to D4 and D7 of 2026-11-26). Four
  repository guards fail a pull request for what no scanner here held: HTML set as HTML
  (`a-page-given-html-as-html`), query text built from a value (`sql-a-value-is-put-into`), a door
  that is public in the code but not in the API's description, or the other way round
  (`a-door-public-in-one-place-only`), and a credential or a mail address handed to the logger
  (`a-secret-handed-to-the-logger`). Each lists the places that are fine, with the reason. Two
  operations that were public on purpose, `POST /api/gifts/redeem` and `GET /api/scope-manifest`,
  are now described so. `schemathesis.yml` tries the running API from its description, nightly on
  `main` and on dispatch, on a GitHub-hosted runner, and blocks nothing yet; a known-bad fixture
  runs first and must have both of its faults flagged. In the same run, signed in as a second
  organisation's owner, it asks every secured operation that takes an id for the first
  organisation's ids: each must refuse, report only, with its own known-bad proof.

### Changed

- **A DAV reply is read a tag at a time** (workplan 0178 T6). The CalDAV, CardDAV and WebDAV
  readers, the archive store, the trash bin, the removals a sync report lists, the quota reply and a
  calendar's supported components pulled elements out of a server's reply with patterns of the
  shape `<p:name[^>]*>…</p:name>`. They read it now, in one pass, with `davElement` and the readers
  beside it in `@openmig/shared` (`textsOf`, `firstTextOf`, `firstPlainTextOf`,
  `firstTextBeforeTag`), which find what the patterns found on random replies made of whole tags.
  A Graph task's HTML body has its tags taken out the same way.
  `scripts/a-tag-read-by-a-pattern-that-backtracks.unit.test.ts` keeps the shipped code to them.

- **A run of characters at the end of a text is read in one pass** (workplan 0178 T6). Paths,
  hrefs, addresses, keys and messages that were trimmed with patterns such as `/\/+$/` are read
  now by `withoutTrailing`, `withoutLeading` and `withoutEither` in `@openmig/shared`, which give
  the same answers on random texts. So are the Graph mailbox address check, the reading of a
  calendar's supported components, and what comes before an XML error document's root.
  `scripts/a-run-at-the-end-read-by-backtracking.unit.test.ts` keeps the shipped code to them.

- **A gift is now a recommendation, and its code has a door of its own** (alpha.21; workplan
  0177 step A, with the owner's D1 to D18). It is what 0172's gift, above, became. The
  free thing is a *recommendation* on every screen a person reads, and no sentence says what it
  is not. Its code lets its person in at once (D6), at a door of its own, `/code`; the card's
  old address `/redeem` and the request form's *I have a code* lead there too. The door asks one
  thing at a time: the code alone, checked on its own and mended in its field; then what Ownpace
  does, what it costs now and after the Alpha, and one question, *Did the person you got the code
  from tell you about this themselves?*, with *No, not yet* and *No, I do not want this* as calm
  ways out that send nothing; then the email address, a name that may be left empty, and whether
  it is a Google account to move (D14); and then *You are in*, with *Create your account* holding
  the address. A full Alpha, and an address that already has access, keep the code. Each step is
  a step in the browser's history, with its own heading, at a person's sizes, and the language
  switch says *English* and *Nederlands*. The plain request form keeps its questions, and its
  request still waits for the owner. *Recommend someone*, which was *Give Ownpace*, says what a
  recommendation does, that whoever has the code is let in, what the giver will see, and *none
  for now* when no card can be made; the card is drawn in the door's order with its three steps
  and fills an A4 or Letter sheet in print, on one sheet, and a link stands beside it, to send in
  the giver's own words. During the Alpha only the people the owner let in may recommend someone;
  after it, every member may (D18). The operator's **Gifts** screen, the access queue and the
  first screen of **Support** show the Alpha's two ceilings, 50 people the owner lets in and 50
  let in by a recommendation, against their counts; nothing refuses the owner's own yes (D17).
  The site's page about a recommendation says what the door says, and the tester guide says the
  door's way with a Google address. On the server, a code lets its person in in one transaction:
  the request granted by nobody, the organisation, its owner's invitation and the code spent, or
  none of it; an address with a request waiting gets that request granted (D15); a yes about
  Google is kept with the request as one fixed line. Tries at the door, checking and using alike,
  are limited to forty an hour. Managed migration 0066 adds no table: it puts the two ceilings on
  the rule's row, 50 each, and lets a code's session do only what letting its person in needs.
  The mails change for every request: the yes mail says first what happened, then three numbered
  steps, the guide and what the organisation is called, and no longer calls itself safe to
  forward; the no mail is one text in both languages, keeps the request 30 days, and promises no
  later message. The operator is mailed for each person let in, and told to add a Google address
  after a yes.
  **Nederlands:** een cadeau heet nu een *aanbeveling*, en wie de code heeft, wordt meteen
  toegelaten, op een eigen pagina, `/code`. Die vraagt één ding tegelijk: eerst de code, die
  daar meteen wordt gecontroleerd en verbeterd; dan wat Ownpace doet, wat het kost, en één vraag:
  *Heeft degene van wie u de code kreeg u hier zelf over verteld?*, met *Nee, nog niet* en *Nee,
  ik wil dit niet* als rustige uitwegen; dan het e-mailadres, een naam die leeg mag blijven, en of
  het een Google-account is waar de persoon weg wil; en dan *U bent toegelaten*, met *Maak uw
  account aan*. Een volle Alpha, en een adres dat al toegang heeft, laten de code staan. *Iemand
  aanbevelen*, dat *Geef Ownpace cadeau* was, zegt wat een aanbeveling doet en wat de gever te
  zien krijgt; de kaart vult bij het printen een A4 of Letter, en er staat een link naast. Tijdens
  de Alpha kunnen alleen de mensen die Ownpace zelf toeliet iemand aanbevelen; daarna iedereen.
  De pagina's van de beheerder tonen de twee plafonds van de Alpha, 50 en 50, met hun tellingen.
  De mails veranderen voor elke aanvraag: de ja-mail zegt eerst wat er gebeurde, dan drie
  genummerde stappen; de nee-mail is in beide talen één tekst, bewaart de aanvraag 30 dagen en
  belooft geen later bericht.

- **A person's own pages: one thing at a time, in their own words** (alpha.21; workplan 0176
  step A, with D1, D2, D12 (a), D13 (a) and D14 (a)). The page a person's grant link opens now
  asks one thing per screen. First who asks and for what, with one question: *Did {who} tell you
  about this link themselves?* *No, not yet* is as good an answer, and leads to a calm screen
  that says the page can wait. The answer is kept in the browser tab only, under the link's id
  and never its secret, and is sent nowhere. Then the accounts where the link holds more than
  one, then what to have ready, then what the provider will show, told before it comes: during
  the Alpha, Google's warning in our own words, quoting nothing of Google's, and what to do when
  Google does not allow the connection. Only that last screen holds the provider's button,
  *Sign in with Google*, with *No, rather not* beside it. Each step has its own heading, takes
  the focus, names the tab, says *Step n of m*, and is a step in the browser's history, so Back
  goes back one. The progress page says first whether anything is needed (a connection to renew,
  a stop, else *You do not have to do anything now*), names each account by its own provider
  (it said Google for a Microsoft or Dropbox account), shows no price where a pause waits at the
  data ceiling, and refreshes itself once a minute while anything can change, keeping the
  numbers and saying when they are from if the server cannot be reached. *Withdraw access* is
  now *Stop copying*, as wide as the column and not red, and its question is a screen of its
  own with two answers of one size; afterwards the page says what the provider answered, and
  where to finish it by hand when it did not confirm. A person's two pages say *kopiëren* in
  Dutch, never *migreren* (the member's screens keep theirs), and so do the ending after a
  sign-in and the refusals a person's link can meet. On those two pages sentences are 18 pixels
  and at 7 to 1, nothing is under 16 pixels, main buttons are 60 pixels high and every other
  target 44 by 44, and the focus is a 2-pixel outline. Where a member makes a person's grant
  link, one line says to tell the person first, and the link works thirty days unless the
  member chooses one or seven. The accessibility statement says all of this. The tester guide
  gains a part for a family member's link, and no longer calls Google's warning *expected*; the
  Google help guide no longer tells a member not to be with them while they sign in; the site
  says *on their own page*, and its header fits one row at 320 pixels. The home page gains a
  short block for a member who migrates for a family member, *Migrating for a family member*:
  who does what, in four cards (D17 (b)). No table, no migration and no field in an API answer
  changes.
  **Nederlands:** de pagina die de toegangslink van een persoon opent, vraagt nu één ding per
  scherm: eerst wie het vraagt en waarvoor, met één vraag (*Heeft {who} u zelf over deze link
  verteld?*), waarop *Nee, nog niet* een even goed antwoord is; dan de accounts, wat de persoon
  klaar moet leggen, en wat die straks bij de aanbieder ziet. Alleen het laatste scherm heeft de knop van de
  aanbieder. Elke stap heeft een eigen kop, krijgt de focus en is een stap in de geschiedenis van
  de browser. De voortgangspagina zegt eerst of er iets nodig is, noemt elk account bij de naam
  van zijn eigen aanbieder, toont geen prijs, en ververst zichzelf elke minuut. *Toegang
  intrekken* heet nu *Kopiëren stoppen*, met een vraag op een eigen scherm en twee even grote
  antwoorden. De twee pagina's van een persoon zeggen *kopiëren*, nooit *migreren*, met grotere
  tekst, meer contrast en grotere knoppen. Waar een lid de link maakt, staat dat het lid het de
  persoon eerst vertelt, en de link werkt standaard dertig dagen. De handleiding voor de Alpha
  krijgt een deel over de link van een familielid, en de kop van de site past op 320 pixels. De
  homepage krijgt een kort blok, *Migreren voor een familielid*: wie wat doet, in vier kaarten.

- **Deleting by hand needs no switch any more** (alpha.21; workplan 0173, ADR-0024 amended
  2026-11-25; the owner: *"Manual deleting in by default. I don't think I makes sense then to keep
  the feature for turning it off."*). Every migration, old and new, and every upgraded appliance
  can now delete by hand on the *Deletions* page without turning anything on: press *Delete it
  here too* and confirm, or *Delete all of these here too* and confirm the count. *Turn on
  deleting by hand* is gone, and there is no way to turn it off. An admin can delete by hand too.
  A mapping file's `"allowApplyDeletions": false` no longer turns it off: the file still loads,
  and the appliance says so once in its log at start. Every other check stays: only what the old
  system reported deleted or binned, only copies Ownpace wrote, never after cutover or after a
  keep, the mass-deletion breaker, and no file, calendar entry or contact somebody changed on the
  new system (mail is not checked for that). What a delete does is now said above the rows that
  offer one, and a double click on *Delete it here too* is one press, not two. The automatic
  removal of moved files' old copies stays off until an owner turns it on, now as its own switch.
  At the API, which asks no confirmation, one call is one removal. Managed:
  `PATCH .../apply-deletions` takes `autoApplyRelocations` only and refuses `allowApplyDeletions`;
  `GET` no longer answers it; the column `allow_apply_deletions` stays unread until a later
  release drops it. No database change. Terms §2 and Alpha conditions §8 say the same, in place
  under 1.0 (the owner: *"change them and stay on 1.0"*), and the Dutch terms say *bestemming*
  for the target throughout, where they said *doel*.
  **Nederlands:** elke migratie, oud en nieuw, en elke bijgewerkte appliance kan nu handmatig
  verwijderen op de pagina *Verwijderingen* zonder eerst iets aan te zetten. *Handmatig
  verwijderen inschakelen* is weg, en uitzetten kan niet meer. Een `"allowApplyDeletions": false`
  in het bestand van een migratie zet het niet meer uit; de appliance meldt dat eenmaal bij het
  starten. De servicevoorwaarden (§2) en de voorwaarden voor de Alpha (§8) zeggen hetzelfde, nog
  steeds versie 1.0. De servicevoorwaarden zeggen nu overal *bestemming* waar ze *doel* zeiden.
- **The words around grant links for every account** (alpha.21; workplan 0174 T7, §8.3 to §8.6;
  ADR-0035 amended 2026-11-25). The privacy policy and the terms change in place, still 1.0, and
  nobody is asked again (the owner, D8: *"terms or the privacy policy: no one but me accepted
  then, so change them and stay on 1.0"*). Privacy §4.1 names a password beside an app password,
  and that the person whose account it is can type it on a page their grant link opens; §4.6
  says what is done with it (tried with the server the page names, kept only if it works,
  encrypted; wrong tries counted on the link without the password, and the link stopped for that
  account after five; never in a log or a record, never shown; withdrawn on the progress page
  for an account we read, deleted with the account for one we write to); §9 keeps the count of
  wrong tries until the link goes with its person, or the data is erased. Terms §5: a grant link
  that asks for a password must name the person's own provider's server, and one naming a server
  the customer runs, to receive the password, closes the account. The Dutch privacy policy says
  *bestemming* for the target where it said *doel*, as the Dutch terms do; *Doel* as a purpose
  stays. Both *Last updated* lines read 2026-11-25. ADR-0035's fourth operative bullet: one link
  per person grants per account, source or destination, by a sign-in or the person's own
  password, tested before it is stored. `docs/grant-links.md` gains *A password, typed by the
  person*, the two groups on the page, Dropbox and Cirrux Drive, the destination question, and
  *Locked on this link*. Every guide for an account a link connects gains *If the account is
  somebody else's*, and the self-host quickstart says the appliance has no grant links (D7). The
  site's *Where to* and *Leaving…* pages (all but Box's) say a link can connect somebody else's
  account without their password passing through you.
  **Nederlands:** de privacyverklaring en de servicevoorwaarden zijn aangepast en blijven versie
  1.0; niemand wordt opnieuw gevraagd. De privacyverklaring zegt dat iemand het wachtwoord van
  het eigen account zelf kan typen op de pagina die de toegangslink opent, wat we ermee doen, en
  hoe lang we het aantal verkeerde pogingen bewaren; ze zegt nu *bestemming* waar ze *doel* zei
  voor de plek waar de gegevens naartoe gaan. De servicevoorwaarden (§5) zeggen dat een
  toegangslink die om een wachtwoord vraagt de server van de eigen aanbieder van die persoon
  moet noemen. De handleidingen hebben per account een stuk *Als het account van iemand anders
  is*, en de website zegt het op de pagina's *Waar naartoe* en *Weg bij…*.

### Fixed

- **A door that names an organisation or a migration refuses one that is not the caller's.**
  `/api/tenants/{tenantId}` and every door under it, the members' doors included, acted on the
  caller's own organisation whatever the path named: a member of two organisations, signed in to
  the first, who renamed the second by its path renamed the first. Another organisation's id now
  answers 403 (`Access denied to this tenant`), and `GET /api/migrations/{mappingId}/runs`
  answers 404 for a migration that is not the caller's, as the migration's own door does, where
  it gave an empty list.
- **An id that is no UUID answers *not found*, and a text with a NUL byte answers 400, not a
  server error.** An id in an API path that is no UUID answered 500; it now answers 404, as a row
  that is not there does, before any handler runs and before the database is asked, and a guard
  holds every route that takes an id to that. A string with a NUL byte (U+0000), in a body or in
  the query, answers 400 before any handler, and nothing of it is echoed.
- **Both Postgres builds take libxml2 2.13.9-r5, as Alpine's mirror no longer serves 2.13.9-r3**
  (workplan 0166 T3, the owner's D3: an exact `apk add`). From 2026-11-26 a build of the managed
  stack's database image or the appliance's, on a machine without it, stopped at that step: Alpine
  keeps only a package's newest build, and its mirror served 2.13.9-r5 instead. Each build now
  takes -r5 at that exact version, which carries Alpine's fix for CVE-2026-86144 as -r3 did, and
  still stops if its base carries any other than -r2. Both images have a new name,
  `localhost/postgres:18.7-alpine-188a4909a850`, which each machine builds at its next `up`,
  restarting its databases once. A machine that has the old image keeps running it until then.

- **Removing a destination's password no longer reads as withdrawing the source's access**, and
  the pages a family member sees say four things better (the owner's decisions of 2026-11-26).
  *Remove my password* for a destination on the person's progress page holds the migrations into
  it, which is right, but both progress pages said *"Migrating stopped: on {date} you withdrew the
  access you gave"*, about a Google account the person never touched, with *"Nothing has been
  copied yet … nothing has gone wrong"* under it. The server now says what stopped, from the
  withdrawal's own audit row, and the page says *"The password for {destination} was removed on
  {date}, so copying into it waits. Your {source} account was not touched, and nothing was
  deleted. Whoever set this up can send you a new link."*; neither kind of stop shows the
  not-started words. The Google access the person gave stays theirs to withdraw on that page. The wording fixes: the start wizard's Dutch for someone new and for people
  who sign in themselves; a migration in cutover is *Bezig met overstappen*; *your email,
  calendar and files* in place of *account and/or content*; a connected account says nothing
  more is needed in Dutch too; a refused withdrawal on a migration's progress page is in the
  page's language and announced; the request form names its packages in Dutch; and a person's
  sign-in ending with accounts left says how many and offers *Back to the link*, instead of *this
  link will not work again*. A source's card now says plainly when whoever set it up can open the
  copy at a destination the organisation connected, and during the alpha one line before a
  Google button invites the person to take that step together with them, on the phone or at the
  table.
  **Nederlands:** het wachtwoord van een bestemming verwijderen leest niet meer als het intrekken
  van de toegang tot de bron. De pagina zegt nu *"Het wachtwoord voor {bestemming} is op {datum}
  verwijderd, dus het kopiëren wacht. Aan uw {bron}-account is niets veranderd, en er is niets
  gewist. Wie dit voor u heeft ingesteld, kan u een nieuwe link sturen."*, zonder *"Er is nog
  niets gekopieerd"* eronder, en de toegang tot Google kan daar nog steeds worden ingetrokken. Verder: *Iemand nieuw* en *Zij zelf, met een link* bij het starten
  van een migratie, *Bezig met overstappen*, *uw e-mail, agenda en bestanden*, *Verbonden. Voor
  dit account hoeft u niets meer te doen.*, een geweigerde intrekking in het Nederlands, de
  pakketten *Gratis, Klein, Middel, Groot* op het aanvraagformulier, en na de aanmelding bij nog
  een account *Dank u, dit account is verbonden. Er is nog één account.* met *Terug naar de link*.
  Een kaart zegt nu wie de kopie bij een bestemming van de organisatie ook kan openen, en tijdens
  de alpha nodigt één regel voor de Google-knop uit om die stap samen te doen.
- **A Google, Microsoft or Dropbox account saved for a person is no longer called broken**
  (workplan 0174 §8.2; found on the managed test environment on alpha.20). Such an account is
  saved by its address alone: the person's sign-in through their grant link is stored on each of
  their migrations, never on the account. The Accounts page showed it with a red error icon,
  *"Unmeasured — the stored credentials carry no clientId/refreshToken pair"* under every data
  type, and its Test gave the advice for your own Google app. It now says *Waiting for {person}:
  they sign in themselves, with their grant link* until one of their migrations holds the
  sign-in, and *{person} connected this account themselves* once one does, with no error icon. A
  Test while it waits tries nothing and says whom it waits for; once they have signed in, the
  Test measures the account with the sign-in their migration holds, on the server, and nothing of
  it is answered.
- **A provider's error page is no longer printed on the screen.** A Test of a Google account
  printed Google's whole HTML error page after *"the face did not answer: PROPFIND failed with
  status 502"*, as if Google had refused. Where Google, Microsoft, Dropbox, Box or Apple answer
  with an error, the Test, the Accounts page and the finish checks now say the status and a short
  plain reason, or the provider's own error words when they come as an error document we know;
  never the body, and capped. A 5xx or 429 reads *Google had a temporary error (502). Test again
  in a minute.*, and is recorded as temporary, not as a refusal. A request that got no answer at
  all, which a second Test the same evening showed only as *fetch failed*, reads *Google could not
  be reached just now (the connection was cut off). Test again in a minute.*, the reason in plain
  words and never the network's code, and is temporary too. The data type is named by its name,
  and *clientId/refreshToken* no longer appears in a sentence anyone reads.
  **Nederlands:** een Google-, Microsoft- of Dropbox-account dat voor iemand anders is opgeslagen,
  heet niet meer kapot. Zo'n account wordt alleen met het adres opgeslagen: de aanmelding via de
  toegangslink komt op de migraties van die persoon te staan, niet op het account. De pagina
  Accounts zegt nu *Wacht op {persoon}: die meldt zich zelf aan, met de toegangslink*, en zodra
  dat gebeurd is *{persoon} heeft dit account zelf verbonden*, zonder foutteken; Test meet het
  account dan met die aanmelding. En een foutpagina van een aanbieder staat niet meer op het
  scherm: u leest de status en een korte reden, en bij een 5xx of 429 *Google had een tijdelijke
  fout (502). Test over een minuut opnieuw.* Kwam er helemaal geen antwoord, dan leest u *Google
  was zojuist niet bereikbaar (de verbinding werd verbroken). Test over een minuut opnieuw.*
- **Testing an IMAP destination that opts out of verifying its certificate** (workplan 0174 T8).
  An `imap` destination saved with `tlsVerify: false` (a server with a self-signed certificate,
  opted out in writing) was copied to without verifying the certificate, but its test verified it
  anyway and answered that the server could not be reached. The test now reads the same setting
  the copy does. A person typing the password of such a destination on their grant link is tested
  the same way.

### Security

- **The api, worker and appliance images take `libzstd1` 1.5.7+dfsg-1+deb13u1, Debian's fix for
  CVE-2026-124851** (workplan 0006 §U, IMG-5; code scanning alert #2098, high). The three images'
  runtime, `gcr.io/distroless/nodejs26-debian13:nonroot`, moves from `ffa8a754…` to `a84242e7…`,
  read from the registry on 2026-11-25: on amd64 and arm64 `libzstd1` is the one package that
  moves, and Node stays 26.13.1. Nothing in the images loaded the old library: Node carries its own
  zstd and OpenSSL, and the one file that links `libzstd.so.1`, Debian's `libcrypto.so.3`, is
  loaded by nothing that runs. `libssl3t64` stays 3.5.9-1~deb13u1, so the two OpenSSL alerts per
  image stay open (workplan 0166).
- **Two hardening changes, neither reachable from outside as the code stands** (workplan 0178).
  The escape the consent endings use, in `google-consent.ts` and `cirrux-consent.ts` alike, now
  turns `"` and `'` into entities as well as `&`, `<` and `>`, so it is safe inside a quoted
  attribute as well as in text: it was already used in an `href` and in `data-*` attributes, with
  values only the server builds. And the WebDAV archive store refuses a path with a `.` or `..`
  segment before it makes a request, with an error that names the rule and not the path:
  `encodeURIComponent` leaves both as they are, and a server resolves them.

## [0.2.0-alpha.20] - 2026-11-25

Every first copy of mail, files and calendars now brings the last 90 days first, then everything
older in the same pass, and a migration can copy only the last 90 days, with every contact and
task, to try a destination with current data, then take everything older with **Copy everything**
without starting over. A grant link can now connect a Microsoft 365 account, personal or work, as
it connects a Google account, through one provider seam that is ready for more. Each Start screen
says how much there is to copy and how much room the destination has; Finish lists the addresses
at the old provider that receive mail and checks MX on a button; and Apple's data export, iCloud
Drive and Photos, is read, Experimental. Every new Microsoft consent asks for the person's own
profile, which Finish's address list needs; a Microsoft connection made before alpha.20 is
connected again to list them. Microsoft 365 and Outlook.com calendars are copied again, built on
Graph's documented calls, and a calendar pass that found calendars and read no event says so in
amber. Gmail mail archived without a label is copied into Archive, and Check counts against
Gmail's own All Mail. What moves from Microsoft 365 says OneDrive and names the online archive. The
grant page says where to open the link before its first button and has a **Copy link** button;
the Cirrux Drive screens say four things in Cirrux's terms; the operator's two support lists come
a page at a time; and the appliance on PGlite no longer fails a pass when two data types start at
once. The release's `bom.json` now lists every package the product runs, and each published image
carries its own SBOM, attached to the release. Underneath, nginx moves to 1.31.10 with five rebuilt
base images, and the managed job runner to pg-boss 12.39.0, whose job schema moves from 46 to 47
when the worker first starts on it: one way, so a deploy to alpha.20 is undone only from the copy
taken before it. alpha.20 adds no migration to either chain. Live runs alpha.18; the owner plans
to deploy alpha.20 there on 2026-11-26, and alpha.19's changes go with it, among them Zitadel
v4.20.5, which is one-way for the identity provider's database.

### Added

- **The last 90 days first, and a migration of only them** (workplan 0170 T1; the owner, 2026-11-24:
  *"yes, plan it as a workplan, 90 days"*). Every first copy of mail, files and calendars now
  copies the last 90 days first, then everything older in the same pass: mail Inbox first, then
  Sent, then the other folders. Contacts and tasks are copied whole, as before. A migration can
  also copy only the last 90 days of mail, files and calendars, and all contacts and tasks, to try
  a destination with fresh data: `recentOnly: true` when it is created, or `{ "recentOnly": {
  "days": 90 } }` in the appliance's mapping file. It can be broadened to everything later
  without starting over (`recentOnly: false`, or the key taken out of the file); a migration of
  everything is never narrowed to 90 days. Nothing outside the window is ever read as deleted. A
  migration of only the last 90 days is not switched over before it is broadened (the owner:
  *"D8: no, not before"*). Both editions run one rule, and the read of a migration says which
  data types have their last 90 days in (`window`). No database change: the window's record is
  kept with the cursors, and the setting in the migration's own override. The sources' own date
  filters and the screens are 0170's other tasks, below; a source without a filter of its own
  lists as before, and the window is applied as items are listed.
- **The mail sources read the last 90 days first** (workplan 0170 T2, for its §4.1). Given a
  window, an IMAP source, Gmail's included, asks the server `UID SEARCH SINCE` the day before it
  and fetches only the messages that search answers, so a window pass no longer downloads the
  headers of a whole folder. The day of margin covers a server that dates mail in a zone as far
  west as UTC-12; the few extra messages are set aside by the sync loop. The cursor such a listing
  returns names its window, so a later full listing never takes it for proof that the older mail
  was seen. Microsoft Graph mail lists in full: its date filter on messages delta stops at 5,000
  messages, Microsoft's own page says, which a 90-day Inbox can pass. Nothing changes for a
  listing without a window.
- **The file sources take the last 90 days first** (workplan 0170 T3, for its §4.2). Given a
  window, Google Drive asks only for files modified since its start; OneDrive, Dropbox, Box,
  WebDAV and an imported archive list as before and keep the files inside the window, and an
  archive item with no date counts as inside it. A windowed listing is never remembered as the
  whole folder, and no cursor that would claim older files as seen is kept. Nothing changes for
  a listing without a window.
- **Calendar sources read the last 90 days first** (workplan 0170 T4, D1 (a)). Asked for a
  window, a CalDAV source (any server, Google, Apple) lists a calendar with a `time-range` from a
  day before its start, plus every recurring series, so a server that does not expand recurrence
  still shows the sync loop a series that began years ago and still recurs; a server that refuses
  any of those queries has its calendar listed whole. The listing gives no cursor, and tasks are
  never windowed. Graph calendars are read whole, and an event plainly over before the window is
  not built (*Microsoft 365 and Outlook.com calendars are copied again*, under Fixed).
  `eventInWindow` now decides D1 (a) from the event itself: DTEND or DURATION,
  time zones (IANA, a VTIMEZONE's own offsets for a Windows name, the widest offsets for a
  floating time or a date), RRULE's UNTIL and COUNT, RDATE, and overrides; what it cannot bound
  is held. The start a CalDAV event carries is read from its own VEVENT, in UTC, no longer a
  VTIMEZONE's 1970 start or the moment it was listed.
- **The last 90 days first, on the screens** (workplan 0170 T5; the owner, 2026-11-24: *"fit in
  UX!"*). *Start a migration* asks **How much?** under the data types: **Everything**, selected,
  whose last 90 days come first and everything older after, or **Only the last 90 days**, to try
  destinations with your current data (mail, files and calendars of 90 days, every contact and task).
  The check screen says the choice again. A migration of only the last 90 days shows a **Last 90
  days** chip beside its stage, reads *Kept in step for the last 90 days.*, is never *Ready to
  switch*, and its Finish step says *After Copy everything* (the owner's D8: *"no, not before"*);
  its page offers **Copy everything**, one way only, behind the confirmation *Copy everything
  older too? What is there stays.* A migration of everything says *Copying your last 90 days
  first.* while they are copied, then *Your last 90 days are in. Older items are still coming.*
  A new guide, *How a migration copies* / *Hoe een migratie kopieert*, in English and Dutch,
  says the order, what a 90-day migration copies, *Copy everything*, and the appliance's
  mapping-file setting. No word *trial* or *proef* anywhere.
- **Grant links for a Microsoft account** (workplan 0171 T3; the owner's decisions D5 (a) and D7
  (a) of 2026-11-24). A grant link can now connect a Microsoft 365 account, personal or work, as
  it has connected a Google account: the person opens the link, presses **Continue with Microsoft
  as** *their account* (*Doorgaan met Microsoft als …*), signs in on Microsoft's own page, and the
  token is stored on their migration and shown to nobody. The grant is bound to the account the
  migration names: Microsoft's answer must come from the sign-in of the organisation it names and
  be meant for this deployment's app, and the named address must be the account's sign-in name,
  its primary address or one of its proxy addresses; for a personal account, its sign-in name.
  Any other account stores nothing and leaves the link working, with *"You signed in as …; this
  link is for …"* (*"U meldde zich aan als …; deze link is voor …"*). A person's link lists each
  account with its own provider and button. Underneath, one provider seam
  (`apps/api/src/routes/grant-providers.ts`) now says which providers a link can connect, and the
  readiness check, the routes and the page ask it, ready for the accounts planned for alpha.21. The
  authorize route is `POST /api/grant/:link/:provider/authorize`, with Google's old address kept;
  the readiness refusal `source_not_google` is renamed `source_not_grantable`. **Every new
  Microsoft consent also asks `openid email profile User.Read`** (D7 (a)): who signed in, and
  their own profile, which Finish needs for the addresses that receive mail. A connection made
  before alpha.20 lacks it until it is connected again. A Microsoft account saved for somebody
  else is saved without a token, and Start waits until their grant brings one. A person's link
  that cannot ask an account because two applications read it names that account's own provider,
  so a Microsoft account is no longer told about Google applications. ADR-0035 is amended
  (the owner, 2026-11-24). No database change.
- **Free space at the destination, checked before Start** (workplan 0171 T9; the owner's decisions
  D3 and D4 of 2026-11-24, both *(a)*). Each Start screen (*Start a migration*'s last step,
  *Review and start*, and the appliance's confirm page) now says, under a migration's count, how
  much there is to copy and how much room the destination has: *"2.0 GB to copy; 5.0 GB free at
  cloud.example.org."* Read live and never stored, from Nextcloud's or any WebDAV server's quota
  (RFC 4331), IMAP's `GETQUOTAROOT` where the server announces `QUOTA` (RFC 9208), JMAP's
  `Quota/get` where the session lists it (RFC 9425), and Cirrux Drive's workspace storage; data
  types that land in the same account are added together against one number. Where the room is
  known and too small, the line says so and Start reads **Start anyway**; where a destination does
  not say, the line says that, with what to check, and Start is allowed. Calendars and contacts
  are not asked. A new read-only route answers it on both editions:
  `GET /api/migrations/{id}/destination-space` on managed, `GET /mappings/{id}/destination-space`
  on the appliance. No database change.
- **Finish reads step 4: the addresses that receive mail, and MX checked on a button**
  (workplan 0171 T10; the owner's decisions D7 (a) and D8 (a) of 2026-11-24). For a mailbox on a
  domain the person controls, step 4 lists the addresses at the old provider that deliver into it
  (*Addresses that receive mail*), read live from Microsoft Graph (`mail` and every `smtp:` proxy
  address) or Gmail's send-as list, each with a tick, *Made at the new provider*; addresses on
  the provider's own domains (`onmicrosoft.com`, `gmail.com`) are left out, and an IMAP or Apple
  source says to check them at the old provider. *Check MX now* asks three public DNS-over-HTTPS
  resolvers and answers one line: MX points at the new provider, still at the old one, at hosts
  for the person to judge, or the DNS servers do not agree yet. The tick stays. Step 4's text is
  split by the kind of address: MX for an own domain, forwarding and the automatic reply for an
  address the provider keeps. Every new Microsoft consent asks `User.Read`, the person's own
  profile; a connection consented before this release says *Not read from Microsoft; reconnect to
  list them.* Two read-only routes on both editions, `GET …/finish/addresses` and `POST
  …/finish/mx-check` (one check per ten seconds per migration). No database change.
- **Apple's data export is read, Experimental** (workplan 0171 T1; the owner's decisions D6 and
  D9 of 2026-11-24). An archive connection whose export is **Apple Data & Privacy** now has a
  reader: iCloud Drive and iCloud Photos from the `.zip` parts Apple delivers, from the folder they
  were put in unopened, or from an extracted copy. The reader finds each service's data by its own
  list of files (`Drive Details.csv` for Drive), never by folder names, and keeps the person's
  folders as they are. It is built on the one export opened so far, so it refuses what it does
  not know: a zip with neither service's list (*"This does not look like an Apple export we
  know"*), fewer `.zip` parts than the person said Apple gave them (an archive connection takes a
  new optional `parts`), and two parts that belong to two different exports. A file is dated by
  the zip itself; Apple's list of dates carries no time zone, so its dates are kept as text beside
  each file and never parsed. Photos are written against Apple's description, not a real export.
  The form's *To be tested* tag and cannot-read line go with the reader; the screen and guide
  sentences for the part count and Advanced Data Protection follow in T2. No database change.

### Changed

- **Image pins moved for alpha.20** (workplan 0119; the owner, 2026-11-24: *"yes on all"*, floors
  waived): the web image's and the public site's nginx `1.31.9-alpine-slim` to
  `1.31.10-alpine-slim@sha256:c293b287…` (nginx 1.31.10-r1, libssl3/libcrypto3 3.5.9-r1, same
  Alpine 3.24 root filesystem); and upstream's rebuilds, same versions, of `postgres:18.7-alpine`
  (`0115267a…`, gosu 1.20; both database builds are now `localhost/postgres:18.7-alpine-8a9f2fb59c72`),
  `node:26.13.1-trixie-slim` (`abe7e5a8…`, Debian 13.8), `gcr.io/distroless/nodejs26-debian13:nonroot`
  (`ffa8a754…`, `libssl3t64` 3.5.9-1~deb13u1, which still carries both OpenSSL CVEs, workplan 0166),
  and Nextcloud `35.0.3-apache` (`2567f3c3…`) and `34.0.6-apache` (`031b30f0…`), on PHP 8.5.13 with
  apache2 2.4.71-1~deb13u1.
- **The two support lists that served every row now come a page at a time** (an outside,
  read-only check, PERF-2; the owner, 2026-11-24: *"page both (Show more) in alpha.20; a plain
  maximum would hide rows from the operator"*; workplan 0006 §P). `GET /support/tenants` and
  `GET /support/retained-invoices` serve a hundred rows a page, by keyset on each list's own order
  with a unique last key, and a `next` cursor to send back as `after`; a cursor that does not parse
  is a `400`. The operator's organisations screen and the screen of invoices kept after an erasure
  show **Show more** only when there is more, so a list of one page looks as before. Every page is
  its own row in the support read log, the later ones too: each is rows the operator chose to look
  at. The API description has the new parameter and fields.
- **What moves from Microsoft 365 now says OneDrive, and names the online archive** (workplan
  0026; the owner, 2026-11-24: *"two promises: YES, change the wording."*). Wording only, no
  new feature. The scope manifest's Microsoft **Files** row said *OneDrive and SharePoint
  libraries*, while the drive source reads only the signed-in account's own OneDrive; it now says
  OneDrive, and **SharePoint and Teams files** is a new *does not migrate* row with the way round
  it: copy the files into your OneDrive first. **Online archive** is a second new row: neither
  mail source reads Exchange's online archive, where Microsoft's default policy moves mail older
  than two years, so move its folders into the mailbox first. The Microsoft guide (English and
  Dutch) gained a *Not yet* section saying both, the site's leaving page lists both rows, and
  the architecture document's §10.2 no longer says the archive is migrated. The manifest's
  version moves to 2026-11-24.
- **The managed edition's job runner is on pg-boss 12.39.0, from 12.38.2, and its job schema moves
  from version 46 to 47, one way** (workplan 0119; the owner, 2026-11-24: *"alpha.20 (advice): yes
  on all"*). pg-boss's migration adds one nullable column, `pgboss.schedule.sent_on`, in one
  transaction under its own lock; the worker runs it when it first starts on 12.39.0, and the
  runner's `PG_BOSS_SCHEMA_VERSION` is 47, so a worker or API of an earlier release refuses the
  migrated schema rather than run on it. The deploy to this release is therefore one-way, which
  `deploy-live.sh` says; the way back is the copy taken before it. No job, queue or schedule of
  ours changes.
- **Grant pages: where to open the link, said before the first button, and a Copy link button**
  (workplan 0140; the owner's hand test on OTA, 2026-11-24). A person's grant page now says
  where to open the link above its account cards, before the first **Continue with Google**, as
  the one-link-per-migration page always did; it had sat under the last card. That line and the
  consent panel's both name Firefox first: *"…copy the link into your favorite browser, such as
  Firefox, Safari or Chrome."* (*"…zoals Firefox, Safari of Chrome."*; the owner: *"Add Firefox
  as first real browser option."*). The page after Google has a **Copy link** button beside
  the progress link (*Link kopiëren*), which says *Copied.* (*Gekopieerd.*), or selects the link
  and says so where the browser does not allow copying; without its script, the page offers no
  button. The grant-link guide and both alpha guides say the same.

### Fixed

- **The appliance on PGlite no longer fails a pass when two data types start at once.** On
  `persistence: pglite` there is one database session. The handle the appliance's status and
  cursor stores were built on sent its statements to that session without waiting for the
  driver's queue, so one could land in the middle of another data type opening its tenant
  transaction: it ran with no organisation set, failed (`invalid input syntax for type uuid`),
  and took that transaction down with it (`current transaction is aborted`). The handle now
  waits its turn for each statement, and a statement sent from inside a transaction's own work
  runs in that transaction rather than waiting for itself. Postgres was never affected.
  Workplan 0016's note of 2026-11-24.
- **Microsoft 365 and Outlook.com calendars are copied again** (workplan 0059 T5; 0141 T2 waits
  on it). A migration from a personal Microsoft account listed its four calendars and found no
  event in any of them, while one held a weekly repeating event and another the year's holidays;
  its mail, contacts and tasks copied. The Graph calendar source stood on two calls Graph v1.0
  does not document: a calendar's `events/delta` (v1.0 has only `calendarView/delta`, with a start
  and an end date) and an event's `$value` with an iCalendar body (that header takes `text` or
  `html`). Its tests mocked both, by call order. It now lists each calendar with
  `GET …/calendars/{id}/events` and `$select`, and reads each series' cancelled and changed
  occurrences from the series master (`cancelledOccurrences`, `exceptionOccurrences`). It builds
  every VEVENT from Graph's JSON: UID from `iCalUId`, times in the organizer's zone as an IANA
  TZID with its VTIMEZONE (Windows zone names mapped by CLDR), all-day events as dates, RRULE from
  the recurrence (To Do's mapping, with UNTIL in UTC for a timed series), EXDATE for a cancelled
  occurrence, a RECURRENCE-ID VEVENT for a changed one, and summary, body as text, location,
  organizer, attendees, busy status, class, categories and the reminder. A series and its
  exceptions travel as one object. A read-only holiday or subscribed calendar is copied like any
  other; one Graph will not list fails that calendar by name instead of listing as empty. Every
  pass lists a calendar whole, so an edit is found by `changeKey` (a series' also by its
  exceptions and cancellations), and an event gone from the listing is reported as removed, for
  the owner to decide as with any source-reported deletion. With 0170's window the listing is
  still read whole and an event over before the window is not built. A guard fails if
  `events/delta` or an event's `$value` comes back, and the tests answer by address, in Graph's
  documented shapes.
- **Calendars found and nothing read from them are said in amber.** The same migration's calendar
  row read a green *Kept in step* and *none found to copy*. When a calendar pass opened calendars
  and read no event, and nothing of them was ever copied, the card's line and the migration
  page's strip now say *4 calendars found, but not one event read from them*, in amber, in
  English and Dutch.
- **Gmail mail archived without a label was never copied** (workplan 0044, the owner's decision
  of 2026-11-24). Over IMAP such a message lives only in All Mail, which the Gmail source
  dropped, so Gmail's own Archive button made mail no pass copied, and the Check passed
  because it counted from the ledger. All Mail is now read last, after every real folder, and
  what no other folder carried is copied into a folder called Archive (the target's archive
  mailbox on JMAP). A sighting there of mail already copied is never a move, a message under
  two labels is copied once and not reported as moved, and mail archived after its copy stays
  where it is, neither a deletion nor a move. Review and start shows Gmail's own All Mail
  count beside what will be copied, and Check the migration compares against it, so a message
  Gmail holds and no pass copied fails the check. The check counts only what arrived before
  the last completed pass started, and one message per Message-ID, so new mail and two
  messages sharing an id never fail it; after the switch, when Gmail can no longer be asked,
  it counts against Ownpace's own record and says so on the screen. A migration of only the
  last 90 days counts only the mail inside its window, as that is all it copies, and mail the
  person chose to leave behind is added to what was recorded (the owner: *"E yes"*), so neither
  fails the check. On an IMAP destination Archive is the folder the server marks as its archive,
  where it has one. A migration started earlier copies its archived mail on its next pass.
- **Four screen findings from the owner's live Cirrux Drive test** (workplan 0160, T2b; the
  owner, 2026-11-24: *"alpha.20 (advice): yes on all"*). A file refused because Cirrux Drive
  already holds one whose name differs only in capitals or accents, or whose name Cirrux refuses,
  is `format_refused` now, a name the destination will not store, and on a Cirrux migration the
  Failures page says so in Cirrux's terms instead of *"The destination refused to accept
  this. Common causes are no space left…"*. After *Disconnect Cirrux Drive*, *Live progress*
  names the row's own button, **Connect Cirrux Drive**, where it said *Reconnect or Replace
  credentials*. A delete pressed while deleting by hand is off says so in the reader's words and
  points at the switch above, where it showed the appliance's *"Set `allowApplyDeletions: true`
  in its config"*. And a changed file whose copy was deleted in Cirrux Drive for good is
  reported as gone from the target (workplan 0168 B2), not thrown: the throw made the copied row
  a failed one, so *Live progress* stopped counting the copy and counted a failure more. The
  failure queue names the destination's kind (`targetKind`) beside its source's.

### Security

- **The release's `bom.json` lists every package the product runs** (workplan 0006 §Q; SBOM-1,
  from an outside, read-only check). Security Scan built it with `cyclonedx-npm`, which reads only
  the root `package.json`, so alpha.18's SBOM lacked 56 production packages the apps import
  (`jose`, `helmet`, `pg-boss`, `axios`, `@mollie/api-client` and `react-router` among them) and
  marked none of its dev tooling as dev. It is now built by `pnpm sbom` from the lockfile: every
  workspace project, a license on every component, dev-only packages marked `scope: excluded`.
  A new step after it, `scripts/sbom-complete.mjs`, fails when a package in pnpm's production set
  is missing from `bom.json` or marked dev.
- **Every published image carries its own SBOM, and the release carries a copy of each** (SBOM-1,
  the owner's decision of 2026-11-24, after an outside, read-only check compared the release's SBOM
  with its own). `bom.json` is made from the lockfile and lists no operating-system package of the
  images. `ownpace-api`, `-web`, `-selfhost` and `-worker` are now built with a BuildKit SBOM
  attestation beside their provenance, from a generator pinned by digest
  (`docker/buildkit-syft-scanner:1.12.1`): SPDX, listing the Debian packages of the distroless
  runtime (Alpine's under web) and the npm packages installed in the image. Each build reads it
  back from GHCR by digest, every push to `main` keeps the files with the run, and a release tag
  attaches eight next to `bom.json`, `ownpace-<image>-<version>.linux-amd64.spdx.json` and
  `….linux-arm64.spdx.json`; one that cannot be read fails the run. Release's verify refuses a
  release from alpha.20 on without each file, or with one that lists no OS package or names
  another index than the version tag's. An image's SBOM cannot see inside a bundled JavaScript
  file; `bom.json` can (docs/release.md §3).

## [0.2.0-alpha.19] - 2026-11-24

The managed edition takes any CalDAV, CardDAV or WebDAV server as a source: *Start a migration*
and the *Any server, by protocol* lane offer **Calendar server (CalDAV)**, **Contacts server
(CardDAV)** and **File server (WebDAV)** beside IMAP, each labelled **Experimental** until a real
run proves it, and a Nextcloud is left through these three. A migration that stops at an address
inside this service's own network now says, in our own words and no longer as the provider's
message, to replace the server address on the Accounts page, after which the pass carries on where
it stopped. The **Test** button and the sharing checklist no longer name that network. On
*Where does it go?*, a line under *I am also changing my email address* says to tick it only when
leaving an email address of one's own behind. A pass the job runner retried counts as one sync
operation in the billing usage and in what an invoice freezes; `operator.sh leave` records a
removal without the address; and contacts reach a Stalwart v1.2.0 server over JMAP, whose answer
to `ContactCard/parse` the writer now reads. Underneath, the test mail server runs Stalwart
v1.2.0's Alpine build, which live never runs; pnpm moves to 11.29.0; and the code comments,
refusals and docs that still described Trigger.dev describe the `worker` service on pg-boss, whose
containers the capacity rehearsal's sample now measures. The identity provider moves to Zitadel
v4.20.5, whose one change is in login v2, which does not run here; the move is one-way for the
identity provider's database. In CI, the migration lint moves to Atlas v1.4.1, the
migration report to squawk 2.74.0 and the workflow audit to zizmor 1.33.1. alpha.19 is not
deployed to live: on 2026-11-24 the owner decided to tag it without deploying it, and to deploy
alpha.20 to live on 2026-11-26. Live stays on alpha.18, deployed there one-way on 2026-11-24 at
14:37:44 UTC, and alpha.19's changes reach live with alpha.20's deploy. alpha.19 adds no migration
to either chain.

### Added

- **CalDAV, CardDAV and WebDAV sources on the managed door** (workplan 0169; the owner's decision
  of 2026-11-24: *"yes to all, build them. But dont add the nextcloud as source card, add only
  the generic cards as source."*). Three source cards in the *Any server, by protocol* lane beside
  IMAP, and three tiles on *Start a migration*: **Calendar server (CalDAV)**, **Contacts server
  (CardDAV)** and **File server (WebDAV)**. Each takes a host and a port, or a DAV base URL, and a
  login, carries only its protocol's data types, and is labelled **Experimental** until a real
  run proves it. The create route accepts the three as source types and still refuses
  `nextcloud`, which stays a destination card only; a Nextcloud is left through these three. The
  worker builds them with the DAV connectors the appliance has used since workplan 0007, Test
  lists each one's calendars, address books or folders, and every host typed for them passes the
  same check against addresses inside the service's own network as an IMAP source or a DAV
  target. The permission report reads a WebDAV source's shares at the base URL it was given, and
  no longer calls a plain WebDAV server a Nextcloud. No database change: the three kinds have
  been allowed on a connection since the first migration, for the DAV targets. The DAV guide, in
  English and Dutch, has a section for each. Answers 0141's open question 9 with (b).

### Changed

- **The identity provider moves to Zitadel v4.20.5** (workplan 0119; the pin watch's #1934), from
  v4.20.4. Its one commit after v4.20.4 is in login v2, which does not run here, so nothing the
  stack runs changes: per platform its images keep v4.20.4's base layers, and the binary's differs
  by what a new version string makes. The OTA instance's database was dumped by hand before E2E
  (managed) applied it there, and live takes it with alpha.20's deploy.
- **The Test answer and the sharing checklist say less about an address this service will not
  connect to** (workplan 0136; the owner, 2026-11-24: *"yes, follow-up"*). Where they named this
  service's own network, the **Test** button on Accounts now says *"We did not connect to that
  address. Enter an internet address of the server."* (*"Geen verbinding gemaakt met dat adres. Vul
  een internetadres van de server in."*), and a share the checklist could not apply says *"We did
  not connect to the new system's address, so nothing was shared. On the Accounts page, enter an
  internet address of the server."* The OTA stack and a test box may still list test servers of
  their own on a private network in `OWNPACE_REACHABLE_HOSTS`, by name; the E2E (managed) gate keeps
  such a name, and live's list stays empty (`docs/managed-bring-up.md`).
- **pnpm 11.29.0** (workplan 0119; the pin watch's #2088), from alpha.18's 11.28.13, in
  `package.json`'s `packageManager`, which CI and the images read. npm published it on 2026-11-22
  at 13:58 UTC; it is taken inside its three-day floor, on the owner's word of 2026-11-23:
  *"Pull pnpm, zizmor and squawk earlier. I waive unneeded days/waiting."* `pnpm install`, frozen
  and not, leaves the lockfile as it was. pnpm 12 is npm's latest; a new major is the owner's call.
- **CI's migration lint moves to Atlas v1.4.1** (workplan 0119), from alpha.18's v1.4.0. Docker
  Hub published it on 2026-11-19 at 22:40 UTC, and it is taken after its three-day floor. Each
  architecture is checked by the SHA-256 of `/atlas` in the release's community image on Docker
  Hub. v1.4.1 is v1.4.0 relabelled: the same upstream commit, build date, Go, flags and
  dependencies, in a file of the same size; only the version it prints differs. Nothing deployed
  changes.
- **CI's migration report moves to squawk 2.74.0** (workplan 0119; the pin watch's #1671), from
  alpha.18's 2.73.0. npm published it on 2026-11-23 at 00:26 UTC; it is taken inside its three-day
  floor, on the owner's word of 2026-11-23: *"Pull pnpm, zizmor and squawk earlier. I waive
  unneeded days/waiting."* Each architecture is checked by the SHA-256 of the `squawk` binary in
  squawk's own npm package for that build, whose 2.73.0 gives, byte for byte, the sums pinned
  before. Over every file of both migration chains it reports what 2.73.0 reported, line for line.
  The report fails nothing, and nothing deployed changes.
- **The workflow audit runs zizmor 1.33.1, moved on purpose from 1.32.0** (workplan 0119; the pin
  watch's #1671). `zizmor.yml` pins it by tag and index digest, read on ghcr.io on 2026-11-23.
  PyPI lists the release on 2026-11-22 at 22:26 UTC, so it is taken inside its three-day floor, on
  the owner's word of 2026-11-23: *"Pull pnpm, zizmor and squawk earlier. I waive unneeded
  days/waiting."* 1.33.0 adds one audit, `unsafe-checkout`, which flags `actions/checkout` given
  `allow-unsafe-pr-checkout`, and `dependabot-cooldown` now reads every Dependabot entry, where
  1.32.0 stopped at the first that waited long enough, and each `semver-*-days` an entry sets;
  1.33.1 reads a job whose `services:` is an expression. On this tree 1.33.1 finds nothing, as
  1.32.0 does, in the same nineteen files, and its auditor persona reports the same 32 findings.
  `a-workflow-zizmor-would-flag` now holds each `semver-*-days` a Dependabot entry sets to the
  three days as well. Nothing deployed changes.
- **The box for changing an address says when to tick it** (workplan 0168; the owner,
  2026-11-24: *"yes to all, build them"*). On *Where does it go?*, *I am also changing my email
  address* (*Ik krijg ook een ander e-mailadres*) names the email address. One line under it says
  to tick it only when leaving an email address of one's own behind, and a screen reader reads it
  with the box; *Why?* opens the rest: an old company's domain as the example, that the next step
  asks what replaces it in contacts, calendars, tasks and shares, and that mail and content are
  never changed. The page of address changes says the same last sentence, in the owner's Dutch:
  *"Mail en inhoud worden nooit gewijzigd."*

### Fixed

- **Text that still described Trigger.dev in the present tense** (workplan 0167, after T9). Code
  comments in the API, the worker, the packages and the deploy scripts now say what runs since
  alpha.18 (pg-boss, in the `worker` service) and no longer point at files T9 removed, and the
  identity provider's pin-watch issue no longer says the gate drills Trigger.dev's database.
- **Refusals that sent the operator to a script T9 removed** (workplan 0167, after T9). The
  worker's refusals without `APP_DATABASE_URL` or `SYSTEM_DATABASE_URL` (the per-tenant jobs' pools,
  the sync tick, retention and the purge) now say the worker service carries it and the bring-up
  readies the system role first, where they said `set-task-env.sh` uploads it; a pass's refusal
  without a Cirrux client says to set `CIRRUX_OAUTH_CLIENT_ID` in `.env` and bring the stack up
  again. `deploy-live.sh`'s refusal of a listed host, the smoke's refusal of an API on another Node
  and `setup-zitadel.sh`'s advice on a provider that cannot be reached no longer name Trigger.dev's
  tasks, their base image or their account.
- **The JMAP contact writer reads Stalwart v1.2.0's answer to `ContactCard/parse`** (workplan 0166
  T9). v1.2.0 maps each blob id to the list of cards the blob holds, where v1.1.1 mapped it to the
  one card; spread into the `ContactCard/set` create, the list was refused as `invalidProperties`.
  The writer reads either shape and takes the card with the contact's own UID, refusing a blob
  whose cards do not say which one it is. Its refusals now name the properties a server refused.
- **The capacity rehearsal's sample measures the workers, not the runners alpha.18 removed**
  (workplan 0143 T9). `rehearse-capacity.sh --sample` counted `runner-*` containers, which no stack
  starts since alpha.18, so every line read `tasks=0`. It now reads every stack's `worker`
  container and its memory, where each pass runs, and this stack's passes in flight, as the tick
  counts them; `docs/performance.md` says how the sitting sets the caps since T9.
- **Docs that still described Trigger.dev in the present tense** (workplan 0167, after T9).
  `docs/deployment.md` names the `worker` service on pg-boss where it named the plane and the
  tasks' prebuilt base; the incident runbook's scheduled-syncs row and the breach procedure's
  hard stop and run records name `operator.sh jobs` where they named Trigger.dev's dashboard;
  and the cutover and owner-test runbooks, `docs/release.md`, the self-host quickstart and
  README and the ledger's README no longer name a removed runner, mode or step. Dated and
  comparing mentions stay.
- **The sync count counts a retried pass once** (workplan 0121, after 0167). On pg-boss each
  attempt of a pass opens a run row of its own, so a pass that failed once and was retried
  counted as two sync operations in `/api/billing/usage` and in what an invoice freezes. The
  count now goes by the job, `orchestrator_ref`; compute hours still count each attempt's
  seconds, and no price reads the count. The owner, 2026-11-24: *"count a retried pass once, in a
  small alpha.19 PR: yes."*
- **`operator.sh leave` records a removal without the address** (workplan 0139). Its
  `member.removed` record, kept in the organisation's `audit_log` until the organisation is
  erased, carried the address of the platform operator it removed beside their subject. It now
  names the subject, the membership's id, role and status, the door and whether the organisation
  was left empty, and no address, as the Team page's removal does (0135 T8). Nothing read the
  address: the strays duty reads the subject. The undo the script prints for an organisation it
  leaves empty still names it, on the terminal. Records written before keep it until their
  organisation is erased, and the audit export gives it as a pseudonym.
- **An address this service will not connect to is said as ours, with the way out** (workplan
  0136). On managed, a host a tenant gives us is refused when it is inside this service's own
  network, and that refusal had no failure category: it read `unknown`, so a migration's screen
  called our own sentence *"the provider's own message"* and offered *Send it to us*. The refusal
  now states a new category, `internal_address`, which travels on the error and along its
  `cause`. The screen says, in the owner's Dutch, *"Geen verbinding gemaakt, pas het serveradres
  aan. Druk op de pagina Accounts op Inloggegevens vervangen en vul een internetadres van de
  server in; daarna wordt verdergegaan waar gestopt was."*, with *Open Accounts* beside it on
  the progress strip, and nothing of what is inside this service. Like the other refusals that
  need a person, a failing migration is asked less often until somebody acts. The API answers the
  failure *"We did not connect to this address."*, without the host. Rows recorded before keep
  their category until the next pass.

### Security

- **The test mail server runs Stalwart v1.2.0's Alpine build** (workplan 0166 T9; ADR-0022, the
  owner's decisions of 2026-11-23: *"Stalwart: in alpha 19"*, then *"Pick stalwart v1.2.0, since
  it's part of our test/dev setup. Not part of our own pace solution."* and, on its three-day
  floor, *"v1.2.0 now (waive)"*). Development, the integration tests, both E2E workflows and the
  OTA demo start `stalwartlabs/stalwart:v1.2.0-alpine`, every copy by that tag and the digest of
  its index (`2b7dfee6…`). The base moves from v1.1.1's Debian 13.7 to Alpine 3.24.4: no krb5, and
  zlib 1.3.2-r1, where the Debian build lacked Debian's fixes for its krb5 libraries and `zlib1g`
  (CVE-2026-85091). It runs as the same user, uid and gid 2000, with the same entrypoint, command,
  volumes, ports and healthcheck, and keeps v1.1.1's database schema (version 7) with no
  migration, so the OTA demo's volume, which v1.1.1 wrote, opens as it was: no reset. Docker Hub
  published it on 2026-11-23 at 18:25 UTC; CONTRIBUTING.md's three days are waived for this test
  image alone, on the owner's words above. stalwart-cli stays at v1.0.14, which reads v1.2.0's
  schema. Live never runs this image.

## [0.2.0-alpha.18] - 2026-11-23

Self-hosted Trigger.dev leaves the managed edition: every job has run on pg-boss since alpha.16,
alpha.18's bring-up removes the stopped plane's containers, and its volumes go only by name, with
`remove-trigger-plane.sh --yes`. The step *Your new address* comes by itself for Microsoft's,
Apple's and Yahoo's addresses and for the Dutch and Belgian providers', for every
`.onmicrosoft.com` address, and when the new account's login is on another domain. A new address
reaches `SENT-BY`, `DELEGATED-FROM`, `DELEGATED-TO` and `MEMBER`, an event already over keeps its
addresses, and a copy that cannot be guarded, or that was changed in the old account after the
switch, is counted apart and no longer holds the switch. The site has an accessibility statement
in English and Dutch, and the privacy policy, still version 1.0, says how a request for access is
logged. Log lines no longer carry a database error's values, a mail server's refusal or an address
change's key; a DAV server's answer is read in time linear in its length; each CI run makes its own
test passwords; and Dependabot's npm group moves imapflow, nodemailer and undici. Live's deploy
from alpha.17 is one-way: ledger migration 0075 adds a column.

### Added

- **An address change says whether its own person confirmed it** (workplan 0168, its follow-ups).
  Each row of `/api/address-changes` carries `confirmedByThePerson`, true when the person confirmed
  it through their own link, and the team screen reads it: a confirmation by somebody whose name
  is said as the person's now reads *Confirmed by ‹name› for ‹person›*. Always false on the
  appliance, which has no person.
- **An accessibility statement on the site, in English and in Dutch** (workplan 0145 T9 (b)):
  `accessibility.html` and `nl/toegankelijkheid.html`, linked from every page's footer, from
  under the app's sign-in page, from its menu, and from the foot of a grant link's page and of a
  progress link's page, where the managed service also links its privacy policy (an appliance,
  its owner's service under their own policy, does not). It says
  the app aims for WCAG 2.2 level AA and does not yet meet it in full, that no independent audit
  has been done, what it covers (the site, the app at app.ownpace.eu with the pages a link opens,
  and the appliance's same screens), what 0145 and the screen sweep (0159) did, the gaps still
  open (a new screen is not announced; *Check*'s help is a hover text), what has not been
  checked (VoiceOver and TalkBack, 200% zoom, in-app browsers, axe and WebKit in CI), and to write
  to support@ownpace.eu, answered within five working days, as the privacy policy says. Its
  *Last reviewed* date is held to the last twelve months by
  `site/an-accessibility-statement.unit.test.ts`. The owner read both texts and chose to publish
  them as they are.

### Changed

- **`OWNPACE_JOB_RUNNER` keeps its reader, and an old `.env` fails loudly** (workplan 0167 T9).
  Unset, empty or `pg-boss` runs; `trigger` is refused by the bring-up, the deploy, the API, the
  worker and `operator.sh` in one sentence: *"OWNPACE_JOB_RUNNER is "trigger", but Trigger.dev was
  removed in alpha.18, so remove the key from the .env or set it to "pg-boss"."* Any other value is
  refused as before.
- **The bring-up's phases are `preflight env data demo plane app smoke`.** The new `plane` phase
  removes what is left of the plane's containers on the stack, by their Compose labels, and never
  a volume; the smoke checks that no container of the plane is left, at its start and its end.
- **The plane's volumes go only by name, on the owner's word:** `deploy/compose/remove-trigger-plane.sh`
  lists them, says what `--yes` would remove, and with `--yes` removes the eleven volumes and three
  networks of this checkout's project, and nothing else; it refuses while a plane container is left
  or the switch says `trigger`. E2E (managed) runs it on the OTA stack after each bring-up; on live
  it is the owner's step after alpha.18 is proven (docs/managed-bring-up.md, "Trigger.dev's plane,
  removed").
- **The gate's restore drill is the identity provider's database:** `dump-idp.sh --drill` dumps
  it, restores the dump into a database of its own and compares its table counts, in place of the
  drill of Trigger.dev's database.
- **`copy-before-update.sh take --trigger` is refused**: there is no task runner's database to
  copy. A kept copy that holds one keeps it, is deleted and expires as any copy, and nothing
  restores it. `rotate-db-passwords.sh --with-trigger-stores` is refused the same way.
- **Live's deploy from alpha.17 is one-way.** alpha.17's `deploy-live.sh` takes the copy
  without `--trigger`, notes that the release removes the plane from `managed.yml` (its volumes
  stay), and finds no changed pin it compares; ledger migration
  `0075_the_copy_left_after_the_switch` (below) makes the deploy one-way, so its way back is the
  copy the take makes before the checkout.
- **The API says a jobs producer that never started when it closes it** (workplan 0163). Closing
  the API's pg-boss producer while its start had failed dropped that failure without a word; the
  press that made it was handed the failure, and the close now logs it once, at warn, through
  `loggableError`, and stops nothing. Two other places an outside, read-only check named keep
  their behaviour in plainer code: the appliance's queue of address-change writes keeps their order
  with `Promise.allSettled`, and Cirrux's request for part URLs is written with `await`.
- **The step *Your new address* comes by itself for Microsoft's, Apple's and Yahoo's addresses,
  and for Ziggo's, KPN's, Telenet's and Proximus's, not only for Google's** (workplan 0168;
  ADR-0055). `NOT_TAKEN_ALONG` holds 154 domains, each group beside the provider's page it was
  read from on 2026-11-23. Microsoft and Yahoo publish no list of their country forms
  (`hotmail.nl`, `live.be`, `yahoo.de`, …), so most of those rest on Thunderbird's ISP database,
  and say so. Each domain is matched whole, so `hotmail.example.com` proposes nothing; a domain
  whose provider lets the address be kept, for a fee or for a while, stays on the list, since the
  step only proposes. The Microsoft guide keeps *I am also changing my address* for any address
  the step does not recognise.
- **A new address reaches `SENT-BY`, `DELEGATED-FROM`, `DELEGATED-TO` and `MEMBER` too, and an
  event that was already over keeps every address** (workplan 0168; ADR-0055, amended; the owner,
  2026-11-23: *"yes, since the new address will control the new events. Though perhapse we need
  not change past-events we migrate."*). In an event or task whose organiser is in the table or is
  the account's own, an old address in those parameters gets the new one, each value of a list in
  its own quotes and scheme spelling; an invitation from outside keeps them, as it keeps its
  guests. A calendar object that was over at the migration's start, when the migration was made,
  is copied as the source has it and records no address digest, so nothing waits for it: an event
  that ended before it, read in its own time zone (a floating time in UTC); a series whose `UNTIL`
  or `COUNT` was spent, never one without an end, and not while an added date or a moved instance
  is still to come; a task completed or cancelled before it, by its `COMPLETED` time, else by when
  it was last changed, so a task finished later keeps the new address; a journal entry dated
  before it. Dates that cannot be read are not over, so such an object changes, as every one did
  before. A copy of a
  past event that alpha.17 changed goes back to the source's bytes on the next pass, which reads
  each calendar again once (past a data type's cutover, after *Apply the new addresses here too*).
  *Your new address* and the Google and Microsoft guides say so in English and Dutch, and the
  managed gate seeds a past event whose copy must be the source's bytes.
- **The privacy policy says a request for access is logged by its reference** (§4.5, both
  languages, still version 1.0; workplan 0168). The log names a request and our decision on it by
  the request's reference since #2077, never by the address it gives, and the policy now says so.
  It also says in words what a comment beside it kept for the next version: the sign-in service
  logs the address a person registers with when they arrive from the mail that grants them access.
- **Copies that cannot be guarded no longer hold the switch** (the owner's decision of 2026-11-23;
  workplan 0168; ADR-0055, amended). A copy with no version to guard a rewrite keeps the old
  address, since no pass and no press changes it, and a verification sample made only of such
  copies held the cutover for good. Verification now checks such a copy as a plain copy, which
  must still equal what was copied, counts it apart and never holds the cutover on it alone. The
  Check page, the confirmed list, the migration's page and the report say *N items keep the old
  address, because the new system offers no safe way to update them*, in English and Dutch. An
  item truly waiting for a pass or the press still holds as before.
- **After the switch, a copy changed in the old account is left, and said as left** (the owner's
  decision of 2026-11-23, option (b); workplan 0168; ADR-0055, amended). Past a data type's
  cutover a change at the old account overwrites no copy, so the press never rewrites such a copy,
  yet one whose address rows moved too was counted as waiting for it. A pass now records it as
  left (ledger migration `0075_the_copy_left_after_the_switch`, additive), and the confirmed list,
  the migration's page, the Check page and the report count it apart, *changed in your old account
  after the switch, not updated*, in English and Dutch. It never counts as waiting, the press never
  claims it, and it holds nothing.
- **The step *Your new address* asks by itself when the new account's address is on another
  domain, and about every `.onmicrosoft.com` address** (workplan 0168; the owner's decisions of
  2026-11-23: *"(b) Ask if login differs"* and *"Yes, any .onmicrosoft.com"*). An old address that
  is not on the list is asked about when the new account's login is an address on another domain,
  never when that login is under `onmicrosoft.com`, and the step says the new address is on
  another domain, with *Choose No if ‹new› is only temporary, until your own domain moves.*, in
  English and Dutch. No answer is chosen for the person; a login on the old address's own domain
  asks nothing new, and *I am also changing my address* works as before. Beside the list of whole
  domains, one rule names Microsoft for any host under `onmicrosoft.com`, a Microsoft 365
  tenant's own domain, read on whole labels, so `notonmicrosoft.com` and `onmicrosoft.com`
  itself are not. The Microsoft guide, in both languages, no longer sends anybody to the box for
  an `.onmicrosoft.com` name, says when the step asks by itself, and names the country domains
  local versions, as the owner worded the Dutch.

- **The npm minor-and-patch group, 6 updates** (workplan 0119; Dependabot, #2086): at run time
  imapflow 2.12.2 and nodemailer 10.6.1 for the connectors, and undici 8.13.0 for the managed
  edition's check of the hosts it is asked to reach; in the web bundle `@tanstack/react-query`
  5.108.2 and lucide-react 1.77.0, with `@tanstack/react-query-devtools` 5.108.2, whose styles no
  longer come from goober. All six are past the three-day floor; taken after CI and E2E
  (self-hosted, on Postgres and on PGlite, and managed) were green on it.

### Removed

- **Self-hosted Trigger.dev, from the managed edition** (workplan 0167 T9; ADR-0054). The owner,
  2026-11-23: *"i will remove trigger.dev, but the machine runs OTA and managed, so both have to be
  move out of triggerdev."* alpha.16 moved every job to pg-boss and kept the plane stopped as the
  way back; alpha.18 removes it. Gone: the `@trigger.dev/*` packages and the `trigger.dev` CLI (and
  the pnpm overrides and release-age exclusions only their dependencies needed), the task wrappers
  in `apps/worker/src/jobs`, `trigger.config.ts`, the task image and its base
  (`apps/worker/task-image`), the API's Trigger.dev client paths; in `deploy/compose/managed.yml`
  the eleven services of profile `trigger` (trigger-db, trigger-redis, trigger-api, clickhouse,
  trigger-registry, trigger-docker-proxy, trigger-supervisor, minio, minio-init, trigger-tls,
  trigger-tls-init), their three networks, their volumes and every `TRIGGER_*` key; the scripts
  that only served the plane (`deploy-tasks.sh`, `set-task-env.sh`, `trigger-version.sh`,
  `trigger-credentials.sh`, `plane-tokens.sh`, `plane-limit.sh`, `reset-trigger.sh`, the login
  helpers, the supervisor, ClickHouse, Redis, Caddy and socket-proxy configuration); the bring-up's
  phases `trigger`, `account`, `login` and `tasks`; the images `ownpace-task-base`, the socket
  proxy, Caddy and Redis from `images.yml`, Security Scan and Dependabot; the pin watch's rows for
  Trigger.dev, ClickHouse and the tasks' Node and base, which close their issues once; E2E
  (managed)'s `job_runner` input, its Trigger.dev drill and its `TRIGGER_*` environment.

### Fixed

- **A copy deleted on the new system is counted as gone, never as the owner's edit and never made
  again** (workplan 0168, found on the way; ADR-0055, amended). A rewrite of a JMAP file that was
  no longer there threw, so the item failed and its retry made the file again. A DAV rewrite
  refused with 412 was always read as an edit, though `If-Match` is refused the same way when
  nothing is there, so a copy the person deleted was marked as theirs and never reported missing.
  One HEAD now tells the two apart, and a HEAD that cannot say fails the item and writes nothing.
- **A rewrite that failed is retried as that rewrite** (workplan 0168, found on the way). Only a
  failed address rewrite was; a failed rewrite of a change at the old system took the create path
  on its retry, which adopted our own copy as the target's, so later changes never reached it, or
  made a deleted one again.
- **Recording a copy's source version no longer counts it as copied again on Billing** (workplan
  0168, found on the way). A copy from before the version column, seen unchanged, had its version
  stored by the path that also stamps the copy's last write, which the usage meter reads, so it
  counted again, at its whole size, in that month. Only the version is written now.
- **A change to the account's own addresses reaches its events** (workplan 0168, found on the
  way). They decide whether an event's guests change, but a calendar's cursor was stored under the
  address table alone, so a source that lists only what changed never read those events again.
- **A copy with no version to guard its new address is said as left, never as waiting for the
  next pass** (workplan 0168, found on the way). No pass and no press rewrites such a copy. The
  confirmed list's row now says `unguarded`, verification counts it apart and warns about it in
  its own words in English and Dutch, and a sample of only those copies is no longer told to
  check again after the next pass.
- **The appliance's answer to *Apply the new addresses here too* for a migration it does not
  hold has a sentence**, in English and Dutch, as managed's has (workplan 0168, found on the way).
- **A database fault no longer writes a person's details into the server log** (workplan 0168).
  Every route logged a failed statement's whole error beside its reference, and the drivers put
  the statement's values in it: Postgres's `detail` quotes the key or the whole failing row
  (`Key (email)=(…) already exists.`), a data exception's message quotes the input it refused,
  PGlite adds the statement's `params`, and Drizzle repeats them in its message and stack.
  `loggableError` now leaves those out of what it logs, as it already left out a request's body.
  The rest of the message, the error's code, its table, column and constraint names, the statement
  up to its first literal and the chain of causes still say what failed and where.
- **Every log line prints a database error without its values, not only a route's 500** (workplan
  0168). The shared `log` reads every error it is handed through `loggableError`, at every level, so
  the places in the API, the job worker and the appliance that log an error themselves, and the job
  runner's own error lines, print it the same way. The appliance answers a request it fails on with
  a sentence and a reference, as the API does, instead of the error's message, which for a database
  error carried the statement's values; the reference is in its log line and on its log page.
- **An access request, an invitation and a mail that could not be sent are logged by id, not by
  address** (workplan 0168). An outside, read-only check found the requester's, the invitee's and a
  mail's recipient's address in the log lines themselves. Each line now names the access request or
  the invitation by its id, or what the mail was about; a second knock while a request is still
  open names nobody, since nothing on that anonymous path can read the queue for its id.
- **A database error's own message says no value, so a line that writes it into its own text
  prints none** (workplan 0168). Lines in the API, the job worker and the appliance that write
  `${err.message}` into their text hand the log a string it cannot read again, and Drizzle's message
  ends `params: <values>`. The ledger now throws a database error without them where it leaves the
  ledger: every Drizzle statement's failure, on `pg` or PGlite, and every statement its drivers send.
  The error keeps its class and `code`, a Drizzle error's `cause` is still the driver's error with
  its `code` and `constraint`, and the original is kept behind it. `pg` used without the ledger, by
  the job runner and pg-boss, the operator's commands and the measuring tool, is not read so; only a
  data exception's message can carry a value there.
- **A mail server's refusal is logged without the address it refused** (workplan 0168). nodemailer
  names the recipient in the server's reply, which it also appends to its message, and in `rejected`
  and `rejectedErrors`, and the mail channel logs that error beside its line. `loggableError` now
  drops those lists and an `envelope`, and writes `[redacted]` for every address in the reply and
  the message, keeping the error's code, status and command.
- **The appliance's line for a request that failed keeps its path as the API's access log does**
  (workplan 0168). A row of the address changes is named by its old address,
  `/address-changes/<key>`, and the line printed it; it now writes `:key`, and a query string as
  `?...`, by `loggableUrl`, which moves from the API into `@openmig/shared`.

### Security

- **A DAV server's answer is read in time linear in its length** (workplan 0163, 2026-11-23). The
  CalDAV and CardDAV readers, the 207 reader the DAV targets share, the reading of a DAV server's
  refusal, the Google sync measurement and the DAV target probe took an element out with a pattern of
  the shape `<name…>([\s\S]*?)</name>`. On an answer that opens the element many times and never
  closes it, that pattern scans from every opening tag to the end: time quadratic in the answer's
  length, with nothing capping it. Crafted answers under 1 MB held a test for 15 to 94 seconds
  where they now take milliseconds. The server is whatever host a person names, so a hostile one
  could hold a worker that long. They are now read a tag at a time (`elementsIn`, in
  `@openmig/shared`), and what each reader finds in well-formed tags is unchanged.
- **The guides' table reader no longer slows on a long run of spaces.** The delimiter-row pattern
  had two `\s*` side by side at its end. It read only the guides the web app ships, so this is a
  fix in kind, not one anybody could reach.
- **Three more patterns no longer build a regular expression from a value**: a calendar
  invitation's `CN` and `EMAIL`, a mail header by its name, and a WebDAV error's conditions by the
  root's prefix. Each was linear and reads as before.
- **No workflow names a password any more; each run makes its own** (workplan 0163, Status of
  2026-11-23). An outside, read-only check found nine in the pipeline files: six for E2E
  (self-hosted)'s throwaway Stalwart, Nextcloud and Postgres, two for the image workflow's database
  build check, and the password of the demo's mail source on the OTA stack. Each was a test
  credential, not a credential to anything real, but each run now makes its own at random, masks
  it and hands it on through `$GITHUB_ENV`. The demo's mail source keeps its data between runs, so
  its password is rotated: the nightly gate sets a new one on the account at each bring-up, and the
  old one no longer opens it. `setup-stalwart.sh` reads `STALWART_SOURCE_PASSWORD` and
  `STALWART_TARGET_PASSWORD`, and `deploy/compose/dev.yml` reads `NEXTCLOUD_ADMIN_PASSWORD`; each
  keeps its old value as a developer's default. A guard fails any workflow that sets a credential
  to a literal.
- **The test mail server's krb5 and zlib findings wait for Stalwart's next release; the Dockerfile
  rules an outside check read stay as decided** (workplan 0166 T9; docs only). An outside,
  read-only check of 2026-11-23 reported a high vulnerability with a fix in the Stalwart image the
  integration tests and E2E (self-hosted) start. Today's image scan agrees: Debian's krb5 libraries
  and `zlib1g` in `stalwartlabs/stalwart:v1.1.1` have fixes. No Stalwart release after v1.1.1
  and no rebuild of it exists yet, so the pin cannot move by ADR-0022. The owner's answer of
  2026-11-23, *"Stalwart: in alpha 19"*, keeps it at v1.1.1 in alpha.18: its move, to Stalwart's
  next release or to `v1.1.1-alpine`, is alpha.19's. Live never runs this image. hadolint's rules on the GoAccess, PgBouncer and Postgres Dockerfiles stand: no
  exact apk versions (the owner's answer of 2026-11-19), the pooler's two `USER` lines named as
  upstream names them until that build goes, and no image `HEALTHCHECK` where compose gives the
  probe.

## [0.2.0-alpha.17] - 2026-11-23

A person who leaves an address they cannot take along, a Gmail address for one, now declares the
new one once, for themselves or for others moving with them: in the step *Your new address* of
*Start a migration*, on the person's and the team's pages, or through their own grant or progress
link. Confirmed, the change reaches the copies of their contacts, events and tasks and the Sharing
checklist's grantees, never their mail; each change is in the audit log by reference, and the
privacy policy, still version 1.0, says so. The job worker runs at most `MAX_PASSES_IN_FLIGHT` + 2
runs at once, and its memory limit follows: 4,352 MB at 6, where alpha.16 sized 6,400 MB. nginx
moves to 1.31.9, with Dependabot's npm group and jest-dom 8. Live's deploy from alpha.16 is
one-way: ledger migrations 0071 to 0074 and managed migration 0063 add the address changes'
tables and columns.

### Added

- **A new address for one you cannot take along: declared once, applied to contacts, calendars and
  shares, never to mail** (workplan 0168; ADR-0055). An organisation keeps one table of address
  changes, old address to new, proposed or confirmed (`/api/address-changes`; on the appliance
  `/address-changes`, one table for every tenant, with `address-changes.json` in the config
  directory as the Organisation door). Only an owner or an admin writes it; a person confirms or
  sends back their own row, on their page or through their grant or progress link. Every write is
  in the audit log under a reference, never by address; both access logs write `:key` for the old
  address; a table holds at most 300 rows; Support sees counts only. *Start a migration* gains the
  step *Your new address* between *Where does it go?* and *Check, then start* where an address
  being left is one nobody can take along (`NOT_TAKEN_ALONG` holds Google's two domains, the only
  ones whose sources could be read), where the table already holds it, or where the person ticks
  *I am also changing my address*; otherwise the flow keeps its six steps. The step writes its rows
  when *Start* is pressed.
  - Every contact, calendar and task pass applies the confirmed rows before the writer's repairs.
    A card's new `EMAIL` goes first and the old one stays (a card that already lists the new
    address prefers it where it is); an event's `ORGANIZER` and the family's `ATTENDEE`s change;
    free text, a vCard 2.1 note, display names, UIDs, a card inside a card and an outside
    invitation never do.
  - Each copy records the digest of the rows that decided it (`item.address_digest`), so a row
    added for one person rewrites only that person's copies, once, also where a source lists only
    what changed. A rewrite is written only with a strong recorded version, sent as `If-Match`;
    without one the copy is left and counted, an adopted or edited copy is left alone, and a copy
    the person deleted on the new system is never made again. Past a data type's cutover a change
    waits for *Apply the new addresses here too*, which shows where copies wait, in both editions,
    and is refused when the table changed since the page showed it. A copy that waits is never a
    match (`item.address_digest_due`), and verification holds the switch when every sampled item
    waits.
  - The confirmed list, the §20 report and the completion report say what was changed
    (*Addresses changed*), and that mail was copied unchanged. The Sharing checklist's folder press
    takes a confirmed row as a grantee's confirmation.
  - The person's page, the team screen, a migration's page and the grant and progress pages show
    the changes. English and Dutch; nothing sends mail.
  - The managed gate and the appliance's e2e check the changed card and event on the target, the
    seeded message byte for byte, and the copies converging back when the row is deleted.
  - Ledger migrations 0071, 0072, 0073 and 0074 and managed migration 0063 make live's deploy
    from alpha.16 one-way.

### Changed

- **The privacy policy names the addresses that change** (workplan 0168 T9 and D8; ADR-0055). §4.6
  says both addresses, whose address it is, and who added, confirmed and applied the change are
  kept, and used only to correct those addresses in the contacts, calendars, tasks and shares
  copied, never in mail; and that who added, confirmed, sent back or deleted each change stays in
  the audit log under a reference that is not the address. §9 says a change is kept until it is
  deleted or the data is erased, and that deleting a person does not delete it. §7 says a person's
  progress link also shows the new address set up for them. Still version 1.0, edited in place,
  since no tester has accepted it (the owner, 2026-11-22: *"1.0 ok"*), and dated 2026-11-23 in both
  languages. The Google and Microsoft guides say what *Start a migration* does with an address that
  cannot come along, and Finish step 4 says to turn on an automatic reply at the old provider.
- **The web image's and the public site's nginx move to 1.31.9** (workplan 0119):
  `nginx:1.31.9-alpine-slim`, Docker Hub's index of 2026-11-18, by tag and index digest in both
  `apps/web/Dockerfile` and `deploy/compose/www.yml`. Of the image's 21 packages only nginx moves,
  from 1.31.8-r1 to 1.31.9-r1, on the same Alpine 3.24.4 root filesystem; its environment,
  entrypoint and command are as before. Dependabot's #2051 moved the web image's alone, which the
  pin watch refuses, so both move here together.
- **`@azure/msal-node` 7.2.3, jose 6.2.18, `@electric-sql/pglite` 0.5.17, TanStack Query 5.108.1,
  lucide-react 1.76.0, testcontainers 12.2.2 and `@testing-library/user-event` 14.6.13** (from
  7.2.2, 6.2.17, 0.5.16, 5.108.0, 1.75.0, 12.2.1 and 14.6.12, with React Query's devtools;
  Dependabot's #2052, published on 2026-11-18 and 2026-11-19). msal-node signs the connectors in
  to Microsoft 365 sources, and its 7.2.3 takes `@azure/msal-common` 16.17.0; jose reads the
  identity provider's tokens in the API and the connectors' token provider; PGlite is the
  appliance's database when it runs without Postgres; TanStack Query and lucide-react are the
  web app's; testcontainers and user-event are test tools.
- **`@testing-library/jest-dom` 8.0.0** (from 7.0.1; Dependabot's #2053, published on
  2026-11-19), the matchers the web's tests use, in no shipped code. It still exports the
  `vitest` entry the web's test setup imports.
- **The job worker runs at most `MAX_PASSES_IN_FLIGHT` + 2 runs at once, every queue together, as
  Trigger.dev's plane admits, and its memory limit is lowered to match** (workplan 0167, the T9
  row's alpha.17 part; ADR-0054). A run past the limit is not fetched: it waits in its queue at the
  attempt it had, neither failing nor spending a retry, its time limit not counting, and a stop
  leaves it there; the queues take turns at a slot that frees. A run claimed as a stop goes
  back to its queue at its attempt, or, where its queue's policy refuses it back, is run, as
  pg-boss runs a claim it cannot give back. The memory rule is now
  (`MAX_PASSES_IN_FLIGHT` + 2) × 512 MB + 256 MB, every run at its 512 MB budget and the worker
  itself with room: 2,816 MB at 3 (`managed.yml`'s default) and 4,352 MB at 6, from
  (`MAX_PASSES_IN_FLIGHT` + 1) × 512 MB + 2,816 MB; the CPU rule is unchanged. A `.env` that pins
  the old, larger values (alpha.16's `6400m` at 6) is kept, and the bring-up says so in one line,
  once a bring-up, with the command that takes the rule. No migration, no pin moved.

## [0.2.0-alpha.16] - 2026-11-22

The managed edition's background jobs now run on pg-boss, on the stack's own Postgres, in one
worker container, `ownpace-worker`, in place of Trigger.dev's eleven services. Those stay installed
and stopped, their volumes kept: `OWNPACE_JOB_RUNNER=trigger` in a stack's `.env` and the bring-up
bring them back. The jobs connect as a role of their own, `ownpace_jobs`, which owns the schema
`pgboss` and nothing else; `operator.sh jobs` shows and handles them, and the managed gate runs in
either runner. The privacy policy's *Server logs* row says the background tasks' logs go at each
update of the service, and the policy stays version 1.0. On Moves, a move whose old copy was
deleted is decided, and a keep in the earlier-exports queue ends when the format is switched back.
An image built on a stack no longer carries the pooler's user list, and the bring-up and its gate
wait about a minute, not 14 seconds, for a read of the identity provider that got no answer. In
CI, a Semgrep rule now fails a pull request, and a second Security Scan on a release tag no longer
replaces the release's SBOM. Live's deploy from alpha.14 is reversible: no migration moves, and
neither do the Trigger.dev, identity-provider and ClickHouse pins.

### Added

- **A job runner for the managed edition on pg-boss 12.38.2, pinned exactly** (workplan 0167 T5;
  ADR-0054). The API's image carries it; the appliance cannot load it.
- **The jobs' own database role and schema, made by the managed bring-up** (workplan 0167 T7, its
  first part; ADR-0054). `ownpace_jobs` owns the schema `pgboss` and
  nothing else, is no superuser, has no `BYPASSRLS`, belongs to no role and may read no table of the
  ledger. The data phase makes both from `jobs-role.sql`, not a migration, refuses a role that is
  otherwise, sets `.env`'s new `JOBS_DB_PASSWORD` on it (filled in when missing) and proves it over the
  network and through the pooler. `rotate-db-passwords.sh --check` asks it and `--sync` sets it.
- **The managed edition's worker for its jobs on pg-boss** (workplan 0167 T6; ADR-0054).
  `apps/worker/src/runner/main.ts` works the seventeen jobs, each run in a process of its own,
  with Trigger.dev's retries, time limit and memory, and refuses to start unless
  `OWNPACE_JOB_RUNNER=pg-boss` and `JOBS_DATABASE_URL` are set; a cutover there has three hours,
  as its waits for passes never counted on Trigger.dev. The sync tick on pg-boss also holds
  while the shared beat is under 90 seconds old and differs from its own, which is how a
  Trigger.dev tick from an earlier release, writing the shared beat alone, shows it still runs. The worker's
  package now declares `pg` and `drizzle-orm`, which its jobs import. No migration.
- **`operator.sh jobs`, the operator's view of the jobs and their hand on them when they run on
  pg-boss** (workplan 0167 T6; ADR-0054), in place of Trigger.dev's Runs page and Test runs: per
  queue the runs queued, active and failed; the newest failures with their errors' names and
  messages; one run shown or cancelled by its id; and a run queued by hand, `run-rollback` or a
  schedule's run now, refused while the operator's hold is open unless `--despite-hold`. As the
  jobs role, never the owner. On Trigger.dev, with `OWNPACE_JOB_RUNNER=trigger`, each says so
  and exits 1.
- **The job worker's image, `ownpace-worker`, and its service in `managed.yml`** (workplan 0167 T7;
  ADR-0054). Built on the API's two images, distroless, as uid 65532,
  with no shell; published, signed, scanned and verified with each release from 0.2.0-alpha.16 on.
  It gets the variables the tasks are uploaded today, never the database owner's URL, and the jobs'
  role URL; the api gets that URL and `OWNPACE_JOB_RUNNER` (`pg-boss` unless set). Its CPUs and
  memory follow `MAX_PASSES_IN_FLIGHT` (`WORKER_CPUS`, `WORKER_MEMORY`; `managed.env.example` has
  the rule). Six keys of `managed.env.example` that the worker reads now keep their notes on a line
  of their own, since Compose reads `KEY=  # note` as the note.
- **The managed bring-up and the deploy scripts in either runner** (workplan 0167 T7; ADR-0054).
  `OWNPACE_JOB_RUNNER` (`trigger` or `pg-boss`) is read by one reader,
  `deploy/compose/job-runner.sh`, as Compose hands it to the containers; any other value is refused
  in one sentence. In pg-boss mode the bring-up stops the Trigger.dev plane in order (the supervisor,
  then its runners gone, then the rest; stopped, never removed, its volumes kept), skips the account,
  login and tasks phases, and starts the worker after the API, the system role asked first and its
  CPU cap held to the host's. In trigger mode it stops and removes a worker first. `deploy-live.sh`
  drains pg-boss's queue too, takes no `--trigger` copy for a tag that runs pg-boss, calls a tag
  without the plane not one-way by itself on a stack on pg-boss, calls a move of pg-boss's version or
  schema version one-way, and stops and removes the worker before checking out a tag without one.
  The Trigger.dev-only scripts refuse in pg-boss mode; `live-pass-check.sh` follows a pg-boss job's id. In pg-boss mode
  the worker's size follows the stack's `MAX_PASSES_IN_FLIGHT` where `.env` sets none, and a `.env`
  line that would hand the worker a comment as a value is refused, named. A tag without the
  Trigger.dev plane is refused onto a stack still on it.
- **The managed gate runs in either job runner** (workplan 0167 T7; ADR-0054). E2E (managed) and
  its smoke read `OWNPACE_JOB_RUNNER` as the bring-up does, and a dispatch can pick either for one
  run. On pg-boss the Trigger.dev checks are skipped, each with a line that says so. In their
  place the run fails unless every job it saw completed in pg-boss and no Trigger.dev runner
  started. The worker's log is redacted into the evidence. Trigger.dev runs are checked as before.

### Changed

- **The managed edition's jobs run on pg-boss, on its own Postgres; Trigger.dev is kept installed
  and stopped as the way back** (workplan 0167 T7; ADR-0054, now in force). `managed.yml` gives
  `OWNPACE_JOB_RUNNER` the default `pg-boss` for the API and the worker, and the worker starts with
  every bring-up, built with the API from the release's commit and replaced with it. Trigger.dev's
  eleven services are in the compose profile `trigger`: the bring-up stops them, keeps their
  volumes, and starts them again only with `OWNPACE_JOB_RUNNER=trigger` in the stack's `.env`.
  E2E (managed) runs pg-boss when its `job_runner` input is empty, its default now, and Trigger.dev
  with `trigger`. No migration; the Trigger.dev, ClickHouse and identity-provider pins are as
  they were.
- **`operator.sh` reads the switch as the containers are told it** (workplan 0167 T7), so on a
  stack whose `.env` leaves `OWNPACE_JOB_RUNNER` empty, the default, `operator.sh jobs` works the
  pg-boss jobs and `operator.sh close` cancels a pass on pg-boss, composing the jobs role's URL on
  the host; the API and the operator share one parser of the switch.
- **The managed edition's jobs call Trigger.dev through a context that names their runner**
  (workplan 0167 T6; ADR-0054). Each job's run takes a context that names the runner it is on, and
  the Trigger.dev calls three of them make (the tick enqueueing a pass, a cutover waiting for one,
  the purge asking after a run and cancelling it) are made there, as they were. On Trigger.dev
  every job still runs under the same names, queues, machines and retries; a catalog of the same
  seventeen jobs is added for the pg-boss runner. The sync tick also writes a beat of its own
  runner each minute, and starts no pass while another runner's tick has beaten within the last
  90 seconds; no migration.
- **The API's doors, the close's cancel and the scheduler's readiness follow a switch,
  `OWNPACE_JOB_RUNNER`** (workplan 0167 T6; ADR-0054). Unset, empty or `trigger`, nothing changes:
  every door enqueues on Trigger.dev as before, and the API loads no pg-boss. Set to `pg-boss`, the
  eight doors and the start when a grant lands enqueue through one producer on `JOBS_DATABASE_URL`,
  with the same singleton keys, tags and fifteen-minute discovery join; a close cancels a pass by
  its pg-boss id, and a ref of the other runner's kind is refused and left to the erasure's
  quiesce; `/api/ready/scheduler` reads the same beat, and says `off` without the jobs URL. Any
  other value stops the API's start in one sentence. A jobs database it cannot reach is said in one
  sentence that names no address. No migration; `managed.yml` sets
  the switch to `pg-boss` unless the stack's `.env` says `trigger`.
- **The privacy policy says the background tasks' logs go at each update of the service, as the
  app's do, and stays version 1.0**, shipped with the switch to the job runner (workplan 0167 T7;
  ADR-0054; the owner, 2026-11-22: "Option A, but
  keep the policy on 1.0, since no tester has yet accepted it"). Its §9 *Server logs* row no longer
  says a background task's log goes when its run ends: on the job runner, runs are processes in one
  long-lived worker container. Edited in place in both languages, dated 2026-11-22, because no
  tester had accepted any version; the words apply from publication.
- **The managed bring-up and its gate wait about a minute, not 14 seconds, for a read of the
  identity provider that got no answer** (workplan 0132). `setup-zitadel.sh` and
  `smoke-managed.sh` ask it six times, waiting 2, 4, 8, 16 and 32 seconds (`IDP_READ_ATTEMPTS`,
  6 unless set; it was 4). The front before the provider refused the TLS handshake for longer than
  14 seconds on 2026-10-28, 2026-11-15 and 2026-11-22, while every container was up. A status the
  provider gave is still taken at once, a write is still sent once, and the last failure still
  stops the run with the message it always printed.

### Security

- **An image built on a stack no longer carries the pooler's user list.** The API's image, and the
  job worker's, are built from the repository with `COPY . .`, and `.dockerignore` did not name
  `deploy/compose/pgbouncer/userlist.txt`. `ensure-env-secrets.sh` writes `pgbouncer_auth`'s
  password there in plain text, so it was in every image a stack built, readable by the service's
  user. It is now kept out, and a guard holds every secret the stack writes into the checkout to
  `.dockerignore`. The images CI publishes were not affected, since their checkout has no user list.
  Rotate `PGBOUNCER_AUTH_PASSWORD` on a stack whose locally built images may have been copied
  elsewhere.
- **A Semgrep rule now fails a pull request** (workplan 0163 T5). `run-shell-injection`, a workflow
  expression written into a `run:` script, reports nothing on `main`, so a spot of it now fails the
  *Semgrep* check, marked as an error on its line. No recorded spot, inline `nosemgrep` comment or
  committed `.semgrepignore` can excuse or hide one, and a workflow or action file Semgrep did not
  scan, or a time-out or parse note on one, now fails the check too. The other
  seven rules still report only. `react-href-var` reports nothing on `main` either, but Semgrep's
  taint analysis times out where it reads, so it waits. A place Semgrep read only in part now
  counts only against the rules whose languages include the file there, so a time-out in a
  TypeScript function never stops the workflow rule. A Semgrep scan that did not finish now fails a
  pull request too, since the check vouches for the rule that blocks. The check is renamed from
  *Semgrep (report only)* to *Semgrep*, the name it is to be required under.

### Fixed

- **A move whose old copy was deleted is decided on Moves** (workplan 0164 T3a; ADR-0024, amended
  2026-11-22). After *Deleted on the old system* removed the old copy of a renamed file, by one
  press or by *Delete all of these here too*, its move stayed open on Moves, with a button that
  could only answer that the copy was already removed. It also counted toward the safeguard
  against mass moves, so enough of them refused every move still waiting. It now reads *Old copy
  removed on the new system* under *Already decided* and is no longer counted. A move whose old
  copy is still there counts as before.
- **A keep in the earlier-exports queue ends when the format is switched back** (workplan 0164
  T3b). Once the copy carried a current name again, the keep still stood. A later deletion of the
  document then arrived already decided, and was never offered. The keep now goes with the mark,
  whether or not the document was edited in between, so that deletion is offered and goes
  through every check.
- **A second Security Scan on a release tag no longer replaces the release's SBOM or repeats its
  body** (workplan 0146). alpha.15's image scan after the tag ran on the tag, replaced the
  `bom.json` verify had read and appended the release body a second time. The attach now leaves a
  `bom.json` already there (one verify would refuse is replaced) and a body that already holds the
  generated block, and says so. A dispatch with the image scans on a tag is refused at once, saying
  to dispatch it on `main` at the release commit, or on the tag with the image scans off to make or
  finish the release; Release re-runs only Security Scan runs it dispatched itself.

## [0.2.0-alpha.15] - 2026-11-22

One press can now delete, on the new system, the copies listed on *Deleted on the old system*: while
deleting by hand is on, *Delete all of these here too* asks for one confirmation, which names how
many, and then presses each row's own *Delete it here too* in turn, through every check a single
press passes. A row that is refused is said and the next is pressed; the safeguard against mass
deletion, a row the old system stopped saying was deleted, or a delete that started nothing or did
not answer stops the rest, as *Stop* does. Afterwards the page lists what was deleted, whose copy
had already been removed, what was not and what is not known, each with its reason, in English and
Dutch. A queue that could not be read again keeps its rows on screen, and an answer on Deletions,
Moves or Failures stays with its own migration's row. Underneath, the Docker socket proxy is built
on HAProxy 3.4.8, and in CI the published images are built with BuildKit v0.35.1. Live's deploy from
alpha.14 is reversible: no migration moves, and neither do the Trigger.dev, identity-provider and
ClickHouse pins.

### Added

- **One press to delete the copies on *Deleted on the old system*** (workplan 0164 T3; ADR-0024,
  amended 2026-11-21: "per item" reads as "each item decided by itself"). *Delete all of these here
  too* is offered beside the rows that have their own delete button, while deleting by hand is on,
  and never for an assumed row or one past its data type's cutover. It takes the rows the old system
  reported deleted and those found in its bin, as a single delete does. It opens a confirmation of
  its own over the rows as they were then, which names how many and which a double click cannot
  pass. When some came from the bin, it names how many apart, and when one of them is mail it says
  why that matters: a message can be in the bin and in a live folder at once, so a copy here may be
  one still in use, and once deleted it is never copied again. One confirmation can remove every row
  offered: when a data type has 20 items or more that Ownpace placed on the new system, those
  removed since and those it found already there counted, at most a fifth of them, and every listed
  item of a smaller one, which the safeguard against mass deletion does not weigh; the safeguard is
  asked again at every press and caps no total. Nothing is deleted unless the rows, on the page and
  in the list read again from the server, are still the ones counted, each with the evidence it was
  counted with, and from that press on no row of the run has a button of its own. It then presses
  each row's own *Delete it here too*, through the same request and every check a single press
  passes, the next only once the one before has answered (on managed, each with its own receipt,
  audit row and job), one at a time for its migration. A refusal of one row is said and the next is
  pressed: a row somebody kept in another tab before its turn is not deleted, and the run goes on.
  The safeguard against mass deletion, deleting by hand turned off, a removal Ownpace could not
  record, a row the old system stopped saying was deleted during the run, a delete the server
  started nothing for (a hold, a closed account, a removal that could not be queued) or one that did
  not answer stops the rest. *Stop*, offered from the first read on, presses nothing more.
  Afterwards the page lists what was deleted, whose copy had already been removed (by an earlier
  delete or a move, never counted as deleted), what was not and what is not known, with each reason,
  in English and Dutch, the server's own words beside it. Nothing is deleted by itself: no route was
  added, and the server cannot tell a row of a run from one pressed by hand.

### Changed

- **The Docker socket proxy is built on HAProxy 3.4.8** (workplan 0119): `haproxy:3.4.8-alpine`
  by the digest of its index, the newest patch of the 3.4 line, in place of 3.4.7. It is built on
  the same Alpine 3.24.4 and runs with the same user, entrypoint and command, and what the
  Trigger.dev supervisor may ask Docker, and what it may not, is unchanged. The image has a new
  name, so each machine builds it at its first `up` and restarts the proxy once. HAProxy's notes
  for 3.4.8 were not read; its 3.4 branch takes fixes only. Taken inside its three-day floor, on
  the owner's waiver.
- **The image build's BuildKit moves to v0.35.1, the build Docker's stable channel names**
  (workplan 0119): `images.yml` runs it by tag and digest for the `docker-container` driver that
  builds, pushes and signs the published images, in place of v0.34.2. Its built-in Dockerfile
  frontend moves to 1.29.0, which builds the tasks' base, the one Dockerfile here that names no
  frontend of its own; the others pull theirs. Neither v0.35.0 nor v0.35.1 lists a breaking
  change, and nothing the build asks of it changes. Taken inside its three-day floor, on the
  owner's waiver.

### Fixed

- **A queue that could not be read again keeps its rows on screen** (workplan 0164 T3), under a
  line that says so. A failed refresh on Deletions, Moves or Failures used to replace the whole
  page with the error, a *Delete all of these here too* under way and its report included.
- **An answer on Deletions, Moves or Failures stays with its own migration's row** (workplan 0164
  T3). The screens kept a row's answer under its item's hash alone, and one item can be an item
  of two migrations: a mail item's hash comes from its Message-ID. So a delete or a keep in one
  migration showed on the same message in another, which then read *Deleted on the new system
  too* and lost its buttons. Each migration's rows now show only their own answers.

## [0.2.0-alpha.14] - 2026-11-22

An appointed operator can mark an organisation as a test from Support, and every migration made
there then copies only the items whose own title carries its marker. Such a test migration is never
finished or switched over, its sharing lists only its marked items, and a Dropbox file renamed out
of its marker is not read as deleted. A close and a test mark of one organisation are decided one
after the other, so a mark never lands on a closed organisation. *Pay* opens Mollie's checkout, the
app follows a checkout, consent or grant address only to its provider's own host, a migration whose
grant was withdrawn reads nothing, and a migration waits at most five seconds for a table lock. An
event deleted in a Google calendar now reaches *Deleted on the old system*: the CalDAV source reads
Google's `sync-collection` answer, which an operator can also measure, read only, and a deletion the
owner chose to keep is never removed on the new system, by a press or a queued job. Underneath,
Trigger.dev moves to v4.8.8, its webapp's image runs effect 3.22.4 and, like Redis's, carries no
PAM, both Postgres builds take Alpine's fixed libxml2, and pnpm moves to 11.28.13. In CI, a pull
request that adds a secret fails, squawk reports the locks each migration takes, the two secrets
left are each read by one job in its own GitHub environment, Dependabot waits three days, zizmor
moves to 1.32.0 and lists each secret a job reads outside an environment, and the outside probe
fails when a port the front answers by itself presents the Trigger.dev dashboard's certificate.
Live's deploy from alpha.12 is one-way: ledger migration 0070 and managed migration 0062 move, and
so does the Trigger.dev pin.

### Added

- **A read-only measurement of what Google answers to `sync-collection`** (workplan 0164 T1):
  `./deploy/compose/operator.sh measure-google-sync`, a command of the worker's CLI, run once at
  the machine of a managed stack. It chooses the newest migration whose calendars come from Google
  over CalDAV and names it by its id and creation date, then reads each calendar of that account
  with one `sync-collection` REPORT, before and after the owner changes one event and deletes
  another at Google. It ends with the plan's verdict: the deleted event listed as a 404 makes
  `sync-collection` the reader, not listed makes Google's Calendar API the reader. It sends
  Google's calendars PROPFIND and REPORT only, refusing anything else before it is sent, reads the
  database in a transaction opened read only, keeps the sync tokens in memory, and prints counts
  and status codes only: no href, name, title, address, token, ETag or answer. The appliance does
  not have it.
- **A report of the locks a migration takes, before the merge** (workplan 0165). An outside,
  read-only check counted migrations that lock or scan a table while they run: CHECKs and foreign
  keys added without `NOT VALID`, and indexes made or dropped without `CONCURRENTLY`. Nothing in CI
  read that class, since migration-lint's Atlas has no analyzer for it. A new workflow, Migration
  locks, runs squawk 2.73.0, checked by its sha256 before it runs, over every file of both
  migration chains, each read as one transaction, as the runner applies it. Its summary lists
  every finding in a migration the pull request adds or changes, with a warning on its line, and
  counts the rest as history, since an applied migration never changes. It is report only: no
  finding fails it, and it is not a required check. The pin watch has a squawk row.
- **A migration can carry a test marker, and then copies only the items whose own title carries it**
  (workplan 0162 T2). An appointed operator sets one by marking an organisation as a test from
  Support, and each migration made there records it (0162 T1, #2013). The marker is a new column of
  the ledger (migration 0070), empty for a migration that is not a test, 3 to 64 characters with no
  control character, and never changed once written: the database refuses any change to it. With a
  marker, the pass, the preflight count and the applies of a deletion or a relocation, in both
  editions, see only the items whose own title carries it, in any case: a message's subject, an
  event's or a task's title (a recurring event by its series), a contact's full name, a file's own
  name. Nothing else is copied, written to the ledger or made on the target: a folder, calendar or
  address book is made there when its first marked item is copied. A marked item deleted at the
  source still reaches the deletion queue; one whose marker is taken out of its title is left as it
  was last copied, and is neither reported as deleted nor moved.
- **A test migration is never finished or switched over** (workplan 0162 T3). A migration carries a
  marker when it is made in an organisation that an appointed operator marked as a test from Support
  (0162 T1, #2013). A migration with a marker is refused, and told why, by *Finish*, by ending or
  keeping one of its data types, by the cutover's preparation, which then prepares nothing, and by
  the operator's `approve`, `execute` and `complete`: *A test migration is not finished* (or *not
  switched over*)*: delete it when the test is over.* Its check measures it as any other, and never
  clears it for its cutover; the check's page and the Finish page say why, in English and Dutch, as
  does a refused end or keep. Deleting a test migration, and then its account, works as for any
  other.
- **A test migration's sharing lists only its marked items, a status update never switches it over,
  and a Dropbox file renamed out of its marker is not read as deleted** (workplan 0162 T1, four of
  the five things it settles first). A migration carries a marker when it is made in an organisation
  that an appointed operator marked as a test from Support (0162 T1, #2013). With a marker, the
  sharing checklist's *Refresh from the source* saves, and the permission list shows, only the
  shares on a file, folder or calendar whose own name carries it. A share the old system gives
  without saying what it is on stops both, which then save and show nothing and say why, in English
  and Dutch. A permission list asked for by address, which names no migration, is refused in an
  organisation whose migrations carry a marker, and the refusal does not count as one of the
  member's tests. A status update that would declare a test migration's cutover, from active or
  paused, or that asks for the continuous lane, from any status, is refused with *A test migration
  is not switched over: delete it when the test is over.*, in English and Dutch; pausing still
  works. A marked Dropbox file renamed out of the marker leaves a tombstone under its old name,
  which was read as the owner deleting it: while the file is listed under another name, it no longer
  is. For every migration, a permission list or a sharing refresh whose migration is deleted before
  the migration itself is read is answered as a migration that is not there, where it read the
  organisation's accounts instead. And the Sharing page now says why a refresh was refused (a closed
  organisation, a migration that records no mailbox, a test's sharing none of which could be kept),
  in its reader's language, where it said the request did not complete; a fault on our side is said
  in the reader's language too, with its reference.
- **An operator can mark an organisation as a test, and every migration made there then copies
  only what carries its marker** (workplan 0162 T1; ADR-0053). On an organisation's Support page an
  appointed operator marks it as a test organisation, with a marker: `[Ownpace-test]` is offered,
  and any other of 3 to 64 printable characters can be typed, none of them one that looks blank
  but the space. The mark can be taken off again. Both are refused while the organisation is not
  open or holds any migration, and both are recorded in the audit log; the same marker again
  changes and records nothing. Anybody who is not an operator is answered as if the organisation
  did not exist, and the database itself writes the mark for an appointed operator only. Each
  migration made in a test organisation copies the marker onto itself when it is created, and
  nothing changes it afterwards: it copies only the items whose own title contains the marker
  (0162 T2), and is never finished or switched over (0162 T3). Every page of a test migration says
  so in a banner, in English and Dutch, with its marker; the lists show a *Test* badge; and the
  Finish page offers its data types neither End nor Keep. A test migration's permission list says
  at its head, in English and Dutch, that it lists only the rights on items whose own name
  contains its marker: the banner is not in the Markdown it downloads. A permission list asked for
  by address, which names no migration, is refused in a test organisation as in one whose
  migrations carry a marker, also while it holds no migration: before its first, or once its last
  is deleted and its account kept. The appliance has no test organisations.

### Changed

- **The Trigger.dev webapp's image runs effect 3.22.4, not 3.21.2** (workplan 0166 T5, the owner's
  D2). effect 3.21.2, the one copy Trigger.dev v4.8.8 resolves, carries CVE-2026-121707 (high, a
  ReDoS in `Schema.TemplateLiteral`, fixed in 3.22.1). The webapp's build now replaces its files
  with 3.22.4's, fetched from the npm registry and refused unless their sha512 is the one npm
  published, as it replaced five packages until v4.8.5. 3.22.4 is in every range its requirers
  give, with the same entry points, dependencies and exports. Before anything changes the build
  checks the old directory file for file, who links it, and that no copy is bundled; after, that
  nothing else in the image changed and that every requirer loads 3.22.4. 3.22.5, effect's
  newest 3.x, is two days old and waits for its three-day floor. The image has a new name, which
  the managed stack builds at its next `up`.
- **Code scanning lists the spots of the six Semgrep rules that may block** (workplan 0163).
  On a push to `main`, the SARIF the Semgrep job uploads now leaves out the two ReDoS rules,
  `detect-non-literal-regexp` and `detect-redos`, which never block: on `main` they made 202 of
  its 206 spots. Those spots stay in the job summary, counted and listed, and code scanning closes
  their alerts at the next upload. Semgrep's own report is unchanged.
- **A migration waits at most five seconds for a table lock** (workplan 0165, D3).
  Each migration file runs in one transaction, and until now nothing limited how long it waited
  for a lock: one asking to change a table behind a long query waited for that query, and every
  later query on the table queued behind the migration. The runner now sets a lock timeout of 5
  seconds for each file's own transaction. Past it the file is rolled back with nothing applied,
  the start fails with a message that says it waited for a lock, and the next start tries again.
  The wait for another migrator's advisory lock is unchanged, and there is no statement timeout,
  so a migration that holds its lock and is working still finishes. The squawk report marks
  `require-lock-timeout` as met by the runner, with no warning on its line.
- **Semgrep's report says where Semgrep read the tree only in part** (workplan 0163 T5). Semgrep's
  taint analysis gives each function a time limit of its own. A rule that reaches it reports
  nothing in that function, with no error and exit 0: `main`'s first Semgrep run read one spot
  fewer than its pull request's last run on the same tree. Semgrep names such a place only in the
  timing section that `--time` adds to its report, which the report did not ask for. It now runs
  Semgrep with `--time` and lists each place, with how many rules timed out there and the first of
  them, and marks a place on its line where a rule that may block can have timed out. Once a rule
  blocks, a place where that rule can have timed out is a scan that did not finish, which fails the
  run on `main`. No rule blocks yet, so nothing fails today.
- **The workflow audit runs zizmor 1.32.0, moved on purpose from 1.30.1** (workplan 0119).
  `zizmor.yml` pins it by tag and index digest, read on ghcr.io on 2026-11-21; PyPI lists the
  release on 2026-11-02, past the three-day floor. The outside check of GEN-26 runs 1.30.1.
  1.31.0 and 1.32.0 add no audit, and teach existing ones more: cache-poisoning knows GitHub's
  `cache-mode:` setting and the `pnpm/setup` action, dangerous-triggers counts `issue_comment`,
  and template-injection finds a value an attacker controls inside `fromJSON(...)` or
  `case(...)`. On this tree 1.32.0 finds nothing, as 1.30.1 did, in the same eighteen files.
- **pnpm is 11.28.13, from 11.28.12** (workplan 0119; the pin watch's #1989): CI and the images
  take pnpm from `packageManager`, and the pnpm a host deploys with switches itself to it. Its
  security fix: after the default or a scoped registry changed, `pnpm install` reused what it had
  resolved against the old one and skipped the `minimumReleaseAge` and `trustPolicy` checks
  against the new one. This repository names no registry. It also makes `pnpm audit` report an
  advisory whose id is a string, which it dropped before, so the advisory gate now reads those
  too. Published on 2026-11-17 and taken after pnpm's three days. CI installs from the lockfile as
  it is.
- **Dependabot proposes a version update once the release is three days old, from seven**
  (workplan 0119). Three days is what CONTRIBUTING.md asks of every dependency and what pnpm's
  `minimumReleaseAge` enforces. zizmor's `dependabot-cooldown` audit asks for seven unless it is
  told otherwise, and CI runs zizmor blocking, so the workflow audit now reads one config,
  `.github/zizmor.yml` (`--config`, where it read none), whose one setting holds that audit to
  three days. A guard refuses any other setting, so no audit is turned off and no place is
  ignored, and it refuses a Dependabot entry that waits less than three days. Security updates
  still come without a cooldown.
- **Trigger.dev is v4.8.8, from v4.8.5** (workplan 0119; the pin watch's #1935). Both images,
  the SDK, the deploy CLI and the scheduler's package move together, by `trigger-version.sh pin`,
  taken before its three-day floor on the owner's waiver of alpha.14's waits: five
  `minimumReleaseAgeExclude` entries, which come out once 4.8.8 is past the floor on 2026-11-23.
  A deployed task process now gets the environment's secret variables only with its run, not when
  it starts; a run the kernel kills for memory is reported as that; a run's suspend is no longer
  lost when the supervisor's first hand-off fails; and a Node 26 deploy builds Node's compile cache
  for the task code, with esbuild 0.28. The webapp applies new Prisma migrations when it starts,
  one way (five new tables and some columns, none of which holds a run), so each stack takes it
  in a window, drained and with `triggerdb` backed up first. The two builds here were read again
  at v4.8.8: cross-spawn 5.1.0 is no longer removed, since upstream's own override replaces it
  with 7.0.6, and the esbuild binary removed is 0.28.2's. The deploy CLI takes no minimatch any
  more, so its override went, and minimatch 10.2.6 with its moderate advisory left the tree.
- **GoAccess's pinned commit is the build argument `UPSTREAM_COMMIT`** (workplan 0163 D8), in
  `deploy/compose/goaccess/Dockerfile`, where it was `GOACCESS_COMMIT`. gitleaks' generic-api-key
  rule reads the `access` in that name as a key's and the commit id as its value. With gitleaks
  failing a pull request on what it adds (0163 T6), the next GoAccess bump would have failed on its
  own line. The image is built from the same commit as before.
- **The Redis and Trigger.dev webapp images no longer carry PAM** (workplan 0166 T4, the owner's
  D1). Both builds now also purge linux-pam's four packages (libpam0g, libpam-modules,
  libpam-modules-bin and libpam-runtime, one high finding each with no fix in Debian), and login,
  passwd and adduser, which depend on them. Nothing in either container logs anyone in, makes a
  user or changes a password, and their users were made in the upstream images' own builds. The
  purge takes the same two dpkg flags as before, and the build still fails if a file of a removed
  library is left, or any ELF file needs or names one. Both images have a new name, which the
  managed stack builds at its next `up`, restarting Redis and the webapp once.
- **`GET /version` no longer reads a file on every request** (workplan 0006 L). On both editions
  the build's version came from the root `package.json`, read again for every answer, every
  problem report and every unreadable-answer line, and each read held up the requests behind it.
  It is now read once per process; a version stamped in the environment still wins on every call.
- **The npm minor-and-patch group, 3 updates** (workplan 0119; Dependabot, #2004): lucide-react
  1.75.0 in the web bundle, and vitest 5.1.1 with its V8 coverage plugin for the tests. All three
  are past the three-day floor; taken after CI and E2E (managed) were green on its head.
- **react-router 8.5.2, from 8.5.1, in the web bundle** (workplan 0119; Dependabot, #2012).
  Published on 2026-11-18, it was past the three-day floor when taken, after CI, the UI tests over
  the built bundle included, and E2E (managed) were green on its head.

### Fixed

- **An event deleted in a Google calendar reaches *Deleted on the old system*** (workplan 0164 T2).
  Measured on 2026-11-21 (T1), Google answered a `sync-collection` REPORT with every changed event
  by its address and version, the deleted ones as a 404, in pages, and no calendar data, and the
  CalDAV source read that as nothing: it listed every Google calendar whole on every pass (6,212
  events skipped a pass on the owner's test) and reported no deletion. It now sends the REPORT T1
  measured (with `sync-level` 1), follows the pages to the last one, reads the events they name with
  `calendar-multiget`, 50 at a time, and keeps the calendar's sync token, so a pass whose multiget
  answers reads what changed. An event deleted at Google is reported as removed by the source: it
  reaches the deletions queue, and its copy is removed only when the owner applies it, as for every
  reported removal. A deletion Google names in a reading with no token, as on an existing
  migration's first pass, is reported when this migration copied the event and passed over when it
  did not. An event moved between two calendars is a move, and stays one when the calendar it left
  is later read with no token. When the multiget does not return every event with its data (a 404
  included), the calendar is listed whole for that pass, as before, keeping the deletions and the
  token. What changed for every CalDAV server, Nextcloud's included: the REPORT now carries
  `sync-level` 1, and a server that refuses it with a 400 is asked once more without it, and that
  second answer is the one read; a refused token (a 403 or 409 naming `valid-sync-token`) is dropped
  and the calendar read again with no token in the same pass, where it went to `calendar-query`
  before; a server error or a rate limit keeps the token it was sent, and any other refusal drops
  it, as before, so the next pass reads the calendar with none; a page that gives no sync token
  keeps the one it was sent; a sync token holding an `&` is sent back as it came; and an event a
  server lists without its data is read rather than passed over. The sync loop holds a calendar's
  token for its deletions only while one of them could become a deletion, and does not report a
  removal at the old address of an item whose move it recorded.
- **A deletion the owner chose to keep is never removed on the new system** (ADR-0024, amended
  2026-11-22). On *Deleted on the old system*, *Keep our copy* and *Delete it here too* are the
  two answers to one question, and nothing on the deletion path read the first: a press on a row
  somebody had kept (from a page read before the keep, another tab, or the API) removed the copy,
  and the row then said *deleted on the new system too*. On managed, a removal still waiting for
  its job was carried out even if the copy was kept meanwhile. Both editions now refuse such a
  press with `already_kept`, on the request and again at the removal, before anything is sent to
  the new system, as they already did for a move. A keep that lands while a removal is already
  under way cannot stop it, and the removal is recorded as what it was. The refusal after cutover
  no longer says a rollback re-opens a kept entry: a kept one stays kept.
- **A migration whose grant was withdrawn reads nothing, whatever connection its mailbox names**
  (workplan 0162, #2011's review). A migration whose source mailbox, or that mailbox's connection,
  is another organisation's, which only a row written by hand reaches, fell back to the
  organisation's own accounts before its withdrawn grant was asked: its permission list read and
  listed their sharing, and the sharing checklist's *Refresh from the source* saved it. The
  withdrawn grant is now asked first, so such a migration lists and saves no share and asks no
  provider, as the same withdrawal from its own connection does.
- **An organisation's id in capitals no longer takes a second migrations lock** (workplan 0162 T1's
  review). The lock that makes creates wait for each other, and holds
  `MAX_MIGRATIONS_PER_ORGANISATION`, was keyed on the organisation's id as the request spelled it,
  in the `X-Ownpace-Tenant` header or a support page's path. The database reads `ABC…` and `abc…`
  as one organisation, but the lock took two, so two creates, one of each spelling, could pass the
  cap together, and a create could pass a test mark. The lock is now keyed on the id as the
  database spells it, and the API reads a named id in lower case.
- **A close and a test mark are decided one after the other** (workplan 0162 T1's re-review).
  Support's *Test organisation* section marks an organisation, or clears its marker, only while it
  is open, and the two doors read that status before their own transaction began. A close that
  committed in between let a mark land on a closed organisation. Each door now reads the status in
  its own transaction and holds it until it commits (`FOR SHARE`): a close made first is read, and
  the door answers 409 `not_open` and writes nothing; a close that arrives while a door is open
  waits for it. Support's Close and Reopen keep their own reading: the close's update refuses an
  organisation being erased, and the reopen asks its whole condition in its own transaction.
- **`GET /api/me` names the organisation an id in capitals asks for** (workplan 0162 T1's
  re-review). Every other route reads the `X-Ownpace-Tenant` header in lower case, the spelling the
  database gives an id, so an id sent in capitals acts on its organisation there; `/api/me` compared
  the header as sent, found none of its ids, and named no current organisation. It now reads it the
  same way.
- **A close made from Support's page stays on that organisation's page** (workplan 0162 T1's
  re-review). The page stays mounted from one organisation to the next, and the close section kept
  what the last close answered: going back to an organisation read before showed the other
  organisation's close, its dates and what to tell them, on its page. The close section and the
  *Test organisation* section are now keyed by the organisation together.
- **Pay opens Mollie's checkout** (workplan 0163 T4). Pressing *Pay* on an invoice reloaded the
  billing page and never reached Mollie: the API answered the page Mollie sends the customer back
  to after paying, the app's own billing page, as the address to pay at. It now answers the
  checkout address Mollie gives the payment, and refuses a payment Mollie gave none, which the
  invoice's row then says in the reader's language. The app follows the address only when it is
  `https:` on Mollie's checkout host, `www.mollie.com`; any other address opens nothing, and the
  row says so. A consent's window and its link are held the same way: they go only to the
  provider's own sign-in host, Google's, Dropbox's, Microsoft's or Cirrux's, and any other address
  closes the window and is said in the consent's note.
- **The grant page goes only to Google's own page** (workplan 0163 T4). Its two buttons,
  *Continue with Google* on a migration's link and one per account on a person's link, sent the
  page to whatever address the API answered. They now follow it only when it is `https:` on
  `accounts.google.com`, the check *Pay* and the consent window use. Any other address opens
  nothing, the page says it is not Google's own page, in the reader's language, and the button
  can be pressed again.

### Security

- **Both Postgres builds take libxml2 2.13.9-r3, Alpine's fix for CVE-2026-86144** (workplan 0166
  T3, the owner's D3). The managed stack's database image and the appliance's carried libxml2
  2.13.9-r2, which PostgreSQL links for its `xml` type and the image scan reads at one high. Each
  build now takes 2.13.9-r3 from Alpine's signed repository at that exact version, and stops if
  its base carries any other than -r2, so the step goes when the base moves. So the first build
  needs Alpine's mirror (`dl-cdn.alpinelinux.org`) again, besides Docker Hub. Both images have a
  new name, `localhost/postgres:18.7-alpine-6adabb723757`, which each machine builds at its next
  `up`, restarting its databases once.
- **CI's two secrets are each kept for the one job that reads them** (workplan 0163 T1, the owner's
  decision D2 of 2026-11-20). The Trigger.dev token the managed E2E gate deploys with and the
  machine's address the exposure probe asks from outside were repository secrets, which every job
  of every workflow can read, one added on a branch included. Each job now names a GitHub
  environment, `e2e-managed` and `exposure-probe`, and the token is read in its job, not in the
  workflow's shared settings. Once the owner moves each secret into its environment, only that job
  reads it, on the branches the environment allows. Until then nothing changes: the jobs still
  read the repository's secrets.
- **The workflow audit lists each secret a job reads outside a GitHub environment, report only**
  (workplan 0163 T1, the owner's D2). A secret kept for the repository reaches every job of every
  workflow, one added on a branch included; one kept in an environment reaches only a job that
  names that environment. An outside, read-only check found nine such reads, and zizmor names
  them in its `secrets-outside-env` audit, but only under `--persona auditor`, which the
  blocking audit does not take. So `zizmor.yml` runs the same zizmor once more with that persona,
  and `scripts/zizmor-secrets-report.mjs` lists each one in the job summary and as a warning on
  its line, and passes. It fails only when zizmor did not finish. The persona's other findings
  are counted, not listed. Held by `scripts/a-secret-no-environment-holds.unit.test.ts`.
- **A pull request that adds a secret fails** (workplan 0163 T6, the owner's decision D4 of
  2026-11-20). Nothing read a commit for a secret before it merged. A new CI job, `gitleaks`, reads
  every line the commits of a pull request add with gitleaks 8.30.1, downloaded from its GitHub
  release and checked by its SHA-256, with gitleaks' default rules. A finding fails the pull
  request, which `ci-complete` then reports as failed; the summary names the file, line, rule and
  commit, and never the value. A value one commit adds and a later one removes is still found,
  because the history keeps it. A merge commit is read as git's remerge diff: a line written
  while resolving a conflict is judged, and the lines a merge brings from `main` are not judged
  again. Unit and integration test files, whose fake tokens are on purpose,
  and `docs/o365-setup.md`'s placeholders are allowed by path in `.gitleaks.toml`; nothing else
  is, and no `gitleaks:allow` comment or `.gitleaksignore` counts. `main`'s history is not
  judged. The weekly pin watch says when a newer gitleaks is tagged.
- **The Cirrux test server's decipher names its tag's length too** (workplan 0166 T2). The fake
  Cirrux Drive the connector's tests run against decrypts each `CXDRV2` chunk with AES-GCM, and
  left the tag's length to GCM's default, which accepts a short tag. It now names 16 bytes, as the
  encoder and the credential store do, so Node refuses a shorter tag itself. Nothing shipped
  changes: the fake runs in tests only. Semgrep's `gcm-no-tag-length` reports nothing after it.
- **The outside probe knows the Trigger.dev dashboard on a port the front answers by itself**
  (workplan 0132 T3 (c)). Five more ports answered on both of live's front addresses on
  2026-11-21: NetBird's shared proxy holds them for someone else, and a
  capture on the machine across a probe run saw nothing arrive. The owner listed them in
  `EXPOSURE_PROBE_FRONT_PORTS` beside 5432, where a port that answers is a note behind
  PostgreSQL's handshake. Of this repository's services, the one a forward from the front could
  reach and that is not public otherwise is the OTA stack's Trigger.dev dashboard, which
  `TRIGGER_TLS_BIND` publishes on the mesh address. So the probe also sends each listed port a
  TLS hello with no server name, and fails on a certificate from Caddy's own local CA, which the
  dashboard's TLS front presents for whatever address or name `TRIGGER_TLS_HOST` gives it, and on
  a hello it could not send. The issuer is read and never printed.

## [0.2.0-alpha.13] - 2026-11-21

Cirrux and Infomaniak keep the guests on copied calendar events, each guest and the organiser
marked `SCHEDULE-AGENT=CLIENT`, which tells the server to send no invitation, as at Nextcloud. A
copied message keeps the time it arrived, a closed organisation takes nobody in, and files reach a
Stalwart v1 server over JMAP. Live's deploy refuses an `API_URL`, `WEB_URL` or `CORS_ORIGIN` that
is not live's own. Underneath, the Docker socket proxy is built from docker-socket-proxy v0.6.0
and runs as HAProxy's own user instead of root, the Trigger.dev dashboard's TLS front takes
Caddy's newest index, the Trigger.dev webapp's image no longer carries undici 5.29.0, and a stored
credential is decrypted only with its full authentication tag. In CI, a run that a tag starts
restores no cache and zizmor audits every workflow change, osv-scanner fails the Security Scan on a
package OSV records as malicious, Semgrep reports what eight named rules find, and the O365 lane,
which never ran a test, is gone. Live's deploy from alpha.12 is reversible: no migration moves, and
neither do the Trigger.dev, identity-provider and ClickHouse pins.

### Added

- **Semgrep reads the tree on every pull request with eight named rules, and reports what they
  find without failing anything** (workplan 0163 T3; the owner's decision D3 of 2026-11-20). An
  outside, read-only check of 2026-11-20 listed classes of finding that no check in CI had a rule
  for. *Semgrep* (`.github/workflows/semgrep.yml`) now runs Semgrep 1.186.0, pinned by its index
  digest, with eight community rules fetched from Semgrep's registry by id: five for four of those
  classes (a regular expression built at run time, a path joined from a value, the browser sent to
  an address a function returned, a React link to an address from a value), and three that found a
  spot each when workplan 0163 measured Semgrep on this tree. The job's summary lists each rule's spots, a spot read and left as it stands
  marked known with the reason, and on `main` the results go to code scanning too. No finding fails
  the job: a rule turns blocking on its own once it reports nothing on `main`, and the two ReDoS
  rules never do. The weekly pin watch says when a newer Semgrep is tagged.

### Changed

- **No workflow reads the real Microsoft 365 tenant; its harness runs by hand** (workplan 0141).
  The O365 lane, `.github/workflows/e2e-o365.yml`, never ran a test: its secrets were never set.
  It is deleted, so the tenant's credentials stay out of CI. The harness,
  `test/e2e/o365-scenario.e2e.test.ts`, runs as before on a machine that holds them;
  `docs/test-tenant.md` says how and lists every variable it reads, and a unit test holds that list
  to the suite.
- **No cache is restored in a run a tag starts, and every workflow change is audited before it
  merges** (workplan 0119). An outside, read-only check (GEN-26) named three `actions/setup-node`
  lines by zizmor 1.30.1's `cache-poisoning` audit: setup-node caches by default since v5, and the
  workflows they sit in run on a `v*` tag. Every setup-node in the four workflows a tag starts
  (`ci.yml`, `images.yml`, `security-scan.yml`, `windows-payload.yml`) now says
  `package-manager-cache: false`. `ci.yml`'s pnpm store, which setup-node's `cache: pnpm`
  restored, is an `actions/cache` step of its own, and every cache there restores on a pull request
  and on `main` as before but only looks on a tag; the Chromium install runs on a tag whatever the
  cache says. A new workflow, `zizmor.yml`, runs zizmor 1.30.1 by tag and index digest, offline
  and with no config or ignore comments, on every pull request and push to `main` that touches
  `.github/`, and fails on any finding. The pin watch lists a newer zizmor in its summary issue.
  Its first run found 24 more findings already on `main`, now fixed: values a run cannot choose
  but zizmor cannot tell apart (a matrix leg, a step's output, the base branch's name) reach
  six steps' scripts through `env:` instead of being pasted in; the release attaches in Security
  Scan and the Windows payload use the runner's own `gh` instead of `softprops/action-gh-release`,
  doing what it did; and Dependabot proposes a version update only for a release at least seven
  days old (security updates are not delayed).
- **Cirrux keeps the guests on copied calendar events again** (workplan 0160; ADR-0043, amended
  2026-11-20). Events and tasks written to Cirrux carry their guests and organiser again, each
  marked `SCHEDULE-AGENT=CLIENT`, which tells the server to send no invitation, as for Nextcloud.
  In alpha.12 they were written without them, each kept as a comment that names the person,
  because on 2026-11-19 Cirrux's calendar server emailed an invitation to every guest of what it
  was given, whatever the marker said. Cirrux has since said that its server did not honour the
  marker then, and does now. An invitation it might still send cannot be taken back, so the change
  was held for a test on the test environment, run on 2026-11-20: an event in the future whose only
  guest was the owner's own second address sent no mail at its first copy, at a change of its title
  and time, or when the guest was taken off at the source (0160 §4). Its removal could not be
  tested from Google, whose calendars report no deletions. An event at Cirrux that lists guests is
  now rewritten and removed as at
  any other target. One copied while the guests were left out keeps them as comments until its
  next rewrite, the next time it changes at the source, and then gets its guests. The Test's
  scheduling line, and the audit row the first calendar pass writes, say what Cirrux's server
  advertises, as for Nextcloud.
- **Infomaniak keeps the guests on copied calendar events** (workplan 0161; ADR-0043, amended
  2026-11-20). Events and tasks written to Infomaniak now carry their guests and organiser, each
  marked `SCHEDULE-AGENT=CLIENT`, which tells the server to send no invitation, as for Nextcloud.
  Until now they were written without them, each kept as a comment that names the person, because
  nobody had tested whether Infomaniak's calendar server emails the guests it is given. That is
  still not observed, and an invitation it might send cannot be taken back; the first live test
  watches for one (0161 T2). An event there that lists guests is now rewritten and removed as at
  any other target, and one copied without its guests gets them the next time it changes at the
  source and is written again. The Test's scheduling line, and the audit row the first calendar
  pass writes, say what Infomaniak's server advertises, as for Nextcloud. Cirrux follows, in the
  entry above.
- **The Stalwart the tests and the demo start is v1.1.1** (workplan 0119, ADR-0022), from
  v0.16.27, on the owner's decision of 2026-11-19: the integration tests, the self-hosted
  end-to-end run and the OTA demo run it, live never does. Its image carries Debian's fixes for
  brotli (CVE-2026-111497, on CISA's list of exploited vulnerabilities) and apt; zlib's are still
  not there. v1 has a new database layout and opens no volume an earlier version made, so a
  developer's `ownpace-dev-stalwart-data` from v0.16 is removed before `setup-stalwart.sh` runs
  again; it holds fixtures only. Its WebUI now comes from the release `v2`, a tag upstream moves,
  and is fetched again after 90 days rather than 30; its ASN lists come from GitHub only.
  stalwart-cli stays at 1.0.14.
- **The OTA demo's mail lane is reset once, by hand, for that move** (workplan 0119, ADR-0022),
  on the owner's choice of 2026-11-20: `deploy/compose/reset-demo-mail.sh`. v1.1.1 cannot open the
  demo's mail volume, and the demo's records still count its test messages as copied, so the
  nightly gate would fail after the switch. Run with `--yes` once a nightly of `main` has
  finished, it removes the demo's Stalwart and its data volume and clears the demo mail
  migration's own records, nothing else; without `--yes` it only shows what it would do. It
  refuses live. Nothing runs it by itself.
- **The managed gate says what was there when its folder press falls short** (workplan 0104).
  E2E (managed) run 44731893238 failed once on 2026-11-20: the demo target refused the file inside
  the shared folder with 404, and the second attempt passed. Whether the file was not on the target
  yet or the share API refused a file it held, the job log could not say, and the cause is not yet
  known. When the folder press applies fewer than two rows, `smoke-managed.sh` now prints, before it
  fails, the file's ledger rows, the mapping's passes since the seed, the folder's share rows, and
  whether the target holds the folder and the file now. Nothing passes or fails differently.
- **The Docker socket proxy is built from Tecnativa's docker-socket-proxy v0.6.0, which allows
  and refuses what v0.5.0 did** (workplan 0119). v0.6.0 keeps v0.5.0's configuration and
  entrypoint byte for byte, moved into a `system_files/` directory that one COPY takes, and the
  same environment switches with the same defaults, so what the Trigger.dev supervisor may ask
  Docker, and what it may not, is unchanged, and no switch allows more than before. Its
  Dockerfile now builds on HAProxy's `lts` tag and upgrades every Alpine package while the
  image builds. Neither is taken here: `lts` is HAProxy 3.4, the line this build already runs,
  and the base stays the pinned `haproxy:3.4.7-alpine` digest, which Dependabot moves, so the
  image holds what its name says. The image has a new name, so each machine builds it at its
  first `up` and restarts the proxy once. Upstream tagged v0.6.0 on 2026-11-17 at 09:25 UTC,
  and it is taken after its three-day floor.
- **Live's deploy refuses an `API_URL`, `WEB_URL` or `CORS_ORIGIN` that is not live's own
  address** (workplans 0132 T6 and T1b, 0140 T11). The API builds every consent's redirect, for
  Google, Microsoft, Dropbox and Cirrux Drive, from `API_URL`, and on 2026-11-20 Google refused
  live's first connect with `redirect_uri_mismatch` while it still named `managed.env.example`'s
  localhost; nothing in the deploy path had asked it. `deploy-live.sh` now refuses live's
  settings, in the deploy and its dry run, before anything moves, while any of the three is not
  set, not `https://`, or localhost or a loopback address, or while `API_URL` or `CORS_ORIGIN` is
  not the origin in `WEB_URL`, where live's API is reached from outside. It names each key, never
  its value, with the `env-upsert.sh` line that sets them. `stand-up-live.sh` asks `API_URL`
  beside `WEB_URL` and `CORS_ORIGIN`, and the guide's step 6 for live sets it. The refusal first
  applies at the deploy after the one that moves live onto this release: `deploy-live.sh` runs
  its copy from before the checkout moves.
- **The Trigger.dev dashboard's TLS front is built from Caddy 2.11.9-alpine's index of 2026-11-13**
  (workplan 0119; Dependabot, #1982). That index is the one of 2026-11-06 with a linux/riscv64
  image and its attestation added: the amd64 and arm64 images are the ones the front already ran,
  each read from the registry and hashed to its digest. The front's image name carries the hash of
  its Dockerfile's instructions, so `trigger-tls` and `trigger-tls-init` move to
  `localhost/caddy:2.11.9-alpine-9c1f752119a3`, built at the next bring-up.
- **The npm minor-and-patch group, 14 updates** (workplan 0119; Dependabot, #1971): at run time
  imapflow 2.12.1 and nodemailer 10.6.0 for the connectors, and croner 11.0.1 for the scheduler
  and the worker; in the web bundle `@tanstack/react-query` 5.108.0 and lucide-react 1.74.0; and
  build and test tools (eslint 10.15.0, typescript-eslint 8.73.0 with its plugin and parser, jsdom
  31.0.1, playwright-core 1.65.1, `@cyclonedx/cyclonedx-npm` 7.0.1, `@testing-library/user-event`
  14.6.12 and `@tanstack/react-query-devtools` 5.108.0). Taken after E2E (managed) was green on its
  head, and with the mail integration test reading each copy's arrival time back from a real
  Stalwart on imapflow 2.12.1.

### Security

- **A package OSV records as malicious fails the Security Scan** (workplan 0163). The scan's
  repository job reads `pnpm-lock.yaml` with osv-scanner v2.7.1, downloaded from its GitHub release
  and checked by its SHA-256, on every pull request, push to `main`, tag and Monday. A package an
  OSV malicious-package record (`MAL-…`) names fails the job, with the package and the record
  named. Every other advisory is listed in the job summary and passes, because `pnpm audit` stays
  the vulnerability gate. A scan that did not finish, or read almost none of the lockfile, fails
  too. The weekly pin watch says when a newer osv-scanner is out.
- **The Docker socket proxy no longer runs as root: it runs as HAProxy's own uid 99, and reaches
  the Docker socket through the socket's group, which the bring-up reads from the socket**
  (workplan 0119). An outside, read-only check of the repository reported the image's
  `USER root` (GEN-21). The image now ends as `USER 99:99`, the base's haproxy user, and
  `managed.yml` adds the host socket's group to the container, from `DOCKER_SOCKET_GID` in
  `.env`. Nobody sets that value: `ensure-env-secrets.sh` and every `bootstrap-managed.sh` run
  read it from `/var/run/docker.sock` and write it, so live's deploy script and the OTA gate
  both write it before their first `docker compose` call. Without it, Compose refuses to run;
  there is no fallback to root or to no group. The proxy keeps no capability, no-new-privileges,
  a read-only root filesystem and its one internal network. On every pull request that touches
  `deploy/`, CI starts the image on the runner's socket with managed.yml's settings and fails
  unless the image's user is 99:99 and every process in the container runs as uid 99. The image
  has a new name, which each machine builds at its next deploy.
- **The Trigger.dev webapp's image no longer carries undici 5.29.0 or its `@fastify/busboy`
  2.1.1: the one package that loaded them now loads the undici 6.29.1 the image already had**
  (workplan 0119). The image scan read six highs in the two, each fixed only in their next
  major: five in undici 5.29.0, and one in busboy 2.1.1, which only undici 5 needed. Their one
  user is `@connectrpc/connect-node` 1.4.0, which Depot's SDK brings and the webapp loads at every
  start, and which loads undici only to stand in for the `Headers` class on Node before 18;
  trigger-api runs Node 24. The image's build now points connect-node at the undici 6.29.1 it
  already installs for Remix, after checking every release, link and file it was read for, and
  removes undici 5.29.0 and busboy 2.1.1 with every link into them. As the image builds, it
  proves from where the webapp loads them that connect-node and Depot's SDK load with 6.29.1.
  Nothing is downloaded for it. The image has a new name, which each machine builds at its next
  deploy.

- **A stored credential is decrypted only with its full authentication tag** (workplan 0163).
  The credential store's AES-GCM cipher and decipher now both name the tag's length, 16 bytes, so
  Node itself refuses a shorter tag. Until now only a length check before decryption did.

### Fixed

- **A copied message keeps the time it arrived** (workplan 0002, 0001). The IMAP writer gave
  each message it copied no arrival time, so the target recorded the moment of copying: the time
  a mail app sorts "received" by, and the one a webmail shows when a message's `Date:` line is
  missing or unreadable. On 2026-11-20 four old messages copied from Gmail into Cirrux on the
  test environment showed the evening they were copied. The writer now sends the source's own
  arrival time (IMAP's INTERNALDATE, or Microsoft Graph's `receivedDateTime`), then the `Date:`
  line when the source gave none, and otherwise leaves the time to the target, as before. The
  JMAP writer read only the `Date:` line, and now takes the same order. Messages copied before
  this keep the time they were given: a later pass finds them by their Message-ID and leaves
  them as they are.
- **Files reach a Stalwart v1 server over JMAP** (workplan 0031, 0119). From v1.0 Stalwart names
  a file node's kind `@type` and requires it when a node is made, and calls its media type
  `mediaType`. The JMAP file target sent v0.16's names, so on a v1 server it could neither tell a
  file from a folder nor make either. It now speaks both, chosen by what the account's session
  says, and sends a v0.16 server exactly what it sent before, so the copies it already made there
  are still recognised as its own. To v1 it gives a media type without its parameters
  (`text/plain`, not `text/plain; charset=utf-8`), since v1 refuses the whole file otherwise.
- **A sign-in no longer binds anybody to a closed organisation** (workplan 0139 T7 (b)). An
  organisation a granted access request had made, closed before anybody signed in to it, was still
  taken up at the first sign-in with its address: the person became the active owner of an
  organisation that starts nothing (409 `account_closed`), and was never sent to ask for another.
  An invitation into a closed organisation was offered, and could be accepted, the same way. Now an
  organisation that is closed, or whose erasure is running, takes nobody in: its row stays as it
  was, `GET /api/me` lists neither it nor its invitation, and accepting that invitation answers
  404. A reopen before the erasure gives the row back at the next sign-in. A suspended
  organisation, which nothing writes, is unchanged. Somebody already bound to a closed
  organisation stays in it until it is reopened or erased.

## [0.2.0-alpha.12] - 2026-11-20

Two destinations are new. Cirrux takes mail, calendars, contacts and tasks, and its Drive
takes files once a deployment has a Cirrux client of its own, with a button that ends the
Drive sign-in alone. Infomaniak takes mail, calendars, contacts and tasks, its mail signed in
with the mailbox's own login. Neither has run against a live account yet. Nothing written to
either names a guest, and an event there that lists guests is left as it is: Cirrux emails every
guest it is shown, and Infomaniak is not yet tested. *Who is it for?* now chooses you, Moves and
Deletions name the item each row asks about, and a data type that fails no longer holds back the
ones after it. Underneath, the identity provider moves to Zitadel v4.20.4, the web, GoAccess and
the Trigger.dev dashboard's TLS front no longer run as root, every workflow job names the token
it uses, and the deploy tool's copy of effect moves past a high advisory. Live's deploy from
alpha.11 is one-way: ledger migrations 0068 and 0069 and managed migration 0061 move, and so
does the identity provider's pin.

### Added

- **Infomaniak as a destination** (workplan 0161). An **Infomaniak** card, on *Where does it go?*
  and on the Accounts page, adds one Infomaniak account for mail, calendars, contacts and tasks,
  with the servers Infomaniak publishes already in the boxes: `sync.infomaniak.com` on 443 for
  calendars, contacts and tasks, and `mail.infomaniak.com` on 993 for mail, as read from
  Infomaniak's help pages (FAQ 2427 and 1544, in French) on 2026-11-19. Infomaniak signs in to
  the two with different logins, and the card asks for both: the account's sync login, a short
  username such as AB12345 with an application password (or the account's own password without
  two-step validation), and, where mail moves, the mailbox's address with the password made for it
  on the address's Devices tab, since an application password is refused for mail. The mailbox
  password is stored only in the encrypted credential, every door refuses half a mail login, and
  *Replace credentials* with the two mail boxes left empty keeps the stored one. Test measures each
  part with its own login. Files are not part of the card: kDrive's WebDAV has an address of its
  own per drive and is not offered on every plan, and the Test says so. Until a pass shows that
  Infomaniak's calendar server sends no invitations, nothing written to it names a guest or an
  organiser, and an event there that lists a guest is neither rewritten nor deleted, as at
  Cirrux. The card has a setup checklist, a guide in English and Dutch, and a card on the site's
  *Where to*. Ledger migration 0069 widens `connection.kind` by `infomaniak`, and touches no row.
  Not yet run against a live Infomaniak account (0161 T2).
- ***Who is it for?* chooses you** (workplan 0153 T4; ADR-0050, amended 2026-11-19). When you
  start a migration, your own name is now chosen on its first screen, and you can still pick
  someone else. Say which person you are with *Myself* when adding a person on Migrations, or
  *This is me* on their page. Only you can say it of yourself, and removing a member from the
  organisation undoes theirs. *Add to*, under *Not with a person yet*, now starts at you as well,
  or at nobody, rather than at whoever is listed first.
- **Cirrux as a destination** (workplan 0160). A **Cirrux** card, on *Where does it go?* and on
  the Accounts page, adds one Cirrux mailbox for mail, calendars, contacts and tasks, with the
  servers Cirrux publishes already in the boxes: `api.cirrux.co` on 443 for calendars, contacts
  and reminders, and `imap.cirrux.co` on 993 for mail, as read from `https://cirrux.co/help/setup`
  and `https://cirrux.co/help/calendar` on 2026-11-19. It signs in with the mailbox's email
  address and an app password, which Cirrux makes per mailbox and requires; Test measures each
  part. Files are not part of the card: Cirrux Drive has no WebDAV, and is a sign-in added to the
  saved account afterwards (the next entry). The card has a setup checklist, a guide in English and Dutch, and a card on the site's *Where to*.
  Ledger migration 0068 widens `connection.kind` by `cirrux`, and touches no row. Not yet run
  against a live Cirrux mailbox: that is the owner's test (0160 T2).

- **Cirrux Drive as a destination for files** (workplan 0160 T5; ADR-0052). A Cirrux account
  on the Accounts page gains **Connect Cirrux Drive**: a person signs in to Cirrux, the server
  stores the Drive sign-in on that account beside its app password, and files can then go to
  the account's Cirrux Drive. Cirrux's refresh tokens rotate on every refresh, so this is the one
  provider whose stored credential a pass writes back: one refresh at a time per account, under
  the connection row's lock, encrypted through the one credential store, with a compare-and-swap
  on what was read, and never logged (ADR-0052). Files up to 2 GiB are uploaded: up to 100 MB in
  one request, and larger ones in parts encrypted here in Cirrux's own format, streamed and never
  held whole; a changed file is replaced only while its copy in Cirrux is the one this service
  wrote (`base_ctag`); folders are found by name, whatever their capitals; the modification time
  is kept; an approved deletion moves the copy to Cirrux's trash, never deletes it for good;
  storage is checked first, and Cirrux's rate limit is waited out. A file over 2 GiB is not
  moved, with the reason. A deployment needs its own Cirrux client,
  `CIRRUX_OAUTH_CLIENT_ID`, which Cirrux registers by hand; until it is set, Cirrux's files are a
  measured no that says so, and no button is offered. *Where does it go?* offers a saved Cirrux
  account for files once its Drive is connected. Built against a fake Cirrux; not yet run
  against a live client (0160 T2b).
- **Disconnect Cirrux Drive** (workplan 0160; ADR-0052). A Cirrux account whose Drive is
  connected shows **Disconnect Cirrux Drive** beside it on the Accounts page, and asks before it
  acts. It ends the Drive sign-in alone: the app password stays, so mail, calendars, contacts
  and tasks carry on, and nothing in the Drive is touched. The server removes the sign-in from the
  account's encrypted record under the same row lock a refresh takes
  (`POST /api/migrations/cirrux/disconnect`), records files as not connected and writes
  `connection.cirrux_drive_disconnected` to the audit log in the same transaction, and drops the
  access tokens it holds for the account; a pass already running elsewhere stops within a
  minute. Cirrux documents no way for an app to withdraw a sign-in, so Cirrux is not asked, and
  the answer says the sign-in lasts at Cirrux until it goes unused for 30 days, or until it is
  revoked under Settings → Security in Cirrux Mail; the receipt for deleting a Cirrux account now
  says the same. A migration that sends files there then
  fails its files with a sentence naming **Connect Cirrux Drive**, and writes them nowhere else.
  Pressing it on an account with nothing connected answers that there was nothing to disconnect.
  A data type's failure now keeps the category its own code stated, as a failed item's did, so
  the Accounts page names that button for it.

- **hadolint reads every Dockerfile on every pull request, and reports what it finds without
  failing anything yet** (workplan 0119). A read-only check of the repository had read the
  Dockerfiles by hadolint's rules once, and nothing in CI ran hadolint. *Dockerfile lint*
  (`.github/workflows/hadolint.yml`) now runs hadolint 2.15.1, pinned by its index digest, over
  every Dockerfile git lists, on every pull request, on `main` and on dispatch, and writes each
  file's findings to the job's summary; a finding with a recorded reason to stand is marked
  known, with the reason. Its config, `.hadolint.yaml`, ignores DL3008 and DL3018, packages
  installed without an exact version, which the owner decided on 2026-11-19 not to pin, and
  nothing else. No finding fails a pull request: the job becomes blocking after the two
  Trigger.dev Dockerfiles have had their pass. The weekly pin watch says when a newer hadolint
  is tagged.

### Changed

- **The identity provider moves to Zitadel v4.20.4, a patch whose two server changes this stack
  meets are in the sign-in providers it can add and in the password check** (workplan 0135 T7,
  0119). The Google, Microsoft and GitHub sign-ins `setup-zitadel.sh` can add now send a PKCE
  challenge on top of their client secret, so a code the provider issues is redeemed only by the
  sign-in that asked for it; Apple's is unchanged. Live offers none of these, only email and
  password, so there it changes nothing. Where the identity provider reads an account's password
  state, at sign-in or in a password change or reset, it now reads only the checks since the
  account's count of wrong passwords was last reset, where it read every check the account ever
  made; upstream keeps the count, and with it the lockout after ten wrong passwords, as they were.
  Its other fixes are in Zitadel's separate login application, which does not run here, and in a
  GitHub Enterprise Server sign-in, which is not configured here. Upstream's advisories could not
  be read when this was written, and none of its six commits reads as a security fix in what runs
  here, so it is not taken under the floor's exception: it is taken inside its three-day floor, which
  ends on 2026-11-20 at 13:38 UTC from its tip commit of 2026-11-17, on the owner's word of
  2026-11-19. No setup step is expected, so the database's schema stays where
  v4.20.3 left it and the way back is v4.20.3: read from upstream's diff, not run. v4.20.5 is left:
  its one fix is in that separate login application.
- **CI's migration lint moves to Atlas v1.4.0** (workplan 0119), from alpha.11's v1.3.10. Docker
  Hub published it on 2026-11-17 at 15:20 UTC, and it is taken inside its three-day floor, which
  ends on 2026-11-20 at 15:20, on the owner's word of 2026-11-19. Each architecture is checked by the SHA-256 of `/atlas` in the
  release's community image on Docker Hub. v1.4.0 is built from the upstream commit its git tag
  names, by the same Go with the same dependencies as v1.3.10. The two upstream commits since
  v1.3.10's add a section to Atlas's README and two options to `schema clean` in its Go SDK,
  which the CLI does not import, so the lint and its dev database run as they did. Nothing
  deployed changes.
- **The test stack's mail catcher is Mailpit v1.34.0** (workplan 0146 T11 (a), 0119), from
  v1.33.1: the minor kept current, taken inside its three-day floor, which ends on 2026-11-20, on
  the owner's word of 2026-11-19. It fixes GHSA-v887-64wg-qqc9,
  which v1.33.1 brought in: one message whose part header named a media type it could not parse,
  with an RFC 2231 parameter, ended the whole process. A panic in one SMTP session now drops that
  connection alone. The image scan read v1.33.1 at no critical and no high finding. It is built
  with Go 1.27.4, whose `net/http` fixes CVE-2026-97054, on the same Alpine 3.24.4 packages. Its
  release check is still off, read again at v1.34.0; what else it can send needs a setting this
  stack does not make, or a person asking for a check in its page. Its first start adds a column
  to the kept `mailpit.db` and fills it; v1.33.1 still opens that file. Live runs no catcher.
- **The public site's home page shows How it works as its page's five steps, each with a small
  picture, and the site says less where it said a thing twice** (workplan 0152). The home page
  showed three steps of its own and its page five; both now show the page's five, under the same
  five pictures, and each step on the home page links to its section of the page. Gone, in both
  languages: the line under *What it will not do*, the pricing page's opening line and the second
  half of *Two numbers decide your tier*, the note above each tier's button, and How it works's
  *What we would tell a friend*. Step 4 is *Check everything at your own pace*, and what cannot be
  moved is *clearly reported*.
- **How it works names the new home, and says what happens to your address and your apps**
  (workplan 0152). Step 2 is *Connect your old account and your new home*, and says what the new
  home is. Step 5 answers *Does my email address change?*: an address on a domain of your own comes
  along, and one of the old provider's stays behind. It also says which apps take the new account.
  The home page says Ownpace runs in the Netherlands, in the EU, as the privacy policy says, and a
  test holds the two together.

### Security

- **The deploy CLI's copy of effect moves to 3.22.4, past a regular expression that could take
  exponential time** (workplan 0119). pnpm audit named GHSA-7589-6fvf-x4pw (high) on the evening
  of 2026-11-19: the expression effect's `Schema.TemplateLiteral` compiles, in every version to
  3.22.0. The one copy below its fix, 3.21.0, came in through the Trigger.dev deploy CLI's build
  package and its Prisma config reader, which pins it exactly. That reader never calls
  `TemplateLiteral`, and only the build's Prisma extension loads it, which this repository does
  not use, so nothing here ran the expression. An override in `pnpm-workspace.yaml` gives it
  3.22.4, the release the lockfile already held for another of the CLI's packages, so the tree
  keeps one copy of effect. Nothing deployed changes.
- **The web image runs nginx as its own user from its first process, GoAccess's image ends as
  nobody, and three more Dockerfiles lose a pipe that could hide a failed command** (workplan
  0119). A read-only check of the repository read the web image and GoAccess's as containers that
  run as root, and listed where eight Dockerfiles break hadolint's rules. nginx now starts as uid
  101 with no capability; managed.yml's web sets `net.ipv4.ip_unprivileged_port_start=0`, so it
  still listens on port 80, and its health check runs with no shell. GoAccess ends as 65534:65534,
  the user the visit count already ran it as. The Docker socket proxy stays root, as upstream ships
  it, and its Dockerfile says why. It and the connection pooler get new image names, which each
  machine builds at its next deploy, and the tasks' base names its user by number. A new test
  holds every Dockerfile to six of hadolint's rules, and names each file that breaks one with its
  reason.
- **The Trigger.dev dashboard's TLS front runs as its own user, with no capability** (workplan
  0119). A read-only check of the repository read the front's image as a container that runs as
  root, which it did. Caddy now runs as uid 65532: it listens on port 3443, which needs no
  privilege, and Caddy 2.11.9's binary no longer needs the capability the front kept for 2.11.7.
  A one-shot gives the front's two volumes to that user before it starts, so the local
  certificate authority, and a browser's exception for its certificate, stay. Each machine builds
  the new image at its next deploy. Going back to an earlier release needs the volumes given back
  to root first; the bring-up guide gives the command.
- **The Stalwart test fixture's Dockerfile names its base by digest and its user by number, and
  the two base images a read-only check reported with a fixable high or critical stay, read and
  recorded** (workplan 0119). `packages/testing/fixtures/stalwart/Dockerfile`, which nothing here
  builds, now pins `stalwartlabs/stalwart:v0.16.27` by the digest of its index and says
  `USER 2000:2000`, the image's own `stalwart`, so a reading of the file no longer takes it for a
  container that runs as root; every Dockerfile is now held to a digest. The Stalwart image the
  tests run carries Debian 13's brotli 1.1.0-2 (CVE-2026-111497, on CISA's list of exploited
  vulnerabilities): no v0.16 release fixes it, Stalwart v1.1 does, and that move is the owner's
  (ADR-0022). Trigger.dev v4.8.5's own image carries what this repository's build of it removes;
  four packages with a fix are left in that build, each fixed only in a new major, and v4.8.6
  fixes none of them. Nothing that runs changes.
- **The advisory gate accepts nothing again: GitHub withdrew GHSA-fc5q-39xc-vjpf, the picomatch
  ReDoS it accepted by name, on 2026-11-18** (workplan 0119). `pnpm audit` no longer lists it, so
  its entry in `ACCEPTED` (`scripts/audit-advisories.mjs`) goes, a month before its last day, and
  the gate blocks every high as it did before 2026-11-17. The list stays for the next advisory the
  owner accepts by name.
- **The workflows give each job the token it uses, and no checkout leaves it on disk** (workplan
  0119). An outside, read-only check of `.github/workflows/` on 2026-11-19 named nineteen lines.
  `ci.yml`, the four E2E workflows and `no-committed-artifacts.yml` named no permissions, so their
  jobs ran on whatever the repository's settings give the default token; each now says
  `contents: read`. `images.yml` gave `packages: write` and `id-token: write` to every job; they
  now sit on `build`, the job that pushes and signs, and the top of the file only reads. Eighteen
  checkouts, in jobs that never push with git, kept the token in `.git/config` for every later
  step; each now says `persist-credentials: false`. The other three lines, the `actions/setup-node`
  steps that open three jobs that publish, restore no cache and did not change.
  `scripts/a-token-the-job-never-asked-for.unit.test.ts` holds all of it.

### Fixed

- **Moves and Deletions name the item each row asks about** (workplan 0159): a file renamed at
  the top of a drive read only `/ renamed` beside an ID and now reads
  `/report.pdf → report-final.pdf`, a moved file shows its name in both folders, and a message,
  an event or a contact shows its name, all from what the migration had already recorded.
- **Nothing written to Cirrux names a guest or an organiser, because Cirrux emails every guest**
  (workplan 0160, ADR-0043 amended). On 2026-11-19 the first calendar pass into a Cirrux test mailbox wrote events
  with every attendee and organiser marked `SCHEDULE-AGENT=CLIENT`, as for every target, and
  Cirrux emailed each attendee an invitation in the mailbox's name, past events included. The
  invitation it sent had dropped the marker. For a Cirrux target the calendar and task writers now
  write no `ATTENDEE` and no `ORGANIZER`: each is replaced by a `COMMENT` that names the person,
  so the copy still says who was there and Cirrux has nobody to email. An email alarm keeps its
  recipient, and verification compares as before. The connection test, the assessment and the
  audit row say this for Cirrux, instead of promising what the marker would do. Every other
  target gets the same bytes as before.
- **An event already at Cirrux that lists guests is left as it is, because changing or deleting it
  emails them** (workplan 0160, ADR-0043). Cirrux emails a guest a cancellation when they are taken
  off an event and when the event is deleted: a test of each on 2026-11-19 mailed one. A rewrite
  takes every guest off, so an event written before the guests came out would have emailed each of
  its guests a cancellation the first time it changed at the source. For a Cirrux target the
  calendar and task writers now read such a copy first, and one that lists a guest is neither
  rewritten nor deleted. The change at the source is not applied and is asked about again on the
  next pass; the run log says how many were left; *Deletions* and *Moves* answer that it was kept
  for its guests, and nothing is removed. Every other target gets the same requests as before.
- **A calendar or task list made at Cirrux is written to where Cirrux keeps it** (workplan 0160).
  With the calendar home found, the next pass into Cirrux, on 2026-11-19, made the source's
  calendar: Cirrux answered 201 and showed it, with the name asked for. Then it refused every
  event written to the calendar's address with 404, because Cirrux keeps a new calendar under an
  id of its own. In a home the server named, a new calendar is now asked for at a UUID of the
  writer's own, the same one on every pass, as Apple's apps do. The 201 is read back: a
  calendar at the address asked for, then at the `Location` the answer gave, then the calendar
  the home lists now and did not before, by its name. A 201 with no calendar anywhere fails, and
  says so. An event refused with 404 says whether its calendar is there at all. Servers with
  Nextcloud's layout get the same requests as before.
- **Calendars and task lists into Cirrux are made where Cirrux keeps them, instead of failing
  before the first event** (workplan 0160). With contacts corrected, the next pass into Cirrux, on
  2026-11-19, stopped at `MKCALENDAR failed for /calendars/<mailbox>/<slug>/ with status 404`.
  The CalDAV writer put every calendar at Nextcloud's `calendars/<user>/`, and Cirrux keeps them
  elsewhere. When the place it assumed is refused, the writer now asks the server where the
  account's calendars are (`/.well-known/caldav`, then the principal's calendar home, as RFC 6764
  and RFC 4791 say), the same question the contacts writer asks, now answered by one shared
  helper. It uses a calendar with the source's name that holds the same kind (events, or tasks
  for a task list) if one is there, makes the calendar in that home if the server allows it, and
  otherwise writes into the account's one calendar that holds that kind. It does not choose
  between several. Verification reads the same home. Servers with Nextcloud's layout get the
  same requests as before.
- **Contacts into Cirrux land in the mailbox's address book, instead of failing before the first
  card** (workplan 0160). The first contacts pass into Cirrux, on 2026-11-19, stopped at
  `MKCOL failed for /addressbooks/users/<mailbox>/address-book/ with status 501`. The CardDAV
  writer put every address book at Nextcloud's path and made a new one for each address book at
  the source. Cirrux makes none: every mailbox has one address book, Contacts, and neither
  CardDAV nor Cirrux's own API makes another. When the place it assumed is refused, the writer
  now asks the server where the account's address books are (`/.well-known/carddav`, then the
  principal's address book home, as RFC 6764 says). It uses a book with the source's name if one
  is there, makes the book in that home if the server allows it, and otherwise writes into the
  account's one address book. It does not choose between several. Verification reads the same
  home. A 501 is no longer retried five times as if the server were busy. Servers with
  Nextcloud's layout get the same requests as before.
- **Release no longer stops when GitHub answers 404 for a run it has just dispatched** (workplan
  0146). On 2026-11-18 the publish job dispatched Security Scan on `v0.2.0-alpha.11`, read the run
  whose id the dispatch gave back, was told 404 and stopped, while the run started and passed; a
  re-run of the failed job reused that green run and published the release. Until a run has
  answered once, `scripts/release-dispatch.mjs` now reads it again every five seconds, for five
  minutes at most; once it has answered, a 404 is still an error at once.
- **Seven places that caught an error and dropped it now say it, or pass it on** (workplan 0006
  J). *Read everything back* on the confirmed list no longer starts a pass when the read of the
  runs before it fails: it shows the failure, as a failed press does, because without that read
  the watch could take the last pass for this one. On the appliance, a request whose body the
  client cut short, to set a standing answer or to keep a migration copying, is logged as a
  failed request, where it was answered 400 with nothing in the log; a body that is not JSON keeps
  its 400. A pass that cannot ask the ledger about a window of items at once says why in its log
  as it asks about each one on its own. And three things the web app sends without waiting, the
  visit a migration's page records, the removal of an account a failed check left and the report
  of an answer a page could not read, still let a failed request go and now throw anything else.
- **A data type that fails no longer holds back the ones after it** (workplan 0143): when your
  calendars fail to copy, your tasks, mail and files are still copied in the same pass, and the
  pass still shows as failed, naming each data type that failed.

## [0.2.0-alpha.11] - 2026-11-17

An operator can now close and reopen an organisation from its support page:
for a tester who asks to end their account and cannot press their own Close,
or for an organisation nobody uses. The list of organisations says which ones
nobody uses, when each one's latest pass began, and when a closed one is
erased. Underneath, Trigger.dev's object store moves to Chainguard's newest
MinIO build, with glibc's fixes for two vulnerabilities, and the Microsoft
sign-in library and pnpm move on. The advisory gate accepts one advisory no
release fixes yet, a ReDoS in picomatch that only developer tools reach, by
name and until 2026-12-17 at most. Live's deploy from alpha.10 is one-way:
managed migration 0060 adds five columns to the operator's view of
organisations, so the deploy takes a copy first.

### Security

- **The advisory gate accepts GHSA-fc5q-39xc-vjpf (CVE-2026-112366, high), a ReDoS in picomatch
  that no release fixes, by name and to 2026-12-17 at most** (workplan 0119). GitHub's advisory
  database reviewed it on 2026-11-17. It covers every picomatch release, and this repository
  reaches it only through developer tools: vitest, vite, typescript-eslint, and the Trigger.dev
  deploy CLI's config loader. With nothing to move to, it turned every Security Scan red, `main`'s
  and the one Release runs on the commit it tags. `scripts/audit-advisories.mjs` now keeps a list,
  `ACCEPTED`, of advisories the owner accepted by name, each for a month at most. The row stays in
  the report, marked accepted, and the gate blocks again the day a release fixes it, a production
  path reaches it, its severity rises, or its last day passes.
- **Trigger.dev's object store runs Chainguard's newest MinIO build, pushed 2026-11-17, with
  glibc's fixes for CVE-2026-100290 and CVE-2026-115819** (workplan 0119, 0146 T7): glibc
  2.44-r20 fixes a double free after an allocation failure in `regcomp` and `regexec`, and a
  double null terminator in the wide `scanf`'s `%s` and `%[`. In this image the shell the object
  store's one-shot runs loads it; the server and its `mc` client are static and load none. The
  server moves to the fork's RELEASE.2026-11-16T00-11-40Z, which builds to the same code as the
  release before it, and `mc` is the same file. Nothing a stack sets changes; the next bring-up
  pulls it, and the data volume carries over. Taken before its three-day floor, on the owner's
  waiver.

### Added

- **An operator closes and reopens an organisation from its support page, and the list of
  organisations says which ones nobody uses** (workplan 0139 T7 (b)): *Close this organisation*
  takes a window of 0, 7, 30 or 90 days and the request it acts on, arms before it acts, and for a
  window of 0, which cannot be undone, asks for the organisation's name as well. It is the close
  `operator.sh close` makes, through the same function (`closeAccount`): the same dates, the same
  sentences to send in English and in Dutch, and the same audit row, `tenant.closed`, with the
  operator and the reference beside `via: operator`. While the window is open, *Reopen* undoes it,
  recorded as `tenant.reopened`; the owner's own reopen is now recorded the same way. The list
  counts each organisation's active members, connections and migrations, says when its latest pass
  began and when a closed one is erased, marks an open one nobody signed in to or nothing is
  connected to, and filters to those (managed migration 0060). A subject who is not an operator
  closes and reopens nothing, and is told only that there is no such organisation.

### Changed

- **`@azure/msal-node` 7.2.2, with `@azure/msal-common` 16.16.2, and `@testing-library/user-event`
  14.6.10** (workplan 0119; Dependabot, #1920): at run time, the library the connectors sign
  Microsoft 365 sources in with, whose 7.2.2 sanitises authorization code response payloads the
  same way across its Node clients and keeps raw exception data from bypassing its PII filter, by
  upstream's notes; user-event, a test tool, now follows the browser's rule for a form's implicit
  submission. Both were published on 2026-11-12. Taken after E2E (managed) was green on its head
  (run 43825325675); the O365 lane, which signs in with it against a real tenant, has had no run
  since 2026-11-02 (0141 T13 (a)).
- **pnpm is 11.28.12, from 11.28.9** (workplan 0119; the pin watch's #1923): CI and the images
  take pnpm from `packageManager`, and the pnpm a host deploys with switches itself to it.
  11.28.12 is the one of the three with a security fix: a `${VAR}` placeholder in a registry
  address in `pnpm-workspace.yaml` or `.npmrc` now fails the command, where pnpm used to resolve
  from another registry, and the `node-gyp` it bundles no longer ships undici 6, which scanners
  flag for CVE-2026-84947. This repository writes no such address. 11.28.10 and 11.28.11 fix the
  store's prune, frozen installs and `pnpm deploy`. Published on 2026-11-13 and taken after
  pnpm's three days. The lockfile does not change.

### Fixed

- **The operator runbook no longer speaks of a close button a tester has** (workplans 0139 T7
  and 0144 T8): a tester has none yet, so the operator makes every close a tester asks for, with
  `operator.sh close` or, since the entry under Added, from the organisation's support page. Both
  are the same close as the owner's route, `POST /api/tenants/:tenantId/close`.
- **`operator.sh check` names the close for an abandoned organisation, and `clean empty-tenant` no
  longer runs a delete the database refuses** (workplan 0139 T7 (a)): an organisation made by a
  granted access request cannot be deleted while the request names it (migration 0007), and on a
  stack that lets people in by request every organisation is one. The clean now refuses such an
  organisation, and the check prints `operator.sh close <tenant-id> 0 …` for it, for an
  organisation with nobody active, and, from an unanswered invitation, when the invitee is all
  there is.

## [0.2.0-alpha.10] - 2026-11-15

A Google or Microsoft account's *Reconnect* now starts from the types the
account already carries, folds the client fields away where this service
carries the provider's own app, and carries on at once the migrations that
were failing on that account, without waiting for the next attempt or a press
of *Sync now*. When a provider refuses a token, the run's log keeps the
provider's own words, after the hint that names the likely cause. Underneath,
the test-only Nextcloud of the demo, the dev stack and the integration tests
moves to 35.0.3; live runs no Nextcloud. Live's deploy from alpha.9 moves no
migration and no pin live runs.

### Security

- **The demo's, the dev stack's and the integration tests' Nextcloud move to 35.0.3, and CI's
  second-major fixture to 34.0.6, which carry the fixes for three of the eight criticals the image
  scan read in the test-only Nextcloud** (workplan 0119): `nextcloud:35.0.3-apache@sha256:8a7a65b8…`
  in `managed.yml`, `dev.yml` and the Testcontainers default, and
  `nextcloud:34.0.6-apache@sha256:3031e7f8…` in `nextcloud-second-major.yml`, both pushed on
  2026-11-14. Both carry libopenexr 3.2.12-1~deb13u1 (CVE-2026-42216, CVE-2026-42217) and
  linux-libc-dev 6.12.115-2 (CVE-2026-99083), with newer apt, ImageMagick, libpq5 and zlib1g, and
  35.0.3 symfony/http-foundation 7.4.21. Not apache2: its fix for CVE-2026-119618 (2.4.71-1~deb13u1)
  waits for a rebuild of the PHP image they are built on, and libxml2's CVE-2026-6653 has no fix
  yet. Upstream's two patch releases fix CalDAV and CardDAV sync (a CardDAV sync truncated on SQLite
  now says so, and old sync tokens are pruned as configured), sharing and public-share sign-in, and
  harden logins and sessions. A patch is one way for Nextcloud's data, as a major is: the first
  start of 35.0.3 upgrades the OTA demo's volume and its database (`occ upgrade`), and 35.0.2
  refuses them afterwards, so E2E (managed) on the branch is that upgrade and the merge follows it
  before the next nightly. The branch's image scan read 35.0.3 at 5 critical, 202 high and 10 with a
  fix, from 35.0.2's 8, 379 and 193. A developer's `dev.yml` Nextcloud upgrades on its next `up`.
  Live runs no Nextcloud. Both are taken inside their three-day floor, which ends on 2026-11-17 at
  01:54:42 and 01:52:58 UTC and is waived for alpha.10.

### Changed

- **Reconnect starts from the types the account carries, and folds the client fields away where
  the deployment carries its own app** (workplan 0140 T2 (b)). On a Google or Microsoft account's
  row, *Reconnect* opened its type ticks empty, so an account that already carried calendars,
  contacts and tasks had to be ticked again, type by type, beside a client id, a client secret and
  a refresh token in plain view that the consent button fills itself. The ticks now start from
  every type this deployment serves but those the account's last Test measured as not carried, the
  rule a measurement is read by everywhere (only a measured no constrains), and opening or closing
  the panel puts them back there; they stay on screen and what is asked is exactly what is ticked.
  Where the deployment carries the provider's own app, the client pair and the token fold under
  the add form's own words, and a service account key or an app password under *More options*;
  typed values are kept and sent either way. Without the deployment's app every box stays in view,
  as before. A new account still starts from no ticks.

### Fixed

- **A provider's token refusal keeps its own words on the managed service, after our hint instead
  of before it** (workplan 0136 T3). A Google account whose refresh token Google no longer honours
  (an OAuth client in Testing has its tokens expired after seven days) failed every pass with
  `invalid_grant`, and the run's log on the OTA stack read *"Google refused the token request
  (400): the server answered with something that is not a DAV, JMAP or IMAP error"*. Two reasons:
  an OAuth 2.0 token endpoint's error response (RFC 6749 §5.2) was no document the rule kept the
  words of, and Google's, Box's and Dropbox's token providers wrote their hint after the
  provider's body, so the body was not the last thing in the message. The rule now keeps the words
  of such a response, for its six registered codes only, and the providers write the hint first:
  the log reads *"Google refused the token request: "invalid_grant" from Google means the refresh
  token is no longer usable. … Google answered (400): invalid_grant — Bad Request"*, Google's
  words for that account's token. A line stored before this keeps the old answer.
- **A reconnect carries on the migrations that were failing on that account at once** (workplans
  0065, 0022 T2). The Accounts page and a migration's page both say that after *Reconnect* or
  *Replace credentials* the migration carries on from where it stopped, and nothing made it: a
  migration that kept failing for a cause only a person can fix is asked less and less often (an
  hour apart after three failed passes, four hours after six, a day after twelve), and a stored
  credential did not change that. On the OTA stack a Google account's expired refresh token was
  reconnected and nothing ran until *Sync now* was pressed by hand. A rotation that stores its
  credential now presses *Sync now* for each migration the account's card lists as failing for
  such a cause, through the button's own gates (a closed organisation, a paused migration, a
  withdrawn grant, Free's pace, an operator hold), and the answer lists which started (`resumed`)
  and which a gate refused (`notResumed`). A press that fails is logged with a reference and never
  fails the rotation.

## [0.2.0-alpha.9] - 2026-11-15

Nothing changes on a tester's screen. Underneath, the task images' registry,
which takes pushes and serves pulls without a sign-in, is on a network of its
own, so the stack's other containers can no longer push to it, pull from it or
reach CVE-2026-78667 in its Go. Trigger.dev's ClickHouse moves to 26.8.37.168,
a patch of its LTS line whose Ubuntu base carries apt's fix, and its object
store to Chainguard's newest MinIO build, the same release rebuilt; the image
scan reads both at 0 critical and 0 high. Both Trigger.dev images drop
cross-spawn 5.1.0, which nothing in them runs. Kept current beside them:
Dependabot's npm group of 19, PGlite 0.5.16 among them, still on PostgreSQL
18.6, GoAccess's Alpine and the SBOM tool, so this release's `bom.json` is the
first in CycloneDX 1.7, and the release-age exceptions alpha.8 needed are
gone, their floors passed. The README, the bring-up guide and 32 other docs
say what holds now. Live's deploy from alpha.8 is one-way by the deploy's own
rule: the ClickHouse pin moves, and no migration does.

### Security

- **The task images' registry is on a network of its own, which nothing else joins** (workplan
  0136 T4, built ahead of the rest of T4): `trigger-registry` takes pushes and serves pulls with
  no authentication, and it was on `ownpace-network`. Every container there could push task
  images to it or pull them, including the web app, the API, Zitadel, Nextcloud and every task
  run. It is now on `trigger-task-images`, alone. The CLI pushes and the host's Docker daemon
  pulls through its port on 127.0.0.1, as before. This also keeps CVE-2026-78667 (Go 1.26.8's
  `net/http`, in the registry's binary until distribution releases) away from every container. A
  guard holds the file to it, and the smoke finds no such name from the API container.
- **Trigger.dev's ClickHouse moves to 26.8.37.168-lts, whose Ubuntu base fixes CVE-2026-109518 in
  apt** (workplan 0119): `clickhouse/clickhouse-server:26.8.37.168` by its index digest
  `a5670285…`, amd64 and arm64, a patch of the 26.8 LTS line the stack already runs. The image
  scan read two highs in 26.8.36.3, CVE-2026-109518 in `apt` and `libapt-pkg6.0` 2.4.14; this
  image carries 2.4.15ubuntu0.1 on both platforms. Nothing in the container runs apt, so neither
  was reached. The release also brings 137 fixes ClickHouse backported to 26.8, among them a bound
  on PostgreSQL-protocol messages read before authentication, on a port only `trigger-api` can
  reach. None changes what ClickHouse writes to its volume or a default the two mounted files
  set, so 26.8.36.3 can still read the volume (read in the source; no downgrade was run). The next
  bring-up pulls the image and restarts ClickHouse on its volume, as E2E (managed) on its branch
  did on the OTA stack's, green (run 43651027054), and the image scan of the branch reads it at 0
  critical and 0 high. Taken inside its three-day floor, which ends 2026-11-17 at 10:18 UTC and is
  waived for alpha.9.
- **Both Trigger.dev images drop cross-spawn 5.1.0, with every link pnpm made to it** (workplan
  0119, 0146 T16): the image scan read CVE-2024-21538 (high, a regular-expression denial of
  service, fixed in 6.0.6 and 7.0.5) once in each, in pnpm's store. Its one requirer is
  spawndamnit 2.0.0, under the root's `@changesets/cli` 2.26.2, Trigger.dev's release tooling,
  which neither container runs. Each build removes pnpm's directory for it and spawndamnit's link
  to it, and in the supervisor pnpm's hoisted link too, since there it is the one cross-spawn; the
  webapp's hoisted cross-spawn is 7.0.6, which stays. Before anything is removed, each build
  checks the package is cross-spawn 5.1.0 and, walking the whole image, that it is the one copy and
  that nothing else links into it; after, that nothing of it is left; a Trigger.dev that moves or
  drops it stops the build by name. The images take new names,
  `localhost/trigger.dev:v4.8.5-c3d2ec340994` and `localhost/supervisor:v4.8.5-e3631e107ba7`, so
  the next `up` builds both and recreates `trigger-api` and `trigger-supervisor` once, as E2E
  (managed) on its branch did on the OTA stack, green (run 43661536922). The image scan of the
  branch reads the webapp at 1 critical, 20 high and 8 with a fix (from 1, 21 and 9) and the
  supervisor at 0, 0 and 0 (from 0, 1 and 1).

### Changed

- **The release-age exceptions that alpha.8's waivers added are gone, their floors passed**
  (workplan 0119): `minimumReleaseAgeExclude` in `pnpm-workspace.yaml` no longer names Trigger.dev
  v4.8.5's five packages (floor passed 2026-11-15 00:43 UTC) or hono 4.13.18 and
  `@hono/node-server` 2.1.7 (2026-11-14 09:11 UTC), each taken inside pnpm's three days, waived
  for alpha.8. The lockfile does not change, and a frozen install passes the
  floor without them. Four entries remain.
- **GoAccess, which counts the site's visits, is built on Alpine 3.24.4** (workplan 0119; from
  3.24.3, Dependabot, #1892): both stages of `deploy/compose/goaccess/Dockerfile` start from
  `alpine:3.24.4` by tag and digest, whose base differs from 3.24.3's in apk-tools and libapk
  (3.0.9). Live's duty `visits` builds the image again on its first run after the deploy that
  brings it, which needs Docker Hub, Alpine's package mirrors and GitHub. Kept current, not a
  security fix: the image scan read GoAccess's image at 0 critical and 0 high before it.
- **The release's `bom.json` is written by `@cyclonedx/cyclonedx-npm` 7.0.0, as CycloneDX 1.7**
  (workplan 0119; from 6.0.1, Dependabot, #1894): Security Scan names no spec version, so the SBOM
  takes 7.0's default, 1.7 where it was 1.6, and this release's `bom.json` is the first in 1.7.
  Release's verify checks only the file's format and the version its root component names, and
  prints the spec version. ajv, xmlbuilder2 and libxmljs2 leave the tool's own manifest and stay as
  optional dependencies of `@cyclonedx/cyclonedx-library` 10.5.0, so its validation still runs. A
  dev tool, in no shipped code; 7.0.0 was published on 2026-11-09.
- **The npm minor-and-patch group, 19 updates** (workplan 0119; Dependabot, #1893): at run time
  `@azure/msal-node` 7.2.1, imapflow 2.11.0 and nodemailer 10.5.0 for the connectors (10.5.0 takes
  in 10.4.1, upstream's security patch release for internationalised recipient domains; the
  connectors check no recipient domain, so it is read as not reached), `@electric-sql/pglite`
  0.5.16 for the ledger and the appliance on PGlite (still PostgreSQL 18.6) and jose 6.2.17 for the
  api; in the web bundle `@tanstack/react-query` 5.107.1, lucide-react 1.72.0, zustand 5.1.0 and
  axios 1.21.1; and build and test tools (vite 8.3.8, tailwindcss 4.3.5, typescript-eslint 8.72.2
  and three more). Taken after E2E (managed) and E2E (self-hosted) on Postgres and on PGlite were
  green on its head.
- **Trigger.dev's object store runs Chainguard's newest MinIO build, pushed 2026-11-14** (workplan
  0119, 0146 T7): the same MinIO release, RELEASE.2026-11-12T01-15-23Z, rebuilt with
  OpenTelemetry-Go 1.47.0 and go.yaml.in/yaml/v3 3.0.5, the same `mc` client byte for byte, and
  glibc and libgcc rebuilt from their same sources, changing no code. Kept current, not a security
  fix: the image scan reads the build before it, on alpha.8's tag, and this one, on its branch, at
  0 critical and 0 high, and Go's vulnerability database names no advisory for a module the
  rebuild moves. The release check is still off and nothing a stack sets changes; the next
  bring-up pulls it, and the data volume carries over, as E2E (managed) on its branch showed on the
  OTA stack's, green (run 43643803859). Taken inside its three-day floor, which ends 2026-11-17 at
  20:10 UTC and is waived for alpha.9.
- **The README, the managed bring-up guide and 32 other docs say what holds now, without old
  releases or task numbers** (#1908, #1911). Every rule, procedure, command and limit that still
  holds stays, stated as a rule, and the statements that were wrong are corrected: the Windows runbook's mid-sync test stops the
  scheduled task `install-task.ps1` registers, not a Windows service that no longer exists; and
  the architecture says each customer registers a single-tenant Entra app in their own tenant
  (ADR-0006), so there is no multi-tenant app to verify, and that the price pays for running and
  building the service (ADR-0014); and the bring-up guide no longer says live is still to be stood
  up or that its legal texts are drafts. Workplans, ADRs and the released sections of this file
  stay as they were.

## [0.2.0-alpha.8] - 2026-11-14

alpha.8 is a security release for the managed stacks and the appliance; nothing
a tester does changes. The identity provider moves to Zitadel v4.20.3, which
carries v4.20.2's fix in the library that parses signing keys and adds one in
the sign-in it serves. Every Postgres server moves to PostgreSQL 18.7, the
security release of 2026-11-12, which also clears the 19 highs the image scan
read in 18.6's base; the appliance on PGlite, which is what the Windows zip
runs, has no server and stays on the PostgreSQL 18.6 that PGlite embeds. The
managed stack's pooler is built here on upstream's image, with five Alpine
packages at the versions that carry their fixes, which clears the 79 highs the
image scan read in it. Node moves to 26.13.1, nodejs.org's security release, in
the API, the appliance, the tasks' base, the web build and the Windows zip, the
first three on Google's distroless build, which also carries Debian's zlib1g
fix. Trigger.dev moves to v4.8.5, on Node 24.22.3 and with v4.8.4's hardening,
and its object store runs Chainguard's newest MinIO build, which is past a
finding in its compress library. Its webapp's goose is v3.30.1's release binary,
built past two findings the image scan read in v3.29.0's. Under the deploy CLI,
hono and `@hono/node-server` move past seven advisories, so `pnpm audit` reads
one again, the one kept on purpose. Kept current beside them: the tasks' image
registry, now pinned by its index digest, the web image's nginx and the socket
proxy's HAProxy, the test stack's Mailpit, CI's Atlas, jsdom, and Dependabot's
npm and actions groups. Release's verify, the webapp's goose download and the
scan's Trivy download now wait out a few minutes of GitHub's release download
not answering. Live's deploy from alpha.7 is one-way by the deploy's own rule:
the identity provider's and Trigger.dev's pins move, and no migration does. That
deploy first takes its copy before the update, with three dumps: the app's
database, the sign-in service's with the server's roles, and the task runner's.

### Security

- **The identity provider moves to Zitadel v4.20.3, whose eight fixes read as security fixes,
  one of them in the sign-in the stack serves** (workplan 0135 T7, 0119): Zitadel's own login now
  issues an authorization code only once the sign-in is complete and binds it to the person who
  completed it, and the token endpoint refuses a code whose sign-in was not finished or that
  names somebody else. A public host header that is not a plain host name is answered 400 before
  a password-reset, invite or verification link is built from it; nothing here sends that
  header. A password check through the session API follows the organisation's login policy, and
  finishing a sign-in through that API always needs the `session.link` permission; here only the
  gate's smoke calls either, and it is expected to meet both. The other four fixes are in
  Zitadel's separate login application, which does not run here. Upstream's advisories could not
  be read when this was written, so no severity and no CVE id is named. No setup step is
  expected, so the database's schema stays where v4.20.2 left it: read from upstream's diff, not
  run. A person in the middle of signing in when the provider restarts on it signs in again,
  once. The tag's tip commit is of 2026-11-13 at 11:55 UTC, inside the three-day floor until
  2026-11-16 at 11:55 at the earliest, and it is taken under the floor's exception for a security
  fix.

- **The Trigger.dev webapp's goose is v3.30.1's release binary, built past the two high findings
  the image scan read in v3.29.0's** (workplan 0119). goose runs Trigger.dev's ClickHouse
  migrations at each start of `trigger-api`. The scan of `main` on 2026-11-13 read
  CVE-2026-111943 in the Go 1.27.2 its v3.29.0 binary was built with (fixed in 1.27.3) and
  CVE-2026-78661 in its golang.org/x/net v0.61.0 (fixed in v0.62.0); v3.30.1 is built with Go
  1.27.4 and x/net v0.62.0. The build still fetches the release's asset from GitHub, refuses any
  other SHA-256, and proves nothing else in the image changed. What goose sends ClickHouse is
  unchanged: its command, its ClickHouse dialect and the code `goose up` runs through are
  v3.29.0's byte for byte, and what changed in its SQL parser reaches none of Trigger.dev's 55
  ClickHouse migrations. The image takes a new name,
  `localhost/trigger.dev:v4.8.5-1c2ba0d89644`, so the next `up` builds it and recreates
  `trigger-api` once. The image scan of the branch read 1 critical, 17 high and 9 with a fix,
  from 1, 19 and 11. v3.30.1 was published on 2026-11-12 at 14:02 UTC and is inside its
  three-day floor until 2026-11-15 at 14:02: taken before it on the owner's waiver of
  2026-11-13, *"Waive all waiting time."*

- **The managed stack's pooler is built here on upstream's image, with five Alpine packages at the
  versions that carry their fixes, which clears its 79 highs** (workplan 0119): the image scan of
  2026-11-13 read `edoburu/pgbouncer:v1.26.1-p0` at 79 high findings, every one fixed in Alpine: 38
  each in libpq and postgresql18-client 18.6-r0 (PostgreSQL 18.7's fixes: CVE-2026-6460,
  CVE-2026-6467, CVE-2026-14661, CVE-2026-18447 and 34 more), one each in musl and musl-utils
  1.2.6-r2 (CVE-2026-107891) and one in zlib 1.3.2-r0 (CVE-2026-85091). Upstream's newest image is
  of 2026-10-19, on packages of 2026-09-30, so no pin clears them. PgBouncer links neither libpq
  nor zlib; psql, which the healthcheck runs against the container's own pooler, is what loads
  libpq, so all 79 are almost certainly out of anybody's reach here. `managed.yml`'s pgbouncer now
  runs `localhost/pgbouncer:v1.26.1-p0-db1368bd0eb6`, built from `deploy/compose/pgbouncer`:
  upstream's image by digest, with libpq and postgresql18-client 18.7-r0, musl and musl-utils
  1.2.6-r3 and zlib 1.4-r0 from Alpine's signed repository, at exactly those versions. PgBouncer
  1.26.1, its user, its entrypoint and its command are upstream's. The pooler is built and restarts
  once at the deploy; the build reaches Alpine's mirror as well as Docker Hub, once per machine and
  name, and goes again once upstream's image carries the five. A newer PgBouncer arrives as
  Dependabot's pull request; upstream's rebuild of the same one, tagged `-p<n+1>`, does not, so
  the weekly pin watch names it and says it is moved by hand. The two PostgreSQL packages were
  taken inside their three-day floor, on the owner's waiver.

- **`pnpm audit` reads one advisory again, the one kept on purpose: hono 4.13.18 and
  `@hono/node-server` 2.1.7 under the deploy CLI** (workplan 0119). Seven advisories, six moderate
  and one low, reached the tree on one path, the MCP library the Trigger.dev deploy CLI brings
  (`@modelcontextprotocol/sdk` 1.32.2), which had hono 4.13.14 and `@hono/node-server` 2.1.5:
  GHSA-4m76-xfj5-7975, GHSA-h7mg-cq63-vhpq, GHSA-46wx-v44x-9hh2, GHSA-4h7h-rv7c-7m2v and
  GHSA-3gg2-335m-rxc6 in hono, GHSA-qv5m-9pm6-hqp3 and GHSA-jpvv-r467-5p4w in `@hono/node-server`.
  Two overrides in `pnpm-workspace.yaml` move them, with the reason beside them. They go past
  the advisories' fixes (4.13.16 and 2.1.6), hono by two releases and `@hono/node-server` by one,
  because upstream merged four more fixes in hono 4.13.18 and one more in `@hono/node-server`
  2.1.7. Those five are read as security fixes from their commit title, "Merge commit from fork",
  which the five advisory fixes of hono 4.13.16 also carry, and from upstream's own words in four
  of them; no advisory in npm's database names them yet. Both are from 2026-11-11, so they are
  taken before their three-day floor, on the owner's waiver. Nothing shipped changes, and none
  of this code runs here: the CLI runs on the host for `whoami` and `deploy`, its MCP server
  speaks stdio, and no command of it loads either package. What is left is minimatch 10.2.6
  under the same CLI, kept because the CLI does not start on minimatch 11. Both entries go once
  the CLI's MCP library asks for these releases itself.

- **Trigger.dev moves to v4.8.5, whose webapp and supervisor run on Node 24.22.3, Node's security
  release of 2026-11-11** (workplan 0119): nine fixes rated High, in http, http2 and tls. It also
  takes v4.8.4's hardening: a malformed Host header is refused, a rotated API key in its grace
  window can no longer read the key that replaced it, and re-enrolling a second factor asks for the
  current code. Upstream now ships the fixed releases of dompurify, undici, follow-redirects,
  body-parser, systeminformation and effect itself, so the builds here no longer swap them in, and
  the two copies of effect and the copy of body-parser no swap could reach are fixed too. A CLI
  login made from now on lapses after 90 days unused (upstream's default is 7), and logins made
  before never lapse; Trigger.dev's admin API is switched off. The upgrade migrates Trigger.dev's
  database one way, with twelve additive changes, so the way back is the dump taken before it.
  Taken before its three-day floor, on the owner's waiver.

- **Both Postgres images move to PostgreSQL 18.7, the security release of 2026-11-12, which also
  clears the 19 highs the image scan read in their base** (workplan 0119): PostgreSQL's notes list
  53 security fixes, under 52 CVE ids. One needs no sign-in: a crafted cancel request could crash
  the server and restart it (CVE-2026-116322), for anybody who can open a TCP connection to the
  database, which here is the stack's own containers and the host's loopback. The rest need a
  signed-in role running crafted SQL (among them use-after-frees, buffer overruns, an index plan
  that could lead to running code, CVE-2026-116331, and row security checked too late in
  `INSERT … ON CONFLICT`, CVE-2026-120154), or are in client tools, pg_dump and pg_restore among
  them, which the backups here run (CVE-2026-116318, CVE-2026-116314). The managed stacks' two
  databases and the appliance's build on `postgres:18.7-alpine` (`75dcac3d…`), on Alpine 3.24.4.
  Its krb5-libs 1.22.3 and libxslt 1.1.43-r4 clear the 19 highs the image scan of 2026-11-12 read
  in the 18.6 base: 16 in krb5-libs 1.22.2-r1 (CVE-2026-40355, CVE-2026-40356, CVE-2026-71199,
  CVE-2026-71200 and 12 more) and 3 in libxslt 1.1.43-r3 (CVE-2026-9947, CVE-2026-87636,
  CVE-2026-125350), all almost certainly out of anybody's reach here. Its brotli-libs and libcurl
  carry the two fixes the build has taken from Alpine's mirror since alpha.4, so the build takes
  nothing from Alpine's mirror any more, and needs Docker Hub alone. musl and ICU did not move, so
  text sorts as before. Both builds are now named `localhost/postgres:18.7-alpine-2d3b1894d8f1`,
  so every Postgres server, the appliance's too, is rebuilt and restarted once. The appliance on
  PGlite, which is what the Windows zip runs, has no Postgres server and stays on PostgreSQL 18.6:
  PGlite 0.5.15 embeds it, and so does 0.5.16, the newest, so no PGlite release carries 18.7 yet.
  There the database runs inside the appliance's own process and listens on no port, so a cancel
  request has no connection to arrive on, and the SQL it runs is the appliance's own: almost
  certainly out of anybody's reach there too. No REINDEX is needed: 18.7 asks for one after the
  update of btree indexes on `bpchar` columns and of `gist_trgm_ops` indexes, and no database
  here has either. The two GIN indexes here, Trigger.dev's
  `TaskRun_runTags_idx` and Zitadel's `unique_constraints_owners_gin`, need one only if corruption
  is suspected, and nothing suggests it. Nothing here takes incremental backups, which 18.7 says
  not to trust: every copy is a `pg_dump`. The image was pushed 2026-11-12 at 22:18 UTC, inside
  the three-day floor until 2026-11-15 at 22:18. The owner took the floor's security exception on
  2026-11-13: *"PostgreSQL 18.7 in current next alpha (8?)"*, and *"And, waive the days for wait
  on Postgress"*.

- **The identity provider is past CVE-2026-116587 in its go-jose, since Zitadel v4.20.2** (workplan
  0135 T7, 0119):
  its go-jose moves from 4.1.4 to 4.1.7, the fix of CVE-2026-116587, which the week's image
  scans have read in Zitadel since 2026-11-02, in the library that parses the signing keys an
  identity provider is handed. A password change in an organisation with no notification policy
  no longer stops Zitadel's mail handler. No setup step, so the database's schema stays where
  v4.20.1 left it. That release was taken on 2026-11-13 (#1877). What this release runs is
  v4.20.3, above, which carries the same fix.

- **Node 26.13.1, nodejs.org's security release of 2026-11-11, in the API, the appliance, the
  tasks' base, the web build and the Windows zip, the first three on Google's distroless build,
  which also carries Debian's zlib1g fix** (workplan 0119): nine fixes rated High, in http2 and
  TLS, among eighteen. The four `node:` build stages move to `node:26.13.1-trixie-slim`
  (`e6bedef2…`), and the runtime the API, the appliance and the tasks' base share to Google's
  distroless build of 2026-11-11, `gcr.io/distroless/nodejs26-debian13:nonroot` at `767ffb7e…`,
  whose Node is the same file as that image's and nodejs.org's own, on amd64 and arm64. The runtime
  came in two steps. Google's build of 2026-11-08 (`33c86a63…`) was taken first, in all three
  images at once, in place of Dependabot's three pull requests, one per image, each of which failed
  alone: it carries Debian's security update of zlib1g, 1:1.3.dfsg+really1.3.1-1+deb13u1, the
  version the week's image scan of 2026-11-09 names as the fix for the two highs it read in every
  image on alpha.7's digest (CVE-2026-76844 and CVE-2026-85091), on the same Node 26.13.0, byte for
  byte. The build of 2026-11-11 is that build with Node 26.13.1. Beyond zlib1g in the first step
  and Node in the second, nothing moved: the other Debian 13.7 packages, npm in the build stages,
  the user and the entrypoint are the same. The Windows zip's `node.exe` is checked against
  v26.13.1's sums, which the release's signed list gives. The managed tasks run on it too: their
  base is pinned to the one `main` published from the second step (`sha-b05fb1b`), after the one
  from the first (`sha-335fd51`).

- **Trigger.dev's object store is past CVE-2026-116591 in its compress library, since Chainguard's
  MinIO build of 2026-11-07**
  (workplan 0119, 0146 T7): the week's image scan of 2026-11-09 found two highs in the build
  before it, whose MinIO server and `mc` client link github.com/klauspost/compress 1.18.7 and
  1.18.5, and Wolfi's rebuilds move both to 1.20.2 for CVE-2026-116591 (GHSA-fpmh-frq8-7rj8),
  where two-block frames make the library panic. It is the same MinIO release and the same `mc`,
  each at the same commit, with that one module moved and no source changed, on glibc 2.44 with
  four fixes from its release branch, none of them for security. That build was taken on
  2026-11-10 (#1870). What this release runs is Chainguard's build pushed 2026-11-13, under
  *Changed* below, which carries the same fix.

### Changed

- **The registry that holds the tasks' images is pinned by its index digest, so both stacks run
  the copy the image scan reads** (workplan 0119): `registry:3.1.2@sha256:82f6ff4a…`, Docker
  Hub's rebuild of 2026-11-05 on Alpine 3.24.4. Docker Hub builds an official image again under
  the same tag when its base moves, and nothing here pulls an image the machine already has. So
  by the tag alone the stacks kept the copy they pulled first, while the image scan read
  whatever the tag named on the day of the scan. Which copy that was cannot be read any more.
  The registry itself does not change: every build of the tag carries the same file,
  distribution v3.1.2, and only the Alpine packages under it differ. The first bring-up with
  this pulls the image once and restarts the registry; the task images it holds stay on its
  volume. Kept current and made true to the scan, not a security fix: the eight high findings
  the scan reads are in the registry's own binary and stay until distribution releases. The
  index was last pushed 2026-11-11 at 23:38 UTC, inside the three-day floor until 2026-11-14 at
  23:38, so it is taken on the owner's waiver of 2026-11-13: *"Waive all waiting time."* A guard
  now fails when the line loses its digest. `busybox:1.38` stays by its tag: four scripts run
  the same image by that tag, so it moves with them, in a change of its own.

- **Trigger.dev's object store runs Chainguard's newest MinIO build, pushed 2026-11-13** (workplan
  0119, 0146 T7): the fork's MinIO release RELEASE.2026-11-12T01-15-23Z, whose server code is that
  of the releases before it, built with Go 1.27.4 and go-jose 4.1.7, and the `mc` client rebuilt on
  Go 1.27.4, on glibc 2.44 with three fixes from its release branch, the one for CVE-2026-84243
  among them, libgcc rebuilt and ncurses' snapshot of 2026-11-07. Kept current, not a
  security fix: the image scan of 2026-11-13 read the build before it at 0 critical and 0 high,
  and neither fix it carries reaches this stack. Go 1.27.4's net/http fix (CVE-2026-97054) needs a
  request body past MinIO's 5 TiB limit, and the glibc one a `LANGUAGE` variable no service sets.
  The release check is still off, read again at the new release, and nothing a stack sets changes;
  the next bring-up pulls it, and the data volume carries over. Taken before its three-day floor,
  on the owner's waiver.
- **CI's migration lint moves to Atlas v1.3.10** (workplan 0119), from alpha.7's v1.3.8, by way
  of v1.3.9 on 2026-11-12, which was past its three-day floor. v1.3.10 was published on
  2026-11-13 and is taken inside its floor, on the owner's word of that day: *"Waive all waiting
  time."* Each architecture is checked by the SHA-256 of `/atlas` in the release's community
  image on Docker Hub. v1.3.10 is built from the same upstream commit as v1.3.9, by the same Go
  with the same dependencies, and that commit's one change since v1.3.8 is to Atlas's skills,
  its instructions for coding agents, and to none of its code, so the lint runs as it did.
  Nothing deployed changes.
- **The test stack's mail catcher is Mailpit v1.33.1** (workplan 0146 T11 (a), 0119), from
  v1.33.0: the patch kept current, past its three-day floor, with no finding of the image scan's
  to clear. It is built with the same Go 1.27.3 and golang.org/x/net 0.62.0, on Alpine 3.24.4,
  and its image takes Alpine's zlib 1.4, a security upgrade (CVE-2026-4738) of a library the
  static binary never loads. Its HTML check fetches at most ten of the stylesheets a message
  links, 5 MiB in all, where it fetched every one, up to 5 MiB each, and still only when asked;
  its SMTP server refuses a message it cannot parse, with a 554, where it accepted it and kept
  nothing. Its release check is still off, read again at v1.33.1, and nothing else it sends
  changed. It adds no schema step, so v1.33.0 still opens the kept `mailpit.db`. Live runs no
  catcher.
- **jsdom 31.0.0** (from 30.1.3, Dependabot's #1854 with the one change it needed), the DOM the
  web's unit tests run in, and in no shipped code. Its new CSS engine reads a width back to six
  significant digits where 30 kept every digit, so the live progress bar now draws each of its
  two parts as a percent to two decimals, measured between rounded edges, which jsdom 30 and 31
  both read back as drawn: 210 of 612 copied is 34.31%, where the unrounded 34.31372549019608%
  read back as 34.3137%. The rounding moves an edge by less than a thirtieth of a pixel. Its
  other changes reach nothing here: nothing installs its canvas backend, now `@napi-rs/canvas`,
  and no test draws on a canvas, loads an image, calls `document.open` or parses a page with a
  blocking script. CI is the proof.

- **The web image's nginx and the Docker socket proxy's HAProxy move to Docker Hub's rebuilds of
  2026-11-05** (workplan 0119): `nginx:1.31.8-alpine-slim` and `haproxy:3.4.7-alpine`, the same
  versions on Alpine 3.24.4, where only apk-tools and libapk (3.0.9), `alpine-release` and, in
  nginx, tzdata (2026f) moved. The public site's nginx moves with the web image's, and the
  proxy's build takes a new name, so the next `up` builds it and restarts the proxy once. Kept
  current, not a security fix: the image scan reads neither at a high or critical finding,
  before or after.
- **imapflow 2.10.2, undici 8.12.4, the Microsoft sign-in library 7.2.0, TanStack Query 5.106.1,
  lucide-react 1.70.0, Vite 8.3.6 and playwright-core 1.65.0** (from 2.10.0, 8.12.3, 7.1.2,
  5.105.3, 1.68.0, 8.3.5 and 1.64.1, with React Query's devtools; Dependabot, #1853). imapflow
  is the mail lanes' IMAP client and undici the shared HTTP client; `@azure/msal-node` signs the
  Microsoft 365 source in; the rest are the web's data fetching, icons and build, and the test
  browser's driver. Each was more than three days old on npm when it merged, and E2E (managed)
  and E2E (self-hosted) on Postgres ran the group green on its branch first (runs 42616559484
  and 42619055546).
- **docker/login-action 4.8.0 and action-gh-release 3.0.4** (from 4.7.0 and 3.0.3, Dependabot,
  #1852): the action that signs the images' workflow in to the registry, and the one that makes
  a release and attaches its BOM and Windows zip, each pinned to its tag's commit; both tags
  were more than three days old.

### Fixed

- **Release's verify waits out a few minutes of GitHub's release download not answering, and says
  what it answered** (workplan 0146). It fetched `bom.json` and the Windows zip from the release
  once each: a `bom.json` answered with an error was refused as *not a CycloneDX SBOM*, and an
  error page for the zip was unpacked as the zip, so the job ended on unzip's exception and
  reported nothing else, not the release, the images or `/version`. On 2026-11-09 GitHub's
  release download answered 504 on and off for thirteen minutes. Each is now fetched up to five
  times, 5, 15, 45 and 135 seconds apart, as the stalwart-cli, Trivy and goose downloads are, when
  GitHub did not answer, sent less than the whole file, or answered a 5xx or a 429 (a longer
  Retry-After is honored, up to 135 seconds), and each failed fetch says which of the five it
  was. One that still fails is refused as a download, naming the file and what GitHub answered,
  and the other checks still run. A file that is gone (404, 410) or any other answer is refused
  at once, and a body is never fetched again: one that is not JSON, or not a zip, is refused by
  its own check, as a line. Release only; nothing shipped changes.
- **The Trigger.dev webapp's image build waits out a few minutes of GitHub's release download not
  answering** (workplan 0119). The build puts goose's own release binary, v3.29.0's then, in place
  of the goose upstream builds, and fetched it from GitHub once: on 2026-11-09 that fetch was
  answered 504, and a pull request's `build (trigger, arm64)` failed on it (CI run 42572585094). A
  fetch that does not answer, or answers with an error, is now made again, up to five fetches, 5,
  15, 45 and 135 seconds apart, as the stalwart-cli and Trivy downloads are; a download that stays
  down longer still stops the build, with nothing changed and the advice to run the same tag again.
  What comes is still held to its pinned SHA-256, the fifth fetch's as the first's, and a wrong
  sum, or a file that is gone, is never fetched again. Nothing that runs changes. The image's name
  moved with it, and moves again with Trigger.dev v4.8.5 and with goose v3.30.1, above: the first
  `up` on a name the machine has not built builds it and recreates `trigger-api` once.
- **Security Scan's Trivy download waits out a few minutes of GitHub answering 504** (workplan
  0119). The install step, word for word in the repository scan and in every image leg, gave up
  after three attempts, 5 and 15 seconds apart, and on 2026-11-09 GitHub's release download
  answered 504 to all three in both attempts of a pull request's scan (run 42580533989), so
  nothing was scanned. It now makes five attempts, 5, 15, 45 and 135 seconds apart, as the
  stalwart-cli step has since alpha.7, and still fails loud when the download stays down: about
  200 seconds of refusals are ridden out, and an outage as long as that morning's, on and off from
  07:37 to 07:50 UTC, still fails the scan, as it failed the stalwart-cli step's five attempts.
  Every archive is still checked against its pinned SHA-256 before anything is unpacked, one that
  came after the waits included, and a wrong sum is never retried. CI only; nothing shipped
  changes.

## [0.2.0-alpha.7] - 2026-11-08

A press on Deletions, Moves or Failures now says what it did in Dutch on a Dutch
screen, an acknowledged deletion or move in the owner's words, *Keuze
vastgelegd.*; and the tester guide says the copy before an update is kept at
most 7 days. Underneath, a merge no longer runs beside live's Docker socket
during the alpha: a push runs CI and the repository scan on GitHub's hosted
arm64 runner, and one repository variable sends them back. CI's scanner moves to
Trivy v0.76.2 and its migration lint to Atlas v1.3.8, and the self-hosted runner
keeps the stalwart-cli archives it fetched, so a night no longer fails because
GitHub's release download answers 503. Trigger.dev's Redis and webapp images
drop systemd's two libraries, so their scans read 1 critical, 8 high and 0 with
a fix, and 1, 22 and 14. The app's policy and HSTS are now read where a tester's
browser gets them: the outside probe proved them on live through the front, and
live's deploy checks them from the first deploy started from this release. The
appliance's PGlite moves to 0.5.15, which rejects the commit of an aborted
transaction where it resolved silently. The OTA names stay public for now, and
the repository calls the machine the machine. Live's deploy from alpha.6 is
reversible by the deploy's own rule: no migration moves, nor the Trigger.dev,
identity provider or ClickHouse pin.

### Security

- **A merge no longer runs beside live's Docker socket during the alpha** (workplan 0132, open
  question 1, answered by the owner on 2026-11-08). A push to `main` ran every job of `ci.yml`
  and `security-scan.yml` on the self-hosted runner, which shares the machine and its Docker
  daemon with live and the testers' credentials it stores. None of those jobs needs the machine,
  so a push now runs them on GitHub's hosted arm64 runner, `ubuntu-24.04-arm`, with the same
  commands and pins, and a dispatch on a branch runs them there too, to prove that path before a
  merge. The repository variable `CI_PUSH_ON_SELF_HOSTED`, set to `true`, sends them back, and
  nothing else does. Release's preflight takes the push's integration leg under either runner's
  name. The nightly E2E gates still run `main` on the machine. A guard evaluates every workflow's
  runners for every event and both states of the switch: while it is on, nothing a push starts
  reaches the self-hosted runner, and no pull request, or dispatch of the two files, ever does.
- **Trigger.dev's Redis and webapp images no longer carry libsystemd0 or libudev1** (workplan
  0119 §3 item 11, for alpha.7, on the owner's answer of 2026-11-08). Both builds' purge now
  takes systemd's two libraries too, one high each with no fix in Debian. Only apt,
  libapt-pkg6.0, util-linux and bsdutils needed them, and those go in the same purge, with the
  same two flags and no other force, so dpkg would still refuse a package that needs one. After
  the purge the build fails if a file of a removed library is left, or if any ELF file in the
  image needs one (its DT_NEEDED). Measured on its branch (Security Scan run 42440765278,
  linux/arm64): Redis 1 critical, 8 high and 0 with a fix, from 1, 10 and 0; the webapp 1, 22
  and 14, from 1, 24 and 14.
- **The app's policy and HSTS are read where a tester's browser gets them** (workplan 0158 T4).
  Since 0158 T1 the app's nginx sends a content security policy, HSTS and three headers beside
  them, but only the image was asked for them, over plain http on loopback, on the OTA stack.
  `scripts/app-headers.mjs` now says what the page must carry from
  `apps/web/nginx.conf.template` alone, as the image renders it with the issuer, and holds an
  answer to it: each header once, with the template's value, a template that states no policy or
  no HSTS refused. The outside probe asks `https://app.ownpace.eu/` from a GitHub-hosted runner,
  through NetBird's proxy and over TLS, against the template at the commit live's own
  `/version.json` names. Its first dispatch after the merge, run 42448301600 on 2026-11-08, proved
  them on live, on alpha.6's template.
  `deploy-live.sh` asks the same page after each deploy, against the tag's template with live's
  `VITE_OIDC_ISSUER`, and a finding is a deploy that did not take; it runs from the first deploy
  started from this release, since a deploy runs the script of the release it starts from. A
  tag cut before the reader, the way back to alpha.6, is read with the starting release's copy.
  `scripts/nginx-config.ts` is now `nginx-config.mjs` with its types beside it, unchanged in
  what it does, so both run it without type stripping.

### Changed

- **CI's scanner moves to Trivy v0.76.2, and its migration lint to Atlas v1.3.8** (workplan
  0119), each past the three-day floor on 2026-11-08. Security Scan installs Trivy v0.76.2 from
  its GitHub release, both architectures checked by the sums the release's checksum file gives,
  in place of v0.76.1: it backports four dependency moves, golang.org/x/net 0.62.0 and go-jose
  4.1.6 among them, and none of Trivy's own code changes. CI's `migration-lint` runs Atlas
  v1.3.8 in place of v1.3.6, each architecture checked by the SHA-256 of `/atlas` in the
  release's community image on Docker Hub; upstream's public source between the two changes
  MariaDB's CHECK handling and the Go SDK, not the Postgres paths the lint runs. Nothing deployed
  changes. An image scan's counts can, as they do with any new scanner. 0119's table of the
  binaries CI downloads gains the Trivy row it lacked.
- **The OTA names stay public for now** (workplan 0132 open question 7, the owner's answers of
  2026-11-08). On the mesh only, once testers are on the production names, stays the aim, and the
  outside probe's `ota_names: mesh-only` is its pass condition; the probe stays at `report`.
  NetBird's shared proxy, which serves every name today, has no setting that serves a name to the
  mesh alone, and the machine reaches the OTA names through it from the internet, so it takes a
  NetBird proxy of the owner's own or TLS for the three names on the machine
  (`docs/managed-bring-up.md`, *The OTA names on the mesh only*). The owner chose to leave the names
  public for now.
- **The tester guide says how long the copy before an update is kept** (workplans 0144 T1 and 0134):
  at most 7 days, as the Alpha conditions (§6) and both Alpha mails say, the Dutch in the owner's
  own words. Until now the guide named the one copy and not its 7 days.
- **The repository calls the machine the machine, the box or the self-hosted runner, never by its
  hardware product name** (workplan 0132): 360 lines in 142 files named it, in comments, guides,
  records, five test fixtures and the O365 lane's runner label. A quotation of the owner keeps its
  words, with the substitution in square brackets. The O365 lane now asks for the labels the other
  two E2E lanes ask for, and lands on the same runner (0141 T13 (a)).
  `node scripts/machine-product-name.mjs --check` runs in `docs-hygiene` on every change, compares
  digests rather than the words, has no exceptions, and names the file and line of any return.
  Git history keeps the old text.
- **PGlite 0.5.15 and lucide-react 1.68.0** (from 0.5.14 and 1.67.0, Dependabot, #1837). PGlite,
  the appliance's embedded database, now rejects with `TransactionAbortedError` when the commit of
  an aborted transaction rolls it back, where it resolved silently, and its initdb uses less
  memory; lucide-react is the web's icons. E2E (self-hosted) on PGlite and E2E (managed) ran the
  group green on its branch before it merged (runs 42371607496 and 42370309963).
- **cosign-installer 4.1.3 and the code-scanning upload 4.39.3** (from 4.1.2 and 4.39.2,
  Dependabot, #1836): the action that installs cosign for the images' and the release's
  signatures, which still installs the pinned cosign v3.1.4, and the one that uploads the scans'
  reports.

### Fixed

- **A night no longer fails because GitHub's release download answers 503** (workplan 0119). The
  stalwart-cli step that CI's integration tests and both E2E gates run word for word gave up after
  three attempts, 5 and 15 seconds apart, and on 2026-11-08 the self-hosted runner got 503 for over
  half an hour; the scheduled E2E (managed) run died there before any test ran. It now makes five
  attempts, 5, 15, 45 and 135 seconds apart, and a run that has read the pinned sums keeps both
  archives in the runner's tool cache, so the next run on that runner starts from them, hashed
  exactly as a fetch is. A kept copy that is not the pinned build stops the run and is removed; a
  wrong sum is still never retried.
- **What a press on Deletions, Moves or Failures did is said in Dutch on a Dutch screen**
  (workplan 0159 follow-up 18, #1840), from words both editions share; the English is unchanged.
  The owner read the Dutch, and an acknowledged deletion or move opens with their word, *Keuze
  vastgelegd.*, where it said *Beslissing vastgelegd.* (#1847).

## [0.2.0-alpha.6] - 2026-11-07

Nothing changes on a tester's screen. Underneath, the identity provider moves to
Zitadel v4.20.1, a patch whose one change this stack meets is in session
creation. The Trigger.dev webapp built here no longer carries apt or util-linux,
and swaps a fifth package for the release of its line that fixes it, so its
image scan reads 1 critical, 23 high and 13 with a fix where it read 1, 49 and
16. Trigger.dev's Redis is now built here the same way, and runs as its own user
from its first process: its scan reads 1 critical and 10 high where it read 1
and 34, none with a fix. The published images are built with BuildKit v0.34.2,
and the managed smoke asks the tasks' image of the deployment they run.

### Security

- **The Trigger.dev webapp built here no longer carries apt or util-linux** (workplan 0119
  §3 item 11, extended to it for alpha.6, as the owner confirmed on 2026-11-07). Its
  build now ends, as root, by purging eleven Debian 12 packages that nothing in `trigger-api`
  runs or loads, as the appliance and the tasks' base purge theirs since alpha.4. They are
  apt and libapt-pkg6.0 (CVE-2026-109518, high, fixed in 2.6.2), the eight packages
  util-linux builds there (24 highs with no fix in Debian), and e2fsprogs. e2fsprogs has no
  finding of its own, but it depends on two of the util-linux libraries, and nothing there
  makes or checks a file system. It asks `dpkg-query` for exactly those eleven first,
  purges with the same two flags and no other force (so dpkg refuses a package something
  still depends on, and the build stops), and since apt is on the list checks `dpkg --audit`'s
  output in `apt-get check`'s place. After the purge it proves that no ELF file in the image
  names one of the six libraries it removed, and that grep, cp, tar, gzip, dumb-init, goose
  and node start. Measured on its branch (Security Scan run 42213975717, linux/arm64): 1 critical,
  24 high and 14 with a fix, from 1, 49 and 16, and E2E (managed) ran it green. `trigger-api` has no apt from then on; nothing installs in it, and a
  change is a rebuild.

- **The Trigger.dev webapp's build swaps a fifth package: effect 3.17.1 for 3.22.4** (workplan
  0119, for alpha.6 with the purge, as the owner confirmed on 2026-11-07). The scan of the
  purged image read 1 critical, 24 high and 14 with a fix, among them CVE-2026-32887 (high, fixed in 3.20.0) in three copies of effect.
  Only one may move: the workspace package that links 3.17.1, `@trigger.dev/schema-to-json`,
  asks for `^3`, while `@prisma/config` 6.14.0 and 6.19.0 pin 3.16.12 and 3.18.4 exactly.
  Nothing in `trigger-api` loads that copy (the package's `dist` is not in the image, and only
  the CLI's index workers import it), so, as with dompurify, the swap makes the copy the scan
  reads the one that is fixed. It is a fifth row of the same table: the tarball is fetched
  from the npm registry and refused unless its sha512 is npm's, and the directory is checked
  file for file before and after. The table now also finds a requirer among the workspace's
  own packages, which link their dependencies from their own `node_modules`, where it looked
  in pnpm's store alone. body-parser 2.3.0 (CVE-2026-111181) stays: 2.4.0 needs iconv-lite
  `^0.7.3`, and pnpm linked 0.7.2 for it. Measured with the purge (Security Scan run
  42263361900, linux/arm64): 1 critical, 23 high and 13 with a fix, and E2E (managed) ran both
  green.

- **Trigger.dev's Redis is built here, without apt or util-linux, and runs as its own user from
  its first process** (workplan 0119 §3 item 11, extended to it for alpha.6 on the owner's word
  of 2026-11-07, "Redis purge in 6"). `trigger-redis` runs `localhost/redis:<tag>-<hash>`,
  which compose builds from `deploy/compose/redis`: the official `redis:7.4.12-bookworm` at its
  pinned digest, whose one RUN as root purges the webapp's eleven Debian packages in the same
  shape (the eight util-linux builds, with 24 of its 34 highs, apt, libapt-pkg6.0 and
  e2fsprogs), and scans every ELF file with perl, since the image has no node. The purge takes
  util-linux's `setpriv`, which upstream's entrypoint used to drop from root, so the image runs
  as `USER 999:999`, the user that entrypoint dropped to, and `trigger-redis` keeps no
  capability (it added CHOWN, DAC_READ_SEARCH, SETGID and SETUID for that root start). The
  append-only file in `redis_data` carries over, since the entrypoint chowned it to uid 999 at
  every start; before live takes it, `docker compose -f deploy/compose/managed.yml exec -T -u
  999 trigger-redis find /data ! -user 999` should print nothing (`docs/managed-bring-up.md`).
  An exec into `trigger-redis` runs as uid 999 from then on. Measured on its branch (Security
  Scan run 42349123410, linux/arm64): 1 critical, 10 high and 0 with a fix, from 1, 34 and 0,
  and E2E (managed) ran it green on the stack's existing `redis_data`.

### Changed

- **The identity provider moves to Zitadel v4.20.1** (workplan 0135 T7): a patch with no
  advisory and no setup step, so the database's schema stays where v4.20.0 left it and the way
  back is v4.20.0. Its fixes are in parts this stack does not run (the separate login app, the
  OTEL log export, debug logging), and in session creation, whose lookup by login name no longer
  brings the user projections up to date first. Signing in is unchanged: the stack serves
  Zitadel's own login, whose code did not move.

- **The image build's BuildKit moves to v0.34.2, the build Docker's stable channel names**
  (workplan 0119): `images.yml` runs it by tag and digest for the `docker-container` driver that
  builds, pushes and signs the published images, in place of v0.33.1, the build
  `buildx-stable-1` named on 2026-11-01. The channel moved to v0.34.2 on 2026-11-03, past the
  three-day floor since 2026-11-06. Among v0.34's changes are runc 1.5.2, containerd's module at
  2.4.2 and a fix for a daemon panic in its git source; nothing that the build asks of it
  changes, since each Dockerfile it builds names its own frontend. The pin watch's BuildKit row reads current again.

### Fixed

- **The managed smoke asks the image of the deployment the tasks run, not the image built
  last** (workplan 0119 §3 item 13): it chose the runner image it asks for its Node and its
  shells by `docker image inspect`'s Created. A deploy whose build is fully cached keeps its
  first build's Created, so an earlier deployment's runner, on an image built more recently,
  was asked in its place (E2E (managed) run 42238877459). `smoke-managed.sh` now reads which
  deployment the environment runs from Trigger.dev's own database, its "current" promotion for
  the project and environment the tasks deploy to, and each runner's `TRIGGER_DEPLOYMENT_VERSION`.
  It asks that deployment's image only, names the others, and stops, asking none, when it
  cannot tell which is the deployment's.

## [0.2.0-alpha.5] - 2026-11-06

Nothing changes on a tester's screen; the app's own pages, and the Alpha's build
itself, are now opened on a phone before they ship. Underneath, the appliance's
image has no shell: its runtime is distroless, so a self-hoster updates
`compose.yml` with the image, whose healthcheck for `app` is now exec form. The
managed tasks run on a prebuilt distroless base, published and signed from
`main` and pinned by digest, so a task deploy runs no apt, needs no Debian
archive and pulls the base from `ghcr.io` without a login. The Node and Redis
bases take Debian's apt fix, the dashboard's Caddy moves to 2.11.9, MinIO to
Chainguard's build of 2026-11-05, and a Dependabot round moves jose, the test
and lint tools and the web's libraries within their majors. The live steps for
moving ClickHouse start the plane container by container.

### Security

- **The Node and Redis base images move to Docker Hub's rebuilds of 2026-11-05** (workplan
  0119): `node:26.13.0-trixie-slim` and `redis:7.4.12-bookworm`, the same versions, with apt's
  fix for CVE-2026-109518 (apt 3.0.4 and 2.6.2). Of the builds here, only the tasks' base runs
  that apt, in CI (below); a task deploy no longer runs apt on the deploying machine. Nothing
  else in either image changed but tzdata.

- **The Trigger.dev dashboard's TLS front moves to Caddy 2.11.9** (workplan 0119), still built
  here without curl: on Alpine 3.24.4, and a binary built with Go 1.27.3, a newer x/net and
  go-jose v4.1.6, which clear six of its seven high findings; the seventh, in go-jose v3, has no
  fix. Caddy 2.11.9's other security fixes are in FastCGI, `client_auth` and Windows paths,
  which this front does not use. It fronts the dashboard only, on loopback or the mesh.

- **The appliance's image has no shell: its runtime is distroless, and `compose.yml`'s
  healthcheck for `app` changes with it** (workplan 0119 §3 item 12; the owner's decision of
  2026-11-03, for alpha.5). `ghcr.io/robbes/ownpace-selfhost` now runs on the API's base,
  `gcr.io/distroless/nodejs26-debian13:nonroot` at the same digest: Debian 13 with fourteen
  packages and Node 26.13.0 at `/nodejs/bin/node`, and no shell, coreutils, dpkg, apt or
  package manager, so the util-linux purge of alpha.4 has nothing left to remove. Built here on
  amd64 from one payload, the image is 71.6 MB compressed instead of 97.1 MB, and 290 MB
  unpacked instead of 400 MB. It still runs as uid 10001, so an existing `appdata` volume needs
  nothing; `/app` stays root's and read-only to it, and `/data` its own. **Self-hosters: update
  the checkout with the image.** `compose.yml`'s healthcheck for `app` was `CMD-SHELL`, which
  needs `/bin/sh`; it is now exec form on `/nodejs/bin/node`. A `compose.yml` from before this
  release, on this image, reports `app` as *unhealthy* while the appliance serves (`docker
  container inspect` says `exec: "/bin/sh": stat /bin/sh: no such file or directory`), and this
  release's `compose.yml` on an older image does the same the other way round. Back up, `git
  pull` (or check out this release's tag), pull, `up -d`, as `docs/selfhost-quickstart.md`'s
  *Upgrades* says. There is no shell to open with `docker compose exec app` any more; `docker
  compose exec app /nodejs/bin/node -e '…'` asks it something. The upgrade drill, E2E
  (self-hosted) and Release's check of `/version` ask the container with its Node by its path,
  and E2E now also stops when the appliance's Node is not the version the Windows payload's
  `node.exe` ships.

### Changed

- **Trigger.dev's object store runs Chainguard's MinIO build of 2026-11-05** (workplan 0119,
  0146 T7): the same MinIO server and `mc` as the build of 2026-10-29, byte for byte, on a
  newer base: glibc 2.44 with four fixes from its release branch, ncurses' snapshot of
  2026-10-31, and rebuilds of brotli, pcre2, acl and attr. Kept current, not a security fix:
  the build before it read no critical or high finding, and none of these changes names an
  advisory. Nothing a stack sets changes; the next bring-up pulls it, and the data volume
  carries over.

- **vitest 5.1.0, eslint 10.14.0, jose 6.2.15, TanStack Query 5.105.3, lucide-react 1.67.0,
  Tailwind CSS 4.3.4 and the Vite React plugin 6.2.1** (from 5.0.5, 10.13.0, 6.2.14, 5.105.0,
  1.65.0, 4.3.3 and 6.1.2, with vitest's coverage and React Query's devtools; Dependabot,
  #1821). jose 6.2.15 bounds a JWE's decompressed size and refuses a negative JWKS cache
  duration and a negative clock tolerance; the API only verifies JWTs against the identity
  provider's JWKS and decodes them, setting neither option, and no advisory names 6.2.14. The
  rest are test, lint and build tools and the web's icons and data fetching, and E2E (managed)
  ran the group green before it merged.

### Added

- **The weekly pin watch reports a newer patch of the second Nextcloud major** (workplan 0119
  T5): the CI leg that proves the code against the major the demo does not run (34) had its
  image moved by hand with nothing saying when a patch was out. Its row now lists one.

- **The app's own pages are opened on a phone on every pull request** (workplan 0145
  T8 (a)): the sign-in and request-access pages, Migrations and every screen of *Start a
  migration*, in Dutch at 390 pixels, where none may scroll sideways. The menu must take focus
  and give it back on Escape, and each next screen of the flow must open at its top with focus
  on its heading.
- **The Alpha's build is opened on a phone too** (workplan 0145 T8 (a)): the bundle live
  serves, with the Alpha note above Migrations and the line about connecting Google above the
  Google card of *Start a migration* and above a grant page's button, in Dutch at 390 pixels.
- **The managed tasks run on a prebuilt base, published from `main`** (workplan 0119 §3 item
  13): `ghcr.io/robbes/ownpace-task-base`, distroless at the API image's digest with dumb-init,
  the CA bundle carrying Trigger.dev's trust edits and a `node` user, so the deploy CLI has
  nothing to build into it. `images.yml` builds it and starts it on a pull request, and on
  `main` publishes it for amd64 and arm64 as `edge` and `sha-<commit>`, signed by digest like
  the other images; no release tag builds one. `apps/worker/trigger.config.ts` names it by tag
  and index digest and adds no layer, so a task deploy runs no apt, needs no Debian archive and
  purges nothing; it pulls the base from `ghcr.io` without a login instead. The weekly image
  scan reads that base as `trigger-task-base`, a pull request that moves the pin pulls it and
  verifies its signature, Release's verify checks the one the tag pins, and the pin watch lists
  it behind once `main` publishes a base with other layers. The scan reads it at 0 critical,
  2 high and none with a fix (both zlib1g's, which Debian 13 has not fixed), where the tasks'
  build on the API's Node line read 0, 9 and 0. **For the operator:** a Dependabot
  move of the API's Node now reaches the tasks in a second pull request, the one that moves the
  pin to the base `main` publishes; until it merges, the managed smoke stops on the two Nodes.

### Fixed

- **Moving ClickHouse's steps for live start the plane container by container** (workplan
  0132): on live's deploy of alpha.4, `docker compose start` refused `trigger-api` once the
  one-shot `minio-init`'s container was gone, and started ClickHouse alone. The block, and the
  way out's, now start ClickHouse, wait for it to be healthy, then `trigger-api`, then the
  supervisor. The guide also says that the deploy's first run is the old tag's script, which
  may not name the ClickHouse move, so the copy is taken whenever the two tags pin different
  ClickHouse images; that the load check passes over the tables a Trigger.dev move in the same
  deploy drops (v4.8.3's migration 056), and stops on anything else gone; and the runbook's
  rollback step 8 restores ClickHouse's volume by the pins, not by what the script printed.

## [0.2.0-alpha.4] - 2026-11-04

Little changes on a tester's screen: the changelog now says what the Alpha is,
and a migration from Google now uses HTTP/2 with its APIs, so the owner runs
one from their own accounts before inviting anyone. Underneath, the API, the
web image, the appliance, the tasks, CI and the Windows payload move to Node
26, the LTS line; the payload's `node.exe` is held to a sum the Node.js release
signed, and the payload is started on Windows before a release attaches it.
Trigger.dev moves to v4.8.3, one way; its webapp and supervisor, built here,
drop npm and node-gyp, run pnpm 10.34.9 and take the fixed release of a package
within its major, and the webapp drops TypeScript 7's native compiler and runs
goose v3.29.0. Its ClickHouse moves, one way too, to 26.8.36.3-lts for a
critical fix, and, like the Docker socket proxy, sits on a network only its one
client shares. Every container runs with no new privileges, all but two with
only the capabilities their start uses. The appliance can no longer rewrite its
own code; it and the tasks' base purge util-linux and SQLite, which nothing in
them runs; the dashboard's Caddy is built without curl, and both Postgres
builds clear their critical. The weekly image scan reports by tier, production
first, and PGlite moves to 0.5.14. Live's deploy needs Node 26 first on the
deploying shell's `PATH` and a copy of ClickHouse's volume, made by hand first.

**Since `v0.1.0-rc.1`, for a reader new to the Alpha** (workplan 0146 T1). The
sections of alpha.1 to alpha.3 below list what each one changed, and alpha.1's
stops at mid-August 2026. This is what the Alpha is, grouped by what a tester
notices.

- **The Alpha.** The managed edition, run by the owner, free and by invitation,
  for 10 to 20 people over a few weeks, in Dutch. It takes no backups. What each
  source and target can migrate is in the [feature
  matrix](docs/feature-matrix.md), with its open gaps in one table; testers have
  the Dutch tester guide.
- **Sources**, proven or experimental as the screen labels them
  (`SOURCE_PROOFS` in `packages/shared/src/front-door.ts`, read on 2026-10-31
  and again on 2026-11-03, unchanged since 2026-10-04):
  - proven: Gmail, Google Calendar, Google Contacts and Google Drive, and the
    Google account's calendars, contacts and files, on the owner's own account;
    an IMAP server, on one this project runs;
  - experimental, built, and not yet proven by a recorded run against a real
    account of its kind: the Google account's mail and Tasks, and Google's
    whole-domain option; Microsoft 365 over IMAP and over Graph, the Microsoft
    365 account's mail, calendars, contacts, OneDrive and To Do, and a shared
    mailbox; Apple (iCloud); Dropbox; Box; and an export archive (Google Photos
    Takeout, or Apple's Data and Privacy export), offered and labelled on
    managed too.
- **Targets:** a Soverin account (mail, calendars, contacts, tasks), a
  Nextcloud account (calendars, contacts, files, tasks), JMAP (mail, contacts,
  files; its calendars are parked), and plain IMAP, CalDAV, CardDAV and WebDAV.
- **Signing in** goes through an identity provider, and Ownpace keeps no
  sign-in password (ADR-0042). The owner lets each tester in from the access
  queue: a tester asks with *Request access* on the sign-in page, and the mail
  that follows says where to sign in and carries no token (workplan 0131). A
  tester can send each person they migrate a grant link, which the tester
  hands out and Ownpace never does (ADR-0035, ADR-0050).
- **A migration is silent:** nothing it writes may make a target send mail or
  a notification (ADR-0043).
- **Billing:** invoices are numbered and written by the accounting system,
  never by this product (ADR-0044), and nothing is charged during the Alpha
  (workplan 0131 T3).
- **For whoever runs it:** a Log page over the audit log and the app's errors
  and warnings (workplan 0129), and a problem report a tester sends from the
  app, which reaches a person and names the build it came from (workplans 0130
  and 0146 T2).

**What is not in it:**

- No backups during the Alpha (workplan 0134): a database lost is lost.
- Every source marked experimental above: built and tested, and not yet
  proven by a recorded run against a real account of its kind.
- A signed Windows payload: the zip is unsigned, as rc.1's was, and Windows
  warns before it runs (workplan 0025 T6, deferred to `v0.1.0`).
- An appliance tester: the appliance at this tag is the same code, and the
  Alpha tests the managed edition.

### Security

- **The Trigger.dev webapp and supervisor built here clear the findings a
  release fixes and upstream has not taken** (workplan 0146 T16, the owner's
  mandate of 2026-11-03). The webapp's build removes TypeScript 7's native
  compiler, which nothing here runs (15 fixable highs), by its published
  SHA-256, and proves `typescript` still resolves 7.0.2; replaces goose
  v3.27.1, which the entrypoint runs for the ClickHouse migrations (21 fixable
  highs), with goose v3.29.0's release binary, fetched from GitHub by its
  SHA-256, root's and executable (Trivy reads no Go binary that is not, which
  is why an earlier reading of goose found nothing), whose one change to what
  `goose up` does here is the order of a `goose_db_version` table it creates
  on an empty volume; and puts undici 6.29.1, follow-redirects 1.16.2,
  body-parser 1.20.9 and systeminformation 5.33.19 in place of the releases of
  the same major they fix (8 highs), by the sha512 npm published, proving
  that every package which requires each loads the new release. The
  supervisor's build does the same for its systeminformation. Each step
  refuses an image that moved, with nothing changed. Measured on the branch:
  the webapp from the week's 1 critical, 89 high and 57 with a fix to 1, 46
  and 14, and the supervisor from 0, 2 and 2 to 0, 1 and 1.
  What stays waits on upstream (triggerdotdev/trigger.dev#5084): zlib1g's
  critical and Debian 12's highs without a fix, Go's CVE-2026-111943 in goose,
  and effect, undici 5, @fastify/busboy, turbo-stream, deepmerge-ts,
  cross-spawn 5 and body-parser 2, each fixed only by a new major or pinned
  exactly by the package that requires it. The webapp's build now also
  fetches from github.com; a host that does not answer stops a build with
  nothing changed and the advice to run the same tag again.
- **Every container runs with no new privileges, and most with only the
  capabilities their own start uses** (workplan 0119; the owner, 2026-11-03).
  Until now no service of `managed.yml`, the site's `www.yml` or the appliance's
  `compose.yml` set `security_opt`, `cap_drop` or `read_only`, so each started
  with Docker's default capabilities. Every service now sets
  `no-new-privileges`. All but `trigger-api` and the demo's `nextcloud` drop
  every capability and add back what their start does as root, each measured on
  the service's own image where it could be pulled: none for the services that
  run as another user from the start (the databases, the pooler, MinIO, the
  supervisor, the identity provider, the API, the appliance), the Docker socket
  proxy, the registry, Gatus and Mailpit; CHOWN, DAC_READ_SEARCH, SETGID and
  SETUID for Redis and ClickHouse; CHOWN, NET_BIND_SERVICE, SETGID and SETUID
  for the two nginx; NET_BIND_SERVICE for the dashboard's Caddy, whose binary
  carries it as a file capability; CHOWN, DAC_OVERRIDE and FOWNER for the
  identity provider's one-off, whose read and rotation of the provisioning token
  in a directory the provider owns need the second. The pooler, the registry,
  the socket proxy, Mailpit and the two one-offs start with a read-only root.
  Each changed service is recreated once, at the deploy that carries it; an
  `exec` into a service has the service's capabilities (`exec --privileged` for
  a repair that needs more), and the appliance's rootless `chown` of a bound
  directory adds its two with `--cap-add`. `docs/managed-bring-up.md`, *How the
  containers run*, has the table, and `a-privilege-no-service-uses` holds it,
  every `exec` and `run` the scripts and documents make into a service with a
  dropped set included.
- **The appliance can no longer rewrite its own code** (workplan 0119): the
  selfhost image's last step was `chown -R appuser:appuser /app /data`, so uid
  10001, which the appliance runs as, owned `/app`, the payload it loads at
  every start. `/app` is now root's, readable by everyone and writable by root
  alone whatever umask the checkout was made under, and the appliance owns only
  `/data`, where it writes its config and its PGlite database. The `chown -R`
  also wrote the payload a second time, in a layer of its own, so the image
  loses that copy: 11.3 MB compressed on amd64, read from the `edge` image's
  manifest. The image's HEALTHCHECK runs `node` itself, with no shell, and the
  image sets `SELFHOST_PGLITE_DIR=/data/state/pglite`, the directory
  `compose.pglite.yml` names: without it, a `docker run` of the image on
  PGlite, which defaulted that directory into `/app`, would stop at start.
  Nothing a stack sets changes. An existing `appdata` volume keeps its owner,
  and `compose.yml`'s healthcheck still takes the place of the image's under
  compose. Writing anything under `/app` from inside the container now fails.
- **The Trigger.dev deploy CLI comes from the lockfile, not from `npx` at run
  time** (workplan 0119). `deploy-tasks.sh`, the bring-up's login check and the
  login lines the scripts print ran `npx -y trigger.dev@<sdk version>`, which
  fetched the CLI and its whole dependency tree from the registry on every
  deploy: the version was pinned and nothing under it was, outside the
  lockfile, the three-day floor on new releases, the overrides and the build
  approvals in `pnpm-workspace.yaml`. `trigger.dev` 4.8.3 is now a
  devDependency of `apps/worker` at exactly the `@trigger.dev/sdk` version
  beside it, run as `pnpm -C apps/worker exec trigger …`, and a guard holds the
  two equal and fails any script that fetches the CLI with `npx` again. Inside
  the audit's reach, its tree carried two HIGH advisories, both now overridden:
  zod 4.5.4, which the CLI pins (GHSA-mrhx-c7xc-m3w5), to 4.6.7, and
  deepmerge-ts 7.1.5 under `@trigger.dev/build`'s `@prisma/config`
  (GHSA-ggr8-5vv4-36mx), fixed only in 8.x, to 8.0.2, a major the one function
  `@prisma/config` takes survives. `@depot/cli`'s postinstall, which fetches a
  binary from the registry when its platform package is missing, is denied: a
  deploy to a self-hosted instance builds locally and never runs depot. One
  moderate comes back, on one path: the CLI imports `makeRe`, which minimatch
  11 no longer has, so the CLI alone keeps minimatch 10.2.6 and `pnpm audit`
  names GHSA-g3hv-75wg-m249 there again. The two `minimumReleaseAgeExclude`
  entries the v4.8.3 waiver added are gone, its floor having passed.
- **`pnpm audit` reads no advisory again: minimatch 11.0.3 and glob 14.0.3 under
  the developer tools** (GHSA-g3hv-75wg-m249 and GHSA-3g3m-2fjr-6pw4, both
  moderate). Both reached the tree only through eslint, typescript-eslint and
  testcontainers' archiver, and each is fixed only on a new major, so the two
  overrides in `pnpm-workspace.yaml` are the only ones that cross a major, with
  the reason beside them: every consumer takes only what both majors still
  export, and lint, the unit project and testcontainers' copies into a
  container pass on them. Nothing shipped changes; they go once eslint and
  archiver take the fixed majors themselves.
- **ClickHouse 26.8.36.3-lts, the LTS release with the fix for CVE-2026-116366**
  (critical: code execution on the server for anybody who reaches it, with no
  password; workplan 0119 §3 item 9, option 2, the owner's decision of
  2026-11-02). The managed stacks ran 26.2.19.43, the ClickHouse Trigger.dev
  v4.8.3 pins, on a line ClickHouse no longer supports and which gets no fix.
  `managed.yml` pins `clickhouse/clickhouse-server:26.8.36.3` by its index
  digest (amd64 and arm64), ahead of Trigger.dev's pin on purpose. Read before
  the move, release by release from 26.3 to 26.8 and every 26.8 patch note to
  26.8.34.13, the last with a published note (26.8.35 and 26.8.36 have none),
  against Trigger.dev's 55 migrations (numbered to 056), its queries and the
  settings it passes, and the files mounted into `config.d`. One change stops
  the schema, on an empty volume only: from 26.7 ClickHouse refuses migration
  022, so a new file in `config.d`, `clickhouse-merge-tree.xml`, restores the
  old rule. Two more would store data differently on every volume, automatic
  column statistics (26.4) and date parsing on insert (26.5 and 26.8): the same
  file keeps the statistics off, and a profile in `users.d`,
  `clickhouse-users-profile.xml`, keeps 26.2's date parsing. Both files move
  with the pin, and a new guard holds them to it: a 26.2 or 26.3 server does not
  start with the first. The move is one way (26.3 and later write parts 26.2
  cannot read, and an older server may not start at all on the volume), so each
  stack copies ClickHouse's volume first (`docs/managed-bring-up.md`, *Moving
  ClickHouse*, which also checks an x86_64 host for AVX2, which 26.8's amd64
  build needs, and after the move that every Trigger.dev table loads), live by
  hand: the copy before an update holds no volume.
- **The Windows payload's `node.exe` is checked against a SHA-256 committed in
  this repository, and that sum is the one the Node.js release was signed
  with** (workplan 0119 §2.5): the build fetched `node.exe` and the
  `SHASUMS256.txt` it compared it with from the same `nodejs.org` directory, so
  whatever could change the binary could change the list, and the check passed.
  `scripts/package-appliance.mjs` now holds the sum of each platform's
  `node.exe` for the Node version `apps/selfhost/Dockerfile` names (v26.13.0:
  win-x64 `14319838…`, win-arm64 `4c9baa04…`) and reads it before it fetches
  anything. The release's own `SHASUMS256.txt` and `.sig` are committed in
  `scripts/node-release/` beside the Node.js release keyring, byte for byte
  `gpg-only-active-keys/pubring.kbx` of nodejs/release-keys at `481637f8`;
  `gpgv` must find a good signature there with that keyring alone, and the list
  must give the committed sum. The host is asked for `node.exe` and nothing
  else. A version with no committed sum, a sum the signed list does not give,
  or bytes that do not hash to it each stop the build, and the new guard
  `a-runtime-only-its-own-host-vouched-for` fails a pull request that moves
  the Dockerfile's Node without the sums, so Dependabot's next Node pull
  request needs the new list and sums pushed to it (the runbook gives the
  commands). `pnpm test` and staging a payload with `--with-node` now need
  GnuPG's `gpgv` on the machine (README and CONTRIBUTING list it). A list
  signed by a releaser key that has expired since is still good when it was
  signed before that expiry, since four of the keyring's eight keys carry
  one and refusing it would turn every pull request red on that date; one
  signed after its key expired, or by a revoked key, is refused, saying so.
  The release's `verify` job now also holds the published zip's `node.exe` to
  the sum the tagged commit pins, read at that commit, where it checked the
  zip only against its own `SHA256SUMS.txt`. And the weekly pin watch compares
  the pinned keyring with the same file at nodejs/release-keys' newest commit,
  so a key retired, revoked or given a new expiry upstream is listed in its
  summary issue.
- **CI's other floating downloads are named releases, checked by their
  SHA-256 or digest: stalwart-cli, the dev database Atlas lints against, and
  the emulator and BuildKit images the image build runs** (workplan 0119):
  the integration tests and both E2E gates piped stalwart-cli's
  `releases/latest` installer to `sh`, whatever release was newest that hour;
  they now fetch release v1.0.14 for both architectures, refuse either archive
  whose SHA-256 is not the one pinned beside it before anything is unpacked,
  and check the version the binary prints, by one step the three workflows
  carry word for word. The migration lint's dev database was Docker Hub's
  floating `postgres:18`; it is now the base the stacks build their Postgres
  on, `postgres:18.6-alpine` by its digest, and a Dependabot move of that base
  fails until the lint's copy moves with it. The image build, in the job that
  pushes and signs the published images, ran binfmt's `latest` (privileged)
  and BuildKit's `buildx-stable-1` through its actions' defaults; it now names
  `qemu-v10.2.3` and v0.33.1, each by digest, the builds those channels named
  on 2026-11-01, and registers the emulators on a pull request too, so a moved
  pin runs before the push that publishes. The weekly pin watch says when a
  newer stalwart-cli is tagged, or either channel names another build, and its
  guard refuses a `releases/latest` download or a file named `-latest`, a
  `docker://` image without a digest, an action image without a release tag
  and its digest, or an `npx` that may install from npm, in any workflow. The
  SBOM step runs the lockfile's `cyclonedx-npm` with `npx --yes=false`, which
  fails rather than fetch npm's newest; it was `npx -y`. The install line
  `setup-stalwart.sh` and the integration setup's missing-CLI error print for
  a developer names v1.0.14's installer too, held to the workflows' release.
  The second-Nextcloud-major CI fixture moves to upstream's rebuild
  of `nextcloud:34.0.5-apache` (2026-10-28), with libbrotli's fix for the
  critical CVE-2026-111497.
- **CI's migration lint runs Atlas v1.3.6, checked by its SHA-256 before it
  runs, not a canary fetched by its `-latest` name** (workplan 0119): the
  `migration-lint` job downloaded `atlas-community-linux-<arch>-latest` with no
  version and no checksum, and ran it, on the owner's own machine for a push to
  `main`. That name is a canary build of upstream's master branch, not a
  release (CI printed `v1.3.1-f851298-canary`). The job now fetches release
  v1.3.6 for both architectures it runs on (both for pull requests, arm64 for
  pushes), compares each with the SHA-256 pinned beside it, and stops before
  anything is made executable if either differs; it then checks that the
  binary calls itself `atlas community version v1.3.6`. The pinned sums are
  those of the same release's community image on Docker Hub, read through the
  registry's own digests, so a passing run has two channels agreeing on the
  bytes. Because a pull request runs the job on hosted arm64 too, the arm64
  binary has run there before the self-hosted runner runs it. The weekly pin
  watch says when a newer release is listed. Its guard runs the step itself,
  with the downloads stubbed, and fails if a wrong sum for either
  architecture, or a binary that calls itself another version, does not stop
  it with nothing installed; it also refuses a name with no version, a missing
  sum, a fetch from another host, or a comparison with anything but the
  pinned sum.
- **The Trigger.dev webapp and supervisor built here lose npm and pnpm's
  node-gyp, which nothing here runs** (workplan 0146 T16): twelve fixable high
  findings in each image were in two trees no process of the stack runs. npm
  11.19.1, which Node 24.22.1 bundles, carried brace-expansion 5.0.9 and undici
  6.28.0 (six highs); the node-gyp that the copy of pnpm each service runs
  ships beside it carried brace-expansion 2.1.0 and ip-address 10.1.0 (six
  more). Both builds now remove npm with its `npm` and `npx` links, and
  node-gyp's whole tree with its shim (tar, taken out on 2026-10-27, was part
  of it). Before removing anything they check that pnpm's own files name only
  the three packages of that tree that were read, each loaded only in a try,
  that npm is Node's own and carries no configuration pnpm would read, and that
  corepack, which starts every pnpm here, stays. On Trigger.dev v4.8.3 the
  image scan reads the webapp at 1 critical, 124 high and 68 fixable (136 and
  80 before) and the supervisor at 0, 13 and 13 (25 and 25 before). The one
  risk is the one accepted for tar: a package script that calls node-gyp, or a
  `pnpm install` that builds a native add-on, inside these containers would
  fail. Neither container has `npm` or `npx` any more. Nothing a stack sets
  changes; the next bring-up builds both images again under their new names.
- **The Trigger.dev dashboard's TLS front is built here without curl**
  (workplan 0119): `caddy:2.11.7-alpine`, Caddy's newest release, carries
  curl, which its upstream adds and nothing on this stack runs, and curl's
  libraries carried the image's one critical finding (brotli-libs) and two of
  its highs (curl and libcurl). `deploy/compose/caddy` builds the same image,
  at the same digest, with curl and the eight libraries only curl needed
  removed, where Trivy reads 0 critical and 7 high instead of 1 and 9; the 7
  are in Caddy's own binary and wait for a Caddy release. Caddy, its
  configuration and its certificate are unchanged.
- **The appliance and the managed tasks drop util-linux and SQLite, which
  nothing in them runs** (workplan 0119; the owner's decision of 2026-11-03).
  Both run on `node:26.13.0-trixie-slim`, where Trivy read 0 critical and 44
  high findings once npm was removed, none with a Debian fix; 37 of them were
  in util-linux, the eight other packages built from its source (mount, login,
  bsdutils, libblkid1, libmount1, libsmartcols1, libuuid1, liblastlog2-2) and
  libsqlite3-0. Debian marks util-linux and bsdutils Essential and login
  protected. The appliance's runtime stage and
  the tasks' runtime base now purge them with the two dpkg flags that takes and
  no others, so a base where something installed depends on one of them stops
  the build instead of shipping that package broken. What is left reads 0
  critical and 7 high. su, login, mount, getopt, runuser, logger and more are
  gone from both; `sh` and the core utilities stay, so `docker compose exec app
  sh` and the upgrade drill work as before, and a self-hoster who ran one of
  the removed programs inside the app container no longer finds it. The image
  scan now also builds the apt repair the Trigger.dev CLI adds after the tasks'
  layer, so it reads the stage a deploy builds. The managed smoke asks the
  image the last task deploy built, and E2E (self-hosted) the appliance it
  started, about all ten, and each fails if dpkg still has any of them.
- **Both Postgres builds take Alpine's brotli-libs 1.2.1-r0 and libcurl
  8.23.0-r0, which clears their critical** (workplan 0119): with gosu gone,
  `postgres:18.6-alpine` still read 1 critical and 1 high, CVE-2026-111497
  in brotli's decoder and CVE-2026-92392 in libcurl's HTTP/2 uploads, and no
  digest of the tag fixes them before 18.7. One RUN in each Dockerfile takes
  exactly those two versions from Alpine's signed repository and refuses
  anything else, so the scan reads 0 and 0; only libpq-oauth links libcurl,
  and nothing here connects with OAuth. Both builds also move to upstream's
  rebuild of 2026-10-26 (`10a5c69a…`) and share the name
  `localhost/postgres:18.6-alpine-1af6bb314e8d`, so every Postgres, the
  appliance's too, is rebuilt and restarted once. **Building these images
  now needs Alpine's mirror, `dl-cdn.alpinelinux.org`, as well as Docker
  Hub**: the box's next `up`, and an appliance's first `up` after the
  update. The RUN is temporary, until PostgreSQL 18.7 (due about
  2026-11-12) carries both fixes. Alpine serves only the newest build of a
  package, so once it moves either one, a machine without the image can no
  longer build this release's database: the build then says so, and tells an
  appliance's operator to update Ownpace to its newest release (the
  self-host quickstart's Troubleshooting).
- **Trigger.dev's object store runs Chainguard's MinIO build of 2026-10-29,
  taken before its three-day floor as a security fix** (workplan 0119, 0146
  T7): the image scan of 2026-10-31 found a high in the build before it,
  whose server links go-jose 4.1.4, and Wolfi's rebuild moves go-jose to 4.1.6
  for CVE-2026-116587 (GHSA-mgcc-cww5-fp2q), where a JWK with degenerate RSA
  parameters could make parsing use excessive CPU. It is the same MinIO
  release at the same commit, with Go modules moved and no source changed,
  golang.org/x/net 0.62.0 among them. Nothing a stack sets changes; the next
  bring-up pulls it, and the data volume carries over.
- **Trigger.dev's ClickHouse is on a network only its one client shares**
  (workplan 0119 §3 item 9): CVE-2026-116366 (GHSA-qhgw-ghp3-xh36, critical,
  published 2026-10-30) lets an unauthenticated user with network access run
  code on a ClickHouse server, and it is fixed only in 26.3.62.3-lts,
  26.8.36.3-lts, 26.9.27.3-stable and 26.10.3.7-stable. The stack ran 26.2, the
  version Trigger.dev pins, which ClickHouse no longer supports and which gets
  no fix; the owner moved it to 26.8.36.3-lts (the ClickHouse 26.8 entry of this
  section). Until now every container of the stack could reach it: the web app,
  the API, the identity provider, the demo Nextcloud and every task run.
  ClickHouse is now on `trigger-event-store`, an internal network with no route
  off the machine, shared with `trigger-api` alone, the one service that talks
  to it. That takes the name and the route away from every other container, so a
  plain request, or one forged through the web app, the API, Zitadel or
  Nextcloud, cannot reach it. The Docker socket proxy was the one way left to
  attach a container to the network from `ownpace-network`; the next entry takes
  it off that network. The next bring-up creates the network and recreates
  `clickhouse` and `trigger-api`; no volume or data is touched.
  `a-store-every-container-could-reach` holds the members, a service in a
  member's network namespace among them, and the smoke asks ClickHouse from both
  sides.
- **Only the Trigger.dev supervisor reaches the Docker socket proxy**
  (workplan 0136 T4's first bullet, built ahead of the rest of T4 for
  CVE-2026-116366). `trigger-docker-proxy` holds the host's Docker socket and
  lets through, with no authentication, what the supervisor needs to start a
  task run, which is also enough to start a container on any network of the
  machine or with the host's files mounted. It was on `ownpace-network`, so the
  web app, the API, the identity provider, the demo Nextcloud and every task
  run could ask it, and a container attached through it could reach the
  ClickHouse above. It is now on `trigger-docker-socket`, an internal network
  with no route off the machine, shared with `trigger-supervisor` alone, whose
  `DOCKER_HOST` names it and which keeps `ownpace-network` for the runners and
  `trigger-api`. Task runs never get `DOCKER_HOST`, and nothing else in the
  stack uses Docker. Code that already runs inside the supervisor can still use
  the proxy, and each stack's proxy can still reach the other stack's networks.
  The next bring-up creates the network and recreates `trigger-docker-proxy`
  and `trigger-supervisor`; no `.env` key, port or volume changes, and a
  rollback leaves the network behind, empty. `a-network-the-tenant-cannot-see`
  holds the members, and the smoke asks the proxy from the supervisor and finds
  no such name from the API container.

### Changed

- **@electric-sql/pglite 0.5.14** (from 0.5.13), the appliance's PGlite. It
  embeds the same PostgreSQL 18.6 and a byte-identical `pglite.data`, so a
  database an older appliance wrote opens unchanged; the WASM and the
  JavaScript are rebuilt. Proved by the ledger's and the appliance's unit tests
  and E2E (self-hosted) on PGlite.
- **The weekly image scan gives every image a tier and leads with production**
  (workplan 0119, the owner, 2026-11-03): production-public,
  production-internal, shipped or test-only, with each tier's critical, high and
  fixable totals first and every list by tier; a test-only image (Nextcloud,
  Stalwart, Mailpit) is still scanned and reported, and no longer uploaded to
  code scanning.
- **The weekly image scan lists, per image, every critical and high finding a
  newer package fixes** (workplan 0119): by package where it sits (the
  operating system, a binary, an npm package's directory), with the version
  installed, the version that clears all of them (on the installed version's
  line where a fix is named per line), the worst severity and the ids, and
  then those with no fix yet, counted by package. Images with most to fix come
  first, and each list shows at most 60 lines per image with the rest counted.
  Code scanning shows each binary package of one source as an alert of its own
  and only to those with write access; the run's log is the fixable set by
  package.
- **The test stack's mail catcher is Mailpit v1.33.0** (workplan 0146 T11
  (a), 0119), from v1.32.0: the minor kept current, with no finding of the
  image scan's to clear. It is built with the same Go 1.27.3 on the same
  Alpine 3.24.3, and its binary takes golang.org/x/net 0.62.0, whose HTML
  parser, which Mailpit runs on every message it catches, fixes
  CVE-2026-78661 and CVE-2026-97045. Its release check is still off, read
  again at v1.33.0. Its new Rspamd spam check and its Subject prefix for a
  relay or a forward act only when configured, and the stack configures
  neither. It adds no schema step, so v1.32.0 still opens the kept
  `mailpit.db`. Live runs no catcher.
- **The Trigger.dev webapp and supervisor built here run pnpm 10.34.9 in place
  of upstream's 10.33.2** (workplan 0146 T16). Hygiene, not a security fix: npm
  lists 18 advisories against 10.33.2 (11 high, 7 moderate) and none against
  10.34.9, npm's `latest-10`, and none of the 18 is reachable here, since each
  needs an install, a patch command, a registry request or workspace files an
  attacker wrote, and these containers only run package scripts. Each build
  installs 10.34.9 with corepack by the sha512 npm published before it removes
  anything, removes 10.33.2, rewrites the root `package.json`'s `packageManager`
  to `pnpm@10.34.9`, which is how corepack chooses the copy, reads it back,
  checks that no copy of another version is left in either user's home, and
  proves 10.34.9 starts offline as the service's user. It refuses an upstream
  that moved `packageManager` (*upstream moved pnpm: drop the swap*). Measured
  on its branch, the image scan's highs went from 100 to 89 in the webapp and
  from 13 to 2 in the supervisor. Nothing a stack sets changes; the next
  bring-up builds both images again under their new names, and fetches pnpm from
  the npm registry while it does.
- **The deploy CLI's login line is `pnpm -C apps/worker exec trigger login …`,
  run from the checkout's root**, where it was `npx -y trigger.dev@<version>
  login …`; the bring-up, `deploy-tasks.sh`, `stand-up-live.sh` and the docs
  print it. The bring-up's `login` phase runs `pnpm install --frozen-lockfile`
  before it asks the CLI anything, as `deploy-tasks.sh` does, so a checkout
  pulled without an install still logs in, and both refuse an installed CLI
  that is not the SDK's version. The tasks are now bundled by the tree's
  esbuild 0.25.12, the copy drizzle-kit's loader already takes, where `npx`
  gave the CLI its own 0.23.
- **The pin watch can record a difference from Trigger.dev's ClickHouse pin as
  intended**, for one exact pair of tag and digest (`CLICKHOUSE_INTENDED`):
  its row then reads `intended`, with the reason, and keeps no issue open,
  until either side moves. It kept an issue open for any difference, a
  deliberate one included. A stack pin newer than Trigger.dev's reads
  `ahead`, and its issue says an older upstream pin is never followed:
  ClickHouse's data moves forward only.
- **`deploy-live.sh` calls a tag that moves the ClickHouse pin one-way**, names
  the move, and says the copy before the update holds no ClickHouse volume. It
  called such a tag reversible, and going back to it would have started the
  older ClickHouse on parts it cannot read. The operator runbook's rollback
  restores the volume first.
- **Ownpace's own images, the tasks, CI and the Windows payload run Node 26, the
  LTS line since 2026-10-28** (workplan 0119, the owner's decision of
  2026-10-31; supersedes #1754 and Dependabot's #1746, which moved 24 a patch).
  The api, web and selfhost images build on `node:26.13.0-trixie-slim`, the API
  runs on `distroless/nodejs26-debian13` with the same Node binary, the managed
  tasks deploy as `node-26` on the API's base, the Windows payload ships
  node.exe 26.13.0 (about 6 MB larger), CI and every workflow install 26, and
  `engines` asks for `>=26`. Trigger.dev's webapp and supervisor, built on
  upstream's images, keep upstream's Node 24.22.1. Node 26 ships no corepack, so
  the images install corepack 0.36.0 from npm to bring pnpm. Node 26's fetch
  offers HTTP/2 to the servers it calls, and the owner accepted that: Google's
  APIs take it, Microsoft's sign-in stays on HTTP/1.1, and an error's status
  text over HTTP/2 has no reason phrase. No gate reaches Google's APIs, Dropbox
  or Box through the product, and the Microsoft lane reaches Graph through its
  own client, so a migration on live after this release is the first to use
  HTTP/2 with them: the owner runs one from their own accounts before inviting
  anyone. The API logs one `ExperimentalWarning` about `localStorage` at start,
  from a library the Trigger.dev SDK loads, and each task process is expected
  to; nothing behaves differently. **Before deploying this release, the shell
  the deploy runs from needs Node 26 first on its `PATH`, with `libatomic1`, and
  a pnpm that runs `packageManager`'s version**: the deploy runs `pnpm install`,
  the task deploy and the site build on the node `command -v node` names in that
  shell, and pnpm only warns when that node is too old and the deploy goes on. A
  system Node another service on the host runs on stays as it is: a Node 26 of
  the deploying user's own (nvm, fnm, or a tarball in a directory they own) goes
  first on their `PATH`, pnpm installs into it without `sudo`, and the deploy
  runs as that user, not under `sudo`, whose `secure_path` finds the system's
  node. `deploy-live.sh` and `stand-up-live.sh` now refuse, before anything
  moves, a node on that `PATH` below what the tag's `package.json` asks for
  (`engines.node`), none at all, or an `engines` they cannot read (an
  `engines.node` other than `>=N` or `>=N.N.N`, more than one `engines` key in
  the file, an object inside it, or `node` given twice), naming the node's path
  and version (`release_tag_node` in `release-tag.sh`). The deploy to this
  release runs alpha.3's `deploy-live.sh`, which has no such check, so for it
  the reading in the deploy shell (`command -v node`, `node -v`) is the check;
  the refusal guards the deploys after it. The steps are in
  `managed-bring-up.md`, *The Node in the shell you deploy from*. The first task
  deploy and the first CI lint after the move are slow, as nothing is cached for
  26 yet. Nothing a stack's `.env` sets changes.
- **Pre-release has ended, and no migration a release shipped changes again**
  (workplan 0146 T3, ADR-0045): pre-release ended with `v0.2.0-alpha.1`, the
  first tag `ownpace-live` ran. `scripts/squash-migrations.sh` refuses before
  it reads anything, naming ADR-0045 and the tag; ADR-0045's operative rule,
  `pnpm db:generate`'s refusal, the README and `docs/release.md` say both
  chains only grow; and the runner's downgrade refusal no longer names a squash
  as a cause. `scripts/a-chain-that-only-grows.unit.test.ts` holds every file
  either chain shipped in a release from alpha.1 on, byte for byte as the
  newest such release shipped it. `scripts/release-line.json` names the tag
  and lists every release; the fold adds each new one.
- **Trigger.dev is v4.8.3, taken before its three-day floor on the owner's
  waiver** (workplan 0119, issue #1738): *"I waive the wait for v4.8.3, just
  go with it"* (2026-10-31). It skips v4.8.2. The webapp and the supervisor
  are still built here without the files nothing runs, now on v4.8.3, and the
  tasks deploy with CLI 4.8.3. It is one way: six Prisma migrations and two
  ClickHouse ones, which drop a search table and its view this stack never
  filled. A stack whose `.env` sets `TRIGGER_IMAGE_TAG` sets `v4.8.3` there
  first, with no run executing and after the backup, or its bring-up stops at
  the `trigger` phase. A new `trigger.dev login` is started with
  `--no-browser`, as the bring-up and `deploy-tasks.sh` now print it: without
  it, CLI 4.8.3 on a machine that can open a browser takes the approval on its
  own `127.0.0.1`, which a browser on another machine cannot reach.
- **The identity provider's setup refuses a sign-in provider's key on live
  too** (workplan 0140 T10): like the stand-up and the deploy,
  `setup-zitadel.sh` stops on live's settings while a Google, Microsoft,
  GitHub or Apple sign-in key holds a value, so live's sign-in page stays
  email and password only. It stops before it generates a secret, starts
  anything or asks the identity provider anything; a bring-up run by hand
  reaches it only in its `app` phase, after the phases before it have run
  and the identity provider has started. The provisioning token's daily
  clock and the organisation count still run.
- **Live's deploy refuses a host on its reachable-hosts list, and Mollie's key
  during the Alpha** (workplans 0136 T2 and 0131 §3 T3, #1752): `deploy-live.sh`
  refuses live's settings, in the deploy and its dry run, while
  `OWNPACE_REACHABLE_HOSTS` names a host, whatever the stage, and while
  `MOLLIE_API_KEY` is set and the stage is the Alpha, each read as the app
  reads it. Mollie's live key goes in with the switch that ends the Alpha
  (`docs/ending-the-alpha.md`, step 4). Both refusals first apply at the
  deploy after the one that moves live onto this release: `deploy-live.sh`
  runs its copy from before the checkout moves.
- **Dependabot's eight minor and patch updates of 2026-10-31** (#1747):
  @electric-sql/pglite 0.5.12 (0.5.13 and 0.5.14 below and above), axios
  1.21.0, @tanstack/react-query and its devtools 5.105.0, typescript-eslint
  with its parser and plugin 8.72.1, and lucide-react 1.62.0.
- **croner 11.0.0** (from 10.0.1, #1764), and Dependabot's five minor and
  patch updates (#1771): @azure/msal-node 7.1.2, @electric-sql/pglite 0.5.13,
  react-router 8.5.1, lucide-react 1.63.0 and @types/node 26.6.6. No call site
  changes: the scheduler and `sync-due` use `new Cron`, `nextRun`, `resume` and
  `stop`, which croner 11 keeps.
- **nodemailer 10.3.0 and lucide-react 1.64.0** (from 10.2.1 and 1.63.0,
  Dependabot, #1779). nodemailer 10.3.0 adds an `otp` option for an
  `OTP-Token` header and encodes a `Content-ID` header as a message id; nothing
  here sets either, so no call site changes.
- **imapflow 2.10.0, nodemailer 10.3.1, jose 6.2.14 and lucide-react 1.65.0**
  (from 2.9.1, 10.3.0, 6.2.13 and 1.64.0, Dependabot, #1786). imapflow 2.10.0
  adds a `decodeText` option to `download()`, and nodemailer 10.3.1 applies the
  `otp` option in `MailComposer` too; nothing here calls imapflow's
  `download()` or sets `otp`, so no call site changes.

### Added

- **The Windows payload is started on Windows before a release attaches its
  zip** (workplans 0119, 0146). Until now the only check that a payload ran on
  Windows was the owner's, by hand, on a Windows 11 laptop, last on
  2026-08-13, and the check of the zip on Node 26.13.0 was owed for this
  release. The owner, 2026-11-02: "I wont do windows...". So
  `windows-payload.yml` runs Phases 1 and 2 of the Windows runbook on a
  GitHub-hosted Windows Server 2025 runner, on the very payload its build
  uploaded: the payload at the top of the download, its build stamp, the
  version of its `node.exe`, `SHA256SUMS.txt`, a first start that migrates a
  new database and serves the operating UI and `/status`, a second start that
  finds nothing to migrate, a refusal that names the directory and the
  variable to set, and the database and settings outside the payload. On a
  release tag the zip is attached by a job that needs that one, so a payload
  that failed it is not attached, and Release's preflight refuses a commit
  that has no green run of it, so a failure shows before the tag rather than
  after the release page and the images. Windows Server 2025 shares its build
  with Windows 11 24H2; the job runs as an administrator, on the payload
  before it is zipped. Still checked by hand, or not at all: the refusal under
  `C:\Program Files\`, a clean `Ctrl+C`, the scripts in `scripts\` and the
  start-on-boot task, SmartScreen and a zip downloaded in a browser, a
  standard user's account, an upgrade over an earlier release's database,
  Windows 11 itself, and the arm64 payload.
- **The outside probe asks whether anybody can found an organisation at live's
  sign-in service** (workplan 0135 T1, the ask 0132 T3 records): every dispatch
  of *Exposure probe* asks `https://id.ownpace.eu/ui/login/register/org`
  without following a redirect, and fails unless it answers 404, the answer
  once `disallowPublicOrgRegistration` holds. A 2xx is the form served; a
  redirect is not the refusal, and is named by its host, never its query;
  NetBird's own page fails whatever its status; any other status, and no
  answer at all, fail, as the discovery document's do. No dispatch input or
  repository variable makes it a note. The smoke asks the same page on the OTA
  instance every night and never runs on live, so a Zitadel upgrade or a
  setting that served the form again on live went unseen until now.
- **The public site's `llms.txt` links the maintained documentation** (ADR-0029;
  workplan 0152 T5 (c)): after the site's pages, five sections, *What it is*,
  *How data moves*, *Security and privacy*, *Self-hosting* and *The Alpha*,
  with fourteen documents between them, among them the solution architecture,
  the feature matrix, `SECURITY.md`, the self-host quickstart and the Alpha's
  workplans. Each is linked by its own first heading, with no notes, at its
  Markdown on `main` on `raw.githubusercontent.com`, which an assistant reads
  without running GitHub's page script. The list is `MAINTAINED_DOCS` in
  `site/maintained-docs.mjs`, and the build reads nothing outside `site/`, as
  live's deploy needs. `node scripts/llms-docs.mjs --check`, a new step of
  CI's `docs-hygiene`, which runs on every change, fails a document renamed,
  removed or retitled without the list, so the pull request breaks rather than
  the link. `scripts/a-doc-an-assistant-is-sent-to.unit.test.ts` holds it.
- **The nightly managed gate proves that copying a meeting the target account
  organises itself invites nobody** (workplan 0141 T9 (b), the organiser
  canary): each fresh set now carries an event 3 organised by the demo target
  account's own address, dated next January, with the canary attendee. There
  the target's server is the organiser's, so without `SCHEDULE-AGENT=CLIENT`
  the sync's PUT would invite the attendee; event 1's silence held whatever the
  writer did, because its organiser is a third party. The take-back is not
  re-proved by it: its DELETE sends `Schedule-Reply: F`, which alone keeps
  Nextcloud from sending a CANCEL (0103 T5). The demo bring-up gives
  `tenant-b-target` an address, the seeder refuses before writing when the
  target has none, when the source shares it, or when either account's
  addresses cannot be read, and the smoke reads the copy and asks the target's
  server whether it matches its organiser.
- **Every pull request proves the upgrade from the release live runs, on both
  chains, and on Postgres too** (workplan 0146 T4): each upgrade gate starts
  from its chain's oldest supported release and from the newest release in
  `scripts/release-line.json`, where a pull request proved rc.1 and alpha.1
  alone and only Release's preflight proved the release before. The managed
  chain's proof also runs in the integration suite on Postgres 18, which the
  managed edition runs, and the integration job checks out with tags for it.
  `scripts/every-release-is-a-starting-point.unit.test.ts` fails every pull
  request once a release tag exists that the list leaves out.

### Fixed

- **Security Scan installs Trivy from its GitHub release, checked by its
  SHA-256, and no longer from `get.trivy.dev`** (workplan 0146): trivy-action's
  setup-trivy runs Trivy's install script, which takes the archive from
  `get.trivy.dev`. That name stopped resolving on 2026-11-04 (NXDOMAIN at a
  public resolver), and every scan that installed Trivy afresh failed before it
  read a file: `main`'s push scan from 00:00 UTC, twice on the alpha.4
  candidate. A step in the repository scan and in every image leg now fetches
  `trivy_0.76.1_Linux-64bit.tar.gz` and `trivy_0.76.1_Linux-ARM64.tar.gz` from
  the v0.76.1 release, compares both with the pinned sums before anything is
  unpacked, installs the native one, and checks that it says `Version: 0.76.1`;
  each trivy-action step sets `skip-setup-trivy: true`. The pin watch's Trivy
  row reads the two copies, and `a-pin-that-knows-it-is-behind` holds them
  together and runs the step.

- **The OTA test stack's connection pooler no longer mounts a file another
  workflow's checkout can delete** (workplan 0132): `pgbouncer` bind-mounted its
  userlist from the self-hosted runner's work folder, which `ci.yml`'s checkout
  cleaned on a push to `main` while the pooler ran, and at the Docker daemon's
  next restart, on 2026-11-03, Docker made a directory in its place and the
  pooler stopped, taking the test stack's API with it. `managed.yml` now mounts
  `${PGBOUNCER_USERLIST:-./pgbouncer/userlist.txt}`; the nightly gate points the
  key at the file in that stack's persisted directory, and
  `ensure-env-secrets.sh` writes it there from the `.env` on every run, so the
  copy the gate kept, which had gone stale, is gone. The bring-up refuses a
  named userlist that is not a file before Compose can make a directory of it.
  Live does not set the key, and renders exactly as before.
- **follow-redirects 1.16.2 closes a third high advisory** (GHSA-mrwp-f3q8-3g9p,
  workplan 0119): a `sensitiveHeaders` array made in another realm was
  discarded, so custom credential headers could follow a redirect to another
  host. The override's floor moves from 1.16.1 to 1.16.2 (published
  2026-10-25, past the three-day cooldown), whose one change is that check. Its
  one copy sits under the web app's axios, whose browser build leaves it out
  of the bundle; the advisory gate had refused `main` and every pull request
  on it since 2026-10-31.
- **The billing screen's integration test no longer fails for the first ten
  hours of every month** (workplan 0121): it seeded a ten-hour pass that began
  ten hours before the test ran. The route meters the current UTC month by
  when a pass was created, so for those ten hours the pass fell in the month
  before, the test read 0 hours, and integration tests failed on every pull
  request from 00:10 UTC on 2026-11-01. The seeded pass now starts at the top
  of the current month. The route was right, and is unchanged.
- **The verification reader's pool-lifecycle test counts the reader's own
  connections, not every connection the test database has**: it counted the
  database's backends before five verification runs and waited for the count
  to come back, so a backend that was not the reader's (an autovacuum worker,
  or any other session) leaving inside the window left it one short unless
  another backend happened to arrive. integration-tests failed that way once on
  amd64 on 2026-11-01 (expected 1 to be 2, after the 5 s wait), and passed on a
  re-run. The reader's connections now carry an `application_name` only that
  test uses, and the test waits for those to reach 0. The reader was right,
  and is unchanged; a reader whose `close()` leaves its pool open still fails
  the test.
- **The bring-up guide's drain read empties again on a stack that keeps runs
  Trigger.dev never finished** (workplan 0132; `docs/managed-bring-up.md`,
  beside the MinIO pin). Before a restart or a move it counts the unfinished
  runs whose row changed in the last 24 hours, longer than any run here goes
  without one, and a second read lists the older ones apart, as stale, by
  task, status, count and last change, with no payload. Unbounded, it never
  emptied on the OTA stack, which keeps eight such runs last changed in August
  and September. A stale run is cancelled through Trigger.dev, never by
  deleting rows.

## [0.2.0-alpha.3] - 2026-10-30

A tester's grant mail now opens registration with the address it was sent to
already filled in, and a share press that meets Nextcloud's limit on new shares
stops there and says when to apply again. Underneath, most of what runs moved.
The managed API runs on a distroless Debian 13 image with production
dependencies only, and nothing execs a shell into it; the web image and the
public site run nginx 1.31.8-alpine-slim; both databases, and the appliance's,
start as PostgreSQL's own user. Trigger.dev moves to v4.8.1, with its webapp
and supervisor built here without the files nothing runs and its tasks on the
API image's own base; its object store runs Chainguard's MinIO build of
2026-10-25 and its queues Redis 7.4.12. The demo Nextcloud moves to 35.0.2, and
the status page to Gatus v5.38.0. The webapp built here carries dompurify
3.4.17, the Docker socket proxy is built here on HAProxy 3.4.7, and the public
site names each page's full address and its other language's, and lists its
pages in llms.txt. Live proves an update by itself, a deploy no longer waits
without end on a compose step, and the weekly image scan names every critical
finding. Live's deploy from alpha.2 takes two runs of the deploy script, and
keeps the copy taken before it until the task runner has run real work.

### Security

- **The Docker socket proxy is built here, on a current HAProxy** (workplan 0119):
  `tecnativa/docker-socket-proxy:v0.5.0` was built once, on 2026-07-27, on HAProxy 3.4.2 and
  Alpine 3.24.1, and the image scan of 2026-10-29 found 6 high findings in it, all fixed in
  newer Alpine packages, with no newer release to move to. `deploy/compose/docker-socket-proxy`
  builds upstream's v0.5.0, its configuration and entrypoint byte for byte, on
  `haproxy:3.4.7-alpine` (Alpine 3.24.3), where the scan reads 0 critical and 0 high. What the
  Trigger.dev supervisor may ask Docker, and what it may not, is unchanged.
- **The api, selfhost and web images build on Debian 13, and the api and
  selfhost images carry no package manager** (workplan 0146 T12, #1708): the
  three built `FROM node:24.22.1-slim`, which is Debian 12, where Trivy read
  1 critical and 61 high findings. `node:24.22.1-trixie-slim`, Debian 13.7,
  reads 0 and 48, and its Node is the same binary, byte for byte. The api and
  selfhost runtime stages also remove npm, npx, corepack, pnpm and yarn,
  which nothing in either container runs; npm's bundled packages were 5 of
  the highs, so the base under both reads 0 critical and 43 high, none of
  which Debian has fixed. The managed tasks build on the same image
  (workplan 0146 T14, #1716, in this release too). Nothing a stack sets
  changes.
- **The managed API runs on a distroless image** (workplan 0146 T13,
  #1709): its runtime is `gcr.io/distroless/nodejs24-debian13:nonroot` by
  digest, Debian 13.7 with Node and fourteen packages and no shell, where
  Trivy reads 0 critical and 0 high on amd64 and arm64, against 0 and 43 on
  the Debian 13 Node image under it before. The Node is the same binary, and
  the managed tasks keep building on the Node image (T14); the smoke stops when the API's Node is not
  the version the tasks get. The container runs as uid 65532 instead of
  10001 and can no longer write its own code, which is root's; it mounts
  nothing. Nothing execs a shell or `printenv` into it: every script and doc
  reads its variables with `docker container inspect` and runs Node by its
  path (T13a, #1710, in this release too). **The live deploy from
  `v0.2.0-alpha.2` or earlier to this release runs `deploy-live.sh` twice**
  (the owner's decision of 2026-10-26). The first run is the older
  checkout's script, which asks with `printenv` and says `NODE_ENV: the api
  container could not be asked`, exit 3, though live has moved to the tag
  and nothing was rolled back. Then `git checkout --
  apps/worker/package.json` and the same `./deploy/compose/deploy-live.sh
  <tag>` again, which reads from Docker and takes (docs/managed-bring-up.md,
  *The deploy from alpha.2 to alpha.3 runs twice*). A deploy from this
  release on runs once. `docker compose … exec api sh` or `printenv` by hand
  no longer works; `/nodejs/bin/node` does.
- **The managed tasks run on the API image's own base, with no package
  manager** (workplan 0146 T14, #1716): a task deploy builds them on the
  image `apps/api/Dockerfile` builds FROM instead of Trigger.dev's
  `triggerdotdev/node:24-bookworm`, so they run that image's Node and
  Debian, which Dependabot moves. They keep dumb-init, Debian's CA store and
  the distrust of the compromised eMudhra roots and intermediates that the
  CLI gives its own images, and lose npm, corepack and yarn, which nothing in
  them runs. On Debian 13 (#1708) the tasks' image reads 0 critical and 43
  high findings, none with a fix, where the one a deploy builds on the CLI's
  v4.8.1 base reads about 1 and 80. The weekly image scan reads the tasks on
  that base too. The first task deploy after this is slow: a new image in
  both build stages, with the Debian archive reachable.
- **The Trigger.dev webapp and supervisor run without files nothing here
  runs** (workplan 0146 T16): both are built on the machine from upstream's
  v4.8.1 images, by tag and digest, without depot's and esbuild's Go binaries,
  without the copy of pnpm their user does not run, and without the tar inside
  the copy it does run (the owner's decision of 2026-10-27: only pnpm's
  bundled node-gyp needs it, to build a native add-on, and nothing in these
  containers installs; such an install there would now fail). Those held 6 of
  the 8 critical findings the image scan read in the webapp on 2026-10-26, and
  both of the supervisor's; the zlib1g and dompurify findings stay until
  Debian and upstream move. The first bring-up after this builds both images
  where the machine lacks them, pulling upstream's from ghcr as before, and
  `.env` needs nothing new: `TRIGGER_IMAGE_TAG` names the version, and must be
  the checkout's (the build refuses another). Both services set
  `COREPACK_ENABLE_NETWORK: "0"`, so a start never fetches pnpm from the npm
  registry. `trigger-version.sh pin` moves the builds with the version; the
  builds refuse a release nobody has read them against, so the pull request
  of a move reads them again and rebuilds them on amd64 and arm64 before the
  window. Rolling back runs the checkout that pinned the older version.
- **Trigger.dev's Redis is 7.4.12, a security release** (workplan 0119):
  `redis:7.4.12-bookworm@sha256:b6b6e3dc…`, upstream's fix for a heap buffer
  overflow when a message over 4 GB is propagated over the cluster bus. This
  stack runs no cluster. Taken a day before its three-day floor, under the
  floor's exception for a security fix. The run queues' file carries over.
- **The demo's Nextcloud is upstream's rebuild of 35.0.2, which clears a critical**
  (workplan 0119 T5): `nextcloud:35.0.2-apache@sha256:e0b1a2af…`, pushed by Docker Hub on
  2026-10-28, carries `libbrotli1` 1.1.0-2+deb13u1 for CVE-2026-111497. Same Nextcloud and PHP,
  so nothing to upgrade on the demo's volume. `managed.yml`, `dev.yml` and the Testcontainers
  default move together. Live runs no Nextcloud.
- **The Trigger.dev webapp built here carries dompurify 3.4.17, which clears
  its last fixable critical** (workplan 0146 T16): the image scan read
  GHSA-cg2g-xh64-v4q7 (critical) and GHSA-mrv2-3pqr-j5jr (high) in dompurify
  3.4.13, under the webapp's `node_modules`. Its build now fetches dompurify
  3.4.17 (published 2026-10-12) from the npm registry, refuses it unless its
  sha512 is the one npm published, and puts its files in place of 3.4.13's. It
  proves that nothing else in the image changed and that both packages that
  require dompurify load the new release. Nothing in this stack loads
  dompurify (the dashboard's PostHog stays off, and its markdown draws no
  diagrams), so no code that runs changes. The webapp's critical findings go
  from 2 to 1: zlib1g, which Debian has not fixed. The first bring-up after
  this builds the webapp's image again, with the npm registry reachable, as the
  API's build needs it already.

### Changed

- **The owner can waive the counted nights in writing, and the release tag
  says so** (workplan 0146, the owner's words of 2026-10-30 for alpha.3). The
  Release workflow takes `waive_nights`, the owner's reason, for a version the
  owner named (alpha.3 only) and from a person's account: the nights'
  refusals become notes that quote it, the commit must be given, and the
  tag's message and the run's summaries say the nights were waived, by whom
  and in what words. The tag job uses it only when the preflight did. Nothing
  else is waived. Before, the only way past the nights was a tag pushed by
  hand, the unordered path that broke alpha.1.
- **pnpm is 11.28.9** (workplan 0119, issues #1694 and #1735, #1701): the
  lockfile is unchanged, and the installs, the images' filtered installs and
  the advisory gate give what 11.28.6 gave. When pnpm next re-resolves the
  tree it also records an optional peer that a package's own dependency
  supplies, and reuses a version the same install already resolved, so the
  next dependency update may move a few lockfile lines it did not ask for.
  11.28.8 differs from 11.28.7 only in the Node.js inside the standalone
  `@pnpm/exe`, which CI and the images do not run. 11.28.9 takes undici
  7.30.1 against a registry response that could crash it
  (GHSA-xjj6-f33q-929c), and sizes its install workers by a container's CPU
  quota.
- **The images are signed with cosign v3.1.4, and the release checks them
  with the same** (#1671, #1702): `images.yml` and `release.yml`'s verify job name
  the release, where cosign-installer's default installed v3.0.6, and the pin
  watch compares it with cosign's newest and holds the two together.
  Signing stays keyless and by digest, and the `cosign verify` line
  `deploy/selfhost/README.md` gives does not change.
- **The weekly image scan names every critical finding, not only how many.**
  Below its table, the run's summary lists each critical one by one: the CVE,
  the package and its version, the version that fixes it or **no fix yet**,
  and where in the image it sits. A count did not say whether a rebuild, a
  newer tag or only upstream could clear it, and code scanning's detail is
  shown only to those with write access.
- **A live deploy judges a Trigger.dev move by its version, not by how its
  image lines are written.** `deploy-live.sh` says whether a deploy is one way
  or reversible, and whether the copy taken before it must hold the task
  runner's database, by comparing the Trigger.dev versions the two releases
  pin. It no longer compares their image lines. The verdicts are unchanged for
  today's lines. It ships with the Trigger.dev images built here, whose lines
  name no upstream image: a deploy is judged by the script that runs before it,
  so live's deploy from alpha.2 says one-way on the Trigger.dev pin, as the
  move from v4.7.6 to v4.8.1 makes it anyway, and every later deploy is judged
  by the version.
- **The site's visit count builds GoAccess 1.12 on Alpine 3.24, because
  upstream's image is on Alpine 3.20, past its end of life** (workplan 0152,
  #1675, #1703): no upstream release has moved off 3.20, and Alpine's own package is
  1.10.2. `site-visits.sh` now builds `deploy/compose/goaccess/Dockerfile`,
  upstream's own at `v1.12` on `alpine:3.24.3` by tag and digest, from the
  commit the tag names and with only the libraries GoAccess loads, as
  `localhost/goaccess:1.12` at the start of each run, and never pulls it. The
  first run after the deploy that brings it builds for a few minutes and needs
  Docker Hub, Alpine's package mirrors and `github.com`; a build that fails
  reads no log and fails the duty `visits`. A pull request that changes that
  directory builds it on an arm64 runner (the new *Images the scripts build*,
  `.github/workflows/script-images.yml`), and Dependabot moves its Alpine pin
  in a pull request of its own, which that build covers. The weekly image scan
  builds it too and scans it under the name it had, `goaccess`, so #1675
  closes on the first scan on `main` that reads it: the scan's report now
  keeps its issues from a run on `main` only, so a scan dispatched on a pull
  request's branch reports what it found and opens or closes no issue. The
  pin watch compares the GoAccess release it builds with upstream's tags, a
  three-part patch release included.
- **The managed stack's databases, Redis, dashboard front and demo Nextcloud,
  and the web image's nginx, run by exact version and digest** (workplan 0119
  §4, #1678): postgres 18.6, redis 7.4.11, caddy 2.11.7, nextcloud 34.0.5
  (35.0.2 since, below) and nginx 1.31.8. They floated within their lines and
  nothing ever pulled them, so each stack ran whatever copy its machine had
  pulled first. The next `up`
  pulls each digest and recreates its service, so each database restarts
  once; the site's nginx moves only when `www.yml` is brought up again.
  The dashboard's front overrides none of Caddy 2.11.7's new defaults: it
  answers 431 to request headers over 16 KiB and closes a connection idle for
  a minute. The demo Nextcloud upgrades its volume to 34.0.5 and refuses an
  older image on it afterwards, and runs with PHP's session upload progress
  off, upstream's mitigation for CVE-2026-115560. `db-roles.sh` runs the
  postgres client `managed.yml` pins. When the bring-up replaces the postgres
  container, it now recreates PgBouncer too: the pooler had cached a login
  that failed while the old server shut down, and refused `app_user` for 15
  seconds (E2E (managed) #285).
- **Both databases of the managed stack start as PostgreSQL's own user, from
  the official image without gosu** (workplan 0146 T15, #1717): the scan's one
  critical and 25 of its 26 high findings in `postgres:18.6-alpine` were the Go
  runtime in gosu, which the image ran only to drop from root to that user.
  Compose builds `deploy/compose/postgres` on the first `up`, and both
  databases restart once; their data needs nothing, being that user's already.
  `docker compose exec postgres` now runs as that user (add `-u 0` for root);
  every script's `psql`, `pg_dump` and `pg_restore` answers as before. Rebuild
  the web or API image by name (`docker compose … build web`, then `up -d
  web`): `up --build` would rebuild the databases' image too and could restart
  them.
- **The self-hosted appliance's database starts as PostgreSQL's own user too,
  from the official image without gosu** (workplan 0146 T15b, #1719): gosu was the
  one critical finding in the appliance's `postgres:18.6-alpine`, and no newer
  digest of the tag drops it. The database's image follows the checkout, not
  the app's image: after updating the checkout (`git pull`, or the release's
  tag), the first `docker compose -f deploy/selfhost/compose.yml up -d` builds
  `deploy/selfhost/postgres` and restarts the database once, on the same base
  and the same data, which is that user's already; nothing else to do. An
  appliance upgraded by `pull app` alone keeps the official image, gosu
  included; the quickstart's upgrade now updates the checkout first. That
  build needs a buildx plugin of 0.17.0 or later where the host has one. A
  data directory bound from the host instead of the named volume must belong
  to uid 70 (`chown -R 70:70`, or the quickstart's `run … chown` under rootless
  Docker) before a new database can start in it. `docker compose exec
  postgres` runs as that user (`-u 0` for root), and the backup's `pg_dump` and
  the restore's `psql` answer as before. The PGlite appliance and the Windows
  appliance run no database server and are unchanged.
- **The web image and the public site run nginx 1.31.8-alpine-slim** (workplan
  0146 T12a, #1707): the same nginx on the same base, without the modules and tools
  the `-alpine` image adds and nothing here loads, 51 packages in all. The
  image scan reads 0 critical and 0 high where `-alpine` reads 1 high
  (brotli-libs, CVE-2026-111497). The site's nginx moves when `www.yml` is
  brought up again.
- **The test stack's mail catcher is Mailpit v1.32.0** (workplan 0146 T11,
  #1699): it closes GHSA-379p-g4f4-hq5h (high), in which an image
  attachment whose EXIF directories point at each other held Mailpit's
  thumbnail endpoint in a loop, a core busy and memory growing until the
  process was killed, and it is built with Go 1.27.3, which fixes
  CVE-2026-111943 in `crypto/x509` that v1.31.6's Go 1.27.2 has. It also
  strips `<base>` and refresh tags from a message's HTML view. The stack's
  exposure to the loop was small: SMTP is reachable only from the stack's
  own services, and the web page and its API only on the address
  `MAILPIT_BIND` names, loopback by default. Its release check is still
  off, read again at v1.32.0. The first start rebuilds one index in the kept
  `mailpit.db`; v1.31.6 still opens that file. Live runs no catcher.
- **The Stalwart the tests and the demo start is v0.16.27** (workplan 0146
  T11 (b), ADR-0022, #1698): the integration tests, the self-hosted
  end-to-end run and the OTA demo run it, live never does. v0.16.10's image
  carried 3 critical and 114 high findings, v0.16.27's carries no critical
  and 47 high, none with a fix. On x86_64 its image needs a CPU with
  x86-64-v2, so a virtual machine with a generic CPU model refuses to start
  it. Its WebUI now comes from release v1.0.11, in recovery mode too, and a
  new database fetches its ASN lists from GitHub instead of jsDelivr. A data
  volume v0.16.10 made works under v0.16.27 and back again. The pin moves
  only on the owner's decision, recorded in ADR-0022, every copy together.
- **Nothing execs a shell or `printenv` into the managed api container any
  more** (workplan 0146 T13a, #1710): the smoke, the managed gate, `deploy-live.sh`,
  `stand-up-live.sh` and the docs read its variables with `docker container
  inspect`, and the smoke runs Node there by its path and stops when that
  Node is not the version the managed tasks get. It works on the Node image
  and on the distroless one this release moves the API to (T13, #1709, the
  owner's decision of 2026-10-26), so every deploy started from this release
  on runs a `deploy-live.sh` that reads it this way; the deploy to this
  release from an older one runs twice (above). Nothing a stack sets changes.
- **Trigger.dev's object store runs Chainguard's MinIO build of 2026-10-25**
  (workplan 0146 T7, #1726): `latest` by the digest it had that day, taken once
  three days old. Its server is the fork's RELEASE.2026-10-23T20-06-51Z, which moves
  nine Go modules, golang.org/x/net, x/crypto and klauspost/compress among
  them, and changes no MinIO code; Trivy reads no finding in it, as in the
  build before. Nothing a stack sets changes; the next bring-up pulls it.
- **Trigger.dev is v4.8.1** (workplan 0119, issue #1668, #1697): the webapp
  and the supervisor run on Node 24.22.1, October's security release, where
  they ran 24.18.0, and the supervisor now distrusts the roots behind the
  compromised eMudhra intermediates and the Sectigo AAA cross-sign, as the
  webapp has since v4.7.6. It carries no database or ClickHouse migration,
  but a stack whose `.env` sets `TRIGGER_IMAGE_TAG` sets `v4.8.1` there
  first, with no run executing and after the backup, or its bring-up stops
  at the `trigger` phase. The tasks build on the API image's own base (T14,
  #1716, in this release too), so the first task deploy after this one is
  the slow one. ClickHouse stays on 26.2,
  which Trigger.dev still pins.
- **The demo, development and integration-test Nextcloud move to 35.0.2**
  (workplan 0119 T5, #1720), by digest, from 34.0.5; the second-major leg moves to
  34.0.5 in their place. Every suite that talks to Nextcloud had passed
  against 35 first. On the OTA stack the move is one way: the first `up`
  upgrades the demo's volume and its database in the stack's Postgres
  (`occ upgrade`), and 34 refuses them afterwards. `docs/managed-bring-up.md`,
  *A Nextcloud major on the OTA stack*, gives the order and the way back, and
  the bring-up stops when the demo Nextcloud answers its healthcheck but is in
  maintenance mode or still owes an upgrade, which the healthcheck cannot
  tell. Live runs no Nextcloud. A developer's `dev.yml` Nextcloud upgrades its
  volume on the next `up`.
- **The outside probe knows a port the front answers by itself** (workplan
  0132 T3 (c), #1730; the owner, 2026-10-29). TCP 5432 answered on both of live's
  front addresses, and a capture on the machine during a probe run showed
  nothing arriving there. The optional repository variable
  `EXPOSURE_PROBE_FRONT_PORTS` lists such ports: on a production name's
  address a listed port answering is a note, once PostgreSQL's SSLRequest
  sent to it gets no PostgreSQL answer; an `S` or `N` back, or a tripwire that
  cannot ask, fails. The machine's own address, and an address only the OTA
  names resolve to, fail on every answer as before; a listed port is tried
  everywhere, and one that stops answering is said, so the list can shrink.
- **The grant mail's link opens registration with the address filled in**
  (workplan 0095 T6; the owner, 2026-10-29). The link ends in `#register=` and
  the address the mail was sent to. Opened from it, the sign-in page offers
  *Create your account* / *Maak uw account aan*, which asks the sign-in
  service for registration (`prompt=create`) with that address (`login_hint`)
  in the page's language (`ui_locales`), and *Sign in* as the second choice.
  The address travels after `#`, which no request carries: it leaves the
  browser only when the button is pressed, to the sign-in service, which logs
  an address that matches no account yet at info (accepted; the comment beside
  privacy §4.5). That service still verifies it with a code before it binds
  anybody. Live's sign-in service fills the field in; where Google is
  offered too (OTA, E2E), it first asks how to register, and the field stays
  empty. Invitations are unchanged. `smoke-managed.sh` reads the registration
  page the link leads to.
- **The status page's Gatus is v5.38.0** (workplan 0119): built with Go 1.27.3
  and gRPC 1.84.0, which clears 7 of the 12 highs the image scan of 2026-10-29
  found in v5.37.0; the other five wait on a Gatus release. The configuration,
  the page and its stored history are unchanged, and the comments that read
  Gatus's source now name the version they were checked at.

### Added

- **Every page of the public site names its own address and its other
  language's in full, and `llms.txt` lists them** (workplan 0152 T5 (c);
  ADR-0029): each page's `<head>` carries a canonical link to its address on
  `https://www.ownpace.eu`, and its hreflang links (English, Dutch and
  `x-default`, the English page the root serves) are absolute where they were
  relative. The 404 page, served at whatever address was wrong, names none.
  The build writes `llms.txt` at the site's root: one line per page per
  language, by the page's own title and description, under *English* and
  *Nederlands*, for every page a visitor reaches from the home page. The
  Alpha's conditions and its guide, which the nav leaves out for the people
  taking part, are left out of it too, and keep their canonical and hreflang
  links. It lists the site's pages only: the links to the maintained
  documentation that ADR-0029 also asks of `llms.txt` are still owed. nginx
  serves the site's text as UTF-8 (`charset utf-8` in `www-nginx.conf`), so
  `llms.txt`, its first file with text outside ASCII, says so in its
  `Content-Type`. The address comes from `PUBLIC_SITE_URL`, the one place the
  site writes it, and the build follows it there. A test build names the same
  addresses and keeps its `noindex`; they take effect where `--public` makes
  the site indexable, which live's deploy does with `WWW_LIVE=true`. No visible
  sentence changes. `site/a-page-that-names-its-address-in-full.unit.test.ts`
  holds it, and `site/calculator.unit.test.ts` the charset.
- **The suites that talk to Nextcloud also run against the major the demo
  does not run** (workplan 0119): `.github/workflows/nextcloud-second-major.yml`
  runs the WebDAV, CalDAV, CardDAV, chunked-upload and share suites against
  `nextcloud:34.0.5-apache`, pinned by digest (against `35.0.2-apache` until
  the demo moved to 35, above), on a push to `main` that touches their code,
  weekly, and on a pull request that changes the leg itself; not on every pull
  request. A customer's own Nextcloud may run either major. The run fails when
  Nextcloud does not start, when the server that answered is not the version
  the tag names, and when any test skipped. The integration tier also gained
  its first suite for the share verb against a real server: a user share, the
  listing that reads it back, and a grantee the server does not know.
- **Live proves an update by itself, and its owner can start one pass to see
  it** (workplan 0132 T9, #1724): every ten minutes live's box checks run
  `copy-before-update.sh delete-if-proven`. It deletes the copy before an
  update by `delete`'s own rule and, stricter, only with no hold on, the
  checkout at the commit that took, a data type of the proving pass's
  migration completed, nothing in the copy's directory that its note does not
  name, and an hour after the hold was last lifted. The box checks then mail
  *Update proven* once (`COPY_DELETE_WHEN_PROVEN=false` in live's `.env`
  leaves the delete to the owner). `deploy/compose/live-pass-check.sh` starts
  one pass on the migration `LIVE_PASS_CHECK_MIGRATION` names, through *Sync
  now*'s own gates, refuses while the hold is on or the passes in flight are
  at the tick's caps, and says within 15 minutes how it ended.

### Fixed

- **qs 6.16.1 closes another denial of service in `qs.stringify`**
  (GHSA-6pq8-jhm2-2vcw, moderate, #1723): with `arrayFormat: 'comma'`, an array
  element carrying a non-callable own `toString` threw an uncaught TypeError.
  The override's floor moves from 6.16.0 to 6.16.1 (published 2026-10-14, past
  the three-day cooldown), which express and the tests' superagent now take.
  The API only parses query strings through express, so it could not be
  reached there.
- **The weekly image scan reads the tasks' image as a task deploy builds it**
  (workplan 0146 T10, #1700): it read only the base image Trigger.dev's CLI
  names, while every deploy copied the API image's Node over that base and
  upgraded its Debian packages, so the alerts for what the upgrade fixes could
  never close. The scan now builds that stage itself, from the deploy config,
  and reports it under the same code-scanning category and alert location, so
  the first scan on `main` after this closes them, and the alerts it still has
  keep their numbers.
- **A share press stops at the new system's limit on new shares, and says
  when to apply again** (workplan 0104 T5, #1704): Nextcloud 31 to 35 let one
  account create 20 shares in 10 minutes and answer the next one 429, and a
  press asks twice for each person without an account there, so a one-go
  press over more than about ten of them reported every row after the limit
  as refused, under the generic sentence. A 429 now has its own sentence, in
  English and Dutch, on both editions, with what `Retry-After` asked, up to a
  day, or Nextcloud's ten minutes. `apply-all` and `apply-folder` stop at the
  first one and list that row and the rows after it as `waitingForLimit`,
  open and untried, apart from `refused`, with the sentence as `limit`; the
  Sharing page says them under the folder as waiting, with the time to apply
  again on the reader's clock. A refused row stays open and is asked for
  again first, at the same cost, so a press that met the limit after
  refusals says to settle those rows first, and to check the password first
  when the sign-in was refused. A grantee that looks like an e-mail address
  still gets the user share first: a Nextcloud login may be an address.
- **The API image carries production dependencies only, so the dev tools'
  Go binaries leave it** (workplan 0146 T9, #1687): it copied an install that
  held every devDependency, the root's included, and the Go builds of
  esbuild 0.25.12 and TypeScript 7's native compiler in it were 2 critical
  and 65 high of the `edge` image's 3 and 125 findings, though nothing in the
  container runs them. The install now takes `--prod`, and the API and
  `packages/orchestration` declare the drizzle-orm and pg they load, which
  they used to find among the root's devDependencies. Nothing a stack sets
  changes.
- **A deploy no longer waits without end on a compose step** (live's deploy of
  alpha.2, 2026-10-28, #1725): the bring-up asked compose to pull the identity
  provider's image before reading its user, even when the machine had it, and
  on live that pull printed "Pulled" and never returned, so the deploy waited
  sixteen minutes, until the pull was killed, and then did not take. Compose
  v5.0.x's progress, drawn in a terminal, can deadlock at the end of a command
  (docker/compose#13639); the nights run without a terminal and never met it.
  `bootstrap-managed.sh` and `deploy-live.sh` now ask compose for plain
  progress (`COMPOSE_PROGRESS=plain`), the bring-up pulls that image only when
  the machine lacks it, and a pull that does not end is stopped after
  `ZITADEL_PULL_TIMEOUT` (600 seconds) with a sentence saying what to do. The
  operator runbook says how to end such a step and go on.
- **systeminformation 5.33.16 closes two advisories in `networkStats()`**
  (GHSA-4vjg-vx72-qq4g, low, and GHSA-7648-jmwf-vw7j, moderate), which
  Trigger.dev's SDK carries through `@opentelemetry/host-metrics`. On Linux an
  interface name could reach a file outside `/sys/class/net` through a symlink,
  which needs a local user and a caller that passes it untrusted input; the
  prototype pollution affects the BSDs only. A floor at 5.33.14, the Linux fix
  (published 2026-09-28, past the three-day cooldown), takes the tree from
  5.33.1 to 5.33.16.

## [0.2.0-alpha.2] - 2026-10-25

The Alpha's texts are final at version 1.0, and testers are asked to accept
them once, at their first sign-in on this release. Every screen a tester meets
in the app and on the site was swept: plainer words in English and Dutch, and
the queues, Verify, Confirmed, Team, Billing and the site's legal pages now
read on a phone. For whoever runs it, the identity provider moves to Zitadel
v4.20.0 and the task runner to Trigger.dev v4.7.6, with its tasks on the API
image's Node and its object store on Chainguard's maintained MinIO, and the
security fixes since `v0.2.0-alpha.1` reach PgBouncer, Node and the
dependencies of the API and the web app. A release is now cut by the Release
workflow, which tags a commit only with the owner's approval and once its
checks, its nights and a scan of that exact commit are green.

### Changed

- **Trigger.dev's object store runs Chainguard's maintained MinIO, and starts
  empty** (workplan 0146 T7, the owner's answer of 2026-10-23, #1692): the
  frozen `bitnamilegacy/minio` image, in which the scan read 26 critical and
  259 high findings, 206 of them fixed in packages it would never get, is
  replaced by `chainguard/minio`, the same server built from a maintained
  fork, pinned by digest. It keeps its data on a new volume, `minio_data_v2`,
  which starts empty, and a one-shot, `minio-init`, makes the `packets`
  bucket before Trigger.dev starts. A stack takes it at its next bring-up
  after the drain a Trigger.dev upgrade needs: nothing running or waiting
  that owns a stored payload, because old runs' large payloads and outputs
  are not carried over. The Bitnami-era volume stays on disk until it is
  removed by hand, once the stack runs the change from `main` or a release
  tag and a nightly or a deploy after it was green. The weekly pin watch says
  when Chainguard has rebuilt the image.
- **Trigger.dev is v4.7.6, its tasks run the API image's Node, and ClickHouse
  26.2 is accepted for the Alpha** (workplan 0119, issues #1668 and #1669,
  #1689): since v4.7.4, a magic link signs in only the browser that asked
  for it and always points at `TRIGGER_LOGIN_ORIGIN`, so ask for it there;
  the webapp and the task images distrust the roots behind the compromised
  eMudhra intermediates and the Sectigo AAA cross-sign, and the tasks verify
  TLS against Debian's certificate store instead of Node's own list. Each
  task deploy now copies Node out of the image `apps/api/Dockerfile` builds
  from (24.22.1), where the tasks ran Trigger.dev's Node 24.18.0, and
  upgrades the base image's packages, so the tasks move with the API; the
  first deploy after that image moves is the slow one and needs the Debian
  archive. The move is one way (twelve database and six ClickHouse
  migrations): a stack whose `.env` sets `TRIGGER_IMAGE_TAG` sets `v4.7.6`
  there first, with no run executing and after the backup, or its bring-up
  stops at the `trigger` phase, and a rollback sets it back first. v4.7.7, a
  security release of 2026-10-22, waits until after the launch: its task
  half is what the Node layer gives, and its supervisor makes no TLS
  connection here. ClickHouse stays on 26.2, which ClickHouse no longer
  supports, as Trigger.dev's own compose pins it: reachable on the compose
  network only, and revisited when Trigger.dev moves off it, when an
  advisory reaches it, or in 2027-03. `docs/ending-the-alpha.md`'s list of
  the stores the task runner writes was read at v4.7.2 and says so.
- **The release preflight lists the open critical and high code-scanning
  alerts by tool and category** (workplan 0146, #1683): every page of them,
  the repository's filesystem scan and each scanned image apart, with their
  counts and their most alerted CVEs, where it printed one count of the first
  page. Still reported, never refused: the pull request's Trivy check blocks
  new findings, and the advisory gate refuses a tag. The triage of 2026-10-23
  is in 0146's Status.
- **The identity provider is Zitadel v4.20.0, which carries v4.19.5's three
  security fixes and is built with a Go that is still fixed** (workplan 0135
  T7, #1651, #1680): v4.19.5 makes device authorizations need the user's
  consent, has login v2 sign its proofs with a server secret, and refuses an
  invalid public host header instead of ignoring it; none of them reaches a
  flow this stack uses. v4.20.0 is built with Go 1.26.10, where v4.19.5 was
  built with Go 1.25, a line Go no longer fixes: it closes a CPU hole in the
  file server that serves the console and the sign-in page's files to anyone,
  signed in or not (CVE-2026-78667), and one in the HTTP/2 server behind the
  provider's port (CVE-2026-78669). The console now takes its API address
  from the issuer's origin, so the mixed-content mismatch
  `bootstrap-managed.sh` checks for cannot arise on it. Neither move runs a
  setup step. Outbound TLS now refuses chains through the compromised eMudhra
  intermediates, which on live reaches the mail relay alone: live takes it
  from a release tag, after a dump of its `zitadel` database, and then sends
  one mail through its relay and signs in once, because no gate run proves
  that path.
- **PgBouncer 1.26.1 closes three holes this stack's settings left open, and
  Trigger.dev's Redis leaves Alpine 3.21** (workplan 0119, #1657): each hole
  was open to a client that had not logged in (CVE-2026-19888, CVE-2026-6668
  and CVE-2026-107349), and a fourth, CVE-2026-107350, was probably closed by
  the settings already. 1.26.0 is skipped, because it ignored this stack's
  `ignore_startup_parameters = search_path`. Redis stays on 7.4 and runs on
  Debian 12, since Alpine 3.21's security support ends on 2026-11-01. Mailpit
  v1.31.6, Gatus v5.37.0 and registry 3.1.2 are current.
- **The API, web and appliance images build on Node 24.22.1, the October
  security release, and the Windows appliance ships the same Node** (workplan
  0119, #1658): the packager reads the version from the appliance image's
  `FROM` line, so each bump of that image moves the zip's Node too. pnpm is
  11.28.6.
- **The managed stacks' container output is capped by size** (workplan 0129,
  #1661): every service in `managed.yml` keeps five files of 20 MB, about
  100 MB at most, where Docker's default kept all of it until the container
  was removed. The website's container stays uncapped, because the visit
  count reads its whole log.
- **imapflow 2.5.6 and nodemailer 10.1.7** (from 2.2.1 and 10.0.13), with
  express 5.3.0, @azure/msal-node 7.1.0, @electric-sql/pglite 0.5.10, undici
  8.12.2, drizzle-orm 0.45.4, zod 4.6.7, React 19.3.1, @tanstack/react-query
  and its devtools 5.104.4 and lucide-react 1.59.0, and the development tools
  with them (Dependabot, #1587, #1642, #1673).
- **CI on the machine takes the newest Node 24, and the security scan names its
  Trivy** (#1659): every setup-node step asks for the newest 24.x, where the
  machine's jobs had kept 24.18.0; Security Scan sets up pnpm and Node as every
  other job does and installs from the lockfile; Trivy is held at v0.76.0,
  and at v0.76.1 in both scan steps since the pin watch named it behind
  (#1671, #1685).
- **Live refuses a sign-in provider's key, so its sign-in page stays email and
  password only** (workplan 0140 T10, #1644): the stand-up and the deploy
  refuse live's settings while a Google, Microsoft, GitHub or Apple sign-in key
  holds a value, as privacy §4.4, §7 and §8 say.
- **Deletions and Moves say what was decided on each row under *Already
  decided*** (workplan 0159 follow-up 6, #1652): kept, deleted on the new
  system too, or, for a moved item, its old copy removed.
- **The Alpha conditions, the terms and the privacy statement, reworded and
  still version 1.0** (workplan 0159 row 24, the owner's approval of
  2026-10-19, #1639): the two deletion switches carry the app's names; the
  Dutch texts say *aanmelden* and *afmelden*; the count before a migration is
  *the count when you review your migration*, no longer a *preflight*; and the
  privacy statement says what two-factor sign-in, passkeys and the lock after
  ten wrong passwords keep, on which basis, for how long, and that you can
  object. #1639 numbered the words 1.1; on 2026-10-21 the owner kept them on
  1.0, edited in place, because no tester had accepted any version yet
  (#1655). They apply from publication.
- **On a phone, a migration draws its two tiles once, under its name** (workplan
  0159 row 19, #1638); each data type keeps its icon, name, state and sentence,
  and a computer shows the page as before.
- **The permission report comes in the reader's language** (workplan 0144,
  #1609): the Finish page asks for it in the screen's language (`lang=nl` or
  `lang=en` on `GET /api/permissions/report` and the appliance's
  `/permissions/report`), and its headings, table headers and fixed sentences
  follow, and each blind spot is said in Dutch where its sentence has Dutch.
  Addresses, folder names and rights such as FullAccess and SendAs stay as
  they were found; where a reason or a measurement is still English, the
  Dutch report says so. Without `lang`, or with any other value, it is
  English.
- **The identity provider's mails, in Ownpace's words, in Dutch and English**
  (workplan 0135 T6): the sign-up, address-change and password-reset mails
  (#1604), and the notice that a password was changed and the link to add a
  passkey (#1611). Each names Ownpace and the address to write to.
- **The sign-in page locks an account after ten wrong passwords, offers a
  second factor, and live's organisation is called Ownpace** (workplan 0135
  T4 and open questions 2, 3 and 8, the owner's answers of 2026-10-17,
  #1612): ten wrong passwords in a row lock the account until an operator
  unlocks it; an authenticator app or a security key may be added and is
  never required; and the organisation on live's sign-in page is named
  Ownpace.
- **Every screen of the app and the site, swept for a tester** (workplan 0159,
  #1613 to #1628):
  - each screen names itself once, in the top bar and the browser tab, and a
    migration is called by its name, never its id;
  - the pages before sign-in have an English/Dutch switch, and *Not now* on an
    invitation no longer loops back to sign-in;
  - *Start a migration* says what each step does, step 5's button is *Set up* /
    *Klaarzetten*, and step 6 lists only the data types chosen;
  - the queues, Verify, Confirmed, Team and Billing read on a phone, and links
    inside sentences are underlined;
  - Dutch screens give answers, refusals and numbers in Dutch (18.734, 3,4 GB);
  - the site writes Dutch prices the Dutch way (€2,50), and its legal pages
    stack their tables on a phone.
- **The owner's word choices from the sweep** (workplan 0159 §5, the owner's
  answers of 2026-10-18, #1630 to #1636): Dutch signs in and out with
  *Aanmelden* / *Afmelden*, and says *aanbieder*, never *provider*; the
  check's verdicts and Deletions' chips are words, with the server's token in
  the title; Verify explains its four common findings and keeps the server's
  text in a closed *Technical details*; the queues' *What this means and what
  you can do* is written for the reader, in their language; a new mailbox's
  and a shared address's decision ask in the reader's language, and the new
  mailbox's button says what it does; a share has one name on the sharing
  checklist, the report and Finish; and the site's estimate, pricing and
  archive guide no longer promise a *free preflight* (the privacy statement
  kept the word until #1639). Two items, the tiles on a phone and
  the legal texts' wording, were asked again.
- **The sentences a tester meets, in a tester's words rather than a
  developer's, in English and Dutch** (workplans 0144, 0148 and 0143, the
  owner's scan of 2026-10-14, #1591, #1592, #1595, #1598, #1605), with any
  technical detail in a closed *Technical details* or a log:
  - the hint beside each Connect button says *sign-in page* and *give Ownpace
    access*, not *consent screen* or *refresh token*, and the grant page says
    each Google permission in words, with the exact scope in a closed
    *Technical details*;
  - a service that cannot be reached is said in the reader's language, never
    as *Network Error*;
  - a missing credential for Box, Dropbox, Google or Gmail names the field as
    the Accounts form does, and says to fix it there;
  - a Connect with Google, Dropbox or Microsoft that fails at the end, and a
    sign-in nobody is waiting for, each get a plain sentence;
  - the permission report and the Sharing checklist say what was not read in
    words that fit the source, naming Exchange PowerShell only for an
    organisation's own Microsoft 365, and the checklist has its Dutch; on
    managed, the OneDrive and SharePoint line no longer points to a setting
    or a document a tester cannot reach.
- **The *What migrates, and what does not* panel is in plain words, in Dutch
  too** (workplan 0013, #1596): no architecture words on *Start a migration*
  and *Review and start*, and Google Photos, mail with no Message-ID and
  Microsoft's permissions promise only what the code does.
- **A share the new system refused is said in Ownpace's words, in English and
  Dutch** (workplan 0136 T3, #1606): on one decision or a folder press, a
  managed tester reads which case it was (the sign-in refused, no such person
  or item, a 403, nothing answered, a certificate, and more) with a
  reference, and the target's own reply goes only to the server log under
  that reference; the API's apply-all answers the same. The appliance still
  shows the target's words.
- **An organisation may run six migrations at once by default, as the terms
  and the site's prices say** (workplan 0143, #1598), where it was five; the
  refusal past six is in the reader's language and says to contact us for
  more.
- **The operator's screens and mail are in English only** (ADR-0013, #1573):
  the support screens, the access queue and the redirect URIs, whatever
  language the app is shown in, and the *Somebody asked for access* mail,
  whatever `NOTIFY_LOCALE` says. Everything a customer reads stays in Dutch
  and English.
- **The texts testers accept are final** (workplan 0139): the privacy policy
  **1.0** and the terms of service **1.0**, beside the Alpha conditions 1.0, no
  longer marked draft (numbered 1.0 on the owner's decision of 2026-10-14,
  #1597: no tester had accepted the drafts' numbers, so the first version
  testers accept is 1.0), so the app asks every member to accept them before the
  first connection (#1532, #1556, #1557, #1559, #1580, and 0111's slices that
  changed §7 and §8 of the terms and §4.4 of the privacy policy). Closing an account is said as the code does it; the Dutch
  page's note keeps the exception for mandatory consumer law.
- **The owner's own review of the app's words, in Dutch and English** (#1556):
  plainer sentences throughout, the glossary's new Dutch terms (*gemigreerd*,
  *Overgestapt*, *Frequentie om naar wijzigingen te kijken*, *Controleer en
  start*), and the help pages and the tester guide quoting the new labels.
- **Visits to www.ownpace.eu are counted from its own server log, as totals**
  (privacy §4.5): GoAccess, run by the box duties, with no script, cookie or
  banner on the pages, no address handed to it and no database kept.

### Added

- **A release is cut by the Release workflow, and published in an order that
  holds** (`.github/workflows/release.yml`, `docs/release.md`, workplan 0146,
  #1682): dispatched from `main`, it reads the record (the changelog folded, CI
  and the scan green on the commit, two scheduled nights green on it as
  workplan 0141 T14 defines them, both migration chains' upgrade tests from the
  release before, the managed chain's new in #1681), waits for the owner's
  approval, scans the exact commit, cuts the annotated tag itself, and only
  then publishes: Security Scan on the tag first, the images and the Windows
  zip after it, then checks what was published. A hand-pushed tag still
  works, as the break-glass path. It exists because `v0.2.0-alpha.1` shipped
  on a red scan: see that release's section.
- **A weekly scan of every image the stacks run** (workplan 0146 T8, #1674):
  Trivy, report only. Findings go to code scanning, and an image whose
  operating system is past its end of life gets an issue of its own. The first
  run found one, the GoAccess image on Alpine 3.20 (#1675).
- **The end of the Alpha empties the task runner's history** (workplan 0139,
  #1667): `docs/ending-the-alpha.md` now has the step privacy §9 promises, on
  live and under the hold: Trigger.dev's database reset, the volumes of its
  ClickHouse, Redis and MinIO removed, and a check before the hold lifts.
- **A daily watch on the dates nothing else warned about** (#1666): the
  production certificates, and, once their repository variables are set, the
  website's `security.txt` and the Entra client secret. One issue stays open
  while any of them is inside its window.
- **Live's daily duties and its disk tell the owner by mail** (workplan 0142
  T3, #1664), once the owner has installed the units on live: a failed run of
  the duties, no pass for 26 hours, free space below its floor, and a summary
  once a day.
- **A weekly watch on every pin Dependabot cannot see** (workplan 0146 T8,
  #1663): Dependabot had read none of the files in `deploy/compose`, so every
  pin it cannot see (the images in `deploy/compose`, the tasks' Node and pnpm)
  is compared every Monday with what it should follow, and an issue stays open
  while one is behind.
- **The operator's log says who deleted a migration or a connection, replaced
  an account's sign-in or prepared a cutover** (workplan 0137 T4, #1648). No
  address, user name or password goes in the record.
- **The grant and progress link pages are opened in a real browser on every
  pull request** (workplan 0141 T12 (b), #1646), in English and in Dutch, and on
  a phone, where neither may scroll sideways.
- **The operator's guides say more before it is needed** (#1572, #1601,
  #1603): the managed bring-up gives the books and payments a step of their
  own (8i) and says, before you start, the memory and CPU a stack needs, as
  the plan's estimates until they are measured (workplan 0143 T1); the
  operator runbook says how to hand a customer their migration records on
  request, by hand, until a command does it (workplan 0155 T0).
- **A tester of the hosted Alpha who opens an issue on GitHub is sent to a
  person first** (workplan 0144 T6 (c), #1600): the issue chooser's first
  link leads to the tester guide's help, and says to use *Report a problem*
  in the app and never to post mailbox contents, addresses or screenshots of
  their data.
- **Every page of the site names the company that runs Ownpace** (workplan
  0152 T8 (c), #1599): its footer carries privacy §1's own sentence, with the
  Chamber of Commerce and VAT numbers, read from the privacy text in the
  page's language.
- **A refusal links the guide that explains it** (workplan 0148 T6 (b) and
  T7, #1584, #1585): a refused start or account test, and the *What
  migrates* panel, show *Guide: …* / *Handleiding: …*, which opens the guide
  at its section, where a refusal used to name a `docs/` file a tester cannot
  open. The guide page can now draw tables, which scroll inside their own box
  on a phone, quotes and the lines and lists inside a list item, which no
  guide uses yet; the CalDAV, CardDAV and WebDAV guide's italics no longer
  show their asterisks.
- **Money owed back reaches the operator** (workplan 0111, managed migration
  0055, #1576): a credit note paid other than through Mollie, a refund Mollie
  ended failed or canceled, or one still going after a week sends one mail to
  `NOTIFY_TO` and is listed on the support screen *Money to give back*, where
  the operator marks what was paid back by transfer, once, in their own name.
- **An erasure deletes the organisation's invoice copies and keeps their
  numbers** (workplan 0111 T10, ADR-0044, managed migration 0054, #1571): the
  books keep each issued invoice, so the purge deletes Ownpace's copies and
  its drafts and keeps their Moneybird numbers on the erasure record, which
  the operator's *Invoices kept after an erasure* lists. An issued invoice
  the books do not hold is kept, as the only record of itself.
- **Invoices through Moneybird** (workplan 0111, slices 5a–6): each month's
  draft numbered by Moneybird, the Billing page naming an invoice by that
  number and offering *Pay* and Moneybird's own PDF only on an issued one, an
  invoice address on *Invoice details*, and the books proved by hand and every
  night (`operator.sh moneybird proof`).
- **Payments, credit notes and the withdrawal function** (workplan 0111,
  slices 5f–7e): a payment through Mollie booked on its invoice, paid and late
  read back from the books every hour, a credit note as Moneybird's own credit
  invoice, money back refunded through Mollie and followed until it ends, the
  withdrawal function on the Billing page (*Withdraw from contract here*), and
  the order button that asks to begin within the 14 days without a tick box.
- **A year paid ahead** (workplan 0111 T11): ordered on the Billing page, its
  credit drawn month by month, and one email a month before it runs out.

Billing stays off during the Alpha (`OWNPACE_STAGE=alpha`, an empty
`OWNPACE_BILLING_FROM`): nothing is charged. What must happen before it is
switched on is in `docs/ending-the-alpha.md`.

### Fixed

- **The managed smoke gate settles the share rows it made, so one run's
  leftovers no longer spend the next run's shares** (workplan 0104, #1696):
  Nextcloud lets an account create 20 shares in 10 minutes, and every press
  retried the rows earlier presses had refused, so E2E (managed) #277's second
  attempt came back 429, as the demo Nextcloud's access log shows.
  `smoke-managed.sh` now skips every still-open share row a run of the gate
  seeded, through the product's own decision route, and prints each refused
  row whole, with the target's status.
- **body-parser 2.4.0 closes a denial of service through compressed request
  bodies** (GHSA-27r3-jxmh-p828, CVE-2026-111181, high, #1691): trailing
  bytes after a compressed body could tie up the API, which inflates JSON
  bodies by default, before anyone signs in. The API takes 2.4.0 through
  express. It was published on 2026-10-22, inside the three-day cooldown, so
  the lockfile's policy names it as the deliberate exception that list is
  for.
- **The visit count gives GoAccess nginx's own time, never a visitor's text**
  (workplan 0152, #1676): the time is read only from the end of a log line's
  first piece, in nginx's own shape, and the user field is never handed on,
  so a user name sent in a Basic Authorization header can no longer reach
  GoAccess or backdate a visit.
- **The identity provider's provisioning token gets its first date before the
  provider first starts** (#1660): a new stack, a new runner or live's
  recovery no longer takes compose's fixed 2026-12-31, which from 2027-01-01
  would have kept the provider restarting. A date still ahead is kept.
- **The managed smoke gate's reads of the identity provider ride out a 502
  from the front** (#1672): `smoke-managed.sh` asks a read again on no answer
  or a 502, 503 or 504, on the same `IDP_READ_ATTEMPTS` budget, and still sends
  each write once, the one-time token request included.
- **The managed bring-up's reads of the identity provider ride out a 502 from
  the front** (#1662): `setup-zitadel.sh` asks a read again on a 502, 503 or
  504, as it already did on a dropped connection, and still sends each write
  once. A read asked again no longer puts the retry line in front of its
  answer.
- **Dependency overrides get upper bounds** (#1656): express is back on
  cookie 0.7.2, where the 2.0.1 it had been given has no `serialize` and
  `res.cookie()` would have thrown, and the override no longer lets
  @opentelemetry/core reach 3.0.0, which would have broken the task image. The
  web app drops recharts, croner, autoprefixer and postcss, which it never
  imported.
- **follow-redirects 1.16.1 closes two high advisories** (#1647): credential
  headers could survive a redirect to another host (GHSA-8r9p-f939-6h3c,
  GHSA-q3jh-wrc6-jgq8). Its one copy sits under the web app's axios; the
  advisory gate had refused every pull request on it.
- **An IMAP account is shown what an IMAP server holds** (workplan 0013,
  #1610): a migration from the IMAP card is told about its mail, and no
  longer about calendars, contacts, files or tasks. An Apple account keeps
  every row it had.
- **The *What migrates* panel tells each source only what it carries**
  (workplan 0013, #1602): a Dropbox, Box or Takeout export is no longer told
  its mail moves; Microsoft To Do is listed under *Migrates* and Apple's task
  lists under *Partial*.
- **The warning before deletions are switched on says what each data type's
  check does** (workplan 0144 T4 and 0149 T6, #1607), where it promised that
  every removal spared a copy someone had since edited: a file, calendar
  entry or contact someone changed in the new system since Ownpace wrote it
  is not removed, nor when that cannot be checked; mail is not checked for
  changes. The guidance the API and the appliance return with a deletion
  says the same.
- **Sharing says which shares a folder press could not make, and why**
  (workplan 0136 T3, #1645), in Dutch where the server gave Dutch and in
  English otherwise, under the folder and in each row's card.
- **The line under an answered or set-aside decision is in Dutch on a Dutch
  screen** (workplan 0159 follow-up 12, #1649).
- **An invitation reaches the person whatever capitals or spaces their address
  was typed with** (workplan 0156 T3, managed migration 0059, #1650), and so
  does the organisation a granted access request makes.
- **The managed nightly's sandbox invoice asks Moneybird once more when it says
  try later** (workplan 0111 slice 5d, #1653): it waits out a 429's Retry-After
  of up to two minutes rather than asking early, and never posts a payment
  twice.
- **The advisories `v0.2.0-alpha.1`'s tag scan failed on are closed**
  (#1545): proxy-addr 2.0.8, which the API takes through express
  (GHSA-jqcg-44mw-7w3h, critical: an address spoofed through an IPv4-mapped
  IPv6 address in a trusted subnet); seroval 1.6.3 or later, under the web
  app's query devtools (GHSA-p6vx-979v-rg4c, critical, and
  GHSA-jp82-f5mq-hwhp, high); and source-map-js 1.2.2, a development tool's
  (GHSA-68fv-2mgg-jv7q, high).
- **After cutover the new system is left alone** (the owner's decisions of
  2026-10-05, #1566): nothing there is removed or overwritten because of what
  happens at the old system any more. A manual *Apply* of a deletion or a
  move is refused, the button is gone for those data types (a rollback
  brings it back), relocations are no longer auto-applied, a pass running
  across the cutover concludes nothing about deletions, and changes at the
  old system no longer overwrite the copies; new items still arrive.
- `ci-complete` fails when a gate that should have run never did, whatever
  GitHub calls it (#1536).
- The exposure check tells the development stack's compose project from the
  owner's other services by its files (#1538).
- A first bring-up with no Zitadel role yet is said as such, not as a refused
  password (#1545); the sender's display name reaches Zitadel split correctly
  (#1548).
- The report form is offered to a signed-in person, not only to a tenant
  (#1549).
- The managed smoke accepts the texts before it connects anything, and the
  control plane's leaked tokens are released (#1550).

## [0.2.0-alpha.1] - 2026-10-07

This section lists changes only up to mid-August 2026: apart from the pause
fix of 2026-09-29 (under *Fixed*), the newest date it names is 2026-08-11, and
what changed after that is not in it. What this release can migrate, source by
source and target by target, is in the [feature matrix](docs/feature-matrix.md).

Grouped by what an operator would notice, not by workplan; the workplan status
blocks in `docs/workplans/` remain the detailed record.

**Its release page has no generated body (the standard text was pasted by hand
on 2026-10-23) and no `bom.json`** (recorded 2026-10-23, workplan 0146). The
tag's Security Scan, run 37523297841 on 2026-10-06, failed at its advisory
gate, though the same commit's scan on `main` had been green about nineteen
hours before: seroval (critical, GHSA-p6vx-979v-rg4c; high,
GHSA-jp82-f5mq-hwhp), proxy-addr (critical, GHSA-jqcg-44mw-7w3h) and
source-map-js (high, development only, GHSA-68fv-2mgg-jv7q). The steps after
it, the SBOM, the release body and the SBOM's attachment, did not run. The
images had already been pushed and signed, and the Windows zip was attached to
a release `windows-payload.yml` created without a body. The standard release
text, without its sentence about an attached `bom.json`, and a note on this
failed scan, which says the `bom.json` is missing, were added to the release
page by hand on 2026-10-23. The `bom.json` stays missing: nothing regenerates
it, and a re-run of that scan would fail the same way on the tag's lockfile.
The Release workflow's `mode=verify` refuses the tag for it.

### Added

- **JMAP as a full target** (workplan 0031): contacts and files now migrate to
  a JMAP server alongside mail — contacts split per the fidelity spike's
  findings, files through JMAP's parent-chain model (no path, only a chain,
  and the blobId you read back is not the one you uploaded). A capability
  probe (`probeJmapCapabilities`) asks the server which domains it can carry
  and reports a rejected credential as a rejected credential. **Calendar over
  JMAP stays parked** by owner decision: Stalwart cannot yet store a
  recurrence rule; the spike script re-runs on each Stalwart bump.
- **The Windows appliance, end to end** (workplan 0015): the payload bundles
  its own checksum-verified Node runtime (nothing to install), registers via
  Task Scheduler with install/uninstall scripts and `.cmd` wrappers, keeps
  secrets out of Program Files (ACLed `secrets.cmd`, granted by SID because
  account names are localised), collects diagnosis-grade evidence, and prints
  which build is running as its first line. Proven on real Windows 11:
  510 messages, 0 failed, survived two force-kills and a reboot. Built on CI
  (`windows-payload` workflow) — and now attached to release tags (unsigned;
  SmartScreen will prompt until the code-signing decision is taken).
- **The managed wizard reaches the finish line** (workplan 0037): completable
  end to end, a confirm/green-light screen with a real URL that survives
  refresh, incoherent target/domain combinations and garbage cron refused at
  create with the same words the wizard shows, oauth2/graph sources collect
  the customer's own Entra app registration (tenant ID, client ID, client
  secret — the ADR-0006 per-customer model) instead of pretending to be IMAP.
- **The operating screens tell the truth as a set** (workplans 0033–0036,
  0038): real run history, LiveProgress on the mapping hub, one state
  vocabulary and StateChip, every number stamped as-of when, aftermath parity
  across the queues, a finish checklist that reads the real verify report and
  refuses to show a failed read as "clear", and full EN/NL coverage with a
  compile-time guard against hardcoded strings.
- **Billing truth pass** (workplan 0039): role guards on billing writes *and*
  reads (owner/admin), server-side money contract, duplicate invites refused,
  self-demotion armed like the destructive action it is.
- **`GET /version` on both editions** (and `/api/version` through the web
  proxy): version + commit, so "what are you running" has an answer. The
  container images stamp the commit at build; the Windows launcher's build
  stamp feeds the same endpoint.
- **A real browser now opens the managed UI on every PR** (`pnpm test:ui`).
  The 2026-08-11 session found three defects that had shipped and that 2202
  green unit tests could not see, because none of them had ever opened a page:
  a stylesheet that never compiled, a bundle calling an absolute origin
  instead of its own, and list rows with a hover state and no click handler.
  Eight tests against the production build, served by a fixture server that
  plays nginx's part — no API, no database, no Docker, ~20 seconds including
  the build. All three defects were reproduced and confirmed caught.
- **imapflow replaces imap-simple** (workplan 0032): both the source and the
  write path, behind a mutation-verified parity harness that caught a defect
  in the *proven* client before retiring it (RFC822.SIZE was never asked
  for). The old client and its advisories are gone from all four manifests.

### Fixed

- **A pause is heard inside a running pass** (workplan 0022 T2, 2026-09-29). On the managed
  service, pressing Pause, taking a grant back, closing the organisation or stopping one data
  type now reaches a pass that is already copying: within about fifteen seconds it stops
  starting new items, and it finishes the ones it has begun (a very large file can take
  longer). It used to wait for the pass's own deadline, up to fifty minutes. The appliance has
  no Pause button, grant withdrawal or organisation close; there the same holds for a Finish,
  a data type its owner stopped, and a status changed by hand, which used to wait for the end
  of the firing. Neither edition auto-applies a relocation after a pass that was told to stop,
  and both ask once more right before that apply.

- **IMAP certificate verification was hardcoded OFF for every connection** —
  on, with a named `tlsVerify` opt-out per mapping and the knob named in the
  refusal message. A dropped IMAP socket no longer kills the whole appliance.
- **The managed web container can reach the API**: the nginx stage now
  proxies `/api` to the api service (the SPA used to get `index.html` back as
  JSON on every API call in a compose deploy); the compose env's
  `VITE_API_URL` no longer points at the web port; the smoke script asserts
  the proxy path. The api/web Dockerfiles lose their DRAFT banners:
  digest-pinned bases, healthchecks on both.
- **Localhost fallbacks fail closed**: in production with billing live, a
  localhost/unset `API_URL` or `WEB_URL` refuses to boot naming the
  consequence (unreachable Mollie webhooks / stranded redirects); a localhost
  `CORS_ORIGIN` warns.
- A successful status pass no longer reports the last failure; verification
  reports the coverage that was measured, not requested; the confirm screen
  stops calling a running migration unstarted; wrong-edition routes land
  somewhere true; failed reads across Mappings/Dashboard/Billing say so
  instead of rendering as empty.
- **What the meter measured was the calendar, not the work** (workplan 0039
  T7): billable compute time was `completedAt - startedAt` from a
  `started_at` written once when the row was created and never again — the
  age of the row, growing on its own. A demo that had done seconds of work
  showed 24.3 billable hours. Alongside it, the managed sync's email path
  never wrote that status row at all, so the mapping list reported "last
  sync: 9 days ago" for a mapping syncing cleanly every 15 minutes. Both
  fixed together, because giving email the row is what starts metering it.
- **Prices are one number in one place, and a tenant keeps the one it
  agreed to.** The API invoiced from one constant while the worker metered
  against another, and a third VAT rate was the one stamped on invoice rows.
  Now a single source, configurable per deployment via `PRICING_*`
  (integer cents — a euros-shaped typo refuses to boot rather than billing
  a hundredth of the intended amount). Each tenant's prices are
  pinned when first billed and never follow the template again, so changing
  what new customers pay cannot re-price an existing one. Operator controls
  are `.env` plus a runbook section; there is no pricing screen to misclick.
- **A run log accounts for the domains that did not run**, naming an
  unselected domain as the owner's own scoping decision rather than leaving
  its absence to be read as an oversight — the same courtesy the §20 verify
  report already extended.
- **A manual "run now" obeys the mapping's domain selection**: the API's
  enqueue passes no domain list, and the job used to read that as "all
  four", attempting a calendar sync against an email-only mapping's IMAP
  credentials. `scope_selection` is the owner's call on every path now, not
  just the scheduled one.
- **The Migraties rows open the migration.** The list rendered rows that
  looked clickable but weren't; the only way in was a small edit icon.
- **Dutch that a Dutch speaker would use**: *post* is paper mail, so the
  digital kind is *mail*, and the MX/DNS step is *de e-mailbezorging
  omzetten* rather than language that reads like a house move. Recorded in
  the UI glossary, not just fixed in place.
- Ten test-gap commits from the fleet's sweep: gates that passed while
  proving nothing, credential-encryption suites that ran nowhere, the
  unrevertable deletion outcome nobody was testing.

### Release infrastructure

- Release refs are test-gated (`ci.yml` now runs on `v*` tags); a failed SBOM
  can no longer silently suppress release creation on a tag; releases get a
  generated body (pull lines, cosign verify, changelog link) instead of an
  empty page; the Windows payload attaches to the release. The release
  procedure lives in `docs/release.md`.

## [0.1.0-rc.1] - 2026-08-04

The first tagged artifact. A **release candidate**, deliberately: the pipeline
that produces it is proven, the feature set is still moving, and a version
people might pin should not imply otherwise (owner decision 2026-08-03,
workplan 0025 T2).

> **On the date.** This entry was first written on 2026-08-03 against the
> commit that prepared it, and was **not tagged then**. Tagging that commit a
> day later would have published a signed image carrying `socket.io-parser`
> 4.2.6 (CVE-2026-69185, HIGH), fixed on main the following morning — a poor
> first artifact for anyone to pin. So rc.1 is cut from 2026-08-04 instead and
> this entry was rewritten to describe that tree (owner decision 2026-08-04).
> Rewriting it is legitimate precisely because **rc.1 was never published**:
> the rule that a released entry must not quietly change protects readers who
> already have the artifact, and there were none.

### What is in it, and actually works

- **Shadow sync, one way, idempotent.** Mail, calendar, contacts and files from
  Microsoft 365 to JMAP (Stalwart) and to the IMAP/DAV family (Soverin,
  openDesk, Nextcloud). Re-running a pass creates nothing twice — the natural
  key is the same on both transports, so switching between IMAP and Graph
  cannot duplicate a mailbox. Proven end to end in CI against real servers,
  nightly, on both persistence backends.
- **The three item queues** — deletions, moves, failures — each reporting what
  is waiting on a person and what the machine is still retrying, with the
  server's own diagnostics carried verbatim.
- **`apply`, the one destructive operation**, behind seven gates including a
  mass-deletion circuit breaker. Off unless a mapping opts in.
- **Verification and cutover**, with the count/checksum gate that must pass
  before the DNS switch, and a rollback path that reactivates the source.
- **Both editions**: the self-host appliance (PGlite or Postgres, in-process
  scheduler, no Docker required for the packaged payload) and the managed stack
  (Trigger.dev tasks, RLS-isolated tenants, billing).
- **Bilingual EN/NL** across the operating screens, with compile-time key
  parity — a missing translation is a type error, not a silent fallback.
- **Email notifications**: ad hoc events plus a daily/weekly "what needs
  attention" digest, per edition. An empty digest is never sent; a queue that
  could not be read always is.
- **Supply chain**: multi-arch images signed with cosign (keyless, by digest),
  a CycloneDX SBOM per build, every GitHub Action pinned by commit SHA.

### In it, but not yet proven against a live tenant

These four are **built, tested and running on schedule**, and not one of them
has read a real Microsoft 365 directory. They all wait on the same thing: admin
consent on a tenant (`docs/o365-application-access.md`). Until that happens
they run daily and report, honestly and per tenant, that they could not look —
which is the correct behaviour, and becomes real output with no further code.

Read this section as *the machinery exists*, not as *this works for you yet*.

- **Shared addresses are discovered and classified** (workplan 0027).
  Mail-enabled groups are read from the source directory and sorted into
  §14.1's two patterns: a shared MAILBOX, whose store is copied like any other
  mailbox, or a distribution LIST, which has no store and whose definition and
  members have to be recreated. Where the directory does not say which, **you
  are asked instead of guessed at** — both wrong guesses cost real work, one
  silently leaving a mailbox full of mail behind and the other leaving an
  address that reaches nobody after cutover.
- **A shared mailbox migrates as an ordinary mapping** (0027 T3):
  `source.mailbox` names the shared address and the full folder tree is copied
  with the same idempotency and verification as any mailbox. See
  `docs/shared-mailboxes.md` for the target convention — a dedicated mailbox at
  its own address, team access by per-person app passwords, Send-As.
- **A step-by-step list for distribution lists** (0027 T2), with each address
  and exactly who must receive its mail. Manual by necessity: no target
  platform this tool supports offers a way to create a mail group for you, and
  the document says so on its first line rather than implying otherwise. Lists
  whose membership could not be read are named as such rather than presented as
  empty groups to recreate.
- **Drift detection** (workplan 0028). A daily pass notices a mailbox on the
  source that no migration covers, raises it as a decision, and tells you.
  Re-running converges on the same open questions instead of growing the queue,
  and a tenant whose coverage cannot be established raises nothing and says why.
  Standing answers (`auto`/`ask`, per category) let a category answer itself,
  recording that a rule closed it rather than a person.
- **The permission inventory** (workplan 0029, SAD §14.2). A report per
  mailbox, reachable from the Finish checklist: who can see whose calendar,
  what each right corresponds to on the target, and which items only a person
  can carry across. **Nothing is applied automatically** — the write half is
  deferred by decision.
- **`check-access`**, which tells you whether the consent above actually
  worked. One small question per consented permission, each reported
  separately, because they are granted separately and refused separately. It
  replaces the previous answer to *did that work?*, which was to wait for the
  next morning's scheduled pass and read a log.

### What is NOT in it — read this before pointing anyone at it

- **Nothing in the section above has read a real tenant.** It is the single
  most important limit in this release: four features that will report *I could
  not look* on every run until somebody completes the consent runbook.
- **Distribution lists are not created for you.** The runbook tells a person
  what to make; no target platform this tool supports offers an API to do it.
- **OneDrive and SharePoint sharing is not inventoried by default.** It needs
  `Files.Read.All`, and unlike every other permission this product asks for, an
  Exchange Application Access Policy cannot narrow it — granting it would mean
  read access to every file in the tenant. Declined for the reference
  deployment (owner decision 2026-08-04); a deployment that has granted the
  scope sets `GRAPH_FILES_READ_CONSENTED=true`. Off, the report names the
  section as uninventoried and says why, which is not the same as saying
  nothing is shared.
- **Mailbox delegation cannot be inventoried at all.** FullAccess, SendAs and
  SendOnBehalf are Exchange recipient permissions that the Microsoft Graph API
  this tool speaks does not expose. Every permission report says so and names
  the Exchange Online PowerShell cmdlets that do read them. This is the class of
  right most likely to break silently at cutover, so it is reported rather than
  omitted.
- **IMAP sources cannot discover shared addresses at all** — the protocol has
  no directory. Such a source reports that it could not look, never an empty
  list.
- **Permissions are never applied.** Inventory and guidance only; the write
  half is deferred by decision and has no code.
- **One-way only.** Bidirectional sync and post-cutover reverse sync were
  **retracted** on 2026-08-03, not deferred: writing back to the source would
  mean modifying the system being migrated away from. The source itself is the
  fallback — it is never deleted from.
- **DNS is verify-only.** The MX switch and any revert are manual operator
  steps. Nothing here writes DNS.
- **No signed installers.** The Windows MSI is unbuilt and no code-signing
  certificate has been bought, so a desktop installer will show SmartScreen and
  Gatekeeper warnings when one exists.
- **Byte-level parity is not measured** on the target for every domain; where
  it is not, verification reports "not measured" rather than a fabricated
  match.

### Fixed since the 2026-08-03 preparation

- A managed migration could be created declaring itself a distribution list,
  which would have connected, copied nothing, and reported success. Both
  editions now refuse it in the same words.
- A recurring meeting and its modified occurrences share a UID under RFC 5545,
  and the calendar natural key used the UID alone — so an edited occurrence
  collided with its series. The key now includes `RECURRENCE-ID`.
- Seven dependencies with published advisories are pinned to their fixed
  versions, including one in the runtime path shared by the managed worker and
  the appliance image (`socket.io-parser`, CVE-2026-69185, HIGH). **This is the
  reason rc.1 is cut from 2026-08-04 rather than the day before.**

### Notes for anyone running it

- Prerelease images do **not** take the `latest` tag — pin the explicit
  `0.1.0-rc.1` tag or a digest.
- Verify a signature before running anything:
  `cosign verify ghcr.io/robbes/open-migrate-selfhost@sha256:… --certificate-identity-regexp '^https://github.com/Robbes/open-migrate/' --certificate-oidc-issuer https://token.actions.githubusercontent.com`
- Back up the control-plane database before upgrading. The N-1 → N upgrade
  path becomes testable from this tag onward and is not yet proven.
- **If you are migrating from Microsoft 365, do the consent runbook first**
  (`docs/o365-application-access.md`) and finish with its step 6,
  `check-access`. Four of the features above do nothing until it passes, and
  they will tell you so on every run rather than failing loudly.
- **This cycle (2026-08-02): 0019 and 0021 closed; ADR-0006's Graph-mail fallback built end to end (workplan 0023); two dormant ADR promises became real or were corrected.** In order: **workplan 0019 closed** — the apply client speaks the managed receipt shape (the one success-shape edition split ADR-0026 permits), the Deletions screen polls receipts to their terminal states, `allow_apply_deletions` got its owner-only API and a deliberately heavy two-step switch, `MappingDetail` became a real per-mapping hub, `Finish` gained a queue-envelope-driven per-mapping mode, and the appliance's deprecated synchronous `GET /verify` was retired exactly one release after 0017 promised it (the wiring test now pins the 404). **Workplan 0021, the documentation truth pass** — the SAD bumped to v1.2 (engine-name sweep, ADR-0011's real self-hosted-targets position, the corrected `TargetRemover` claim, PGlite named, the bilingual promise marked unbuilt, ADR index through 0028); the cutover runbook was rewritten against the code and **found a real bug doing it**: the CLI's `execute` attempted `CUTOVER_IN_PROGRESS→COMPLETED`, an edge the state machine rejects — the happy path threw AFTER the operator had switched DNS. Fixed: `execute` lands in `GRACE_PERIOD` and a new `--yes`-gated `complete` closes it; `rls-guide.md` was rewritten around the real FORCE-RLS/`app_user`/`withTenant` model (26 tables, all FORCEd); `testing.md` dropped its deleted-engine tutorial and gained a tree-verified untested-seams appendix; six READMEs stopped lying about env vars, ports and architecture. **Two ADR promises with no code behind them got owner decisions and same-day builds**: the **Atlas migration lint** is a CI job (`migration-lint` — replays the whole migration dir against a disposable Postgres, fails on destructive changes; ADR-0017), and **ADR-0006's Graph-mail fallback is real end to end** (workplan 0023): a `GraphMailSource` connector keyed on the same `internetMessageId` natural key as IMAP (a transport switch cannot duplicate a mailbox), wired through both editions' dep builders with fail-closed credential contracts, and a runtime `MailSourceWithGraphFallback` that answers an auth-refused IMAP mailbox with one self-verifying Graph probe and continues the run over Graph, loudly — because O365 answers disabled-IMAP and bad-credential with the same prose, so the honest detection is to prove the alternative works rather than parse the error.
- **The managed edition runs on ONE execution plane (workplans 0020+0022, all closed 2026-08-01 with live evidence).** The day started with two security findings and ended with the polling scheduler deleted. In order: `authenticate` now confirms tenant **membership** and takes the role from the `tenant_member` row, never the token — proven in production with two identically-signed tokens (member → 200, non-member → 403, where before both were served); every secret is `:?`-required with zero committed fallbacks and the API refuses to boot in production on a known placeholder (`ensure-env-secrets.sh` generates per-install values); the dashboard's TLS front became a compose service; the hand-run verify+apply smoke became **`smoke-managed.sh`**, the one-command acceptance test for every stack change; the managed runbook was rewritten around the real bring-up (the initdb-mount instruction that crashed the API is gone); task env vars upload via **`set-task-env.sh`** instead of a dashboard ritual; and a hardening sweep deleted 204 lines of pretend-code (the unauthenticated webhook sink, the rotten `managed-simple.yml`). Then the owner decision: **syncs moved onto the `managed-sync-tick` scheduled task** — one declarative every-minute tick evaluating each mapping's own cron against the DB (no per-mapping schedule state to reconcile), explicit enabled-domains, per-mapping concurrency 1 — and the polling `managed-scheduler`, its Dockerfile and its compose service were **deleted** (−487 lines). The staged cutover earned its keep: the tick's first due firing surfaced a real in-runner networking bug (the platform injects the HOST-perspective API URL into runners; this was the first task to call the API from inside one), fixed with the poller one command from resuming and zero data impact. Every claim above has evidence from the machine's stack in the 0020/0022 status blocks.
- **Catch-up entry (2026-08-01) — the changelog had fallen behind the tree; the whole-repo review brings it current.** Since the last entry: **`apply` and `verify` landed in the managed edition** (workplan 0017 — verify as a start+poll pair over `verification_run`, apply as evaluate-then-enqueue with an `apply_receipt` lifecycle; every gate answered synchronously with the appliance's exact refusal codes; ledger migrations 0003/0004), which retracts this file's older claim below that they are "deliberately absent from the managed API" — that was true when written and is not anymore. **The Trigger.dev tasks actually deploy and run** (workplan 0018): `apps/worker/trigger.config.ts`, one env contract (`TRIGGER_API_URL`/`TRIGGER_SECRET_KEY` — the SDK's own names, replacing three disagreeing ones), a compose execution plane (local registry, docker-socket proxy, supervisor, ClickHouse, MinIO, all with restart policies), `deploy/compose/deploy-tasks.sh`, and `DEPLOY_IMAGE_PLATFORM` for arm64 hosts. Verified live on real hardware, both halves: an API `202` became a real runner executing `run-verification` and landing a per-domain PASS report in 1.7 s, and the apply path landed a live receipt `applied`/`kind: deleted` in ~6 s after re-running every gate in the job — the managed edition's destructive path is proven end to end. **The e2e gate now runs both persistence backends** (Postgres + PGlite, 46 tests each) and moved onto the verify start+poll pair. **Jobs now respect the scope selection**: apply/verify touch only domains enabled in `scope_selection` instead of building connectors for all four (PR #207). Housekeeping from the review: the committed `.env.managed` was removed and gitignored, ADR-0028 records the PGlite architecture decision post-hoc, and workplans 0019 (managed operating surface), 0020 (managed-stack productionization, incl. two security findings) and 0021 (documentation truth pass) collect all known leftover work.
- **The Windows packaging shell is decided: a Service plus a Start-menu shortcut, no native shell ([ADR-0027](docs/adr/0027-windows-packaging-shell.md), workplan 0015 T2).** This had been framed as "Tauri versus Node SEA", which is a false pair: **Tauri is a Rust shell and cannot run our TypeScript**, so it needs the Node backend as a sidecar — meaning the backend must be packaged first, which is the whole job. Tauri is that work *plus* a second toolchain, not an alternative to it. And the requirement — end users never touching bash, a Linux filesystem or Docker — says nothing about a native window; a shortcut to `http://localhost:8081/ui` satisfies it. The payload is identical either way and was **measured rather than assumed**: esbuild bundles the appliance into a single **3.6 MB** ESM file in 166 ms with no errors, alongside ~26 MB of PGlite WASM, the 500 KB web bundle and 88 KB of migrations SQL. The Node runtime (~110 MB) is the largest line and the only place worth looking if size becomes a complaint — the shell is not. Node SEA was rejected specifically: experimental, needs a CommonJS entry (three `import.meta.url` sites work against that), and the WASM ships alongside regardless — so it takes the constraints without delivering the single-file result that is the only reason to want it. Electron was rejected on footprint as ADR-0019 already had. **Tauri is deferred, not rejected**, with a named revisit condition: when "it must look like a native application" becomes a stated requirement rather than a preference — at which point the sidecar it needs already exists, so it wraps working software instead of being a packaging rewrite.
- **Measured what PGlite's serialisation actually costs, and it is nothing (workplan 0016 P5, `pnpm bench:pglite`).** PGlite has one connection, so `withTenant` serialises on it; the sync path runs at concurrency 8, and whether that mattered was the last open question before PGlite could be a default. Running the real ledger hot path — `find()` by natural key then `recordIfAbsent()`, inside the real `withTenant`, against the real schema — it is **flat at 3.6–3.9 ms/item across widths 1, 4, 8 and 16**, with width 8 against width 1 landing at +6.8%, −0.0% and −6.2% over three runs. Zero within noise, and no cliff at 16. **Two corrections to the T0 spike's numbers**, because someone would otherwise plan against them: the quoted ~1700 rows/s came from synthetic single-statement inserts and the real path runs at **~270 items/s**, six times slower; and "not the bottleneck by orders of magnitude" is really ~13× — one order of magnitude, with the ledger at **~7% of wall clock** for a 48k-message mailbox (~170–185 s of ledger against ~40 min of network at 50 ms/message). Comfortably not the bottleneck; not free either. One methodological note worth keeping: the first version of the benchmark shared a database across widths and reported concurrency costing +29%, almost all of which was the table growing — a fresh database per width is the difference between measuring the flag and measuring something else.
- **The appliance's entry point had no automated coverage, and two behaviour changes shipped through that gap.** The e2e suite drives `/status`, the three queues, `/verify` and `/mappings/{id}/run`, and its fixtures arrive already active — so it never calls `GET /` or `POST /mappings/{id}/start`, the first two things a user actually touches. Both changed under ADR-0026 (`/` went from rendering HTML to redirecting to `/ui/confirm`; `start` went from `303 See Other` to JSON, because `fetch` follows a redirect silently and the button would have "worked" while navigating somewhere nobody asked for), and neither broke anything — but nothing was watching. Now covered: a mapping starts `paused`, `start` answers JSON and reports `activated`, a second click reports `activated: false` rather than pretending to work, the mapping is genuinely `active` afterwards, and an unknown mapping 404s. These run against a REAL appliance over real HTTP in the unit project, with no container — PGlite makes starting one cheap enough to do in a test.
- **The Restart-Resume e2e can now run against the PGlite appliance** — `deploy/selfhost/compose.pglite.yml` (no Postgres container at all) plus `SELFHOST_COMPOSE_OVERRIDE`. Restart-durability is a genuinely different claim there: the database is a directory inside the app's own container rather than a separate service. Validated with `docker compose config`; **not yet executed**, since it needs a runner.
- **The self-host appliance can now run with no Postgres server at all (`SELFHOST_PERSISTENCE=pglite`, workplans 0015 T1 / 0016).** PGlite is Postgres compiled to WASM running in-process: no service, no port, no `initdb`, no `DATABASE_URL`, and no major-version upgrade to perform on somebody's laptop. Same SQL, same migrations, same schema, same RLS policies (ADR-0023) — the *server* goes away, not Postgres. **Postgres was the last native dependency the appliance had**, so nothing now blocks a native Windows installer on runtime grounds. The container path is untouched and remains the default. Three findings came out of doing it rather than spiking it: the whole-workspace dependency blocker recorded in 0015 T0 **was not real** (an incremental `pnpm add` relinks partially; a clean `--frozen-lockfile` install resolves exactly one `drizzle-orm`); the seam was missing `exec()`, because `query()` with parameters uses Postgres's EXTENDED protocol and rejects the multi-statement SQL a migration file is made of; and **`row_security` is turned off by our own migration**, not by PGlite — `0001_baseline.sql` is a `pg_dump` whose preamble line 43 is `SET row_security = off;`, which is harmless on a pool but would disable row security for the life of the process on one persistent connection, so the driver re-asserts it per acquire. **RLS was verified to genuinely enforce**, not merely exist: tenant A sees only A's row, B only B's, cross-tenant INSERT refused — under `SET LOCAL ROLE app_user`, and mutation-verified by deleting that line, which fails all three because a superuser bypasses RLS. Notably this suite needs **no Docker**, so RLS enforcement is now testable anywhere Node runs.
- **The confirm page is folded into the React app, so the appliance runs one UI technology instead of two (ADR-0026).** `apps/selfhost/src/confirm-page.ts` — 135 lines of hand-rolled HTML that were the appliance's only screen — is deleted; `GET /` redirects to `/ui/confirm`. The duplication it left behind was not hypothetical: the discovery counts table, the scope manifest, and the two warnings that tell a customer what we will change (generated Message-IDs written onto **their copy**, not the original; matching items on the destination **adopted rather than overwritten**) existed twice in two languages, and had already drifted — the React copy was typed against a stale local `DiscoveryRecord` that silently dropped the adoption count, which is the one number a customer is supposed to see before pressing start. Both editions now render the same `DiscoveryCounts` and `ScopeManifestPanel`. Two containers remain deliberately: the appliance lists EVERY configured mapping on a landing screen, while a managed customer confirms the ONE mapping they just created as a wizard step — different flows over the same pieces. **One capability was given up and is worth stating**: the appliance previously had a usable screen with no build step, and now needs `pnpm --filter @openmig/web build:selfhost` (which the image runs); a source checkout that skips it gets the "not built" message naming the command rather than a working page. `POST /mappings/:id/start` now answers JSON instead of `303 See Other` — that redirect existed for the deleted HTML form, and `fetch` follows it silently — and reports `activated`, so a first click and an idempotent second one are distinguishable.
- **The managed edition implements the operating contract (ADR-0026), so "one app, both editions" is a fact rather than a claim.** `apps/api` had *none* of §11.2's decision queues — the asymmetry ran the opposite way to the usual assumption, with the appliance well ahead. It now serves the three queues, the `keep`/`retry`/`accept` decisions and `finish`, from the same `@openmig/shared` shapes and the same operator-facing prose, so the same React screens render against either edition. `retry` clears cursors there too (ADR-0020), because a button that quietly did less in one edition would be the same word meaning two different things. `startTransition`/`finishTransition` moved to shared as well: the refusal rules — most importantly that finishing is blocked while items await a decision — are operating semantics, and an edition that allowed what the other refused would be a different product wearing the same UI. **One refinement to the ADR:** the editions share the SHAPES but not the URLs. The appliance answers `/deletions` for every configured mapping; a managed tenant can have many, so its queues are scoped to one (`/api/migrations/{id}/deletions`), and asking without naming a mapping now THROWS rather than defaulting — "all of them" would be unbounded and picking one would show somebody another migration's data. Both still return the contract's `ByMapping<T>`, so screens iterate unchanged; the difference is confined to one function. **`apply` and `verify` are deliberately absent from the managed API** *(no longer true — workplan 0017 later added both in the asynchronous shape this reasoning demands; see the 2026-08-01 catch-up entry above)*: both touch the target, and in that edition target I/O belongs to the worker behind Trigger.dev (ADR-0004), not to a request thread holding connector credentials for minutes — a synchronous version would make the editions differ in exactly the operation that destroys data.
- **Fixed before it shipped: the managed operating routes would have stopped the API from starting.** The failure action was written as an Express 4-style regex path parameter, `:action(retry|accept)` — **Express 5 removed those and throws at route REGISTRATION**, so the API would not boot, and neither `tsc` nor eslint says a word because it is a valid string in a valid call. Validation moved into the handler, and there is now a unit test that imports the router and asserts the registered paths, which is the cheapest thing that reproduces API startup; reintroducing the regex fails the suite outright.
- **`runMigrations()` goes through the connection seam too, and can now run with no connection string at all (workplan 0015 T1).** It opened its own `pg.Pool` from a `connectionString`, which is the one signature that would have kept the appliance tied to a running Postgres long after every query became portable — **PGlite is a file, not a server, so there is no connection string to give it.** It now accepts a `driver` instead, with the ownership rule stated and tested in both directions: a driver the caller supplied is never closed here (the appliance passes the same driver it will then serve requests with, and closing it would take the database out from under a process that just started), while one opened from a connection string is. Passing neither is refused outright rather than opening a pool to nowhere — `new Pool({connectionString: undefined})` does not throw, it falls back to libpq environment defaults and tries to reach whatever `PGHOST` happens to say, so the failure would have surfaced as a confusing connection error against someone else's database. Five new unit tests run the real migration runner against a fake driver with **no database anywhere**, which is only possible because the seam now reaches this far; the advisory lock and per-migration transactions are asserted there so the seam cannot quietly drop them. Applying the seam to this second call site also corrected it: `LedgerConnection.query()` returned `unknown` and now returns `{ rows }` — the intersection of what `pg` and PGlite both provide, and the one thing a caller reading `schema_migrations` should not have to cast away.
- **The ledger gains a connection seam, so the appliance can one day run on PGlite (workplan 0015 T1).** `withTenant()` — the RLS gate — now takes a `LedgerDriver` rather than reaching into a `pg.Pool` directly, with `pgDriver(pool)` as the only implementation so far. It still accepts a pool, so all 45 existing call sites were untouched. **The reason this is an interface and not a find-and-replace is a correctness one, not a tidiness one:** `pg.Pool` hands out N independent connections and PGlite has exactly one, so two concurrent `withTenant` calls on a single connection would produce `BEGIN` inside `BEGIN`, one `COMMIT` ending both, and `app.current_tenant` set by one tenant while another is mid-query — cross-tenant exposure caused by concurrency alone, with every RLS policy still correctly written and every integration test still green. So `acquire()` is allowed to WAIT: a single-connection driver serialises by not resolving until the previous holder releases, and `withTenant` needs no knowledge of which kind it holds. PGlite itself is deliberately NOT adopted here — installing it makes pnpm resolve a second `drizzle-orm` (it is an optional peer, so the store key changes) and the workspace then typechecks two incompatible `SQL<unknown>` types against each other and fails outright, so the switch has to be one whole-workspace change. The single-connection behaviour is not left untested for it: five unit tests exercise `withTenant` against a fake driver with PGlite's constraint, including that the original error survives a failed rollback and that the connection is then marked unusable — and the serialisation test was verified to fail when the serialisation is removed.
- **The §20 check and the end of a migration get screens — and `finish` is a checklist, not a button (ADR-0026).** `verify` sits behind an explicit button and is never run on mount or polled: it counts and samples the TARGET for every enabled domain, so it is real network work rather than a status read, and the screen says so *before* the operator presses it. Its report is rendered without softening — `NOT_VERIFIABLE` is shown as "the domain is on and nobody could check it" rather than dressed as a pass, and `totalBytesTarget: null` reads "not measured" rather than borrowing the source figure, which would look like byte parity nobody established. **`finish` is the runbook's five-step cutover sequence rendered as a screen**, because the order is the whole safety argument: while a mapping is active, items still arriving on the old system are being copied across, and finishing is what stops that. A bare "Finish" button invites somebody to press it before mail delivery has moved — after which everything arriving on the old system is never copied, and nothing reports it, because the appliance has stopped watching. Steps 1–3 (check the copy, clear the queues, run a final pass) the appliance verifies for itself; **step 4 is MX/DNS, outside the tool entirely**, so it is the one precondition the operator is asked to attest to and the finish button stays disabled until they do. Unresolved failures are surfaced *before* the first click rather than only as a server refusal, and `force` is offered *only after* that refusal has stated what would be left behind. Eight tests, with the delivery gate verified against a mutated source.
- **`/status` now reports each mapping's lifecycle.** It carried per-domain states only, which left the one case that matters ambiguous: a finished migration and a stalled one both show their last completed pass and nothing since. `/status` is what anyone watching a migration polls, and "is this still syncing?" is the first question they have. Additive to the payload.
- **The §20 verification report types moved to `@openmig/shared`** (`verification-report.ts`), re-exported from `@openmig/core` so every existing `import type { VerificationResult } from '@openmig/core'` keeps working. The report is something a UI renders and both editions serve; a browser bundle should not have to reach into the reconcile package to learn the shape of a JSON document it was handed. The engine, its sampling config and its dependencies stay in core, and there is still exactly one declaration.
- **The appliance now serves the operating UI itself, at `/ui` — which is what closes "no terminal".** The decision-queue screens existed but were not reachable on the edition that actually gets installed. `apps/selfhost` now serves the built React bundle from its own process — no CDN, no second container, no separate web server. **The `/ui` prefix is load-bearing, not cosmetic**: that server already answers `GET /deletions`, `/moves` and `/failures` with JSON, and the router wants exactly those paths for its own screens, so a root-mounted SPA would have to arbitrate between them by sniffing `Accept` headers — which fails differently for a browser, `curl` and a script. The prefix makes the collision impossible instead, and the documented API paths do not move; there is a test asserting the handler declines each of those endpoints, because a regression there would serve HTML where every existing consumer expects JSON, silently. The bundle is built with `--base=/ui/` and `VITE_EDITION=selfhost` (`build:selfhost`), and the router's basename comes from Vite's own `BASE_URL`, so the mount point and the asset URLs cannot disagree. **Path resolution is separately tested and was probed over a raw socket** against the real built bundle — not `fetch`, which normalises the path client-side and would have tested nothing — with literal, URL-encoded and mixed-encoding traversals all confined to the bundle directory. Note that a traversal is *confined* rather than *refused*: `path.normalize` collapses a leading `..` at the root, so `/ui/../secret` resolves inside the bundle, does not exist, and 404s. A missing **asset** 404s while a missing **route** falls back to `index.html` (serving the page for a missing asset is the classic SPA bug — the browser asks for JavaScript, gets HTML, and reports a syntax error that says nothing about the real problem); fingerprinted assets cache `immutable` and `index.html` does not, or an upgraded appliance keeps serving the old bundle. If the bundle has not been built, `/ui` says how to build it and notes the JSON endpoints work regardless. The confirm page — where an operator lands, and until now where they stopped — links through to the queues once a mapping has started.
- **The decision queues get a UI, and the operating surface becomes a shared contract (ADR-0026).** §11.2's decision queues — the concrete form of §11.1's "the owner stays in control" — were reachable only by `curl http://localhost:8081/deletions` and reading a hash out of the response, and that included **`apply`**, the one destructive operation in the product. The self-host appliance's UI was a single page: discovery counts, the scope manifest, and a "Start migration" button. Everything after that button was untyped JSON. The wire shapes now live in `packages/shared/src/operating-contract.ts` and are **extracted from what self-host already serves** rather than designed fresh — that edition is the one with working operating semantics and an e2e gate over them, and the managed edition (which implements *none* of these endpoints) now has a specification with a working reference rather than an unwritten intention. Response bodies are unchanged, so the existing gates keep their meaning. The operator-facing prose moves with the shapes, deliberately: `whatThisMeans` and `howToResolve` are the operating semantics, and if each edition wrote its own the drift would land in exactly the explanations that stop somebody destroying data by accident. **Deletions, moves and failures are now React screens** with keep/apply/retry/accept. The `apply` button is imported from the contract rather than re-derived (`mayOfferApply`), so an inferred deletion appears in the queue and can be decided about but gets no destructive option **at all** — not a disabled one, because a greyed-out button invites somebody to go looking for how to enable it; it arms on first click and fires on the second; and a refusal renders the server's own words beside the item, because the gates live where the UI cannot see them and "not enabled" versus "somebody edited the target copy" call for completely different responses. A queue that fails to load says so rather than rendering empty, since an empty decision queue means "nothing needs you" (hard rule 9). Nine tests, mostly asserting what does *not* appear, with the apply gate verified against a mutated source. Still endpoint-only: `verify` and `finish`.
- **Fixed: `apps/web` was not typechecked by anything, and had drifted as a result.** The root tsconfig includes `apps/*/src/**/*.ts` and never `.tsx`, so 9 of the web app's files were in the gate and every page and component was invisible to it; its own `tsc` had been failing on `main`. Root `typecheck` now also runs the web app's own config. What that had allowed: `apps/web` carried its **own zod copy of `DiscoveryRecord`**, which fell behind the shared type when `targetExisting`/`targetColliding` and `excluded` were added — and because `z.object` strips unknown keys, those fields were being **dropped at runtime** as well as missing from the type. The stripped set included the adoption count, which is the number that changes what the customer ends up with and the one thing they are supposed to see before pressing start. The schema now lists them and the exported type is the shared one. Also removed four dead symbols in `throttling.ts` that blocked any green web typecheck (a never-read `retryDelays` map; unused parameters on `handleRateLimited` and `executeWithConcurrencyAndThrottling`, underscored rather than removed because four connectors pass them).
- **Proton Drive as a files target: assessed, and deferred on authentication rather than on effort (ADR-0025, workplan 0014).** The architecture's "weak/no sync API" line was out of date — Proton shipped an official Drive **SDK** (MIT, with a TypeScript client) and an official Drive **CLI** in 2026, and the SDK's surface (folder listing, upload, download, move, rename, trash, event-based change polling) maps onto `FileTargetWriter` + `TargetReindexer` + `TargetRemover` with nothing left over, trash giving an honest `binned` removal kind, and no shell-out reintroduced. The conclusion is unchanged and the reason moved: **authentication is browser-interactive with no headless path** — no app passwords, no API keys, no long-lived tokens — and this product is a headless worker on a schedule, so a Proton Drive target could be written but could not be run the way this product runs. Behind that: the SDK is pre-GA ("not ready for third-party production use", interfaces changing until end 2026 / early 2027) and deliberately excludes the login/session layer that is doing the blocking; E2E encryption would put the user's key material in the worker, which is defensible self-host and not defensible managed; and there is still no WebDAV, so this can never be a `webdav` target with a different URL. The reverse-engineered rclone `protondrive` route is rejected outright — Beta, implemented by observing browser traffic because Proton publishes no API docs, self-declared incompatible with some accounts, and hard rule 1 does not survive a target that may behave differently per account. Two named revisit conditions, the second being the real gate. Nothing in `parseTarget` changes, so there is no half-supported option for an operator to find and be disappointed by.
- **`apply` now works for the IMAP/DAV mail target, which completes the set — `apply` is now implemented for EVERY target this product has.** `ImapDavMailTarget` implements `TargetRemover`: it moves the message into whatever mailbox the server flags `\Trash` (RFC 6154 — Stalwart and Exchange both call theirs "Deleted Items", so matching on the name would find no bin and silently expunge instead of binning), reports `binned`; expunges with **UID EXPUNGE** only where the account has no such mailbox, reports `deleted`. Never a bare `EXPUNGE`, which also destroys every other message in the mailbox that anyone has flagged `\Deleted`, so a server without UIDPLUS gets a refusal rather than a broader deletion than was asked for. Every removal is read back and refuses to be recorded if the message is still there. Two contract changes this needed: **`TargetRemover.removeItem` takes the ledger row's `collection`**, because an IMAP UID is mailbox-scoped and the same number names a different message in the next folder — the writer refuses rather than guessing INBOX, and rows with no collection recorded cannot be applied at all; and **`targetVersion` for this target is the mailbox's UIDVALIDITY**, not an ETag, since an IMAP message cannot be edited in place — what invalidates our handle is the mailbox being recreated, which re-issues every UID. Verified against a real Stalwart, not only a fake.
- **Fixed: the IMAP/DAV target could only ever see INBOX, and could not create a folder at all.** Both `ensureMailbox` and `listEntries` called `conn.imap.getBoxes` — node-imap's **callback-only** method — with zero arguments and awaited the `undefined` it returns. Nothing threw, so the `catch` that exists precisely to refuse a partial view never fired: the ADR-0020 reindexer fell through to its `['INBOX']` fallback and rebuilt a ledger that *looks* complete while missing every other mailbox, which makes the next sync re-append all of them — recovery turning into mass duplication. The same wrong answer made `ensureMailbox` decide every folder was absent and call `addMailbox`, a method that exists on neither imap-simple nor node-imap (it is `addBox`), so creating a folder threw `addMailbox is not a function` and this target could only write into folders the account already had. Both now go through imap-simple's promisified `getBoxes()` and the shared `foldersFromImapMailboxTree()`, which also means nested mailboxes resolve to fully-qualified paths and special use is read from `attribs`. Same root cause, same fix, as the `ImapSource.listFolders()` bug below. Also removed a `setFlags(mailbox, ['\Trash'], true)` call that existed on nothing and only ever logged its own TypeError as a warning — RFC 6154 special use is assigned at CREATE time or by server policy, never afterwards; the bin is found by reading the flags the server assigned. The test helper `cleanTargetMailboxes` had the identical `getBoxes` bug and so had only ever cleaned INBOX between tests. New unit suite against a fake IMAP server (16 tests) plus real-Stalwart integration coverage; the enumeration regression tests were verified to fail against the pre-fix source.
- **Fixed: `upsertEmail` guessed a UID when the header search came up empty**, falling back to "the highest UID in the mailbox" — which a concurrent delivery, or any message the account already held, makes the wrong message. The ledger row then pointed our natural key at somebody else's mail. Harmless while nothing acted on a mail `target_id`; `apply` does, so it would have removed the wrong message. Now re-scans and matches the Message-ID, and throws rather than recording a guess.
- **Deleted the four unused shell-out engines** — `imapsync-wrapper.ts` (Perl/imapsync), `caldav-sync.ts` and `carddav-sync.ts` (Python/vdirsyncer), `webdav-sync.ts` (rclone) — and their exports from `@openmig/engines`. Nothing imported any of them: the migration path is `runShadowPass` → `runDomainSync` over the connectors and target writers, which is pure JavaScript for all four domains. They were not merely dead but **misleading**, since their presence said this product needs a Perl runtime and two Python tools installed to migrate anything — the first question anyone asks when packaging it (ADR-0019), answered wrongly, in the source. ADR-0019 gains an update note recording that its "prefer JS-native where fidelity is equal" went all the way, and that the one native dependency left in the self-host edition is **Postgres**; `docs/imapsync-bulk-sync.md` is banner-marked as withdrawn per the repo's history-in-place policy.
- **Restart-Resume e2e drives passes instead of sleeping on the cron.** The fixture schedules `* * * * *`, so twelve "wait for the next completed pass" points were each up to 60s of watching a clock — roughly 166s of the gate's 364s. They now `POST /mappings/{id}/run` between polls. The one property this could have quietly stopped testing is kept explicitly: after the restart, the gate first waits for one **unprompted** pass, because "the scheduler re-armed itself" is half of what a gate called Restart-Resume is for and every assertion after it would pass on a pass we asked for ourselves.
- **Step 5 — finishing a migration, and a "sync now" endpoint.** A shadow sync ran indefinitely by design and had no way to end: `mailbox_mapping.status = 'done'` was a legal value nothing ever set, so a finished migration went on polling a source nobody used and reporting drift nobody would act on. **`POST /mappings/{id}/finish`** ends it — the mapping goes to `done` and is unscheduled, so copying and drift/deletion/move reporting both stop, while **nothing changes on either system**: it is a statement about what the tool does next, not an action on anyone's data. It refuses while items are still awaiting a decision in the failure queue (finishing over those quietly turns "still working on it" into "this is what you got"), with `?force=true` to override and `leftUnmigrated` reported so the choice is on the record; it is idempotent, answering `alreadyDone` rather than pretending to work. Two supporting fixes: `runMapping` now re-reads the mapping status **every pass** rather than only at startup, so a mapping marked done stops syncing at once instead of at the next restart; and the three decision queues report `migrationStatus`, marking a finished migration's entries `reportingClosed` — kept as a record, no longer a list of things to do. Also adds **`POST /mappings/{id}/run`**, which runs a pass and answers when it finishes: an operator feature in its own right (after fixing a credential, before a cutover) that also lets the e2e suite **drive** passes instead of sleeping up to 60s each on the fixture's `* * * * *` cron. Built on `scheduler.runOnce`, which is single-flight per mapping, so it can never start a second concurrent pass — with the sharp edge stated in both the API response and the runbook: the pass you get back may have started before you asked, so the e2e helpers re-check and ask again rather than trusting one call. The cutover-and-cleanup order is now documented end to end in the operator runbook.
- **Squashed the 28-file migration chain into one generated baseline** (`packages/ledger/migrations/0001_baseline.sql`), taking the one-off opportunity that exists only while the product is pre-release and no database anywhere holds real data. Produced by a new **`scripts/squash-migrations.sh`**, which applies the old chain to a throwaway database and dumps the result — never by hand-merging, because the chain builds and then *rewrites* RLS policies (0002/0008/0011), replaces a CHECK constraint (0017), and adds a dozen columns to `item`, so predicting the end state by hand risks a silent tenant-isolation divergence no test would catch. The script then **proves** equivalence: it applies the generated baseline to a second database and refuses unless the two `pg_dump`s are byte-identical. Verified here two ways — old chain vs generated baseline (2553 lines, 0 differences), and old chain via `psql` vs baseline via the real node-pg `runMigrations()` code path (also identical), because the runner wraps each file in a transaction and `psql` does not. Three raw-dump traps are stripped in the process, each of which would have failed only at runtime: `\restrict`/`\unrestrict` psql meta-commands (node-postgres has no psql), a session-wide `search_path` reset (the runner's next statement is an unqualified `INSERT INTO schema_migrations`), and `ALTER DEFAULT PRIVILEGES FOR ROLE <dumping-role>` (bakes in whoever ran the dump); the cluster-global `app_user` role, which `pg_dump` cannot know about, is carried over from the old 0009. **Every existing dev/CI database must be dropped and recreated** — the runner keys `schema_migrations` on filenames, so one that recorded the old chain now trips the downgrade guard, whose message was expanded to name the squash as a cause and point at the fix rather than only saying "upgrade the application". The old chain remains in git history; the ledger is a rebuildable cache (ADR-0020), so nothing irreplaceable was in it.
- **Fixed: every mail item's `target_id` in the ledger was the literal string `"0"`.** `JmapTargetWriter.upsertEmail` read the created message's id as `Object.keys(importResponse.created)[0]` — but `Email/import`'s `created` map is keyed by the **creation id the request chose** (this writer always sends `"0"`), and the server's real id is `.id` on the value (RFC 8620 §5.3). So every message ever migrated recorded `target_id: "0"`. It stayed invisible because nothing fed a mail row's `target_id` back into a JMAP call: §20 verification re-derives ids from `Email/query`, and the adopt path takes its id from `Email/get`. `apply` (ADR-0024) is the first code to act on it, and it failed against a real Stalwart with `Email/set … notFound` for an id named `"0"` — after four rounds of differently-wrong fixes aimed at the symptom. No test asserted the created path's `target_id` at all, and one test passed only because both sides of its comparison were equally wrong; there is now a regression test that fails against the old code. **Existing installs:** mail rows written before this fix carry the bogus id, so `apply` will refuse them (`target_cannot_remove`/not found) until the ledger is rebuilt — which is exactly what ADR-0020's reindex path is for. Nothing else read the value, so no migrated data is affected.
- **Fixed: the real IMAP source never actually detected special-use folders.** `ImapSource.listFolders()` read `mailbox.attributes`, but node-imap's own `Folder` type (and everything that populates a real `getBoxes()` response) calls the field `attribs`. `mailbox.attributes` was therefore always `undefined`, `mapImapSpecialUse` always received `[]`, and **every** IMAP folder — including Trash and Junk — resolved to `specialUse: 'normal'`. Two silent consequences: `excludeSpecialUse` never actually excluded Trash/Junk from content sync (the default `['trash', 'junk']` had nothing to match against), and the mail deletion signal (ADR-0024/§11.1's `evidence: 'trashed'`) never found a bin to scan, so a deleted message never appeared in `GET /deletions`. Found by the new self-host e2e Apply-Deletion Gate against a real Stalwart (500+ message mailbox) — no existing test had ever exercised `listFolders()` against a `getBoxes()`-shaped fixture using the correct property name. Fixed by extracting a pure, now-unit-tested `foldersFromImapMailboxTree()` that reads `attribs` correctly and also recurses into nested mailboxes (`children`), which the previous flat loop never did either.
- **Dependency lifecycle + supply-chain hardening.** Cleared the two **HIGH** dependency CVEs Trivy was surfacing into GitHub code-scanning — `engine.io` (GHSA-r635-g3xr-vw7x, production via `@trigger.dev → socket.io`) and `brace-expansion` (GHSA-3jxr-9vmj-r5cp, dev/CI) — plus `body-parser` (LOW, via express), all via version-scoped `pnpm-workspace` overrides (`esbuild`'s moderate dev-only advisory left to Dependabot). Added **`.github/dependabot.yml`** (npm + github-actions, grouped weekly) so updates get PR'd instead of accumulating. Then rebased/validated the batch of major bumps Dependabot opened: **vitest 3→4** (aligned a latent `react-dom` 18→19 mismatch that v4 exposed, plus a typed `fetch` mock), **zod 3→4** (`.default({})`→`.prefault({})` for the schemaTask job schemas, `ZodError.errors`→`.issues`), **react-router-dom 6→7**, **helmet 7→8**, **recharts 2→3**. All green: typecheck, lint, `--frozen-lockfile`, and unit suites (web/api/worker/selfhost).
- **Managed edition 0011 — T1–T6 complete (PRs #43–#56); only T7 (container images + live compose run) remains.** This cycle landed **T5** (billing + Mollie test-mode e2e: invoice generation from metered usage priced per ADR-0014, and a real idempotent webhook state machine driving invoices to `paid`/`void` via fetch-on-webhook), **T6** (web UI on the real API — runnable component tests via jsdom + testing-library, real bearer-token login, contract-path fixes, and several real bugs the tests caught), and closed the two discovered backend mocks: **real run-history endpoints** and **real create-mapping persistence** (full connection→mailbox→mapping chain, credentials **encrypted** via `SecretStore`; migration `0013` added `name`/`schedule` to `mailbox_mapping`; `jmap` added to the Drizzle `connection.kind` enum). T7's app-tier Dockerfiles + `SECRET_ENCRYPTION_KEY` wiring are drafted (PR #57, needs a Docker host to verify) with a completion brief in `docs/design/0011-t7-dockerfiles-handoff.md`.
- Pre-publish hygiene for the GitHub upload: replaced the **LICENSE stub with the full verbatim Apache-2.0 text**; removed **11 redundant `.gitkeep`** files from now-populated directories (kept the 8 in genuinely empty dirs so those survive in git); noted that `.openhands/setup.sh` needs `chmod +x` at commit time (the packaging mount does not persist exec bits — running it via `bash` also works).
- Refreshed `docs/workplans/0001-start-prompt.md`: `@openmig` scope, tasks **T0 → T9**, an explicit list of the **pre-built components** (build against, don't rewrite; the unit property tests are the spec), the Stalwart `v0.16.10` pin, and a pointer to `docs/performance.md`.
- **Renamed the internal abbreviation `sovmig` → `openmig`** across the whole repo (66 occurrences, 39 files): package scope `@openmig/*`, dev DB name/user/password, compose network `openmig_dev-network`, `DATABASE_URL`s, the optional `$openmig` marker keyword (ADR-0020), and the lockfile — verified consistent under `--frozen-lockfile` with zero leftovers. The project name (`sovereign-migration-stack`) and repo folder are unchanged.
- Final improvement sweep (verified; **39 unit tests**): **pinned Stalwart to `v0.16.10`** (v0.17+ renames the bootstrap env vars our dev recovery-admin setup relies on — re-verify before bumping); **wired optional incremental cursors into `runShadowPass`** (new `CursorStore` port; per-folder cursors persisted only after a folder completes; steady-state passes now list only changed items once connectors honor cursors — proven by two new unit tests incl. lost-cursor re-scan); **hardened `.openhands/setup.sh`** to self-bootstrap Node 24 via nvm when the agent sandbox lacks Node.
- Further perf/resource work (verified offline; **37 unit tests**): made `mapWithConcurrency` **fail-fast** — on the first worker error it stops scheduling new fetches/writes, lets in-flight work settle, then rejects (saves wasted work on the reconcile hot path). Added **`docs/performance.md`** recording what's already optimized (bounded concurrency, ledger fast-path before fetch, body-free recovery) and the prioritized levers for the agent to apply/measure with real data: JMAP request batching, IMAP pipelining + `CONDSTORE`/`QRESYNC`, incremental cursors, batched ledger lookups (with the memory trade-off), SQL indexes/prepared statements, and streaming large bodies.
- Final offline step + a throughput/memory optimization (both verified; **36 unit tests**, no new deps): added a **dependency-free typed config loader** (`parseMappingConfig` / `parseMappingConfigJson` in `@openmig/shared`) for `mapping.example.json`, completing the non-stack half of T7. **Optimized `runShadowPass`**: per-folder items now process with **bounded concurrency** (`mapWithConcurrency`, default 4) — parallel I/O for higher throughput while capping in-flight message bodies to bound peak memory; race-free because folder items have distinct Message-IDs and writes are create-if-absent. Added an optional `concurrency` knob to `ReconcileDeps` and `MappingConfig`.
- Pre-built the **in-process scheduler concurrency core** (T6, offline-verified): `SingleFlight` (per-key promise coalescing) + `InProcessScheduler.runOnce` in `@openmig/scheduler`, unit-tested (concurrent coalescing, re-run after completion, independent jobs, error-path cleanup). Added the `@openmig/scheduler → @openmig/shared` workspace edge; **lockfile regenerated**, `--frozen-lockfile` re-verified. **Unit tests: 23.** croner wiring in `schedule(...)` remains the agent's (needs the dep + real timing).
- Pre-built the **stack-independent core** and verified it offline (lint, typecheck, **18 unit tests**): implemented `runShadowPass` (T4) and `reindexFromTarget` (T9) in `@openmig/core` with in-memory fakes (`MemorySource`/`MemoryTarget`/`MemoryLedger`) and **property tests proving idempotency, delta, and lost-ledger recovery**. Added `@openmig/shared` helpers — `keywords` (IMAP flag ↔ JMAP keyword), `specialUse` (RFC 6154 detection with name fallback), `cursor` (IMAP `UIDVALIDITY:UIDNEXT` codec) — each with tests, and a `mapping.example.json` (T7 placeholder; secrets via env). No new deps; lockfile unchanged. Connectors (T2/T3), SQL ledger (T0), scheduler (T6), and worker CLI (T7) remain stubs for the agent (stack-bound).
- **ADR-0021 (knowledge-enrichment add-in):** optional, opt-in, **local-only** parallel `KnowledgeSink` that emits an **OKF** bundle (markdown + YAML frontmatter; file-path = concept identity) describing the migrated corpus — pluggable writers (OKF first; JSON-LD/RDF later), a small producer-defined ontology vocabulary, **deterministic metadata first** (LLM enrichment a further opt-in layer), idempotent via the natural key, **never on the migration critical path, not in the MVP**. Cross-referenced in SAD §24/§25.
- Stubbed the **reindex seam** for ADR-0020 / workplan T9: a `TargetReindexer` port (`listEntries` → `TargetEntry` stream) + `findByNaturalKey` on `TargetWriter` (create-if-absent existence check) in `@openmig/shared`, and a `reindexFromTarget` skeleton in `@openmig/core` (control flow documented; `NotImplementedError` body). No new deps; lockfile unchanged. Green: lint, typecheck, unit 6/6.
- Stubbed the **Ledger impl shell** `SqlLedger` in `@openmig/ledger` (`find` / `recordIfAbsent` as `NotImplementedError`, with the `ON CONFLICT … DO NOTHING RETURNING` semantics in comments); added the workspace edge `@openmig/ledger → @openmig/shared`; **lockfile regenerated** and `--frozen-lockfile` re-verified. Green: lint, typecheck, unit 6/6.
- **ADR-0020 (lost-ledger recovery):** the ledger is a **rebuildable cache** — idempotency is anchored on the natural key carried on **both** source and target; writes are **create-if-absent by natural key**; a **reindex/adopt** step rehydrates the ledger from the target on a fresh install (added as workplan **T9**). Tightened the `TargetWriter` contract accordingly.
- Stubbed **T4 `runShadowPass`** in `@openmig/core` (full control flow documented; `NotImplementedError` body) and added the first workspace edge **`@openmig/core` → `@openmig/shared`**; **`pnpm-lock.yaml` regenerated** and `--frozen-lockfile` re-verified. Green: lint, typecheck, unit 6/6.
- **ADR-0019 (packaging & runtime targets):** container-first; **Windows 11 via Docker Desktop/WSL2** works today; optional **Tauri** system-tray variant (planned, chosen over Electron); **prefer JS-native engines for portability** (refines ADR-0007). Cross-referenced in SAD §24/§25, AGENTS.md, and deployment.md.
- **Build-enablement layer for the coding agent:** added `docs/workplans/0001-first-slice-jmap-mail.md` (JMAP-first vertical slice — O365 → Stalwart mail, Sent + one Pattern-S mailbox, one-way shadow, with the idempotency property test as the acceptance gate) and `docs/workplans/0001-start-prompt.md`; added `.openhands/setup.sh` + `.openhands/microagents/repo.md`; refreshed **AGENTS.md** to the JMAP-first / Stalwart reality.
- Stubbed the **T1 typed seams** in `@openmig/shared` (no new deps, lockfile intact): domain types (`MailItem`, `MailFolder`, special-use, keywords), idempotency hashing (`naturalKeyHash` / `contentHash`, with unit tests), and the port interfaces (`SourceConnector`, `TargetWriter`, `Ledger`, `Scheduler`) + reconcile DI/result types. Verified green: lint, typecheck, unit **6/6**. Added **`docs/workplans/0002-imap-dav-target.md`** (sketch: IMAP/DAV target family, reusing the 0001 engine).
- Verified current versions: **PostgreSQL 18**, **Nextcloud 34-apache** (Hub 26 "Spring"), CI Node runtime **24 (Active LTS)**. Verified all base-image OS are current: **Alpine 3.x** (postgres-alpine), **Debian 13 "Trixie"** (Nextcloud via the php image; also the Stalwart image base), and **Ubuntu 24.04 LTS** on the self-hosted runner (26.04 LTS has been available since Apr 2026; 24.04 stays supported to 2029).
- **JMAP-first pivot (ADR-0018):** JMAP is now the **primary target protocol**; IMAP/CalDAV/CardDAV/WebDAV is the parallel **second** family; **both in MVP**. The O365 **source** stays IMAP+OAuth2/Graph (Microsoft has no JMAP), so JMAP applies to the target write-path + internal model. Reframed SAD §13 (two target families), §13.2 (JMAP primary), and the §24 first slice.
- Dev/e2e stack rebuilt around **Stalwart** as the single reference target (speaks JMAP **and** IMAP/SMTP/CalDAV/CardDAV/WebDAV), **replacing GreenMail**; **Nextcloud 34** kept as the secondary DAV/files target; `e2e.yml` now polls Stalwart and exposes `JMAP_BASE_URL`.
- Architecture §9.3: **mosa.cloud** (and the Dutch **MijnBureau**) confirmed as SaaS resellers of the **La Suite** bricks — same family as **openDesk**. The La Suite **Messages** brick ships **no IMAP, by design** (JMAP-inspired), so this family is reached via the **JMAP adapter** (the primary path). **openDesk** (Open-Xchange + Nextcloud) remains supported via IMAP/DAV with no new connectors.
- Runnable monorepo skeleton (pnpm + Node 24, 12 workspace projects); scripts wired to CI; committed `pnpm-lock.yaml`; verified green (lint, typecheck, unit 2/2, integration & e2e).
- pnpm 11 settings in `pnpm-workspace.yaml` (`onlyBuiltDependencies: [esbuild]`, `verifyDepsBeforeRun: false`).
- CI/CD workflows (ci, security-scan, e2e self-hosted arm64, no-committed-artifacts) mirroring team conventions in TS/Node.
- Architecture v1.1; ledger schema v1 (`packages/ledger`); canonical docs `docs/testing.md`, `docs/deployment.md`.
- ADRs 0001-0018 (incl. **0018 JMAP primary target / IMAP-DAV second / both MVP**; 0017 Drizzle Kit + Atlas not Liquibase; 0016 ledger schema; 0011 self-hosted email = user-operated).
