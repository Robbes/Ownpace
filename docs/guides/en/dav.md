# CalDAV, CardDAV and WebDAV — calendars, contacts and files on a server

Connecting an account on a server for calendars, contacts or files? What you need is in the first five parts. The rest follows.

## What you need {#before}

- The server's name and the port. Usually that is 443.
- The account's user name.
- A password. If the server offers an app password, use that.

There are three cards. **CalDAV** is for calendars and tasks, **CardDAV** for contacts and **WebDAV** for files. Is your new account on a Nextcloud? Then the **Nextcloud** card is simpler.

Is the account somebody else's? Then read [If the account is somebody else's](#somebody-else).

## What you press {#press}

1. Go to **Accounts** and press **Add an account**.
2. Choose **Sources** for the old account, or **Destinations** for the new one. Then choose the card under **More ways to connect**.
3. Under **Host**, type the name of the server. Leave **Port** as it is, unless your server uses another.
4. Fill in **Username** and **Password**.
5. Press **Add and test**.

The test writes nothing, and says what it found. Starting a migration? The same form is there.

## What you will see at your provider {#at-the-provider}

There is no button to give permission. The password is the access. So you look the details up yourself.

- The server's name and the port are on your provider's help pages. Search there for CalDAV, CardDAV or WebDAV.
- You make an app password in your account's settings, if the server offers one.
- Are the calendars behind a path, as on a Nextcloud? Then you need the full address, for the **DAV base URL** box.

## If it does not work {#if-it-fails}

- The test says the server did not accept the sign-in details. Check the user name and the password. Use an app password if the server asks for one.
- The test says the server answered with a number, such as 404. Then the address does not lead to your calendars, contacts or files. Check **Host** and **Port**, or type the full address in **DAV base URL**.
- No answer comes. The test waits twenty seconds and then says so. Try again.
- The test reports something else. [When the test reports a problem](#when-test-says) says more.

Still stuck? Press **Report a problem** in the menu.

## Stopping {#leaving}

Delete the account on the **Accounts** page. Then the copy of the password at Ownpace is gone.

At the server the password stays valid. Revoke the app password there, or change the password. Only the account holder can.

A migration is deleted under **Migrations**. What was already copied stays in the new account.

## Connecting {#connect}

Three cards for three kinds of data, with the same fields: **CalDAV** for calendars and task lists, **CardDAV** for contacts and **WebDAV** for files. They work in both directions: to a server you move to, and from a server you are leaving ([CalDAV for the old account](#caldav-source) and the two sections after it). Many servers offer all three under one account. Each card carries only its own kind, so each kind goes to its own card, and **Start a migration** makes a migration for each. If your server is a Nextcloud, the **Nextcloud** card combines the three in one account: see [the Nextcloud guide](nextcloud.md). This service signs in with a user name and a password; there is no consent button.

On **Where does it go?**, each kind of data has a row of its own. In the row's list, under **A new account**, choose **Add CalDAV** for calendars and tasks, **Add CardDAV** for contacts or **Add WebDAV** for files, and the card's form opens below the rows. The three cards ask for the same fields; [The fields](#fields) below says what goes in each box. Then press **Check the sign-in**, which tests the account. The test writes nothing: it signs in and shows what the account carries (**Carries:**) and what it found (**Found:**).

What to have ready, in more words:

- An account on the new server that exists already, with enough room for what is coming. This service creates no accounts.
- The server's name and port, or the full address if the server's DAV root is not at the host root.
- The account's user name and a password. Where the server offers one, use an app-specific password rather than the account's own login: it can be revoked without changing the person's password.

### CalDAV {#caldav}

Connecting this account for the first time? Then start at [What you need](#before).

For calendars and task lists. Fill in **Host**, **Port**, **Username** and **Password** as [The fields](#fields) says. The test looks the account's calendars up from the server. The migration writes new calendars under the server's address, or under **DAV base URL** when it is filled in, in `calendars/` followed by the user name: the layout Nextcloud uses. On a server that keeps its calendars elsewhere, the test can pass and the migration still fail to write.

### CardDAV {#carddav}

Connecting this account for the first time? Then start at [What you need](#before).

For contacts. Fill in **Host**, **Port**, **Username** and **Password** as [The fields](#fields) says. The test looks the account's address books up from the server. The migration writes new address books under the server's address, or under **DAV base URL** when it is filled in, in `addressbooks/users/` followed by the user name: the layout Nextcloud uses. On a server that keeps its address books elsewhere, the test can pass and the migration still fail to write.

### WebDAV {#webdav}

Connecting this account for the first time? Then start at [What you need](#before).

For files. Fill in **Host**, **Port**, **Username** and **Password** as [The fields](#fields) says. WebDAV has no layout of its own: the files go into the folder the address leads to. With only a host and a port, that is the server's root. For the files of your own account, type the full WebDAV address of that folder in **DAV base URL**. A Nextcloud shows that address at the bottom of the Files settings page; for a Nextcloud, [the Nextcloud card](nextcloud.md) is simpler.

### The fields {#fields}

- **Host**: the server's name, such as `dav.example.com`: the name alone, with no `https://` in front.
- **Port**: filled in with `443`, which most servers use. Change it only if your server uses another port. There is no box for SSL/TLS: this service always talks to the server over `https://`.
- **DAV base URL**, under **Server settings** on **Where does it go?**: only when the server’s DAV root is not at the host root. When filled in, this full URL is used and host and port are ignored.
- **Username** and **Password**: those of the account on the server, with an app password where the server offers one.

You can also add the account in advance, under **Accounts** → **Add an account**: choose **Destinations**, then the card under **More ways to connect**, and press **Add and test**. **Where does it go?** then offers it under **Your accounts**. The **Setup checklist** has the preparation for each of the three as a list that remembers what you have done.

### CalDAV for the old account {#caldav-source}

Connecting this account for the first time? Then start at [What you need](#before).

The same three cards also read from a server you are leaving, a Nextcloud among them: there is no Nextcloud card for leaving one, so a Nextcloud is left through these three. On **Which account are you leaving or moving?**, tick **Calendar server (CalDAV)** for calendars and task lists, **Contacts server (CardDAV)** for contacts or **File server (WebDAV)** for files. The **Accounts** page has the same three cards under **Sources**, by the same names. On **Connect your accounts**, fill in the fields [The fields](#fields) describes, for the account you are leaving. That account is only read: nothing is written to it or deleted from it. The three carry the **Experimental** label until a real run proves them.

For calendars and task lists. Fill in **Host**, **Port**, **Username** and **Password** as [The fields](#fields) says. The test lists the account's calendars, looked up from the server's address. A server whose DAV root is behind a path, such as `/remote.php/dav` on a Nextcloud, needs that full address in **DAV base URL**.

### CardDAV for the old account {#carddav-source}

Connecting this account for the first time? Then start at [What you need](#before).

For contacts. Fill in **Host**, **Port**, **Username** and **Password** as [The fields](#fields) says, or **DAV base URL** for a root behind a path. The test lists the account's address books, looked up the same way as the calendars above.

### WebDAV for the old account {#webdav-source}

Connecting this account for the first time? Then start at [What you need](#before).

For files. Fill in **Host**, **Port**, **Username** and **Password** as [The fields](#fields) says. They are read from the folder the address leads to, and from every folder below it. With only a host and a port, that is the server's root. For the files of one account, type the full WebDAV address of its folder in **DAV base URL**: on a Nextcloud, that is the address at the bottom of the Files settings page, ending in `/remote.php/dav/files/` and the user name.

## If the account is somebody else's {#somebody-else}

If the account belongs to a colleague, a family member or a client, you do not need their password. In **Start a migration**, under **Who signs in to the accounts?**, choose **They do, with a link**. Fill in the server and the account, leave the password out, and press **Save for** *them*. When it is the new account, the step asks **Whose account is …?**: choose *their own*, and they connect it with the link. They type the password themselves, on the page your link opens: it names the server the password is checked with, tests it before anything is stored, and no screen shows it again, not to you either. Five wrong passwords lock that account on that link; a new link starts again. Ask them to use an app password if their provider offers one.

## What moves {#what-moves}

- **CalDAV**: calendars with their events, and task lists when you tick **Tasks** on **What moves?**. An event that is in two calendars is in both in the new account too. The same goes for a task in two lists. The test counts the task lists the account already has, after **Found:**.
- **CardDAV**: address books and the contacts in them. A contact that is in two address books is in both in the new account too.
- **WebDAV**: files and the folders they are in.
- Each event is written with a marker, `SCHEDULE-AGENT=CLIENT`, that tells the server not to send invitations for it. Attendees and the organiser stay in your copy of each event. A server that ignores the marker could still send invitations.
- Each row on **Where does it go?** offers only the cards that take its data, and where a card chosen in one row cannot take another row's data, that row says so: *CalDAV does not take contacts.* Email never goes to a DAV account: that is what an IMAP or JMAP account is for ([the IMAP guide](imap.md), [the JMAP guide](jmap.md)).
- A migration may run again and again: what is already in the new account is recognised and not copied a second time.

## When the test reports a problem {#when-test-says}

What the server itself answers, this service shows word for word, in the server's language; usually that is English.

- **The server did not accept these sign-in details.** The user name or the password is wrong. Check both, and use an app password if the server asks for one.
- **The server answered** with a number, such as 404, or **`Failed to discover calendar home set`** or **`Failed to discover address book home set`**: the address does not lead to this account's calendars, contacts or files. Check **Host** and **Port**, or type the full address in **DAV base URL**.
- **No answer within 20 seconds.** The test says so.
- **A failed test starts afresh.** **Try again** takes away the account the failed test saved and opens the form again with what you typed, so a corrected **Host**, **Port** or **DAV base URL** is tested as typed. On the **Accounts** page, delete the account that failed and add it again. Was only the user name wrong? Then press **Replace credentials** there, and fill in the right one with its password. That is possible while nothing has been copied.
