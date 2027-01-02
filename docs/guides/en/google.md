# Google — Drive, Gmail, Calendar, Contacts and Tasks

Connecting one Google account? What you need is in the first five parts. The rest follows, card by card.

## What you need {#before}

- The address of the Google account, and its password.
- The phone that belongs to that account. Google sometimes asks for a code.

Is the account somebody else's? [Send a link](#grant-link). They sign in themselves, and you do not need the password.

## What you press {#press}

1. Go to **Accounts** and press **Add an account**.
2. Choose the **Google account** card.
3. Under **Username**, type the address of the account.
4. Under **What this account will serve**, look at what is ticked. Google asks permission for that and nothing else.
5. Press **Connect with Google**.

Starting a migration? The same card and the same button are there.

## What you will see at Google {#at-the-provider}

Google opens in a window of its own, and asks three things.

- Which account. Choose the one you typed.
- Your password, and sometimes a code on your phone.
- Whether Ownpace may have access to the account. Are there tick boxes? Leave every one ticked, and continue.

Google sometimes describes the access as wider than Ownpace uses it. Ownpace only reads. It changes and deletes nothing in this account.

Then the window closes by itself. The page says that you are signed in, and tests the account.

## If it does not work {#if-it-fails}

- No window opens. Your browser stopped it. The page then shows a link to Google. Press that.
- You chose another account at Google. Nothing was saved. Press **Connect with Google** again and choose the right one.
- You unticked a box at Google. Nothing was saved then either. Press the button again and leave every box ticked.
- The page was opened inside another app, such as a chat or mail app. Open it in your usual browser.
- The test names a code you do not know. [When the test reports a problem](#when-test-says) says what each message means.

Still stuck? Press **Report a problem** in the menu.

## Stopping {#leaving}

You can always take the access away again yourself. You do that at Google, under the Google account's **Security** settings, in the list of third-party apps with access to the account. Ownpace can then no longer read the account.

Delete the account on the **Accounts** page as well. Then Ownpace no longer keeps the sign-in.

## Connecting {#connect}

From here on, everything is card by card, with what an administrator needs. The Microsoft equivalent of this guide is [the Microsoft guide](microsoft.md).

This guide is for the Google cards: the **Google account**, and the cards that each read one Google product. Google Calendar and Google Contacts are retired for new migrations, since the account carries both. Where this service has its own Google app, you press **Connect with Google** and approve at Google, and nothing on this page asks you to create anything. The steps to create an app of your own are at the end, under [With your own app](#own-app), for when you would rather use yours.

Migrating a whole Workspace with many accounts? Read [domain-wide delegation](#domain-wide-delegation) first. It replaces one consent per person per product with a single admin action, and it needs a Workspace administrator. How to withdraw an app password, a service account or an app of your own is said in those parts themselves.

Each card asks for the account's address, under **Username**, and for a **Refresh token**, which **Connect with Google** fills in: press it, choose the account at Google, and approve. The token lands in the field by itself, and the account is saved and tested in one go: the test reads it once, through exactly what a pass would build, before anything is copied.

The account that signs in must be the one under **Username**. Google offers that one first, and its screen also asks to share the account's email address, so that the two can be compared. If another account signs in, nothing is saved, and the page says which one signed in and which one you filled in. If Google does not say which account signed in, the page asks you before it saves anything. **Reconnect**, on the **Accounts** page, compares with the saved account in the same way: until that account has signed in, it keeps the sign-in it had. Was the account saved with a typing mistake, or under another address of the same account? Press **Reconnect**, fill in the right address under **Username**, and then press the button. That is possible while nothing has been copied. After that, only when Google says that both are the same account; if it does not, nothing changes, and the page says what you can do instead.

### Google account {#google}


Connecting this account for the first time? Start at [What you press](#press).
One Google account, one sign-in. The line under the card's name says what it carries on this service: calendars, contacts and tasks, or also mail and files. Where it says only the first three, mail and files come through the **Gmail** and **Google Drive** cards below. On the **Accounts** page those are under **More ways to connect**.

### Google Drive {#google-drive}

Connecting a Google account for the first time? Then read [What you need](#before) first.

The token asks for `https://www.googleapis.com/auth/drive.readonly`, and nothing else. A migration reads. The token this service receives cannot create, modify or delete anything in the old account's Drive, which is a stronger guarantee than a promise in a document — it is enforced by Google.

It is a **delegated** credential: it reads the Drive of the person who consents, including the shared drives that person can see. For a whole Workspace there is a second, opt-in path — **[domain-wide delegation](#domain-wide-delegation)**, at the end of this guide. Per-user tokens stay the default: smallest access, revocable per person, no admin needed.

A migration can start somewhere other than My Drive: a **shared drive** is named by its own id, and so is a **folder somebody shared with this account**. "Shared with me" is a view, not a folder, so its contents never appear under My Drive's tree; starting a separate migration at the shared folder is how such a folder is copied. Loose shared files, shared with you but not inside a folder, stay out of scope.

The choice is **Only one folder**, under **Files** on **What moves?**, for the Google account as for this card. Once the account is connected, paste the folder's address from Google Drive, whose id is read out of it, or press **Show shared drives and shared folders** and pick one: a read-only listing through the same connector a migration uses. The migration's page then says which folder its files are read from. The folder can change until the first file is copied; after that, another folder is another migration.

On the **Accounts** page, this card's form also has a **Root folder ID** field, which starts every migration of that account at the folder with that id.

#### Google Docs and other Google files {#google-docs}

**Google Docs, Sheets, Slides and Drawings** have no file to copy, only a rendering Google makes, and **What moves?** asks under **Files** what each kind should arrive as. Every choice asks Drive to render the document; nothing is converted here.

- Docs arrive as `.odt` (OpenDocument), `.docx` (Microsoft Office) or `.pdf`.
- Sheets arrive as `.ods`, `.xlsx` or `.pdf`.
- Slides arrive as `.odp`, `.pptx` or `.pdf`.
- Drawings arrive as `.svg` under both document formats, or `.pdf`.

**A Drawing is the odd one.** Drive offers a Drawing only PNG, JPEG, SVG and PDF — there is no ODG and no Office equivalent — so both document choices use SVG. It is the only vector form on offer, it opens in LibreOffice Draw and in Word, and a PNG would be a diagram nobody can edit again.

**Forms, My Maps, Sites, Jamboards and Apps Scripts have no export in any format.** No choice changes that; they are reported one by one with a reason that says so, rather than pointing at a setting that would not help.

The exported file lands under the document's name **plus the extension of whatever was rendered** — a Doc called "Voorbeeldtekst" arrives as `Voorbeeldtekst.odt`. **Each kind starts on a format you can edit.** That is Microsoft Office for Docs, Sheets and Slides, and SVG for Drawings. You can choose another format for each kind, or leave a kind behind. A kind you leave behind is not copied, and each file of it is reported by name. The last screen, **Check, then start**, says which format each kind arrives in. **Change the format** opens the same choice there. Where that screen names a kind you left behind, the choice is already open. The trade between the formats is editability: OpenDocument and Office keep a file editable, and PDF is a picture of the document rather than a document anyone can edit again.

### Gmail {#gmail}

Connecting a Google account for the first time? Then read [What you need](#before) first.

**A large mailbox takes days.** Google lets a Gmail mailbox be read at up to 2.3 GB a day. This service keeps copying until all of it is in, and your old account works as usual meanwhile.

**The scope is `https://mail.google.com/`, and there is no narrower choice.** Ownpace reads Gmail over IMAP (XOAUTH2 at `imap.gmail.com:993`), and that is the only scope Google's IMAP endpoint accepts — the granular `gmail.readonly` scopes belong to the REST API and are refused at the IMAP door. The scope reads as full mail access; this service never writes through it (the connection to the old account has no write path, and a migration never goes to Gmail), but unlike Drive's `drive.readonly` that is a property of this service, not one Google enforces. It is stated here because pretending otherwise is a lie an audit finds in a minute.

**A Drive-consented token will not work.** A refresh token carries the scopes it was consented with, and one minted for `drive.readonly` answers `invalid_scope` the first time a mail token is requested. **Connect with Google** on the Gmail card asks for the mail scope.

For a **personal** account only, the **App password** field, under **Use an app password instead**, can stand in for the consent. Read [the section on it](#app-password) before choosing it: Google recommends against it, it needs 2-step verification, it does not exist on a Workspace account, and it is the wider credential rather than the narrower one. **Entering both changes nothing** — the consent wins whenever it is complete, so an app password left behind from an earlier attempt cannot quietly take over.

#### A personal Gmail account can use an app password — and Google would rather you did not {#app-password}

For **mail only**, and only on a **personal** Google account, there is a shorter road: an **app password**. Open **Use an app password instead**, paste it into **App password**, and press **Check the sign-in** rather than **Connect with Google**. Everything else about the migration is identical: same folders, same messages, same duplicate-detection.

**Google recommends against app passwords, and so do we.** That is not a formality:

- an app password **opens the whole mailbox**, where a consented token opens the one thing it was consented for. It is the wider credential, not the narrower one;
- it needs **2-step verification** on the account before Google will create one at all. Without 2SV there is no app-password screen to find;
- **it does not exist on a Workspace account** — administrators can withdraw it, and Google has been removing it. If the account is in a Workspace, use **Connect with Google** instead.

The one real advantage, and the reason this path is offered at all: **withdrawing it is theirs alone.** One row in the account's own app-password list, deleted, and the access is gone — without touching Ownpace, without an administrator, and without deleting an OAuth client that other migrations may be using. For somebody lending their personal mailbox to a migration for a fortnight, that is worth something real.

If it is used, the daily download ceiling is **exactly the same** — Google enforces it on the IMAP endpoint, not on the credential — so nothing about throughput changes either way.

### Google Calendar {#google-calendar}

Connecting a Google account for the first time? Then read [What you need](#before) first.

**Retired for new migrations.** The **Google account** card carries calendars, and **Start a migration** asks Google for only what you tick. This card stays on the **Accounts** page, under **More ways to connect**, for accounts added with it, which keep working, and **Start a migration** offers such an account where Calendar is all you tick from Google.

Google still speaks the protocols this service already implements, so this is the ordinary CalDAV connector aimed at Google's calendar endpoint, with one difference: **Google's DAV endpoints take OAuth only**, so requests carry a token minted from your refresh token instead of a password.

The token must be consented with the calendar scope, `https://www.googleapis.com/auth/calendar`. A token consented for Drive, mail or contacts answers `invalid_scope` here. Google Tasks are not on Google's CalDAV: the **Google account** card reads them, with `https://www.googleapis.com/auth/tasks.readonly`.

### Google Contacts {#google-contacts}

Connecting a Google account for the first time? Then read [What you need](#before) first.

**Retired for new migrations**, as Google Calendar is: the **Google account** card carries contacts, and a saved Google Contacts account is offered where Contacts is all you tick from Google.

The same, for contacts: the ordinary CardDAV connector aimed at Google's contacts endpoint, which also takes OAuth only.

The token must be consented with the contacts scope, `https://www.googleapis.com/auth/carddav`. A token consented for Drive, mail or calendars answers `invalid_scope` here. One consent can carry several scopes, which is what the **Google account** card asks for.

### Somebody else's account: send them a link {#grant-link}

If the account belongs to a colleague, a family member or a client, the honest way to get this token is **not** to ask them for their password, and not to sign in to their account yourself and copy the token out of the browser. Being with them while they sign in themselves is fine: on the phone, or at the table. Open the person on the **Migrations** page, press **Create link**, and send them the link yourself. It is one link for all of their migrations: they sign in to each Google account of theirs once.

They open it, see who is asking and exactly what will be read, sign in to Google on Google's own page, and press one button per account. The token goes straight into each of their migrations that reads that account. **You never see it, and neither does anyone else** — it is stored encrypted against those migrations, and not against the connection, so it gives nothing away about any other account.

You choose how long they can connect through the link. That is a day, a week or a month. The same link is also their own page, with how far the copying is, for ninety days from the day you make it. If Google ends the sign-in, the link asks for that account again. You can revoke the link at any moment. If it goes astray, revoke it and make another.

**We never send the link.** You do, however you normally reach that person. Ownpace never learns their address, which means Ownpace cannot leak it.

### Domain-wide delegation: one administrator action instead of a consent per person {#domain-wide-delegation}

A Workspace admin can authorise a **service account** to impersonate users, once, for an enumerated list of scopes. Use it when per-user consent ceremonies do not scale; skip it for a handful of accounts. **Read the width before choosing it: the key can read every user in the domain for the authorised scopes.** Each migration still names exactly one account (the subject); what widens is the credential, not any migration.

1. **Create a dedicated service account** (IAM → service accounts) in any Google Cloud project — no roles, nothing else on it. Its only job is this migration.
2. **Generate a JSON key** (keys → add key → JSON). This file is now the most sensitive secret in the migration; treat it like one.
3. **Authorise it in the Admin console**: Admin → Security → Access and data control → API controls → **Domain-wide delegation** → add the service account's client id with ONLY the scopes the chosen products need — never a superset "to be safe":

   - Drive: `https://www.googleapis.com/auth/drive.readonly`
   - Gmail: `https://mail.google.com/`
   - Calendar: `https://www.googleapis.com/auth/calendar`
   - Contacts: `https://www.googleapis.com/auth/carddav`
   - Tasks: `https://www.googleapis.com/auth/tasks.readonly`

4. **Enter it**: answer **Yes** to **Is this a company account with an administrator?**, paste the whole key file into **Service account key**, and state each migration's account under **Username**. On the **Accounts** page the field is in plain view. The refresh-token fields stop being required; the refusals will say so if something is missing.
5. **Revoke at cutover.** Delete the Admin-console delegation entry (and the key) when the migration finishes — the credential's lifetime is the migration's, and this step is as much part of the move as step 3.

## What moves {#what-moves}

**What happens to labels.** Gmail's IMAP surface presents each label as a folder, and those are copied as folders. It also presents three views that hold other folders' messages again: All Mail, Starred and Important. Ownpace leaves Starred and Important out, and reads **All Mail last**, after INBOX, your labels, Sent and Drafts. Each view is recognised by Google's own `\All`/`\Flagged`/`\Important` attributes, which survive localisation. Mail is recognised by its Message-ID and **copied once**, into the folder where a pass first sees it, so All Mail adds only what no other folder carried: mail you **archived without a label**, which is what Gmail's own Archive button makes, and mail under a label you hid from IMAP. That mail lands in a folder called **Archive** in the new account, the server's own archive folder where it has one. Up to and including alpha.19 it was not copied at all; a migration started earlier copies it on its next pass, which reads All Mail whole once and takes longer for it. A message carrying several labels is copied once and is not reported as a move. Trash and Spam are excluded from the copy by default like every other IMAP account, while the bin is still read for deletion evidence. A label you give a message after it was copied can still surface in the **Moves** queue as a report of a placement in the old account, which is information, not action.

**Mail you archive after it was copied** stays where it was copied, usually the inbox of the new account. Archiving is not deleting, so it is never offered as a deletion, and it is not a move you need to decide on, so it does not reach the **Moves** queue. To have it in Archive in the new account, drag it there yourself.

**An email you are still writing.** A draft is copied once nothing in it has changed for a day. With **Sync now** it goes along at once, as it is then.

**Counted from Gmail itself.** **Review and start** shows, beside what will be copied, how many messages Gmail itself counts in All Mail, Spam and Trash aside. **Check the migration** compares against Gmail's own count, not only against what Ownpace recorded, so a message Gmail holds and no pass copied fails the check. It counts only mail that arrived before the last completed pass started, so mail that arrived since never fails it, and it counts one message per Message-ID, as the copy does. It leaves out a draft that still waits. A migration of only the last 90 days counts only the mail inside those 90 days, as that is all it copies. Mail you chose to leave behind is counted as accounted for, so it never fails the check either. If you hid All Mail from IMAP in Gmail's settings, show it again (Settings, Labels, All Mail, Show in IMAP): without it, archived mail cannot be read and the check cannot count. After the switch, once you have deleted the Google account or withdrawn Ownpace's access, Gmail can no longer be asked: the check then counts against Ownpace's own record of what was copied, and says so on the screen.

**An event that is in two calendars**, for example the team's and your own, is in both in the new account too.

### A new address, when yours cannot come with you {#new-address}

An address ending in `@gmail.com` or `@googlemail.com` belongs to Google, so it cannot come with you. When the old account has one, **Start a migration** shows a step, **Your new address**, where you say which address replaces it. Contacts that list the old address get the new one first and keep the old one, so old mail still finds the person. Events and tasks you organised list you at the new address, so you can still change them. The **Sharing checklist** suggests the new address for you. Your mail is never changed: every message stays exactly as it was sent. Nobody is sent anything. You can change the new address afterwards, on your page.

**Events that are already over keep the old address**, as a record of what happened, and so do tasks that were already completed or cancelled; the rest get the new one. An event is over when it, or for a repeating event its last occurrence, ended before the migration started, and a task when it was done by then. A task you finish later keeps the new address.

**Names that Drive allows and a folder elsewhere does not.** Two files in one Drive folder may have the same name. Both come along. The oldest keeps the name, and the next gets a number (`scan.pdf`, `scan (2).pdf`). Two folders of one name in one place become one folder, with the files of both. A file with the name of a folder beside it gets a number too, as in `Notes (1)`. And a slash in a folder's name becomes a dash. *Tax 2024/2025* arrives as *Tax 2024-2025*.

### What a Drive migration does not do yet {#drive-not-yet}

Stated here rather than discovered:

- **No incremental delta.** Every pass lists every folder. The second pass still copies nothing that is already there — it costs a listing, not a re-copy.
- **Deletions are never taken from Drive's removed signal.** Google sets it for losing access and for sharing changes, which are not deletions. What a pass DOES read is the owner's **bin**: a file found trashed is a deletion the owner performed, reported at once with positive evidence, and the Deletions queue may offer removing the copy in the new account on it. An emptied bin falls back to absence-counting.
- **A moved or renamed file leaves the old copy in the new account.** It is detected and reported; making the new account follow it is an action you approve from the Moves queue, per file or for all of them with one press. Leaving all the old copies where they are takes one press there too. Every file is recognised by its Drive id, so renaming one is reported as a move, never as a deletion, also when it changed meanwhile.

### Google Photos, and the device backups {#photos}

**Photos are not copied, and the reason is Google's, not ours.** Since 31 March 2025 the Photos Library API no longer lets a third-party application read a person's library: an app may see only the items it uploaded itself, or items the person picks by hand in Google's own picker, one selection at a time. A complete, unattended copy of a photo library through the API is therefore not possible for any product, and a connection that offered it would be promising something Google refuses. The complete route Google leaves open is **Google Takeout** — the person exports their library as an archive — which is a snapshot to download rather than an account to read, and so a different kind of migration than the account cards on this page. The **Export archive** card reads a Takeout of Google Photos: [the archive guide](archive.md) says how to ask Google for one, and where it has to be for the card to read it. On **Start a migration** it is the **Photos: from a Takeout export** tick box under Google: see [From Start a migration](archive.md#from-the-flow).

**And the obvious hope does not rescue it.** Google publishes a Data Portability API for people in the European Economic Area, the United Kingdom and Switzerland, built to satisfy the Digital Markets Act, which sounds like exactly the answer. Its full list of scopes was read on 4 September 2026, and again on 28 September 2026, when it held 73: **Google Photos is not among them**, nor is Drive, Gmail, Contacts or Calendar. What it carries is search and activity history, Chrome, Maps contributions, Play and YouTube, and since December 2025 Pixel and Nest data too. The two scopes that look like photos are not: one is what you posted on Maps, the other is Street View uploads. So a photo library now has two separate reasons to be out of reach, and Takeout is not a workaround while something better arrives — it is the only complete route there is.

**Device backups** (the "Back-up van apparaat" line in Google's storage overview) are Android's own app-and-settings backups, readable only by an Android device signing in. They are not data this service can or should read, and they stay where they are.

That is why the measured Drive figure on a connection matches Google's own Google Drive line and not the storage total: photos, backups and Gmail are counted by Google under their own headings, and Ownpace measures each face it can reach under its own.

## When the test reports a problem {#when-test-says}

- **`accessNotConfigured`**, naming an API: the Google Cloud project behind the app has that API switched off. Google's sentence names the API and links the exact page, and the test shows that sentence rather than the XML it arrives in. Where this service's app is used, that is a setting of this service: tell whoever runs it. With [your own app](#own-app), switch it on in your project.
- **`invalid_scope`**: the refresh token was consented for another Google product. Connect again from the card you are on.
- **`unauthorized_client`** with a service account key means step 3 of [domain-wide delegation](#domain-wide-delegation) is missing or lists the wrong scope — the error names the client id and scope to add. An `invalid_grant` there usually means the subject is not a user in the domain.
- **`invalid_grant`**: the refresh token has died. **Treat the refresh token as a password.** It grants read access until it is revoked, and it does not expire on its own. It does die if:

  1. the account's password changes;
  2. the account's administrator removes the app's access;
  3. it goes six months unused.

  Each produces the same `invalid_grant` from Google, and the test's message lists these causes along with the two that concern the app, below. Connect again to mint a new one. Where this service's app is used and a new token keeps dying within days, that is the app, not the account: tell whoever runs it. With [your own app](#own-app), two more causes are yours to check, and the first recurs every week: the app is External and still in Testing (see [whose Google account is it?](#own-app-whose-account)), or its OAuth client was deleted.

## With your own app {#own-app}

This is what you do once, in **your own** Google Cloud project, to let Ownpace read a Google account with a client of your own. It ends with two values — client id and client secret — that go in the **Use your own Google client** fold, under **Connect with Google**.

**The same model as for Microsoft, for the same reasons.** The app registration lives in **your** project, registered by you; the credential never leaves your custody; and revoking it is yours — delete the OAuth client and every token dies. **Connect with Google** runs the consent for you against your own client: it opens Google's consent screen with your client ID and secret, and fills the refresh token in for you.

### Start here: whose Google account is it? {#own-app-whose-account}

This one answer decides whether you see security warnings at all. **Get it wrong and everything still works, but with banners, a test-user list, and a token that quietly dies every seven days.**

**A Workspace account, and you are migrating it inside its own organisation.** Choose **Internal** at the consent screen step below. Google skips verification entirely: no "Google hasn't verified this app" warning, no test-user list, no token expiry. This is most readers, and it costs nothing.

**A personal Google account** (`@gmail.com`), or a Workspace account being read from a different organisation. Choose **External** — you have no other option — and then **set the publishing status to Production**. You will see an unverified-app warning once, and click through it. Do **not** leave the app in Testing: Google expires refresh tokens after **seven days** in that state, and a migration that runs for months will fail every week with `invalid_grant`, long after anyone remembers setting it up.

### 1. The project and the API {#own-app-project}

1. [Google Cloud Console](https://console.cloud.google.com/) → create a project (or pick one).
2. **APIs & Services → Library →** enable the API behind every face this client will serve. Each is a separate switch, and a switch left off refuses the first request with `accessNotConfigured`.

   - Files: **Google Drive API**, for every Drive request.
   - Calendar: **CalDAV API**. Google's CalDAV endpoint is a Cloud API like any other. Enable **Google Calendar API** beside it: this service can then tell which calendars somebody else shares with you, and [leaves those to their owner](start.md#shared-calendars); and it can read [who your own calendars are shared with](start.md#calendars-you-share). Without it, every calendar is copied, and the Sharing checklist says that their sharing was not read.
   - Contacts: **Google Contacts CardDAV API**, the same, for CardDAV.
   - Mail: **Gmail API**. IMAP itself needs no API; with this on, the `https://mail.google.com/` scope is listed in the consent screen's scope picker instead of having to be pasted in by hand.
   - Tasks: **Google Tasks API**. Google's tasks are not on its CalDAV; the Tasks face reads this API.

A Google account connection whose consent had gone through cleanly has been refused at Test with "CalDAV API has not been used in project … before or it is disabled" — nothing before that point had said the API existed.

### 2. The consent screen {#own-app-consent-screen}

**APIs & Services → OAuth consent screen.**

You made this choice [above](#own-app-whose-account). To restate it in the console's own words:

- **Internal** if the account is in the same Workspace organisation — the right answer for a migration, and it skips Google's verification review entirely.
- **External** only if the old account is a personal Google account. Then **set the publishing status to Production** and accept the unverified-app warning. Leaving it in Testing caps you at 100 test users, requires adding the account as a test user, and — the one that actually hurts — **expires every refresh token after seven days**.
- Add the scopes of the products you will read, from the lists above. Add nothing else: an unnecessary scope is a permission somebody has to justify later.

### 3. The OAuth client {#own-app-client}

**APIs & Services → Credentials → Create credentials → OAuth client ID.**

Pick **Web application** and add an authorised redirect URI: the form shows the exact value to register when you press **Connect with Google** with your own client, so a mismatch is visible before Google refuses it. It ends in `/api/migrations/google/callback`. The redirect exists only to obtain the refresh token once; migrations use the refresh token directly from then on.

Copy the **client ID** and **client secret**, open **Use your own Google client** under **Connect with Google**, enter both, and press **Connect with Google**.

### 4. The refresh token, by hand {#own-app-token}

**Connect with Google does this step for you**, for an account you can sign in to yourself. Manually, using Google's own [OAuth Playground](https://developers.google.com/oauthplayground/), after adding `https://developers.google.com/oauthplayground` as a second redirect URI on the client:

1. Gear icon → **Use your own OAuth credentials** → paste the client ID and secret.
2. In the scope box on the left, enter the scope of the product you will read → **Authorize APIs**, and sign in as the account being migrated.
3. **Exchange authorization code for tokens.** Copy the **refresh token** into the form's **Refresh token** field.

The playground is a convenience, not a requirement. Any OAuth2 authorization-code flow against your own client works, as long as it asks for `access_type=offline` — without that Google returns an access token only, which expires in an hour and cannot be renewed.
