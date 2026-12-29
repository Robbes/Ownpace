# Export archive — a Google Takeout or an Apple export

Do you want Google's photos to come along? What you need is in the first five parts. The rest follows, also on Apple's export.

## What you need {#before}

You cannot connect Google Photos. Google lets other apps read only the photos they uploaded themselves. But Google makes a copy for you, a Takeout. Ownpace reads that.

- The Google account with the photos.
- A new account with files: a Nextcloud, or an account over WebDAV.
- Room there for the export itself, beside the photos.
- A few days of patience.

You give us no password for this.

## What you press {#press}

1. Press **Start a migration**, and tick **Google**.
2. On **What moves?**, tick **Photos: from a Takeout export**.
3. On **Where does it go?**, choose the account for the photos.
4. Finish the steps. The migration now waits for the export.
5. Has the export arrived? Put the zip files in the folder Takeout, at the top of that account's files.
6. Open the migration and press **Review and start**.

It first counts what is in the export, before anything is copied.

## What you will see at Google {#at-the-provider}

You ask for the export at takeout.google.com.

1. Press **Deselect all**, and tick only **Google Photos**.
2. Press **All photo albums included**, and untick **Trash**.
3. Choose **Export once**, and the largest file size.
4. Press **Create export**.

Google mails you when the export is ready. That takes minutes to days. Download it at once, because the link expires. [Asking for it](#takeout-request) says more.

## If it does not work {#if-it-fails}

- The link in the mail has expired. Ask for the export again.
- The download is a tgz file. Ownpace reads zip. Ask Google for zip.
- A part is missing. Ownpace says which, and then copies nothing. If the last part is missing, Ownpace cannot see that. So count the files against Google's download page.
- Two exports are in the folder. That is refused.
- The count is higher than in Google Photos. [What moves](#what-moves) says why.

Still stuck? Press **Report a problem** in the menu.

## Stopping {#leaving}

There is nothing to take back. Ownpace signed in nowhere for you. It only reads the export, and keeps no copy of it.

The zip files stay where you put them. They are a complete, unencrypted copy of your photos. Delete them yourself, once you are sure that everything arrived.

## Connecting {#connect}

Some of your data cannot be moved by connecting an account, because the company holding it does not offer any way for another program to read it. **Google Photos** and **iCloud Drive** are the two that matter most: there is no key you can give us that opens them.

What both companies do offer is a copy for **you**. You ask, they prepare a download, and a few days later you have your photos and files as ordinary files. This guide is about getting that download, pointing us at it, and what happens when you move it.

An export is a **snapshot**. It contains everything up to the day it was prepared and nothing after, which is worth knowing before you start: take the export when you are ready to move, not months in advance.

We need two things from you, and neither of them is a password:

- **Which export**: Google Takeout, or Apple Data & Privacy. This tells us how to read it — the two are laid out completely differently inside, and there is no way to tell from the files themselves.
- **Where the archive is**: the `.zip` you downloaded, the folder you put its parts in, or the folder you extracted it into. A download in several parts: any one of the parts, or the folder they are in, and we read them all. That folder can be in the Nextcloud or WebDAV files you are moving to: see [Your export in your own Nextcloud](#own-nextcloud).

That is all it takes. We never sign in anywhere on your behalf for this, so there is no account to link and nothing to revoke afterwards.

### Google Takeout {#google-takeout}

#### Asking for it {#takeout-request}

1. Go to **takeout.google.com** and sign in.
2. Press **Deselect all**, then tick only **Google Photos**. Ticking everything produces a far larger download that takes much longer to prepare, and we do not read the rest.
3. Still inside Google Photos, press **All photo albums included** and **untick Trash**. Photos you deleted are in there, and Google puts them in the export like any other album. This list is shown in English even when the rest of Takeout is in your language.
4. Press **Next step**.
5. Choose how it reaches you. **Send it straight to Google Drive, Dropbox, OneDrive or Box if you use one**: the file is large, and a cloud delivery avoids downloading and re-uploading tens of gigabytes. Otherwise Google emails you a link.
6. Choose **Export once**, unless you are still adding photos and want a series — Google can repeat the export **every two months for a year**, which suits somebody moving gradually.
7. Choose a file size. **Pick the largest your connection will manage.** Google makes you press a download button once per part, so a 45 GB export at 1 GB a part is forty-six presses. Size makes no difference to us: we never hold a part in memory, and we read parts above 4 GB the same way as smaller ones. Smaller parts only help if your connection drops mid-download.
8. Press **Create export**.

Google then takes anywhere from a few minutes to a few days depending on how much you have. It emails you when it is ready.

#### The link does not last forever {#takeout-link}

Google's email link is time-limited, and the page tells you how long when you request the export. If it expires, you have to ask again from the start — so download it when the mail arrives rather than when you next have time.

#### Getting it ready for us {#takeout-ready}

Nothing, usually: point us at the `.zip` as it was downloaded, and we read it where it lies. If it arrived as several `.zip` files, **keep them together in one folder and point us at any one of them** — we read them all, and if a part in the middle of the sequence is missing we say which. A part missing from the end of the sequence leaves no gap we can see, so compare the number of files you have with the number Google's download page lists before you start.

If you would rather extract it, extract every part into the same folder. You should end up with a folder containing a `Takeout` folder, and inside that one folder per Google service you exported. **That inner folder is named in your own language** — a Dutch account's is `Google Foto_s`, not `Google Photos` — so do not worry if it does not match what you expected. We find the photos by what is in the folders, not by what they are called. Point us at the outer folder; both ways give exactly the same result.

### Apple Data & Privacy {#apple-privacy}

**Experimental.** We read iCloud Drive and iCloud Photos from Apple's export. It is built on the one export we have opened, so what that export could not show us is said below, and refused rather than guessed.

#### Before you ask: Advanced Data Protection {#apple-adp}

If **Advanced Data Protection** is on for your Apple Account, Apple leaves iCloud Drive and iCloud Photos out of the export. Apple cannot export what it cannot read. Turn Advanced Data Protection off before you request the export, and on again when it is downloaded.

Apple says so in two places (both read on 6 December 2026). Its page on [getting a copy of your data](https://support.apple.com/en-us/102208) leaves out data that "is stored in an end-to-end encrypted format that Apple cannot decrypt". Its [iCloud data security overview](https://support.apple.com/en-us/102651) lists iCloud Drive and Photos as end-to-end encrypted once Advanced Data Protection is on.

#### Asking for it {#apple-request}

1. Go to **privacy.apple.com** and sign in with your Apple Account.
2. Choose **Request a copy of your data**.
3. Tick what you want. For moving files and photos that is **iCloud Drive files and documents** and **iCloud Photos**.
4. Choose a maximum file size — Apple offers **1, 2, 5, 10 or 25 GB** parts. Pick larger parts unless your connection is unreliable.
5. Confirm. Apple shows a page thanking you and saying your data is being prepared.

Apple says this takes **up to seven days**. In practice it depends on how much you have: one real request, for a small iCloud Drive, took **five days and six hours** from asking to the "your data is ready" mail.

#### Use the date Apple shows you, not a number of days {#apple-deadline}

Your request page carries an **"Available until"** date. That date is the deadline, it is the only figure that is definitely right for your own request, and when it passes the copy is deleted — you then ask again from the start and wait another week.

A figure of fourteen days circulates widely, and **it did not match the one request we have actually watched**, whose window ran eighteen days from the ask. So read your own page, write the date down, and set a reminder for a few days before it.

#### Apple's other button, and why it is not this {#apple-transfer}

Apple also offers **"Transfer a copy of your data"**, which sends your photos directly to Google Photos. That is a different thing: it moves your data from one large company to another, and it does not help you leave. The download is the route that puts the files in your hands.

#### Getting it ready {#apple-ready}

Put every part in the same folder, unopened: the `.zip` files exactly as Apple delivered them. Apple's download page shows how many parts it gave you, and the form asks **How many parts did Apple give you?** We cannot tell from the files whether one is missing, so we count them against your answer. If we find fewer, we say how many we found and read nothing until the rest is there.

An export you already extracted is read too, from its folder. Its parts cannot be counted then, so check them yourself first.

#### What we have not seen yet {#apple-limits}

- **The dates.** Apple's list of your files gives its dates with no time zone, and in the one export we opened they read as US Pacific time. So we take each file's date from the `.zip` itself: a file may be dated a few hours off, never days. Apple's own dates are kept beside it, as Apple wrote them.
- **Several parts.** How Apple splits a large export we have not seen. We read every `.zip` in the folder as one export, count them against your answer, and refuse two different exports in one folder.
- **Photos.** No iCloud Photos export has been opened here yet. We read one as Apple describes it, and refuse what does not match rather than import part of it.

#### One thing Apple removes {#apple-masked}

In the contact and calendar information Apple exports, **email addresses are partly hidden**. This does not affect your files or photos, which is what an Apple export would be read for.

### From Start a migration {#from-the-flow}

**Start a migration** offers Google's photos under the Google tile, on **What moves?**, as **Photos: from a Takeout export**. It is not ticked at first, because it asks something of you: you request the export yourself.

1. Tick it, and ask Google for the export straight away, as [Asking for it](#takeout-request) describes: it can take a few days to prepare.
2. On **Where does it go?**, choose where the photos go: a Nextcloud, or another account whose files are reached over WebDAV. The export is read from a folder called `Takeout` at the top of those same files.
3. Finish the flow. The photos migration is set up, and waits for the export; the rest starts as usual. Its line says **Waiting for the export** until you start it.
4. When the export arrives, upload its `.zip` files, exactly as Google delivered them, into that `Takeout` folder. Keep every part, and nothing else, in it.
5. Open the migration and press **Review and start**. It counts what is in the export first, so you see the photos it found before anything moves.

The folder can hold the `.zip` parts or what they extract to: either works. Two different exports in it is refused, with both named, so we never read one and leave the other out.

**Apple's export** goes the same way. Its box is under Apple's tile, and its name begins with **iCloud Drive and photos**. Tick it, and ask Apple for the export as [Asking for it](#apple-request) describes. Put its parts in a folder called `Apple-export`, at the top of the same files. So each export has a folder of its own.

### On a self-hosted appliance: the Accounts page {#archive}

Asking for Google's photos for a migration? Then start at [What you press](#press).

On a self-hosted appliance, the **Accounts** page offers it: press **Add an account**, open **More ways to connect** and choose **Export archive**. It asks for three things, and a fourth for Apple's export:

- **Which export**: Google Takeout, or Apple Data & Privacy (Experimental).
- **Where the export is**: **In a folder in the new account (Nextcloud or WebDAV)**, or **On this appliance's disk**.
- The folder, in a box whose name follows that choice. **Folder in the new account's files**: the folder as your files show it, from the top, such as `Exports/takeout-20260904`, or one `.zip` in it (see [Your export in your own Nextcloud](#own-nextcloud)). **Where the archive is**, for a disk: the folder you extracted the download into, or the `.zip` itself.
- For Apple's export, **How many parts did Apple give you?**, as [Getting it ready](#apple-ready) says. Choosing Apple also shows the [Advanced Data Protection](#apple-adp) line.

Then press **Add and test**. Testing does not move anything. For an export on a disk, it opens the archive and tells you what is in it; for an export in your new account's files, it says the export is counted when you review the migration, because the new account comes with a migration and until then there is nowhere to look. Either way, before anything moves, you learn:

- how many items,
- how many bytes,
- how many folders or albums,
- and **the range of dates the export covers**, so you can see at a glance whether it is the export you think it is.

Elsewhere, the **Accounts** page does not offer it: **Start a migration** reads Google's photos from the folder `Takeout` of the new account's files, and Apple's export from the folder `Apple-export`. [From Start a migration](#from-the-flow) describes that. An archive added here tells you what an export holds.

### Your export in your own Nextcloud {#own-nextcloud}

The export does not have to be on a disk. If the files you are moving to are in a Nextcloud, or on another server that offers your files over WebDAV, you can put the export there and we read it from that folder. Without a self-hosted appliance, this is the way to hand us an export.

**There is no need to unpack it.** Upload the `.zip` files exactly as Google delivered them, every part into the same folder. We read them where they lie, a few megabytes at a time, and never change them. If you already unpacked the export into that folder, that works too.

1. On **What moves?**, tick **Photos: from a Takeout export** under Google, and on **Where does it go?**, choose the Nextcloud or WebDAV account the photos go to. [From Start a migration](#from-the-flow) has the whole way.
2. Upload the `.zip` parts into the folder `Takeout`, at the top of that same account's files. Use the way you always add files, such as the Nextcloud website or its desktop app.
3. Open the migration and press **Review and start**. It counts what is in the export, before anything moves.

**Your photos arrive as ordinary files and folders.** What we write into your files is never a `.zip`: every album becomes a folder, a photo in no album goes into a folder for its year, such as `Photos from 2019`, and one file at the top lists everything the export knew about each photo. See [Where things land](#where-things-land).

This works only when the new account is a Nextcloud or a WebDAV account. An account that holds no files, or a JMAP account, cannot hand us the export: JMAP does not let us read a file in pieces, so **Where does it go?** offers only those two for the photos.

**The `.zip` files stay where you put them.** We only read them, so after the migration they are still in that folder, and they take up as much space in your account as the export itself. Once you have checked that everything arrived, delete them yourself.

## What moves {#what-moves}

Takeout writes each photo once for **every album it is in**, plus once more in a folder for its year — so a photo in three albums appears four times. We recognise that and carry it **once**, remembering every album it belonged to.

Beside each photo sits a small file holding what Google knew and the photo itself does not: a date you corrected by hand, a place you added, a description you typed. We read those and carry them with the photo.

**Edited photos and motion photos are carried as separate files, on purpose.** When you edit a photo, Google keeps your original and writes the edited version beside it — and Google Photos shows you the edited one. If we carried only one of the two, we would keep the version you never look at and lose the one you think of as your photo. So both travel, linked to each other. The same goes for the short video in a motion photo: it is a video, and folding it into the still would throw it away.

**This is why the count we show you is larger than the number Google Photos shows.** Three thousand photos can arrive as four thousand files. Nothing has been duplicated — the screen breaks the number down so you can see exactly what the extra ones are.

**Your albums come across; who you shared them with does not.** We carry each album as a folder, under the name you gave it — even where Google had to change it to write it to disk, because the album's own details still hold your spelling. What Google does **not** put in the export is the list of people an album was shared with. So **if you shared albums in Google Photos, note which ones before you delete anything, and share them again in your new account.** We cannot do it for you, and we would rather say so than let you find out later. Where the export shows that somebody had been in an album — a comment, for instance — we flag it, but treat that as a reminder rather than a complete list.

**Photos you deleted do not travel.** Google exports the bin like any other album if you leave it ticked. We recognise it and leave it behind, and the summary tells you how many were in it, so a count that looks short has a reason you can read.

### Where things land {#where-things-land}

- **Every album becomes a folder**, named as you named it, holding the photos that were in it. A photo you put in three albums is written into all three — that is what you expect to find when you open them, and it costs only the space.
- **A photo in no album lands in a folder for its year**, such as `Photos from 2019`, because that is the only place the export filed it.
- **A photo that is in an album is not also written under its year.** The year folders are Google's index of your library, not something you organised, and writing everything twice would double your storage for nothing.
- **Edited versions and motion clips sit beside their originals**, as separate files.
- **One file at the top lists everything the export knew** about every photo — the date you corrected, the place you added, the description you typed, the albums it was in — because a photo file has no place for most of that, and the export's download link expires. Its name starts with `export-archive-manifest-`; it is plain text and you can open it.

Nothing is written into the photos themselves yet: a date or place that only Google knew stays in that file for now.

### Doing it twice {#doing-it-twice}

Running the migration again with the same archive **changes nothing**: every file it would write is already there, and it says so. Pointing a later export at the same place **adds what is new and touches nothing else** — which is exactly what the every-two-months option is for.

**Nothing is ever removed because an export no longer mentions it.** A photo you deleted in Google Photos between two exports stays where we put it; so does one that a missing download part left out of the newer export. An export cannot tell us which of those happened, and we will not guess with your photos. If you want something gone, delete it where it landed.

## When the test reports a problem {#when-test-says}

If we cannot open the archive, we say so and why — most often because the download is incomplete, or one part never finished, or a part is missing from the sequence, or the file is a `.tgz` rather than a `.zip`. We read `.zip`: ask Google for that format, or extract the `.tgz` and point us at the folder.

**We will never tell you an archive is empty when what really happened is that we could not read it.** Those are different answers and you deserve the true one.

## Questions people ask {#questions}

**Can you just connect to Google Photos instead?** No, and neither can anyone else. Google closed the way programs used to read a person's photo library, so an export is the only complete route. iCloud Drive has never had one at all.

**Do I have to unzip it?** No. Point us at the `.zip` itself and we read it where it lies; nothing is extracted and nothing is written beside it. If you already unzipped it, point us at the folder instead — both give exactly the same result.

**My export came in twelve parts. Is that a problem?** No. Keep the twelve files together in one folder and point us at any one of them; we read them all. If one never finished downloading and the sequence has a gap, we say which part is missing rather than importing eleven twelfths of your photos. A part missing from the end leaves no gap we can see, so count the files against Google's download page before you start.

**Will this duplicate my photos?** No. A photo that Takeout wrote four times is carried once. The larger number you see on screen is edited versions and motion clips, each of which is a genuinely different file, and the screen says so.

**Can I do it again later with a newer export?** That is exactly what the every-two-months option is for. A later export overlaps the earlier one heavily; we add what is new and remove nothing — see [Doing it twice](#doing-it-twice).

**Where do the photos end up, exactly?** In a folder per album, with the photos that were in it; photos in no album in a folder for their year; and one file at the top listing everything the export knew about each photo. See [Where things land](#where-things-land).
