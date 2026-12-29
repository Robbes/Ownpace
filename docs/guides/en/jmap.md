# JMAP — a mailbox on a JMAP server

Connecting a mailbox on a JMAP server? What you need is in the first five parts. The rest follows.

## What you need {#before}

- The name of your mail provider's JMAP server, and the port. Usually that is 443.
- The mailbox's user name.
- A password. If your provider offers an app password, use that.

The mailbox must exist already, with enough room for what is coming.

Is the account somebody else's? Then read [If the account is somebody else's](#somebody-else).

## What you press {#press}

1. Go to **Accounts** and press **Add an account**.
2. Choose **Destinations**. Open **More ways to connect**, and choose the **JMAP** card.
3. Under **Host**, type the name of the server. Leave **Port** as it is, unless your provider names another.
4. Fill in **Username** and **Password**.
5. Press **Add and test**.

The test writes nothing, and says what the account carries. Starting a migration? Then choose **Add JMAP** on **Where does it go?**. The same form is there.

## What you will see at your mail provider {#at-the-provider}

There is no button to give permission. The password is the access. So you look the details up yourself at your provider.

- The name of the server and the port are on the provider's help pages. Search there for JMAP.
- You make an app password in your account's settings, if the provider offers one.

## If it does not work {#if-it-fails}

- The test says the server did not accept the sign-in details. Check the user name and the password, or make a new app password.
- The test says the server answered with another number. Then no JMAP server answers at that address. Check **Host** and **Port**.
- No answer comes. The test waits twenty seconds and then says so. Try again.
- The test reports something else. [When the test reports a problem](#when-test-says) says more.

Still stuck? Press **Report a problem** in the menu.

## Stopping {#leaving}

Delete the account on the **Accounts** page. Then the copy of the password at Ownpace is gone.

At your provider the password stays valid. Revoke the app password there, or change the password. Only the account holder can.

A migration is deleted under **Migrations**. What was already copied stays in the new account.

## Connecting {#connect}

JMAP is a newer protocol for mail and contacts, which a mail server offers over the web. This service writes mail, contacts and files to a JMAP account. It signs in with a user name and a password; there is no consent button.

### JMAP {#jmap}

Connecting this account for the first time? Then start at [What you need](#before).

What to have ready, in more words:

- A mailbox on the JMAP server that exists already, with enough room for what is coming. This service creates no accounts.
- The server's name and port.
- That mailbox's user name and a password. Create an app password for that account in the server's own settings, where it offers one; this service signs in with the user name and that password.

1. On **Where does it go?**, choose **Add JMAP** under **A new account**, in each row whose data goes there: email, contacts or files. One form adds the account for all of them.
2. In **Host**, type the server's name, such as `jmap.example.com`: the name alone, with no `https://` in front.
3. **Port** is filled in with `443`, which most servers use. Change it only if the server uses another port. There is no box for SSL/TLS: this service always talks to the server over `https://`.
4. In **Username** and **Password**, type the mailbox's details.
5. Press **Check the sign-in**.

The test asks for the session document every JMAP server offers, at `/.well-known/jmap` behind the address from Host and Port. It writes nothing. When the server answers, it says **Connected. The JMAP session document answered.**, with what the account carries underneath (**Carries:**): email and contacts when the server announces them.

**Where the copies land**, under the rows, says where the mail goes in that account. Left as it is, it merges into the account. Open **Put it in a folder of its own** and type a name in **Folder**, and everything lands under that folder.

You can also add a JMAP account in advance, under **Accounts** → **Add an account**: choose **Destinations**, then the **JMAP** card under **More ways to connect**, and press **Add and test**. The **Setup checklist** has the preparation for a JMAP account as a list that remembers what you have done.

## If the account is somebody else's {#somebody-else}

If the account belongs to a colleague, a family member or a client, you do not need their password. In **Start a migration**, under **Who signs in to the accounts?**, choose **They do, with a link**. Fill in the server and the account, leave the password out, and press **Save for** *them*. The step for the new account asks **Whose account is …?**: choose *their own*, and they connect it with the link. They type the password themselves, on the page your grant link opens: it names the server the password is checked with, tests it before anything is stored, and no screen shows it again, not to you either. Five wrong passwords lock that account on that link; a new link starts again. Ask them to use an app password if their provider offers one.

## What moves {#what-moves}

- **Email**: the folders and the messages in them. Folders the new account does not have yet are created.
- **Contacts**.
- **Files**, with one limit: the largest file the JMAP server takes in one upload. The server states that limit itself. The migration reports a larger file as failed, under **Failures**, with the server's limit, and carries on with the rest. To take such a file along, raise the server's upload limit, or send the files to a WebDAV account ([the DAV guide](dav.md)) or a Nextcloud ([the Nextcloud guide](nextcloud.md)).
- **Calendar** and **Tasks** do not go to a JMAP account. Recurring events cannot yet travel over JMAP intact: a series would arrive as single events. So this service writes calendars and task lists over CalDAV: on **Where does it go?**, their rows offer no JMAP, and they go to a CalDAV account in their own rows, for which **Start a migration** makes a migration of its own.
- A migration may run again and again: what is already in the new account is recognised and not copied a second time.

## When the test reports a problem {#when-test-says}

- **The server did not accept these sign-in details. Check them and test again. The server at … answered 401.** The user name or the password is wrong. Check both, or create a new app password.
- **The server at … answered** with another number, then **Check the host and port.** No JMAP server answers at that address. Check **Host** and **Port**.
- **No answer within 20 seconds.** The test says so.
- **A failed test starts afresh.** **Try again** takes away the account the failed test saved and opens the form again with what you typed, so a corrected **Host** or **Port** is tested as typed. On the **Accounts** page, delete the account that failed and add it again. Was only the user name wrong? Then press **Replace credentials** there, and fill in the right one with its password. That is possible while nothing has been copied.

What the server itself answers, this service shows word for word, in the server's language; usually that is English.
