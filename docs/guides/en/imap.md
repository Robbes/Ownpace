# IMAP — mail with a user name and a password

Connecting a mailbox at another mail provider? What you need is in the first five parts. The rest follows.

## What you need {#before}

- The name of your mail provider's IMAP server, and the port. Usually that is 993.
- The mailbox's user name.
- A password. Many providers want an app password here, and not the normal one.

[What you will see at your mail provider](#at-the-provider) says where to find them.

Is the account somebody else's? Then read [If the account is somebody else's](#somebody-else).

## What you press {#press}

1. Go to **Accounts** and press **Add an account**.
2. For the old account, choose **Sources** and then the **Another mail provider** card. For the new one, choose **Destinations** and then the **IMAP** card.
3. Under **Host**, type the name of the server. Leave **Port** as it is, unless your provider names another.
4. Fill in **Username** and **Password**.
5. Press **Add and test**.

The test writes nothing. Starting a migration? There too you choose **Another mail provider** for the old account. For the new one you choose **Add IMAP**.

## What you will see at your mail provider {#at-the-provider}

There is no button to give permission. The password is the access. So you look the details up yourself at your provider.

- The name of the server and the port are on the provider's help pages. Search there for IMAP.
- Is two-step verification on? Then you make an app password at the provider, for this one mailbox.

## If it does not work {#if-it-fails}

- The test says the server did not accept the sign-in details. Check the user name and the password. With two-step verification on, most providers want an app password.
- The test says the server cannot be reached. Check **Host** and **Port**.
- No answer comes. The test waits twenty seconds and then says so. Try again.
- The test reports something else. [When the test reports a problem](#when-test-says) says more.

Still stuck? Press **Report a problem** in the menu.

## Stopping {#leaving}

Delete the account on the **Accounts** page. Then the copy of the password at Ownpace is gone.

At your provider the password stays valid. Revoke the app password there, or change the mailbox's password. Only the account holder can.

A migration is deleted under **Migrations**. What was already copied stays in the new account.

## Connecting {#connect}

IMAP is the standard way a mail program reads a mailbox. This service uses it on both sides: for the old account, to read mail from a mailbox at any provider that offers IMAP, and for the new account, to write mail into a mailbox at the provider you choose. On both sides this service signs in with a user name and a password. There is no consent button: the password is the access.

The card asks for the same fields on both sides. Where a mailbox is left it is called **Another mail provider**, on the **Accounts** page and in **Start a migration**. Where the mail goes it is **IMAP** on the **Accounts** page, and **Add IMAP** in **Start a migration**.

What to have ready, in more words:

- The IMAP server's name and its port for IMAP with SSL, which your mail provider publishes; usually that is port 993.
- The mailbox's user name, as your provider gives it.
- A password. Most providers refuse a normal account password for IMAP when two-factor authentication is on, and want an app-specific password instead. Create one at the provider, for this one mailbox.
- For the new account: the mailbox exists already, with enough room for what is coming. This service creates no accounts.

### IMAP for the old account {#imap-source}

Connecting this account for the first time? Then start at [What you need](#before).

1. On **Which account are you leaving or moving?**, tick **Another mail provider**. **Other ways to connect (IMAP)** leads to it too.
2. On **Connect your accounts**, type the IMAP server's name in **Host**, such as `imap.example.com`: the name alone, with no `https://` or path.
3. **Port** is filled in with `993`, the usual port for IMAP with SSL. Change it only if your provider gives another. There is no box for SSL/TLS: this service always connects with it.
4. In **Username**, type the mailbox's user name.
5. In **Password**, type the app password, or the mailbox's password if the provider allows it for IMAP.
6. Press **Check the sign-in**.

The test signs in read-only and writes nothing. When it works it says **Connected.**, with what it found underneath, and the account is saved. For the next migration, **Connect your accounts** offers it, so nothing is typed again. The **Setup steps** link under the form puts the preparation on a list that remembers what you have done.

### IMAP for the new account {#imap-target}

Connecting this account for the first time? Then start at [What you need](#before).

1. On **Where does it go?**, in the row for email, choose **Add IMAP** under **A new account**.
2. In **Host**, type the name of the IMAP server the mail goes to, such as `imap.example.com`.
3. **Port** is filled in with `993`. Change it only if your provider gives another IMAP port.
4. In **Username** and **Password**, type the new mailbox's details.
5. Press **Check the sign-in**.

Here too the test writes nothing: it signs in and counts the new mailbox's folders.

**Where the copies land**, under the rows, says where the mail goes in that account. Left as it is, the mail merges into the account: the old account's folders arrive beside the folders already there. Open **Put it in a folder of its own** and type a name in **Folder**, such as `Gmail`, and everything lands under that folder. Where two migrations send mail to the same account, it opens by itself, filled in with the account each comes from.

You can also add an IMAP account in advance, under **Accounts** → **Add an account**. Choose **Destinations**, then the **IMAP** card, and press **Add and test**.

## If the account is somebody else's {#somebody-else}

If the account belongs to a colleague, a family member or a client, you do not need their password. In **Start a migration**, under **Who signs in to the accounts?**, choose **They do, with a link**. Fill in the server and the account, leave the password out, and press **Save for** *them*. When it is the new account, the step asks **Whose account is …?**: choose *their own*, and they connect it with the link. They type the password themselves, on the page your link opens: it names the server the password is checked with, tests it before anything is stored, and no screen shows it again, not to you either. Five wrong passwords lock that account on that link; a new link starts again. Ask them to use an app password if their provider offers one.

## What moves {#what-moves}

- **For the old account** this card reads mail: the mailbox's folders and the messages in them. On **What moves?**, a mail provider offers **Email** alone, and says why: over IMAP only mail is read. This service does not measure calendars or contacts on an IMAP account either. If the same provider keeps your calendars and contacts, tick **Calendar server (CalDAV)** and **Contacts server (CardDAV)** beside it on **Which account are you leaving or moving?**: [the DAV guide](dav.md#caldav-source) says how.
- **For the new account** this card receives mail only: on **Where does it go?**, only the row for email offers it. Calendars, contacts, files and tasks go to a CalDAV, CardDAV or WebDAV account ([the DAV guide](dav.md)) or to a Nextcloud ([the Nextcloud guide](nextcloud.md)), chosen in their own rows, and **Start a migration** makes a migration for each.
- Folders the new account does not have yet are created. Sent and Drafts become the new account's own Sent and Drafts. In a folder of its own, they arrive as ordinary folders inside it, because a mail program can only have one of each.
- Is a message in two folders, as an email to yourself is in the Inbox and in Sent? Then it is in both in the new account too.
- Is somebody still writing an email? A draft is copied once nothing in it has changed for a day. With **Sync now** it goes along at once, as it is then.
- A migration may run again and again: a message already in the new account is recognised and not copied a second time.

## When the test reports a problem {#when-test-says}

What a mail server itself answers, this service shows word for word, in the server's language; usually that is English.

- **The server did not accept these sign-in details**, for example with `AUTHENTICATIONFAILED` or a line with `LOGIN failed`. Check the user name and the password. With two-factor authentication on, most providers want an app-specific password instead of the account password.
- **The server cannot be reached**, or refuses the connection. Check **Host** and **Port** against what your provider gives for IMAP with SSL.
- **No answer within 20 seconds.** The test says so.
- **A failed test starts afresh.** **Try again** takes away the account the failed test saved and opens the form again with what you typed, so a corrected **Host**, **Port** or **Username** is tested as typed. On the **Accounts** page, delete the account that failed and add it again. Was only the user name wrong? Then press **Replace credentials** there, and fill in the right one with its password. That is possible while nothing has been copied.
