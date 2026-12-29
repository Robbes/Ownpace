# Soverin — mail, calendars and contacts in one account

Connecting one Soverin mailbox? What you need is in the first five parts. The rest follows.

## What you need {#before}

- The email address of your Soverin mailbox.
- Its password. If Soverin offers you an app password, use that.

Do you have Soverin Suite, or do you want it? Then read [Personal or Suite](#kind) first.

Is the account somebody else's? Then read [If the account is somebody else's](#somebody-else).

## What you press {#press}

1. Go to **Accounts** and press **Add an account**.
2. Choose **Destinations**, and then the **Soverin** card.
3. Under **Username**, type the address of your mailbox.
4. Under **Password**, type the password.
5. Press **Add and test**.

The servers are filled in already. Leave them as they are. The test writes nothing, and says what your mailbox carries.

Starting a migration? Then choose **Add Soverin** on **Where does it go?**. The same form is there.

## What you will see at Soverin {#at-the-provider}

Nothing. Soverin has no button to give permission, so you do not go there. You type the address and the password here, and Ownpace signs in with them.

Would you rather not type your mailbox's password? Then see at Soverin whether you can make an app password. That is a password for Ownpace alone, and you revoke it later.

## If it does not work {#if-it-fails}

- The test says the server did not accept the sign-in details. Check the address and the password.
- Calendars work and mail does not, or the other way round. Then this password does not cover the whole account. The test says what it found for each part.
- No answer comes. The test waits twenty seconds and then says so. Try again.
- The test reports something else. [When the test reports a problem](#when-test-says) says more.

Still stuck? Press **Report a problem** in the menu.

## Stopping {#leaving}

Delete the account on the **Accounts** page. Then the copy of the password at Ownpace is gone.

At Soverin the password stays valid. Revoke the app password there, or change the mailbox's password. Only the account holder can.

A migration is deleted under **Migrations**. What was already copied stays at Soverin.

## Connecting {#connect}

The **Soverin** card is one account for a Soverin mailbox of either kind: a personal mailbox, or a mailbox with a Soverin Suite licence. You do not choose which: the test finds out, and says what the mailbox carries. A personal mailbox carries mail, calendars, contacts and task lists. Files are not among them: only a Suite licence adds file storage, and this service does not write files to Suite yet. This service signs in with the mailbox's address and password; there is no consent button.

### Soverin {#soverin}

Connecting this account for the first time? Then start at [What you press](#press).

What to have ready, in more words:

- Your Soverin account: the email address and the password. If Soverin offers you an app password, it goes in the same box.
- Whether mail moves too. Only then is the mail server needed; calendars and contacts need none.

On **Where does it go?**, choose **Add Soverin** under **A new account**, in each row whose data goes there: email, calendars, contacts or tasks. One form adds the account for all of them. Its servers are filled in already, folded under **Server settings (filled in for Soverin)**, with the line **Pre-filled from Soverin’s published settings, read …. Test checks them.** They are the values Soverin publishes, not measured ones: the test measures them.

- **Host**: `caldav.soverin.net`, the server for calendars and contacts.
- **Port**: `443`.
- **Mail server**: `imap.soverin.net`. Only needed if this account will also receive mail.
- **Mail port**: `993`.

Leave them as they are, unless Soverin gives you other values. If mail moves, keep **Mail server** filled in: the test saves the account with what the boxes hold. Then fill in yourself:

1. **Username**: your Soverin email address.
2. **Password**: that account's password, or an app password if Soverin offers you one.
3. Press **Check the sign-in**.

There is no box for SSL/TLS: this service always uses it, for calendars and contacts and for mail. Leave **DAV base URL** empty: Soverin serves calendars and contacts at the root of that host. When the test fails on a server, **Server settings** opens by itself.

The test writes nothing. It signs in to the calendars and also measures each part of the account on its own: what the account carries follows **Carries:**, and what it found follows **Found:**. Whether one app password works for mail as well as for calendars and contacts is not certain: the test says so per part. If one part is refused and the other is not, that password does not cover the whole account.

The test also finds which kind of mailbox this is, and says it before **Carries:**:

- **Soverin (personal). Carries: Email · Calendar · Contacts · Tasks** — Soverin's own server answered for this mailbox and listed its calendars and address books. Under it: **Files: A personal Soverin mailbox has no file storage; a Soverin Suite licence adds it.**
- **We could not tell which kind of Soverin mailbox this is.** — followed by what failed, word for word. Mail is still measured on its own. Nothing is guessed: the calendars and contacts of a mailbox the test could not place go where its form points, `caldav.soverin.net` as filled in.

Telling a Suite mailbox apart is not finished yet: it is being measured on a real Suite mailbox first. Until then, a mailbox with a Suite licence is not called Suite, and its calendars and contacts are not written to Suite.

An account added before this test existed has its kind found once, by its next migration run, before it writes calendars, contacts or tasks.

You can also add the account in advance, under **Accounts** → **Add an account**: choose **Destinations** under **Source or destination?**, then the **Soverin** card, and press **Add and test**. The boxes are pre-filled there in the same way, in plain view.

## Personal or Suite {#kind}

Soverin sells two kinds of mailbox. A personal mailbox keeps its calendars and contacts on Soverin's own server, `caldav.soverin.net`. A Soverin Suite licence, activated on a mailbox in Soverin's dashboard, keeps the same mail server and moves that mailbox's calendars and contacts to Soverin Suite.

**Activate Suite before you move calendars and contacts to Soverin.** If you activate it afterwards, Soverin moves them to a new server, and switching back loses data at Soverin. This service does not follow such a move: test the account again, and make a new migration for calendars and contacts.

## If the account is somebody else's {#somebody-else}

If the account belongs to a colleague, a family member or a client, you do not need their password. In **Start a migration**, under **Who signs in to the accounts?**, choose **They do, with a link**. Fill in the server and the account, leave the password out, and press **Save for** *them*. The step for the new account asks **Whose account is …?**: choose *their own*, and they connect it with the link. They type the password themselves, on the page your grant link opens: it names the server the password is checked with, tests it before anything is stored, and no screen shows it again, not to you either. Five wrong passwords lock that account on that link; a new link starts again. If Soverin offers them an app password, they use it.

## What moves {#what-moves}

- **Email**, when the account is saved with its **Mail server**: the folders and the messages in them.
- **Calendar**, **Contacts** and **Tasks**. Task lists are calendars that hold tasks, on the same server as your calendars.
- Each event is written with a marker, `SCHEDULE-AGENT=CLIENT`, that tells the server not to send invitations for it. Attendees and the organiser stay in your copy of each event. A server that ignores the marker could still send invitations.
- **Files** do not go to Soverin: on **Where does it go?**, the row for files does not offer it. A personal mailbox has no file storage; Suite's will be offered once it has been measured.
- A migration may run again and again: what is already in the new account is recognised and not copied a second time.

## When the test reports a problem {#when-test-says}

What Soverin itself answers, this service shows word for word, in the server's language; usually that is English.

- **The server did not accept these sign-in details**, for calendars or contacts: Soverin refuses the email address or the password for that part. Check both.
- The same after **Email**, for example with `AUTHENTICATIONFAILED`: the password does not work for mail. If it does work for calendars and contacts, that password does not cover mail.
- **Email** followed by **This account stores no mail server address, so mail was not measured**: the account was saved without a **Mail server**. If mail moves, see the next point.
- An account saved without a **Mail server** carries no mail. A migration with **Email** ticked is still made on it, and its mail fails when it runs, with **This soverin connection stores no mail server, so its mail face cannot be built**. Delete that migration under **Migrations**, then the account under **Accounts**, and start again with the **Mail server** filled in. Calendars and contacts need no mail server, so a migration without **Email** can stay on that account.
- **No answer within 20 seconds.** The test says so.
- **A failed test starts afresh.** **Try again** takes away the account the failed test saved and opens the form again with what you typed, so corrected servers and ports are tested as typed. On the **Accounts** page, delete the account that failed and add it again. Was only the user name wrong? Then press **Replace credentials** there, and fill in the right one with its password. That is possible while nothing has been copied.
