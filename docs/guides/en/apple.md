# Apple (iCloud) — mail, calendars and contacts with one password

Connecting one Apple account? What you need is in the first five parts. The rest follows.

## What you need {#before}

- The address you sign in to iCloud with.
- An app-specific password. That is not your Apple Account password. You make it yourself at Apple, and [What you will see at Apple](#at-the-provider) says how.
- A device Apple can send a code to.

Is the account somebody else's? Then read [If the account is somebody else's](#somebody-else).

## What you press {#press}

1. Go to **Accounts** and press **Add an account**.
2. Choose the **Apple account (iCloud)** card.
3. Under **Username**, type your iCloud address.
4. Under **App-specific password**, paste the password Apple showed you.
5. Press **Add and test**.

The test says what it found for each part: mail, calendars and contacts. Starting a migration? The same form is there.

## What you will see at Apple {#at-the-provider}

There is no button to connect with Apple, because Apple does not offer one. So you make a password yourself that is for Ownpace alone.

1. Sign in at [account.apple.com](https://account.apple.com). Apple asks for a code on one of your devices.
2. Choose **Sign-In and Security**, and then **App-Specific Passwords**.
3. Make one, and give it a name you will recognise later, such as Ownpace.
4. Apple shows the password once. Copy it at once.

## If it does not work {#if-it-fails}

- The test says the password is of the wrong kind. Then you typed your Apple Account password. Typing it more carefully does not help. Make an app-specific password and paste that.
- You lost the app-specific password. Apple does not show it again. Revoke it at Apple and make a new one.
- It worked, and now it does not. Did you change your Apple Account password? Then Apple revoked every app-specific password. Make a new one, and press **Replace credentials** on the **Accounts** page.
- The test reports something else. [When the test reports a problem](#when-test-says) says more.

Still stuck? Press **Report a problem** in the menu.

## Stopping {#leaving}

You revoke the app-specific password at account.apple.com → **Sign-In and Security** → **App-Specific Passwords**, and nowhere else. That touches this one password alone. Your Apple Account password stays as it is, and every other app keeps working.

Delete the account on the **Accounts** page, and the copy at Ownpace is gone. At Apple the password stays valid until you revoke it there.

Revoke it as soon as the migration is finished.

## Connecting {#connect}

From here on, the same in more detail, with what comes with it when you start a migration. An Apple migration authenticates with **one app-specific password**. There is no consent screen to click, and that is a fact about Apple rather than a gap in this service — [the reason](#no-button) is below, because it is the first question everybody asks.

### 1. Make an app-specific password {#app-password}

**Do not use your Apple Account password.** Every Apple Account has two-factor authentication, and a two-factor account's own password is **refused by IMAP, CalDAV and CardDAV by design**. It is not the wrong password; it is the right password of a kind that cannot be used here, and retyping it more carefully will never work.

1. Sign in at [`account.apple.com`](https://account.apple.com).
2. **Sign-In and Security** → **App-Specific Passwords**.
3. Generate one and label it something you will recognise later — `Ownpace`.
4. Apple shows it **once**, in the form `abcd-efgh-ijkl-mnop`. Copy it now; there is no way to see it again, and the remedy for a lost one is to revoke it and make another.

### 2. Add the account {#apple}


Connecting this account for the first time? Start at [What you need](#before).
On **Which account are you leaving or moving?**, tick **Apple iCloud**. On **Connect your accounts**, its form has two boxes:

- **Username** — your iCloud address, `you@icloud.com`.
- **App-specific password** — paste what Apple showed you.

Press **Check the sign-in**. On the **Accounts** page the same form is under **Add an account** → **Apple account (iCloud)**, with **Add and test**. The test asks each face at its own host — calendars at `caldav.icloud.com`, contacts at `contacts.icloud.com`, mail at `imap.mail.me.com` — and reports what it found, per face, with counts. A face it could not measure says **why**, on the card, rather than showing a bare `?`.

### Why there is no Connect with Apple button {#no-button}

Google, Microsoft and Dropbox connections offer a one-click consent button. The Apple card does not, and the difference is not effort.

**Apple publishes no OAuth scope for Mail, Calendar, Contacts, Reminders or iCloud Drive to anybody outside Apple.** There is no consent screen to send you to, no token to receive, and nothing for a button to do. This is not a permission we have yet to request or a verification we have yet to buy — the scope does not exist for third parties at all.

**Sign in with Apple is a different thing, and it does exist here.** If this service offers it, you can sign in here with your Apple Account. That grants a name and an email address: an identity, not a mailbox. It reaches none of your data, and it is not a substitute for the connection above. Both can be true at once and often confuse people: the button on the sign-in screen is about **who you are**; the password on this page is about **what may be read**.

## If the account is somebody else's {#somebody-else}

If the account belongs to a colleague, a family member or a client, you do not need their password. In **Start a migration**, under **Who signs in to the accounts?**, choose **They do, with a link**. Fill in the server and the account, leave the password out, and press **Save for** *them*. They type the password themselves, on the page your grant link opens: it names the server the password is checked with, tests it before anything is stored, and no screen shows it again, not to you either. Five wrong passwords lock that account on that link; a new link starts again. They need an app-specific password, made at account.apple.com as [step 1](#app-password) says, not their Apple Account password; the page shows them the same steps. It is checked with Apple's own server.

## What moves {#what-moves}

Mail, calendars and contacts, whichever you tick, and the few reminders another app can read. Not iCloud Drive.

What one Apple connection carries:

- **Mail**: yes, over IMAP at `imap.mail.me.com:993`.
- **Calendars**: yes, over CalDAV at `caldav.icloud.com`.
- **Contacts**: yes, over CardDAV at `contacts.icloud.com` — a **different host**.
- **Reminders**: only lists that were never upgraded to the new Reminders (iOS 13 and macOS Catalina and later); see [What Reminders bring](#reminders).
- **iCloud Drive**: **no**. There is no API. See [Files](#files).

You do not type any of those hosts. They are Apple's published values, recorded in this service with the address and the day they were read, and the card fills them in.

### What Reminders bring {#reminders}

**Most reminders cannot be read, by Ownpace or by any app but Apple's.** Since iOS 13 and macOS Catalina, the Reminders app offers to upgrade your lists, and an upgraded list leaves iCloud's calendar server for a store that only Apple's own apps read. Nearly every iPhone has made that upgrade, and it cannot be undone. What the calendar account still holds, a list that was never upgraded or a task list from another calendar app, is read as described below. To take upgraded reminders along, copy them by hand, or share them from the Reminders app into another app first.

Apple's Reminders are `VTODO` objects living on the same CalDAV host as your calendars, so one credential reaches both — but they are **not** events, and this service does not pretend otherwise. Tasks are their own kind of data, kept apart from events. Filing a reminder as a calendar event would produce something that looks copied and is wrong.

That means the new account must also keep tasks. A CalDAV account that advertises only `VEVENT` in its `supported-calendar-component-set` cannot take them, and nothing finds that out before the first pass: its test counts the task lists it has, and cannot tell whether it takes tasks. In the pass, each task is refused as it is written, and listed under **Failures** with a sentence that names what was written and what the new account takes. For tasks, choose an account that keeps task lists, such as a Nextcloud.

### Files: iCloud Drive, and why it is a no rather than a ? {#files}

The Apple card shows **Files: no**, with a sentence — never a `?` and never an empty tick box. The distinction matters: a `?` means we could not find out, a **no** means we found out, and the answer is no.

**Apple publishes no API for iCloud Drive — to anyone, not just to us.** There is no endpoint, no scope and no documented protocol a third party could implement. Unlike Google Drive, OneDrive, Dropbox and Box, all of which this service reads, iCloud Drive's contents cannot be reached from the account.

The only route to those files is **your own Data & Privacy export** at [`privacy.apple.com`](https://privacy.apple.com), which Apple hands to you as a download link. It is a different shape of thing entirely: an archive with a date on it, not a live account.

**Experimental.** We read iCloud Drive and iCloud Photos from that export. Turn **Advanced Data Protection** off before you ask for it, or Apple leaves both out. The [archive guide](archive.md#apple-privacy) has the steps, and what is not proven yet.

### What Apple's export actually gives you {#export}

From Apple's own request flow and its support page [HT102208](https://support.apple.com/102208) (published 24 April 2026), read on 4 September 2026 — so this is measured rather than repeated. There are **two different routes**, and people confuse them:

**Request a copy of your data** — the download. You tick categories, Apple verifies the request came from you, and then puts the files on your Data & Privacy page. Two clocks:

- **up to seven days** to prepare, which is the verification period;
- a download window that ends on the **"Available until"** date on your own request page. Use that date, not a number of days: the fourteen days often quoted did not match the one request we have watched ([the archive guide](archive.md#apple-deadline) has the detail). After that date Apple deletes it from that page and you request it again from scratch.

The maximum file size is your choice — **1, 2, 5, 10 or 25 GB** — and Apple splits the data into parts no larger than that.

What comes back, in Apple's own description:

- **photos, videos and documents in their original formats** — the part that matters, and why the export is the answer for iCloud Drive;
- **contacts, calendars, bookmarks and mail as `.vcf`, `.ics`, `.html` and `.eml`** — ordinary interchange formats, not an Apple-only container;
- notes and reminders, which live in iCloud alongside them;
- app usage and activity as spreadsheets or `.json`, `.csv`, `.pdf`.

**The dates carry no time zone.** In the one export we have opened, the dates in Apple's list of files had none, and they read as US Pacific time, not the time where its owner lives. So we take each file's date from the `.zip` itself: a file may be dated a few hours off, never days.

Apple is unusually direct about what this is for: asked whether you can move the data to another provider, its answer is "Yes. We provide your data in industry-standard formats designed to be easy to import into other services."

### What the export does not contain, and one thing to check {#export-not}

- **Messages.** iMessage and SMS are encrypted on your device and cannot be read by anyone without your passcode. They are not in the export, and no migration can carry them.
- **Purchased apps, books, films, TV or music.** You get the list of what you bought; the content itself is re-downloadable from the store instead.
- **Some fields are masked.** Apple masks certain information in the files it hands over — card and bank details, device identifiers and **email addresses** — as fraud protection. Whether that masking reaches the contact cards themselves is **not something to assume in either direction**: it would make the `.vcf` files useless for the portability Apple describes above, so it most likely applies to the activity and transaction data. Check your own export before planning a contacts move around it.

### Two limits worth knowing before you start {#export-limits}

- **It is not available everywhere.** Apple says access to this feature varies by country and region. If the option is not on your Data & Privacy page, it is not offered where you are.
- **You cannot re-request a category while one is in flight.** To ask again for something you already requested, wait until the current request finishes and has been removed from the page. That matters if you want a second, later export to catch what changed.
- If your Apple Account is **managed by a school**, the administrator has to permit you to sign in to the Data & Privacy page before any of this works.

A **recurring** schedule does exist, and it is narrow: in the European Union, the United Kingdom and Japan you can schedule a repeating download — daily for 30 days, or weekly for 180 days — for **App Store information and app-install and push-notification activity**. Nothing in iCloud can be scheduled, so an export of your Drive or Photos is a one-off you request again by hand.

**Transfer a copy of your data** — the second route: a direct hand-off to another service with no download in between. Apple currently offers it for **iCloud Photos → Google Photos** and **Apple Music playlists → YouTube Music**, and nowhere else. If your photos are going to Google, that route is simpler than anything this service can offer; if they are going anywhere else, it does not apply. Transfers run in both directions and their status shows on the same Data & Privacy page.

### Which route you actually want {#which-route}

If you are moving **mail, calendars, contacts or reminders**, use the connection above — it is live, it is incremental, and nothing waits a week. The export's unique value is exactly the two faces the connection cannot reach: **iCloud Drive and Photos**.

If somebody tells you iCloud Drive can be migrated automatically, ask which API they used.

**One thing that is easy to misread.** Apple does publish a data-portability API for people in the European Union, built for the Digital Markets Act and open to services you authorise. It would be reasonable to assume that is the answer here. It is not: as of 4 September 2026 that API carries **App Store data** — your purchase history and app downloads — and no iCloud content at all. Apple built the mechanism and pointed it somewhere else. Whether it is ever widened to iCloud is a regulatory question rather than a technical one, and nothing here waits on it.

### What is measured, and what is reasoned {#measured}

This service does not guess a server address or a provider's behaviour — it measures them, or says it has not. So it is worth being plain about which sentences above are which.

- The **hosts and ports** are Apple's published values, recorded with the day they were read.
- The **absence of an iCloud Drive API** and the **absence of a data OAuth scope** are read from Apple's developer documentation: they are absences, which is exactly the sort of claim that must be re-checked rather than assumed to stay true.
- The **behaviour of a live iCloud account** — whether the app-specific password is accepted with the dashes Apple displays, whether Apple wants the local part or the whole address as the username, and what the face counts come back as — is **not yet measured**. A supervised run against a real account is what turns those from reasoned into measured. Until it has been done, treat this page as accurate about Apple's design and unproven about Apple's servers.

## When the test reports a problem {#when-test-says}

If you type your account password by mistake, the connection test says so in these words rather than passing Apple's rejection through: it explains that the password is the wrong kind, not wrong, and says where to make the right one. That sentence exists because Apple's own error (`AUTHENTICATIONFAILED`) tells you something true and useless. Make an [app-specific password](#app-password) and paste that instead.
