# Nextcloud — calendars, contacts, files and tasks in one account

Connecting one Nextcloud account? What you need is in the first five parts. The rest follows.

## What you need {#before}

- The address you open Nextcloud at in the browser.
- Your user name at that Nextcloud.
- An app password. You make it yourself in Nextcloud, and [What you will see at Nextcloud](#at-the-provider) says how.

Mail is not part of a Nextcloud. It goes to another account, in a migration of its own.

Is the account somebody else's? Then read [If the account is somebody else's](#somebody-else).

## What you press {#press}

1. Go to **Accounts** and press **Add an account**.
2. Choose **Destinations**, and then the **Nextcloud** card.
3. Under **DAV base URL**, type the address of your Nextcloud, with /remote.php/dav on the end.
4. Fill in **Username**, and paste the app password under **Password**.
5. Press **Add and test**.

The test writes nothing, and says what the account carries.

Starting a migration? Then choose **Add Nextcloud** on **Where does it go?**. There you type only the address you open Nextcloud at.

## What you will see at Nextcloud {#at-the-provider}

Nextcloud has no button to give permission. So you make a password yourself that is for Ownpace alone.

1. Open your Nextcloud in the browser.
2. Go to **Settings**, then **Security**, then **Devices & sessions**.
3. In **App name**, type a name you will recognise later, such as Ownpace.
4. Press **Create new app password**, and copy the password Nextcloud shows.

## If it does not work {#if-it-fails}

- The test says the server did not accept the sign-in details. Check the user name and the password. Was the app password revoked? Then make a new one.
- The test says the server answered with a number, such as 404. Then the address is wrong. It must end in /remote.php/dav.
- No answer comes. The test waits twenty seconds and then says so. Try again.
- The test reports something else. [When the test reports a problem](#when-test-says) says more.

Still stuck? Press **Report a problem** in the menu.

## Stopping {#leaving}

Revoke the app password at Nextcloud, where you made it. That is under **Settings**, **Security**, **Devices & sessions**. Your own password stays as it is.

Delete the account on the **Accounts** page as well. Then the copy at Ownpace is gone.

A migration is deleted under **Migrations**. What was already copied stays in your Nextcloud.

## Connecting {#connect}

The **Nextcloud** card is one account for what a Nextcloud keeps: calendars, contacts, files and task lists. Mail is not among them. A Nextcloud is not a mail server, so your mail lives somewhere else; mail goes to an IMAP or JMAP account, in a migration of its own ([the IMAP guide](imap.md), [the JMAP guide](jmap.md)). This service signs in with your user name and an app password; there is no consent button.

### Create an app password {#app-password}

Use an app password rather than the account's own password: it can be revoked without changing your own password.

1. Open your Nextcloud in the browser.
2. Go to **Settings** → **Security** → **Devices & sessions**.
3. In **App name**, type a name you will recognise later, such as `Migration`: the button stays greyed out until the box holds a name.
4. Press **Create new app password** and copy the password Nextcloud shows.

### Nextcloud {#nextcloud}

Connecting this account for the first time? Then start at [What you need](#before).

What to have ready, in more words:

- An account on the Nextcloud that exists already, with enough room for what is coming. This service creates no accounts.
- The address you open Nextcloud at in the browser, such as `https://cloud.example.com`.
- An [app password](#app-password) for that account.

1. On **Where does it go?**, choose **Add Nextcloud** under **A new account**, in each row whose data goes there: calendars, contacts, files or tasks. One form adds the account for all of them.
2. In **Your Nextcloud's address**, type the address you open Nextcloud at, such as `cloud.example.com`. The **DAV base URL** is made from it, with `/remote.php/dav` on the end, and sits under **Server settings**, where it can be changed.
3. In **Username**, type your Nextcloud user name (see below).
4. In **Password**, type the app password.
5. Press **Check the sign-in**.

There is no box for a host or a port. Nextcloud serves calendars, contacts and files under `/remote.php/dav` rather than at the root of the site, so a host and a port cannot say where it is.

Files go into your own files, under the user name you type: this service writes them to `/remote.php/dav/files/` followed by that name. So use the user name Nextcloud puts in that address. Nextcloud shows the WebDAV address at the bottom of the Files settings page.

The test writes nothing. It signs in and shows what the account carries (**Carries:**) and what it found (**Found:**).

You can also add the account in advance, under **Accounts** → **Add an account**: choose **Destinations** under **Source or destination?**, then the **Nextcloud** card, fill in the **DAV base URL** yourself, such as `https://cloud.example.com/remote.php/dav`, and press **Add and test**.

## If the account is somebody else's {#somebody-else}

If the account belongs to a colleague, a family member or a client, you do not need their password. In **Start a migration**, under **Who signs in to the accounts?**, choose **They do, with a link**. Fill in the server and the account, leave the password out, and press **Save for** *them*. The step for the new account asks **Whose account is …?**: choose *their own*, and they connect it with the link. They type the password themselves, on the page your grant link opens: it names the server the password is checked with, tests it before anything is stored, and no screen shows it again, not to you either. Five wrong passwords lock that account on that link; a new link starts again. They need an app password, made as [above](#app-password) says; the page shows them the same steps.

## What moves {#what-moves}

- **Calendar**, **Contacts**, **Files** and **Tasks**, as far as you tick them on **What moves?**.
- A task list is, in a Nextcloud, a calendar that holds tasks. Task lists move when **Tasks** is ticked.
- **Files** go into your own files, with the folders they are in.
- Each event is written with a marker, `SCHEDULE-AGENT=CLIENT`, that tells the server not to send invitations for it. Attendees and the organiser stay in your copy of each event. A server that ignores the marker could still send invitations.
- **Email** does not go to a Nextcloud: on **Where does it go?**, the row for email does not offer it.
- A migration may run again and again: what is already in the new account is recognised and not copied a second time.

## When the test reports a problem {#when-test-says}

What Nextcloud itself answers, this service shows word for word, in the server's language; usually that is English.

- **The server did not accept these sign-in details.** Nextcloud refuses the user name or the password. Check both. If the app password was revoked, create a new one.
- **The server answered** with a number, such as 404: the address does not lead to your Nextcloud's DAV root. Check that **DAV base URL** ends in `/remote.php/dav`.
- **No answer within 20 seconds.** The test says so.
- **A failed test starts afresh.** **Try again** takes away the account the failed test saved and opens the form again with what you typed, so a corrected address is tested as typed. On the **Accounts** page, delete the account that failed and add it again. Was only the user name wrong? Then press **Replace credentials** there, and fill in the right one with its password. That is possible while nothing has been copied.
